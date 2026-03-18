import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (db) return db;
  // Prevent concurrent initialization
  if (dbPromise) return dbPromise;
  dbPromise = (async () => {
    const d = await SQLite.openDatabaseAsync('society_billing.db');
    await d.execAsync('PRAGMA journal_mode = WAL;');
    await d.execAsync('PRAGMA foreign_keys = ON;');
    db = d;
    return d;
  })();
  return dbPromise;
}

const TABLES = [
  `CREATE TABLE IF NOT EXISTS societies (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, registration_number TEXT,
    address TEXT NOT NULL, city TEXT NOT NULL, state TEXT NOT NULL,
    pincode TEXT NOT NULL, contact TEXT NOT NULL, email TEXT,
    established_date TEXT, logo_url TEXT,
    financial_year_start_month INTEGER DEFAULT 4,
    financial_year_end_month INTEGER DEFAULT 3,
    created_by TEXT, created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS user_profiles (
    id TEXT PRIMARY KEY, full_name TEXT, phone TEXT, avatar_url TEXT,
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS society_members (
    id TEXT PRIMARY KEY,
    society_id TEXT NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    joined_at TEXT DEFAULT (datetime('now')),
    UNIQUE(society_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS committee_roles (
    id TEXT PRIMARY KEY,
    society_id TEXT NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    role_name TEXT NOT NULL, role_level INTEGER NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(society_id, role_name), UNIQUE(society_id, role_level)
  )`,
  `CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    society_id TEXT NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    name TEXT NOT NULL, first_name TEXT, last_name TEXT,
    phone TEXT NOT NULL, email TEXT, share_amount INTEGER DEFAULT 1000,
    is_committee_member INTEGER DEFAULT 0, member_type TEXT DEFAULT 'Member',
    photo_url TEXT, committee_role_id TEXT REFERENCES committee_roles(id),
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(society_id, phone)
  )`,
  `CREATE TABLE IF NOT EXISTS loan_details (
    id TEXT PRIMARY KEY,
    society_id TEXT NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    loan_type TEXT NOT NULL CHECK (loan_type IN ('normal', 'special')),
    loan_amount REAL NOT NULL, loan_date TEXT NOT NULL,
    loan_start_month TEXT NOT NULL,
    actual_total_tenure INTEGER NOT NULL, modified_total_tenure INTEGER NOT NULL,
    interest_rate REAL NOT NULL DEFAULT 1.0, custom_principal_amount REAL,
    guarantee_member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
    guarantee_name TEXT,
    flag TEXT NOT NULL DEFAULT 'Y' CHECK (flag IN ('Y', 'N')),
    effective_from TEXT NOT NULL DEFAULT (datetime('now')), effective_to TEXT,
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS monthly_data (
    id TEXT PRIMARY KEY,
    society_id TEXT NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    year INTEGER NOT NULL, month INTEGER NOT NULL,
    loan_id TEXT REFERENCES loan_details(id) ON DELETE SET NULL,
    loan_status TEXT DEFAULT 'inactive', flag TEXT DEFAULT 'Y',
    share_amount REAL DEFAULT 0, normal_loan_payment REAL DEFAULT 0,
    normal_loan_interest REAL DEFAULT 0, special_loan_payment REAL DEFAULT 0,
    special_loan_interest REAL DEFAULT 0, total_tenure INTEGER DEFAULT 0,
    paid_months INTEGER DEFAULT 0, outstanding_normal_balance REAL DEFAULT 0,
    outstanding_special_balance REAL DEFAULT 0, fine_amount REAL DEFAULT 0,
    extra_payments REAL DEFAULT 0, other_payments REAL DEFAULT 0,
    other_payments_data TEXT, total_amount REAL DEFAULT 0,
    payment_type TEXT DEFAULT 'No Extra Payment', remarks TEXT,
    payment_date TEXT, due_date TEXT,
    advance_months INTEGER, advance_start_month INTEGER, advance_start_year INTEGER,
    effective_from TEXT NOT NULL DEFAULT (datetime('now')), effective_to TEXT,
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    society_id TEXT NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    date TEXT NOT NULL, category TEXT NOT NULL, event TEXT,
    description TEXT, amount REAL NOT NULL,
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    society_id TEXT NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    name TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(society_id, name)
  )`,
  `CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    society_id TEXT NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    name TEXT NOT NULL, storage_path TEXT NOT NULL, mime_type TEXT,
    size_bytes INTEGER, expense_id TEXT REFERENCES expenses(id) ON DELETE SET NULL,
    uploaded_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS key_members (
    id TEXT PRIMARY KEY,
    society_id TEXT NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
    position TEXT NOT NULL, start_date TEXT, end_date TEXT,
    is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    id TEXT PRIMARY KEY,
    society_id TEXT NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    key TEXT NOT NULL, value TEXT, description TEXT,
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(society_id, key)
  )`,
  `CREATE TABLE IF NOT EXISTS sync_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL, record_id TEXT NOT NULL,
    operation TEXT NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
    payload TEXT, created_at TEXT DEFAULT (datetime('now')), synced_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS sync_log (
    table_name TEXT PRIMARY KEY, last_synced_at TEXT
  )`,
];

const INDEXES = [
  `CREATE INDEX IF NOT EXISTS idx_members_society ON members(society_id)`,
  `CREATE INDEX IF NOT EXISTS idx_loan_details_society ON loan_details(society_id, member_id)`,
  `CREATE INDEX IF NOT EXISTS idx_monthly_data_society ON monthly_data(society_id, member_id, year, month)`,
  `CREATE INDEX IF NOT EXISTS idx_expenses_society ON expenses(society_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sync_queue_pending ON sync_queue(synced_at)`,
];

export async function initLocalDatabase(): Promise<void> {
  const database = await getDatabase();
  // Execute each CREATE TABLE individually to avoid multi-statement issues on Android
  for (const sql of TABLES) {
    await database.execAsync(sql);
  }
  for (const sql of INDEXES) {
    await database.execAsync(sql);
  }
}
