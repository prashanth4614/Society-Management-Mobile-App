#!/usr/bin/env node
/**
 * Migrate Desktop SQLite DB → Supabase (Mobile App)
 *
 * Usage:
 *   export SUPABASE_SERVICE_KEY="your-service-role-key"
 *   node scripts/migrate-desktop-db.js <path-to-sqlite.db> <your-login-email>
 *
 * Prerequisites:
 *   npm install better-sqlite3   (already done)
 *
 * What it does:
 *   1. Reads society_info from desktop DB → creates a NEW society in Supabase
 *   2. Links your user account as admin of that society
 *   3. Migrates all data (members, loans, monthly_data, expenses, etc.)
 *   4. After completion, open the app → society appears in your list → switch to it
 */

const Database = require('better-sqlite3');
const { createClient } = require('@supabase/supabase-js');

// ── Config ──────────────────────────────────────────────────────────
const SUPABASE_URL = process.env.SUPABASE_URL;
if (!SUPABASE_URL) {
  console.error('ERROR: Set SUPABASE_URL env var (e.g. https://your-project.supabase.co)');
  process.exit(1);
}
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_SERVICE_KEY) {
  console.error('ERROR: Set SUPABASE_SERVICE_KEY env var');
  console.error('  Get it from: Supabase Dashboard → Settings → API → service_role (secret)');
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length < 2) {
  console.error('Usage: node scripts/migrate-desktop-db.js <path-to-sqlite.db> <your-login-email>');
  console.error('  your-login-email: the email you use to sign into the mobile app');
  process.exit(1);
}

const DB_PATH = args[0];
const USER_EMAIL = args[1];

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Predefined events (same as app setup wizard)
const PREDEFINED_EVENTS = [
  'Sankranti', 'Ugadi', 'Sri Rama Navami', 'Varalakshmi Vratham',
  'Vinayaka Chavithi', 'Dasara', 'Deepavali', 'Karthika Masam',
  'Dhanurmasam', 'Maha Sivaratri', 'Other Festival',
];

// ── ID Mappings (desktop integer → supabase UUID) ───────────────────
const memberIdMap = new Map();
const roleIdMap = new Map();
const loanIdMap = new Map();
const eventIdMap = new Map();
const expenseIdMap = new Map();

let SOCIETY_ID = null;

// ── Helpers ─────────────────────────────────────────────────────────
function readTable(db, table) {
  try { return db.prepare(`SELECT * FROM ${table}`).all(); }
  catch { console.log(`  ⚠ Table "${table}" not found, skipping`); return []; }
}

async function insertBatch(table, rows) {
  if (rows.length === 0) return;
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    const { error } = await supabase.from(table).insert(chunk);
    if (error) {
      console.error(`  ✗ Batch error in ${table}:`, error.message);
      for (const row of chunk) {
        const { error: e2 } = await supabase.from(table).insert(row);
        if (e2) console.error(`    Row:`, e2.message, JSON.stringify(row).slice(0, 200));
      }
    }
  }
}

