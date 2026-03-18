import { getDatabase } from './database';
import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

export type SyncQueueEntry = {
  id: number;
  table_name: string;
  record_id: string;
  operation: string;
  payload: string | null;
  created_at: string;
};

// Sanitize value for SQLite binding:
// - undefined → null
// - object/array → JSON string
// - boolean → 0/1
// expo-sqlite rejects JS null in some contexts on Android, so we also handle that
const n = (v: any): string | number | null => {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'object') return JSON.stringify(v);
  return v;
};

// For NOT NULL TEXT columns — ensures never null
const nn = (v: any, fallback: string = ''): string | number => {
  const val = n(v);
  return val === null ? fallback : val;
};

// Sanitize params array for SQLite binding
function sanitize(params: any[]): any[] {
  return params.map(p => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (p !== null && typeof p === 'object') {
      try { return JSON.stringify(p); } catch { return null; }
    }
    return p;
  });
}

async function safeRun(db: SQLiteDatabase, sql: string, params: any[]): Promise<void> {
  await db.runAsync(sql, sanitize(params));
}

async function safeGetAll<T>(db: SQLiteDatabase, sql: string, params?: any[]): Promise<T[]> {
  return db.getAllAsync<T>(sql, sanitize(params || []));
}

async function safeGetFirst<T>(db: SQLiteDatabase, sql: string, params?: any[]): Promise<T | null> {
  return db.getFirstAsync<T>(sql, sanitize(params || []));
}

