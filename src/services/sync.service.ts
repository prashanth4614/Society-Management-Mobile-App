import { supabase } from '../lib/supabase';
import { localDb } from '../lib/local-db';

// Tables in FK-safe pull order
const TABLES_WITH_UPDATED_AT = [
  'societies',
  'members',
  'loan_details',
  'monthly_data',
  'expenses',
  'settings',
] as const;

const TABLES_WITHOUT_UPDATED_AT = [
  'society_members',
  'committee_roles',
  'events',
  'documents',
  'key_members',
] as const;

const PULL_ORDER = [
  'societies',
  'society_members',
  'committee_roles',
  'members',
  'loan_details',
  'monthly_data',
  'expenses',
  'events',
  'documents',
  'key_members',
  'settings',
] as const;

type TableName = (typeof PULL_ORDER)[number];

const TABLE_LOCAL_MAP: Record<TableName, string> = {
  societies: 'societies',
  society_members: 'societyMembers',
  committee_roles: 'committeeRoles',
  members: 'members',
  loan_details: 'loanDetails',
  monthly_data: 'monthlyData',
  expenses: 'expenses',
  events: 'events',
  documents: 'documents',
  key_members: 'keyMembers',
  settings: 'settings',
};

function hasUpdatedAt(table: string): boolean {
  return (TABLES_WITH_UPDATED_AT as readonly string[]).includes(table);
}

function applySocietyFilter(query: any, table: TableName, societyId: string) {
  // societies table: filter by id, not society_id
  if (table === 'societies') return query.eq('id', societyId);
  return query.eq('society_id', societyId);
}

function applyActiveFilters(query: any, table: TableName) {
  if (table === 'monthly_data' || table === 'loan_details') {
    return query.eq('flag', 'Y').is('effective_to', null);
  }
  return query;
}

export const syncService = {
  /**
   * Pull all data from Supabase for a society into local SQLite.
   */
  async pullAll(societyId: string): Promise<{ error: string | null }> {
    const errors: string[] = [];
    for (const table of PULL_ORDER) {
      try {
        let query = applySocietyFilter(supabase.from(table).select('*'), table, societyId);
        query = applyActiveFilters(query, table);

        const { data, error } = await query;
        if (error) {
          console.warn(`[sync] pullAll ${table} skipped:`, error.message);
          errors.push(`${table}: ${error.message}`);
          continue;
        }

        const local = (localDb as any)[TABLE_LOCAL_MAP[table]];
        for (const record of data ?? []) {
          try { await local.upsertFromRemote(record); } catch (re: any) {
            console.warn(`[sync] pullAll upsert ${table}/${record.id} failed:`, re.message);
          }
        }

        await localDb.setLastSyncedAt(table, new Date().toISOString());
      } catch (e: any) {
        console.warn(`[sync] pullAll ${table} error:`, e.message);
        errors.push(`${table}: ${e.message}`);
      }
    }
    return { error: errors.length > 0 ? errors.join('; ') : null };
  },

  /**
   * Incremental pull: only records updated since last sync.
   * Tables without updated_at always do a full pull.
   */
  async pullIncremental(societyId: string): Promise<{ error: string | null }> {
    const errors: string[] = [];
    for (const table of PULL_ORDER) {
      try {
        const lastSynced = await localDb.getLastSyncedAt(table);

        let query = applySocietyFilter(supabase.from(table).select('*'), table, societyId);
        query = applyActiveFilters(query, table);

        if (lastSynced && hasUpdatedAt(table)) {
          query = query.gt('updated_at', lastSynced);
        }

        const { data, error } = await query;
        if (error) {
          console.warn(`[sync] pullIncremental ${table} skipped:`, error.message);
          errors.push(`${table}: ${error.message}`);
          continue;
        }

        const local = (localDb as any)[TABLE_LOCAL_MAP[table]];
        for (const record of data ?? []) {
          try { await local.upsertFromRemote(record); } catch (re: any) {
            console.warn(`[sync] pullIncremental upsert ${table}/${record.id} failed:`, re.message);
          }
        }

        await localDb.setLastSyncedAt(table, new Date().toISOString());
      } catch (e: any) {
        console.warn(`[sync] pullIncremental ${table} error:`, e.message);
        errors.push(`${table}: ${e.message}`);
      }
    }
    return { error: errors.length > 0 ? errors.join('; ') : null };
  },

  /**
   * Push local pending changes to Supabase.
   * INSERT/UPDATE -> upsert, DELETE -> delete. Last-write-wins.
   */
  async pushChanges(): Promise<{ pushed: number; failed: number }> {
    let pushed = 0;
    let failed = 0;

    const queue = await localDb.getPendingQueue();

    for (const entry of queue) {
      try {
        const { table_name, operation, record_id } = entry;
        const payload = entry.payload ? JSON.parse(entry.payload) : null;

        if (operation === 'DELETE') {
          const { error } = await supabase
            .from(table_name)
            .delete()
            .eq('id', record_id);
          if (error) throw error;
        } else {
          // INSERT or UPDATE -> upsert
          const { error } = await supabase.from(table_name).upsert(payload);
          if (error) throw error;
        }

        await localDb.markSynced(entry.id);
        pushed++;
      } catch (e: any) {
        console.error(`[sync] push failed for ${entry.table_name}/${entry.record_id}:`, e.message);
        failed++;
      }
    }

    return { pushed, failed };
  },

  /**
   * Full sync cycle: push first, then incremental pull, then prune old queue.
   */
  async sync(
    societyId: string
  ): Promise<{ error: string | null; pushed: number; pulled: number }> {
    // 1. Push local changes first so they aren't overwritten
    const { pushed, failed } = await this.pushChanges();

    // 2. Incremental pull from remote
    const { error } = await this.pullIncremental(societyId);

    // 3. Prune queue entries older than 7 days
    await localDb.pruneQueue(7);

    return {
      error,
      pushed,
      pulled: 0, // pullIncremental doesn't return count; could be enhanced
    };
  },
};