// ── Migration ───────────────────────────────────────────────────────
async function run() {
  console.log(`\n🔄 Migrating desktop DB: ${DB_PATH}`);
  console.log(`   User email: ${USER_EMAIL}\n`);

  const db = new Database(DB_PATH, { readonly: true });

  // ── 0. Look up user by email ──────────────────────────────────────
  console.log('0/10 Finding user account...');
  const { data: { users }, error: userErr } = await supabase.auth.admin.listUsers();
  if (userErr) { console.error('  ✗ Cannot list users:', userErr.message); process.exit(1); }
  const user = users.find(u => u.email?.toLowerCase() === USER_EMAIL.toLowerCase());
  if (!user) {
    console.error(`  ✗ No user found with email "${USER_EMAIL}". Sign up in the app first.`);
    process.exit(1);
  }
  console.log(`  ✓ Found user: ${user.id}`);

  // ── 1. Create society from desktop society_info ────────────────────
  console.log('1/10 Creating society...');
  const socRows = readTable(db, 'society_info');
  if (socRows.length === 0) {
    console.error('  ✗ No society_info found in desktop DB');
    process.exit(1);
  }
  const s = socRows[0];
  const { data: newSociety, error: socErr } = await supabase.from('societies')
    .insert({
      name: s.name,
      registration_number: s.registration_number || null,
      address: s.address,
      city: s.city,
      state: s.state,
      pincode: s.pincode,
      contact: s.contact,
      email: s.email || null,
      established_date: s.established_date || null,
      financial_year_start_month: s.financial_year_start_month || 4,
      financial_year_end_month: s.financial_year_end_month || 3,
      created_by: user.id,
    })
    .select('id').single();

  if (socErr || !newSociety) {
    console.error('  ✗ Failed to create society:', socErr?.message);
    process.exit(1);
  }
  SOCIETY_ID = newSociety.id;
  console.log(`  ✓ Society created: ${s.name} (${SOCIETY_ID})`);

  // ── 2. Link user as admin + setup markers ─────────────────────────
  console.log('2/10 Linking user as admin...');
  const { error: memErr } = await supabase.from('society_members')
    .insert({ society_id: SOCIETY_ID, user_id: user.id, role: 'admin' });
  if (memErr) console.error('  ✗', memErr.message);
  else console.log('  ✓ User linked as admin');

  // Mark setup complete
  await supabase.from('settings').insert({ society_id: SOCIETY_ID, key: 'setup_complete', value: '1' });

  // ── 3. Committee roles ────────────────────────────────────────────
  console.log('3/10 Committee Roles...');
  const roles = readTable(db, 'committee_roles');
  for (const r of roles) {
    const { data, error } = await supabase.from('committee_roles')
      .insert({ society_id: SOCIETY_ID, role_name: r.role_name, role_level: r.role_level })
      .select('id').single();
    if (error) {
      const { data: existing } = await supabase.from('committee_roles')
        .select('id').eq('society_id', SOCIETY_ID).eq('role_name', r.role_name).single();
      if (existing) roleIdMap.set(r.id, existing.id);
      else console.error(`  ✗ Role "${r.role_name}":`, error.message);
    } else {
      roleIdMap.set(r.id, data.id);
    }
  }
  console.log(`  ✓ ${roleIdMap.size} roles`);

  // ── 4. Members ────────────────────────────────────────────────────
  console.log('4/10 Members...');
  const members = readTable(db, 'members');
  for (const m of members) {
    const { data, error } = await supabase.from('members')
      .insert({
        society_id: SOCIETY_ID,
        name: m.name || [m.first_name, m.last_name].filter(Boolean).join(' ') || 'Unknown',
        first_name: m.first_name || null,
        last_name: m.last_name || null,
        phone: m.phone,
        email: m.email || null,
        share_amount: m.share_amount || 1000,
        is_committee_member: m.is_committee_member ? true : false,
        member_type: m.member_type || 'Member',
        committee_role_id: m.committee_role_id ? (roleIdMap.get(m.committee_role_id) || null) : null,
      })
      .select('id').single();
    if (error) {
      console.error(`  ✗ Member "${m.name}" (phone: ${m.phone}):`, error.message);
    } else {
      memberIdMap.set(m.id, data.id);
    }
  }
  console.log(`  ✓ ${memberIdMap.size} members`);

  // ── 5. Loan details ───────────────────────────────────────────────
  console.log('5/10 Loan Details...');
  const loans = readTable(db, 'loan_details');
  for (const l of loans) {
    const newMemberId = memberIdMap.get(l.member_id);
    if (!newMemberId) { console.error(`  ✗ Loan skipped — member ${l.member_id} not mapped`); continue; }

    const { data, error } = await supabase.from('loan_details')
      .insert({
        society_id: SOCIETY_ID,
        member_id: newMemberId,
        loan_type: l.loan_type,
        loan_amount: l.loan_amount,
        loan_date: l.loan_date,
        loan_start_month: l.loan_start_month,
        actual_total_tenure: l.actual_total_tenure,
        modified_total_tenure: l.modified_total_tenure,
        interest_rate: l.interest_rate || 1.0,
        custom_principal_amount: l.custom_principal_amount || null,
        guarantee_member_id: l.guarantee_member_id ? (memberIdMap.get(l.guarantee_member_id) || null) : null,
        guarantee_name: l.guarantee_name || null,
        flag: l.flag || 'Y',
        effective_from: l.effective_from || new Date().toISOString(),
        effective_to: l.effective_to || null,
      })
      .select('id').single();
    if (error) {
      console.error(`  ✗ Loan for member ${l.member_id}:`, error.message);
    } else {
      loanIdMap.set(l.id, data.id);
    }
  }
  console.log(`  ✓ ${loanIdMap.size} loans`);

  // ── 6. Monthly data ───────────────────────────────────────────────
  console.log('6/10 Monthly Data...');
  const monthlyData = readTable(db, 'monthly_data');
  const mdInserts = [];
  for (const md of monthlyData) {
    const newMemberId = memberIdMap.get(md.member_id);
    if (!newMemberId) continue;

    let otherPaymentsData = null;
    if (md.other_payments_data) {
      try {
        otherPaymentsData = typeof md.other_payments_data === 'string'
          ? JSON.parse(md.other_payments_data) : md.other_payments_data;
      } catch {}
    }

    mdInserts.push({
      society_id: SOCIETY_ID,
      member_id: newMemberId,
      year: md.year, month: md.month,
      loan_id: md.loan_id ? (loanIdMap.get(md.loan_id) || null) : null,
      loan_status: md.loan_status || 'inactive',
      flag: md.flag || 'Y',
      share_amount: md.share_amount || 0,
      normal_loan_payment: md.normal_loan_payment || 0,
      normal_loan_interest: md.normal_loan_interest || 0,
      special_loan_payment: md.special_loan_payment || 0,
      special_loan_interest: md.special_loan_interest || 0,
      total_tenure: md.total_tenure || 0,
      paid_months: md.paid_months || 0,
      outstanding_normal_balance: md.outstanding_normal_balance || 0,
      outstanding_special_balance: md.outstanding_special_balance || 0,
      fine_amount: md.fine_amount || 0,
      extra_payments: md.extra_payments || 0,
      other_payments: md.other_payments || 0,
      other_payments_data: otherPaymentsData,
      total_amount: md.total_amount || 0,
      payment_type: md.payment_type || 'No Extra Payment',
      remarks: md.remarks || null,
      payment_date: md.payment_date || null,
      due_date: md.due_date || null,
      advance_months: md.advance_months || null,
      advance_start_month: md.advance_start_month || null,
      advance_start_year: md.advance_start_year || null,
      effective_from: md.effective_from || new Date().toISOString(),
      effective_to: md.effective_to || null,
    });
  }
  await insertBatch('monthly_data', mdInserts);
  console.log(`  ✓ ${mdInserts.length} monthly records`);

  // ── 7. Events ─────────────────────────────────────────────────────
  console.log('7/10 Events...');
  const events = readTable(db, 'events');
  // Insert desktop events + predefined ones
  const allEventNames = new Set([...events.map(e => e.name), ...PREDEFINED_EVENTS]);
  for (const name of allEventNames) {
    const { data, error } = await supabase.from('events')
      .insert({ society_id: SOCIETY_ID, name })
      .select('id').single();
    if (data) {
      const desktopEvent = events.find(e => e.name === name);
      if (desktopEvent) eventIdMap.set(desktopEvent.id, data.id);
    }
    // Ignore duplicate errors silently
  }
  console.log(`  ✓ ${allEventNames.size} events`);

  // ── 8. Expenses ───────────────────────────────────────────────────
  console.log('8/10 Expenses...');
  const expenses = readTable(db, 'expenses');
  for (const e of expenses) {
    const { data, error } = await supabase.from('expenses')
      .insert({
        society_id: SOCIETY_ID,
        date: e.date, category: e.category,
        event: e.event || null, description: e.description || null,
        amount: e.amount,
      })
      .select('id').single();
    if (error) {
      console.error(`  ✗ Expense "${e.description}":`, error.message);
    } else {
      expenseIdMap.set(e.id, data.id);
    }
  }
  console.log(`  ✓ ${expenseIdMap.size} expenses`);

  // ── 9. Key members ────────────────────────────────────────────────
  console.log('9/10 Key Members...');
  const keyMembers = readTable(db, 'key_members');
  const kmInserts = keyMembers.map(km => ({
    society_id: SOCIETY_ID,
    member_id: km.member_id ? (memberIdMap.get(km.member_id) || null) : null,
    position: km.position,
    start_date: km.start_date || null,
    end_date: km.end_date || null,
    is_active: km.is_active ? true : false,
  }));
  await insertBatch('key_members', kmInserts);
  console.log(`  ✓ ${kmInserts.length} key members`);

  // ── 10. Settings ──────────────────────────────────────────────────
  console.log('10/10 Settings...');
  const settingsRows = readTable(db, 'settings');
  for (const st of settingsRows) {
    if (st.key === 'setup_complete') continue; // already set
    const { error } = await supabase.from('settings')
      .upsert({ society_id: SOCIETY_ID, key: st.key, value: st.value, description: st.description },
               { onConflict: 'society_id,key' });
    if (error) console.error(`  ✗ Setting "${st.key}":`, error.message);
  }
  console.log(`  ✓ ${settingsRows.length} settings`);

  db.close();

  // ── Summary ───────────────────────────────────────────────────────
  console.log('\n' + '═'.repeat(50));
  console.log('✅ Migration complete!');
  console.log('═'.repeat(50));
  console.log(`  Society:       ${s.name}`);
  console.log(`  Society ID:    ${SOCIETY_ID}`);
  console.log(`  Members:       ${memberIdMap.size}`);
  console.log(`  Loans:         ${loanIdMap.size}`);
  console.log(`  Monthly Data:  ${mdInserts.length}`);
  console.log(`  Expenses:      ${expenseIdMap.size}`);
  console.log(`  Roles:         ${roleIdMap.size}`);
  console.log(`  Events:        ${allEventNames.size}`);
  console.log(`  Key Members:   ${kmInserts.length}`);
  console.log('');
  console.log('👉 Open the mobile app → pull to refresh');
  console.log(`   "${s.name}" will appear in your societies list`);
  console.log('   Switch to it to see all migrated data\n');
}

run().catch(err => { console.error('Fatal error:', err); process.exit(1); });