export const localDb = {
  async generateId(): Promise<string> {
    return Crypto.randomUUID();
  },

  // ── Sync Queue ──

  async enqueue(tableName: string, recordId: string, operation: 'INSERT' | 'UPDATE' | 'DELETE', payload?: any): Promise<void> {
    const db = await getDatabase();
    await safeRun(db,
      `INSERT INTO sync_queue (table_name, record_id, operation, payload) VALUES (?, ?, ?, ?)`,
      [tableName, recordId, operation, payload ? JSON.stringify(payload) : null]
    );
  },

  async getPendingQueue(): Promise<SyncQueueEntry[]> {
    const db = await getDatabase();
    return db.getAllAsync<SyncQueueEntry>(
      `SELECT id, table_name, record_id, operation, payload, created_at FROM sync_queue WHERE synced_at IS NULL ORDER BY created_at ASC`
    );
  },

  async markSynced(queueId: number): Promise<void> {
    const db = await getDatabase();
    await safeRun(db,`UPDATE sync_queue SET synced_at = datetime('now') WHERE id = ?`, [queueId]);
  },

  async pruneQueue(olderThanDays: number): Promise<void> {
    const db = await getDatabase();
    await safeRun(db,
      `DELETE FROM sync_queue WHERE synced_at IS NOT NULL AND created_at < datetime('now', '-${olderThanDays} days')`, []
    );
  },

  async getPendingCount(): Promise<number> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ count: number }>(`SELECT COUNT(*) as count FROM sync_queue WHERE synced_at IS NULL`);
    return row?.count ?? 0;
  },

  // ── Sync Log ──

  async getLastSyncedAt(tableName: string): Promise<string | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ last_synced_at: string }>(`SELECT last_synced_at FROM sync_log WHERE table_name = ?`, [tableName]);
    return row?.last_synced_at ?? null;
  },

  async setLastSyncedAt(tableName: string, timestamp: string): Promise<void> {
    const db = await getDatabase();
    await safeRun(db,`INSERT OR REPLACE INTO sync_log (table_name, last_synced_at) VALUES (?, ?)`, [tableName, timestamp]);
  },

  // ── Societies ──

  societies: {
    async getAll(): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM societies ORDER BY name`);
    },
    async get(id: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM societies WHERE id = ?`, [id]);
    },
    async upsert(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO societies (id, name, registration_number, address, city, state, pincode, contact, email, established_date, logo_url, financial_year_start_month, financial_year_end_month, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [r.id, r.name, n(r.registration_number), r.address, r.city, r.state, r.pincode, r.contact, n(r.email), n(r.established_date), n(r.logo_url), n(r.financial_year_start_month) ?? 4, n(r.financial_year_end_month) ?? 3, n(r.created_by), n(r.created_at)]
      );
      await localDb.enqueue('societies', r.id, r._op ?? 'UPDATE', r);
    },
    async delete(id: string): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,`DELETE FROM societies WHERE id = ?`, [id]);
      await localDb.enqueue('societies', id, 'DELETE');
    },
    async upsertFromRemote(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO societies (id, name, registration_number, address, city, state, pincode, contact, email, established_date, logo_url, financial_year_start_month, financial_year_end_month, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.id, nn(r.name), n(r.registration_number), nn(r.address), nn(r.city), nn(r.state), nn(r.pincode), nn(r.contact), n(r.email), n(r.established_date), n(r.logo_url), n(r.financial_year_start_month) ?? 4, n(r.financial_year_end_month) ?? 3, n(r.created_by), n(r.created_at), n(r.updated_at)]
      );
    },
  },

  // ── Society Members ──

  societyMembers: {
    async getAll(societyId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM society_members WHERE society_id = ?`, [societyId]);
    },
    async get(id: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM society_members WHERE id = ?`, [id]);
    },
    async upsert(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO society_members (id, society_id, user_id, role, joined_at) VALUES (?, ?, ?, ?, ?)`,
        [r.id, r.society_id, r.user_id, r.role ?? 'member', n(r.joined_at)]
      );
      await localDb.enqueue('society_members', r.id, r._op ?? 'UPDATE', r);
    },
    async delete(id: string): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,`DELETE FROM society_members WHERE id = ?`, [id]);
      await localDb.enqueue('society_members', id, 'DELETE');
    },
    async upsertFromRemote(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO society_members (id, society_id, user_id, role, joined_at) VALUES (?, ?, ?, ?, ?)`,
        [r.id, r.society_id, r.user_id, r.role ?? 'member', n(r.joined_at)]
      );
    },
  },

  // ── Committee Roles ──

  committeeRoles: {
    async getAll(societyId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM committee_roles WHERE society_id = ? ORDER BY role_level`, [societyId]);
    },
    async get(id: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM committee_roles WHERE id = ?`, [id]);
    },
    async upsert(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO committee_roles (id, society_id, role_name, role_level, created_at) VALUES (?, ?, ?, ?, ?)`,
        [r.id, r.society_id, r.role_name, r.role_level, n(r.created_at)]
      );
      await localDb.enqueue('committee_roles', r.id, r._op ?? 'UPDATE', r);
    },
    async delete(id: string): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,`DELETE FROM committee_roles WHERE id = ?`, [id]);
      await localDb.enqueue('committee_roles', id, 'DELETE');
    },
    async upsertFromRemote(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO committee_roles (id, society_id, role_name, role_level, created_at) VALUES (?, ?, ?, ?, ?)`,
        [r.id, r.society_id, r.role_name, r.role_level, n(r.created_at)]
      );
    },
  },

  // ── Members ──

  members: {
    async getAll(societyId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM members WHERE society_id = ? ORDER BY name`, [societyId]);
    },
    async get(id: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM members WHERE id = ?`, [id]);
    },
    async upsert(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO members (id, society_id, name, first_name, last_name, phone, email, share_amount, is_committee_member, member_type, photo_url, committee_role_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [r.id, r.society_id, r.name, n(r.first_name), n(r.last_name), r.phone, n(r.email), n(r.share_amount) ?? 1000, n(r.is_committee_member) ?? 0, n(r.member_type) ?? 'Member', n(r.photo_url), n(r.committee_role_id), n(r.created_at)]
      );
      await localDb.enqueue('members', r.id, r._op ?? 'UPDATE', r);
    },
    async delete(id: string): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,`DELETE FROM members WHERE id = ?`, [id]);
      await localDb.enqueue('members', id, 'DELETE');
    },
    async upsertFromRemote(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO members (id, society_id, name, first_name, last_name, phone, email, share_amount, is_committee_member, member_type, photo_url, committee_role_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.society_id, r.name, n(r.first_name), n(r.last_name), r.phone, n(r.email), n(r.share_amount) ?? 1000, n(r.is_committee_member) ?? 0, n(r.member_type) ?? 'Member', n(r.photo_url), n(r.committee_role_id), n(r.created_at), n(r.updated_at)]
      );
    },
  },

  // ── Loan Details ──

  loanDetails: {
    async getAll(societyId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM loan_details WHERE society_id = ? ORDER BY loan_date DESC`, [societyId]);
    },
    async getByMember(societyId: string, memberId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM loan_details WHERE society_id = ? AND member_id = ? ORDER BY loan_date DESC`, [societyId, memberId]);
    },
    async get(id: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM loan_details WHERE id = ?`, [id]);
    },
    async upsert(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO loan_details (id, society_id, member_id, loan_type, loan_amount, loan_date, loan_start_month, actual_total_tenure, modified_total_tenure, interest_rate, custom_principal_amount, guarantee_member_id, guarantee_name, flag, effective_from, effective_to, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [r.id, r.society_id, r.member_id, r.loan_type, r.loan_amount, r.loan_date, r.loan_start_month, r.actual_total_tenure, r.modified_total_tenure, r.interest_rate ?? 1.0, n(r.custom_principal_amount), n(r.guarantee_member_id), n(r.guarantee_name), r.flag ?? 'Y', r.effective_from, n(r.effective_to), n(r.created_at)]
      );
      await localDb.enqueue('loan_details', r.id, r._op ?? 'UPDATE', r);
    },
    async delete(id: string): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,`DELETE FROM loan_details WHERE id = ?`, [id]);
      await localDb.enqueue('loan_details', id, 'DELETE');
    },
    async upsertFromRemote(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO loan_details (id, society_id, member_id, loan_type, loan_amount, loan_date, loan_start_month, actual_total_tenure, modified_total_tenure, interest_rate, custom_principal_amount, guarantee_member_id, guarantee_name, flag, effective_from, effective_to, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.society_id, r.member_id, r.loan_type, r.loan_amount, r.loan_date, r.loan_start_month, r.actual_total_tenure, r.modified_total_tenure, r.interest_rate ?? 1.0, n(r.custom_principal_amount), n(r.guarantee_member_id), n(r.guarantee_name), nn(r.flag, 'Y'), nn(r.effective_from, new Date().toISOString()), n(r.effective_to), n(r.created_at), n(r.updated_at)]
      );
    },
  },

  // ── Monthly Data ──

  monthlyData: {
    async getAll(societyId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM monthly_data WHERE society_id = ? ORDER BY year DESC, month DESC`, [societyId]);
    },
    async getByMember(societyId: string, memberId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM monthly_data WHERE society_id = ? AND member_id = ? ORDER BY year DESC, month DESC`, [societyId, memberId]);
    },
    async getByYearMonth(societyId: string, year: number, month: number): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM monthly_data WHERE society_id = ? AND year = ? AND month = ?`, [societyId, year, month]);
    },
    async get(id: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM monthly_data WHERE id = ?`, [id]);
    },
    async upsert(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO monthly_data (id, society_id, member_id, year, month, loan_id, loan_status, flag, share_amount, normal_loan_payment, normal_loan_interest, special_loan_payment, special_loan_interest, total_tenure, paid_months, outstanding_normal_balance, outstanding_special_balance, fine_amount, extra_payments, other_payments, other_payments_data, total_amount, payment_type, remarks, payment_date, due_date, advance_months, advance_start_month, advance_start_year, effective_from, effective_to, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [r.id, r.society_id, r.member_id, r.year, r.month, n(r.loan_id), n(r.loan_status) ?? 'inactive', n(r.flag) ?? 'Y', n(r.share_amount) ?? 0, n(r.normal_loan_payment) ?? 0, n(r.normal_loan_interest) ?? 0, n(r.special_loan_payment) ?? 0, n(r.special_loan_interest) ?? 0, n(r.total_tenure) ?? 0, n(r.paid_months) ?? 0, n(r.outstanding_normal_balance) ?? 0, n(r.outstanding_special_balance) ?? 0, n(r.fine_amount) ?? 0, n(r.extra_payments) ?? 0, n(r.other_payments) ?? 0, n(r.other_payments_data), n(r.total_amount) ?? 0, n(r.payment_type) ?? 'No Extra Payment', n(r.remarks), n(r.payment_date), n(r.due_date), n(r.advance_months), n(r.advance_start_month), n(r.advance_start_year), r.effective_from, n(r.effective_to), n(r.created_at)]
      );
      await localDb.enqueue('monthly_data', r.id, r._op ?? 'UPDATE', r);
    },
    async delete(id: string): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,`DELETE FROM monthly_data WHERE id = ?`, [id]);
      await localDb.enqueue('monthly_data', id, 'DELETE');
    },
    async upsertFromRemote(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO monthly_data (id, society_id, member_id, year, month, loan_id, loan_status, flag, share_amount, normal_loan_payment, normal_loan_interest, special_loan_payment, special_loan_interest, total_tenure, paid_months, outstanding_normal_balance, outstanding_special_balance, fine_amount, extra_payments, other_payments, other_payments_data, total_amount, payment_type, remarks, payment_date, due_date, advance_months, advance_start_month, advance_start_year, effective_from, effective_to, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.society_id, r.member_id, r.year, r.month, n(r.loan_id), nn(r.loan_status, 'inactive'), nn(r.flag, 'Y'), n(r.share_amount) ?? 0, n(r.normal_loan_payment) ?? 0, n(r.normal_loan_interest) ?? 0, n(r.special_loan_payment) ?? 0, n(r.special_loan_interest) ?? 0, n(r.total_tenure) ?? 0, n(r.paid_months) ?? 0, n(r.outstanding_normal_balance) ?? 0, n(r.outstanding_special_balance) ?? 0, n(r.fine_amount) ?? 0, n(r.extra_payments) ?? 0, n(r.other_payments) ?? 0, n(r.other_payments_data), n(r.total_amount) ?? 0, nn(r.payment_type, 'No Extra Payment'), n(r.remarks), n(r.payment_date), n(r.due_date), n(r.advance_months), n(r.advance_start_month), n(r.advance_start_year), nn(r.effective_from, new Date().toISOString()), n(r.effective_to), n(r.created_at), n(r.updated_at)]
      );
    },
  },

  // ── Expenses ──

  expenses: {
    async getAll(societyId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM expenses WHERE society_id = ? ORDER BY date DESC`, [societyId]);
    },
    async get(id: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM expenses WHERE id = ?`, [id]);
    },
    async upsert(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO expenses (id, society_id, date, category, event, description, amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [r.id, r.society_id, r.date, r.category, n(r.event), n(r.description), r.amount, n(r.created_at)]
      );
      await localDb.enqueue('expenses', r.id, r._op ?? 'UPDATE', r);
    },
    async delete(id: string): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,`DELETE FROM expenses WHERE id = ?`, [id]);
      await localDb.enqueue('expenses', id, 'DELETE');
    },
    async upsertFromRemote(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO expenses (id, society_id, date, category, event, description, amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.society_id, r.date, r.category, n(r.event), n(r.description), r.amount, n(r.created_at), n(r.updated_at)]
      );
    },
  },

  // ── Events ──

  events: {
    async getAll(societyId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM events WHERE society_id = ? ORDER BY name`, [societyId]);
    },
    async get(id: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM events WHERE id = ?`, [id]);
    },
    async upsert(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO events (id, society_id, name, created_at) VALUES (?, ?, ?, ?)`,
        [r.id, r.society_id, r.name, n(r.created_at)]
      );
      await localDb.enqueue('events', r.id, r._op ?? 'UPDATE', r);
    },
    async delete(id: string): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,`DELETE FROM events WHERE id = ?`, [id]);
      await localDb.enqueue('events', id, 'DELETE');
    },
    async upsertFromRemote(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO events (id, society_id, name, created_at) VALUES (?, ?, ?, ?)`,
        [r.id, r.society_id, r.name, n(r.created_at)]
      );
    },
  },

  // ── Documents ──

  documents: {
    async getAll(societyId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM documents WHERE society_id = ? ORDER BY uploaded_at DESC`, [societyId]);
    },
    async get(id: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM documents WHERE id = ?`, [id]);
    },
    async upsert(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO documents (id, society_id, name, storage_path, mime_type, size_bytes, expense_id, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.society_id, r.name, r.storage_path, n(r.mime_type), n(r.size_bytes), n(r.expense_id), n(r.uploaded_at)]
      );
      await localDb.enqueue('documents', r.id, r._op ?? 'UPDATE', r);
    },
    async delete(id: string): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,`DELETE FROM documents WHERE id = ?`, [id]);
      await localDb.enqueue('documents', id, 'DELETE');
    },
    async upsertFromRemote(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO documents (id, society_id, name, storage_path, mime_type, size_bytes, expense_id, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.society_id, r.name, r.storage_path, n(r.mime_type), n(r.size_bytes), n(r.expense_id), n(r.uploaded_at)]
      );
    },
  },

  // ── Key Members ──

  keyMembers: {
    async getAll(societyId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM key_members WHERE society_id = ? ORDER BY position`, [societyId]);
    },
    async get(id: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM key_members WHERE id = ?`, [id]);
    },
    async upsert(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO key_members (id, society_id, member_id, position, start_date, end_date, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.society_id, n(r.member_id), r.position, n(r.start_date), n(r.end_date), n(r.is_active) ?? 1, n(r.created_at)]
      );
      await localDb.enqueue('key_members', r.id, r._op ?? 'UPDATE', r);
    },
    async delete(id: string): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,`DELETE FROM key_members WHERE id = ?`, [id]);
      await localDb.enqueue('key_members', id, 'DELETE');
    },
    async upsertFromRemote(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO key_members (id, society_id, member_id, position, start_date, end_date, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.society_id, n(r.member_id), r.position, n(r.start_date), n(r.end_date), n(r.is_active) ?? 1, n(r.created_at)]
      );
    },
  },

  // ── Settings ──

  settings: {
    async getAll(societyId: string): Promise<any[]> {
      const db = await getDatabase();
      return safeGetAll(db,`SELECT * FROM settings WHERE society_id = ? ORDER BY key`, [societyId]);
    },
    async get(id: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM settings WHERE id = ?`, [id]);
    },
    async getByKey(societyId: string, key: string): Promise<any | null> {
      const db = await getDatabase();
      return safeGetFirst(db,`SELECT * FROM settings WHERE society_id = ? AND key = ?`, [societyId, key]);
    },
    async upsert(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO settings (id, society_id, key, value, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
        [r.id, r.society_id, r.key, n(r.value), n(r.description), n(r.created_at)]
      );
      await localDb.enqueue('settings', r.id, r._op ?? 'UPDATE', r);
    },
    async delete(id: string): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,`DELETE FROM settings WHERE id = ?`, [id]);
      await localDb.enqueue('settings', id, 'DELETE');
    },
    async upsertFromRemote(r: any): Promise<void> {
      const db = await getDatabase();
      await safeRun(db,
        `INSERT OR REPLACE INTO settings (id, society_id, key, value, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.society_id, r.key, n(r.value), n(r.description), n(r.created_at), n(r.updated_at)]
      );
    },
  },
};
