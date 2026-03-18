export interface Society {
  id: string;
  name: string;
  registration_number: string | null;
  address: string;
  city: string;
  state: string;
  pincode: string;
  contact: string;
  email: string | null;
  established_date: string | null;
  logo_url: string | null;
  financial_year_start_month: number;
  financial_year_end_month: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface UserProfile {
  id: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface SocietyMembership {
  id: string;
  society_id: string;
  user_id: string;
  role: 'admin' | 'member';
  joined_at: string;
  society?: Society;
}

export interface Member {
  id: string;
  society_id: string;
  name: string;
  first_name: string | null;
  last_name: string | null;
  phone: string;
  email: string | null;
  share_amount: number;
  is_committee_member: boolean;
  member_type: string;
  photo_url: string | null;
  committee_role_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CommitteeRole {
  id: string;
  society_id: string;
  role_name: string;
  role_level: number;
  created_at: string;
}

export interface LoanDetails {
  id: string;
  society_id: string;
  member_id: string;
  loan_type: 'normal' | 'special';
  loan_amount: number;
  loan_date: string;
  loan_start_month: string;
  actual_total_tenure: number;
  modified_total_tenure: number;
  interest_rate: number;
  custom_principal_amount: number | null;
  guarantee_member_id: string | null;
  guarantee_name: string | null;
  flag: 'Y' | 'N';
  effective_from: string;
  effective_to: string | null;
  created_at: string;
  updated_at: string;
}

export interface MonthlyData {
  id: string;
  society_id: string;
  member_id: string;
  year: number;
  month: number;
  loan_id: string | null;
  loan_status: 'inactive' | 'active';
  flag: 'Y' | 'N';
  share_amount: number;
  normal_loan_payment: number;
  normal_loan_interest: number;
  special_loan_payment: number;
  special_loan_interest: number;
  total_tenure: number;
  paid_months: number;
  outstanding_normal_balance: number;
  outstanding_special_balance: number;
  fine_amount: number;
  extra_payments: number;
  other_payments: number;
  other_payments_data: { name: string; amount: number }[] | null;
  total_amount: number;
  payment_type: string;
  remarks: string | null;
  payment_date: string | null;
  due_date: string | null;
  advance_months: number | null;
  advance_start_month: number | null;
  advance_start_year: number | null;
  effective_from: string;
  effective_to: string | null;
  created_at: string;
  updated_at: string;
}

export interface Expense {
  id: string;
  society_id: string;
  date: string;
  category: string;
  event: string | null;
  description: string | null;
  amount: number;
  created_at: string;
  updated_at: string;
}

export interface SocietyEvent {
  id: string;
  society_id: string;
  name: string;
  created_at: string;
}

export interface Document {
  id: string;
  society_id: string;
  name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  expense_id: string | null;
  uploaded_at: string;
}

export interface KeyMember {
  id: string;
  society_id: string;
  member_id: string | null;
  position: string;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Setting {
  id: string;
  society_id: string;
  key: string;
  value: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}
