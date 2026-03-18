-- ============================================
-- FULL RESET: Safe to run multiple times
-- Drops and recreates everything cleanly
-- Run this entire script in Supabase SQL Editor
-- ============================================

-- ============================================
-- 1. DROP ALL POLICIES (ignore errors if they don't exist)
-- ============================================
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  ) LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- ============================================
-- 2. DROP ALL TRIGGERS on public tables
-- ============================================
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (
    SELECT trigger_name, event_object_table
    FROM information_schema.triggers
    WHERE trigger_schema = 'public'
  ) LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', r.trigger_name, r.event_object_table);
  END LOOP;
END $$;

-- Drop the auth trigger separately
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- ============================================
-- 3. DROP ALL TABLES (in correct order for FK dependencies)
-- ============================================
DROP TABLE IF EXISTS sync_log CASCADE;
DROP TABLE IF EXISTS sync_queue CASCADE;
DROP TABLE IF EXISTS member_share_amount CASCADE;
DROP TABLE IF EXISTS settings CASCADE;
DROP TABLE IF EXISTS key_members CASCADE;
DROP TABLE IF EXISTS documents CASCADE;
DROP TABLE IF EXISTS events CASCADE;
DROP TABLE IF EXISTS expenses CASCADE;
DROP TABLE IF EXISTS monthly_data CASCADE;
DROP TABLE IF EXISTS loan_details CASCADE;
DROP TABLE IF EXISTS members CASCADE;
DROP TABLE IF EXISTS committee_roles CASCADE;
DROP TABLE IF EXISTS society_members CASCADE;
DROP TABLE IF EXISTS societies CASCADE;
DROP TABLE IF EXISTS user_profiles CASCADE;

-- ============================================
-- 4. DROP FUNCTIONS
-- ============================================
DROP FUNCTION IF EXISTS handle_new_user() CASCADE;
DROP FUNCTION IF EXISTS update_updated_at() CASCADE;
DROP FUNCTION IF EXISTS user_belongs_to_society(UUID) CASCADE;
DROP FUNCTION IF EXISTS user_is_admin(UUID) CASCADE;

-- ============================================
-- 5. CREATE ALL TABLES
-- ============================================

CREATE TABLE user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE societies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  registration_number TEXT,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL,
  contact TEXT NOT NULL,
  email TEXT,
  established_date DATE,
  logo_url TEXT,
  financial_year_start_month INTEGER DEFAULT 4,
  financial_year_end_month INTEGER DEFAULT 3,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE society_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(society_id, user_id)
);

CREATE TABLE committee_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  role_name TEXT NOT NULL,
  role_level INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(society_id, role_name),
  UNIQUE(society_id, role_level)
);

CREATE TABLE members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  first_name TEXT,
  last_name TEXT,
  phone TEXT NOT NULL,
  email TEXT,
  share_amount INTEGER DEFAULT 1000,
  is_committee_member BOOLEAN DEFAULT FALSE,
  member_type TEXT DEFAULT 'Member',
  photo_url TEXT,
  committee_role_id UUID REFERENCES committee_roles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(society_id, phone)
);

CREATE TABLE loan_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  loan_type TEXT NOT NULL CHECK (loan_type IN ('normal', 'special')),
  loan_amount NUMERIC NOT NULL,
  loan_date DATE NOT NULL,
  loan_start_month TEXT NOT NULL,
  actual_total_tenure INTEGER NOT NULL,
  modified_total_tenure INTEGER NOT NULL,
  interest_rate NUMERIC NOT NULL DEFAULT 1.0,
  custom_principal_amount NUMERIC,
  guarantee_member_id UUID REFERENCES members(id) ON DELETE SET NULL,
  guarantee_name TEXT,
  flag TEXT NOT NULL DEFAULT 'Y' CHECK (flag IN ('Y', 'N')),
  effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  effective_to TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE monthly_data (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL,
  loan_id UUID REFERENCES loan_details(id) ON DELETE SET NULL,
  loan_status TEXT DEFAULT 'inactive' CHECK (loan_status IN ('inactive', 'active')),
  flag TEXT DEFAULT 'Y' CHECK (flag IN ('Y', 'N')),
  share_amount NUMERIC DEFAULT 0,
  normal_loan_payment NUMERIC DEFAULT 0,
  normal_loan_interest NUMERIC DEFAULT 0,
  special_loan_payment NUMERIC DEFAULT 0,
  special_loan_interest NUMERIC DEFAULT 0,
  total_tenure INTEGER DEFAULT 0,
  paid_months INTEGER DEFAULT 0,
  outstanding_normal_balance NUMERIC DEFAULT 0,
  outstanding_special_balance NUMERIC DEFAULT 0,
  fine_amount NUMERIC DEFAULT 0,
  extra_payments NUMERIC DEFAULT 0,
  other_payments NUMERIC DEFAULT 0,
  other_payments_data JSONB,
  total_amount NUMERIC DEFAULT 0,
  payment_type TEXT DEFAULT 'No Extra Payment',
  remarks TEXT,
  payment_date DATE,
  due_date DATE,
  advance_months INTEGER,
  advance_start_month INTEGER,
  advance_start_year INTEGER,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  effective_to TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  category TEXT NOT NULL,
  event TEXT,
  description TEXT,
  amount NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(society_id, name)
);

CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT,
  size_bytes INTEGER,
  expense_id UUID REFERENCES expenses(id) ON DELETE SET NULL,
  uploaded_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE key_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  member_id UUID REFERENCES members(id) ON DELETE SET NULL,
  position TEXT NOT NULL,
  start_date DATE,
  end_date DATE,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(society_id, key)
);

CREATE TABLE member_share_amount (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  share_amount INTEGER NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- 6. INDEXES
-- ============================================
CREATE INDEX idx_members_society ON members(society_id);
CREATE INDEX idx_loan_details_society_member ON loan_details(society_id, member_id);
CREATE INDEX idx_loan_details_active ON loan_details(member_id, loan_type, loan_start_month) WHERE effective_to IS NULL;
CREATE INDEX idx_monthly_data_society_period ON monthly_data(society_id, member_id, year, month);
CREATE INDEX idx_monthly_data_active ON monthly_data(member_id, year, month) WHERE effective_to IS NULL;
CREATE INDEX idx_expenses_society ON expenses(society_id);
CREATE INDEX idx_documents_expense ON documents(expense_id);
CREATE INDEX idx_society_members_user ON society_members(user_id);
CREATE INDEX idx_society_members_society ON society_members(society_id);

-- ============================================
-- 7. HELPER FUNCTIONS
-- ============================================
CREATE OR REPLACE FUNCTION user_belongs_to_society(p_society_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM public.society_members WHERE society_id = p_society_id AND user_id = auth.uid());
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION user_is_admin(p_society_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM public.society_members WHERE society_id = p_society_id AND user_id = auth.uid() AND role = 'admin');
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

-- ============================================
-- 8. ENABLE RLS ON ALL TABLES
-- ============================================
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE societies ENABLE ROW LEVEL SECURITY;
ALTER TABLE society_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE committee_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE monthly_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE key_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_share_amount ENABLE ROW LEVEL SECURITY;

-- ============================================
-- 9. ALL RLS POLICIES
-- ============================================

-- User profiles
CREATE POLICY "Users read own profile" ON user_profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users update own profile" ON user_profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON user_profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- Societies
CREATE POLICY "View own societies" ON societies FOR SELECT USING (user_belongs_to_society(id));
CREATE POLICY "Create society" ON societies FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Admin update society" ON societies FOR UPDATE USING (user_is_admin(id));

-- Society members
CREATE POLICY "View memberships" ON society_members FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Insert membership" ON society_members FOR INSERT WITH CHECK (
  auth.uid() = user_id AND society_id IN (SELECT id FROM societies WHERE created_by = auth.uid())
);
CREATE POLICY "Admin update memberships" ON society_members FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete memberships" ON society_members FOR DELETE USING (user_is_admin(society_id));

-- Committee roles
CREATE POLICY "View roles" ON committee_roles FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert roles" ON committee_roles FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update roles" ON committee_roles FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete roles" ON committee_roles FOR DELETE USING (user_is_admin(society_id));

-- Members
CREATE POLICY "View members" ON members FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert members" ON members FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update members" ON members FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete members" ON members FOR DELETE USING (user_is_admin(society_id));

-- Loan details
CREATE POLICY "View loans" ON loan_details FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert loans" ON loan_details FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update loans" ON loan_details FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete loans" ON loan_details FOR DELETE USING (user_is_admin(society_id));

-- Monthly data
CREATE POLICY "View monthly data" ON monthly_data FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert monthly data" ON monthly_data FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update monthly data" ON monthly_data FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete monthly data" ON monthly_data FOR DELETE USING (user_is_admin(society_id));

-- Expenses
CREATE POLICY "View expenses" ON expenses FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert expenses" ON expenses FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update expenses" ON expenses FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete expenses" ON expenses FOR DELETE USING (user_is_admin(society_id));

-- Events
CREATE POLICY "View events" ON events FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert events" ON events FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update events" ON events FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete events" ON events FOR DELETE USING (user_is_admin(society_id));

-- Documents
CREATE POLICY "View documents" ON documents FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert documents" ON documents FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update documents" ON documents FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete documents" ON documents FOR DELETE USING (user_is_admin(society_id));

-- Key members
CREATE POLICY "View key members" ON key_members FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert key members" ON key_members FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update key members" ON key_members FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete key members" ON key_members FOR DELETE USING (user_is_admin(society_id));

-- Settings
CREATE POLICY "View settings" ON settings FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert settings" ON settings FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update settings" ON settings FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete settings" ON settings FOR DELETE USING (user_is_admin(society_id));

-- Member share amount
CREATE POLICY "View share amounts" ON member_share_amount FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert share amounts" ON member_share_amount FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update share amounts" ON member_share_amount FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete share amounts" ON member_share_amount FOR DELETE USING (user_is_admin(society_id));

-- ============================================
-- 10. TRIGGERS
-- ============================================

-- Auto-create user profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Auto-update updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER societies_updated_at BEFORE UPDATE ON societies FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER user_profiles_updated_at BEFORE UPDATE ON user_profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER members_updated_at BEFORE UPDATE ON members FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER loan_details_updated_at BEFORE UPDATE ON loan_details FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER monthly_data_updated_at BEFORE UPDATE ON monthly_data FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER expenses_updated_at BEFORE UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER settings_updated_at BEFORE UPDATE ON settings FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER member_share_amount_updated_at BEFORE UPDATE ON member_share_amount FOR EACH ROW EXECUTE FUNCTION update_updated_at();
