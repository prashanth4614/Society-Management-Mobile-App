-- ============================================
-- STEP 1: Run this FIRST in Supabase SQL Editor
-- Creates all tables
-- ============================================

CREATE TABLE IF NOT EXISTS societies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL, registration_number TEXT,
  address TEXT NOT NULL, city TEXT NOT NULL, state TEXT NOT NULL,
  pincode TEXT NOT NULL, contact TEXT NOT NULL, email TEXT,
  established_date DATE, logo_url TEXT,
  financial_year_start_month INTEGER DEFAULT 4,
  financial_year_end_month INTEGER DEFAULT 3,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS society_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(society_id, user_id)
);

CREATE TABLE IF NOT EXISTS committee_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  role_name TEXT NOT NULL, role_level INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(society_id, role_name), UNIQUE(society_id, role_level)
);

CREATE TABLE IF NOT EXISTS members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  name TEXT NOT NULL, first_name TEXT, last_name TEXT,
  phone TEXT NOT NULL, email TEXT, share_amount INTEGER DEFAULT 1000,
  is_committee_member BOOLEAN DEFAULT FALSE, member_type TEXT DEFAULT 'Member',
  photo_url TEXT, committee_role_id UUID REFERENCES committee_roles(id),
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(society_id, phone)
);

CREATE TABLE IF NOT EXISTS loan_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  loan_type TEXT NOT NULL CHECK (loan_type IN ('normal', 'special')),
  loan_amount NUMERIC NOT NULL, loan_date DATE NOT NULL,
  loan_start_month TEXT NOT NULL,
  actual_total_tenure INTEGER NOT NULL, modified_total_tenure INTEGER NOT NULL,
  interest_rate NUMERIC NOT NULL DEFAULT 1.0, custom_principal_amount NUMERIC,
  guarantee_member_id UUID REFERENCES members(id) ON DELETE SET NULL,
  guarantee_name TEXT,
  flag TEXT NOT NULL DEFAULT 'Y' CHECK (flag IN ('Y', 'N')),
  effective_from TIMESTAMPTZ NOT NULL DEFAULT now(), effective_to TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS monthly_data (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  year INTEGER NOT NULL, month INTEGER NOT NULL,
  loan_id UUID REFERENCES loan_details(id) ON DELETE SET NULL,
  loan_status TEXT DEFAULT 'inactive' CHECK (loan_status IN ('inactive', 'active')),
  flag TEXT DEFAULT 'Y' CHECK (flag IN ('Y', 'N')),
  share_amount NUMERIC DEFAULT 0, normal_loan_payment NUMERIC DEFAULT 0,
  normal_loan_interest NUMERIC DEFAULT 0, special_loan_payment NUMERIC DEFAULT 0,
  special_loan_interest NUMERIC DEFAULT 0, total_tenure INTEGER DEFAULT 0,
  paid_months INTEGER DEFAULT 0, outstanding_normal_balance NUMERIC DEFAULT 0,
  outstanding_special_balance NUMERIC DEFAULT 0, fine_amount NUMERIC DEFAULT 0,
  extra_payments NUMERIC DEFAULT 0, other_payments NUMERIC DEFAULT 0,
  other_payments_data JSONB, total_amount NUMERIC DEFAULT 0,
  payment_type TEXT DEFAULT 'No Extra Payment', remarks TEXT,
  payment_date DATE, due_date DATE,
  advance_months INTEGER, advance_start_month INTEGER, advance_start_year INTEGER,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT now(), effective_to TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  date DATE NOT NULL, category TEXT NOT NULL, event TEXT,
  description TEXT, amount NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  name TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(society_id, name)
);

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  name TEXT NOT NULL, storage_path TEXT NOT NULL, mime_type TEXT,
  size_bytes INTEGER, expense_id UUID REFERENCES expenses(id) ON DELETE SET NULL,
  uploaded_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS key_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  member_id UUID REFERENCES members(id) ON DELETE SET NULL,
  position TEXT NOT NULL, start_date DATE, end_date DATE,
  is_active BOOLEAN DEFAULT TRUE, created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  key TEXT NOT NULL, value TEXT, description TEXT,
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(society_id, key)
);

CREATE TABLE IF NOT EXISTS member_share_amount (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  share_amount INTEGER NOT NULL, start_date DATE NOT NULL, end_date DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now()
);
