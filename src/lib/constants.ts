export const COLORS = {
  primary: '#2c3e50',
  primaryDark: '#1a252f',
  secondary: '#3498db',
  accent: '#e74c3c',
  background: '#f5f6fa',
  card: '#ffffff',
  text: '#2c3e50',
  textLight: '#7f8c8d',
  success: '#2ecc71',
  warning: '#f39c12',
  danger: '#e74c3c',
  border: '#dcdde1',
  hover: '#f1f2f6',
} as const;

export const PREDEFINED_EVENTS = [
  'Sankranti', 'Ugadi', 'Sri Rama Navami', 'Varalakshmi Vratham',
  'Vinayaka Chavithi', 'Dasara', 'Deepavali', 'Karthika Masam',
  'Dhanurmasam', 'Maha Sivaratri', 'Other Festival',
] as const;

export const DEFAULT_COMMITTEE_ROLES = [
  { role_name: 'President', role_level: 1 },
  { role_name: 'Vice President', role_level: 2 },
  { role_name: 'Secretary', role_level: 3 },
  { role_name: 'Treasurer', role_level: 4 },
  { role_name: 'Member', role_level: 5 },
] as const;

export const EXPENSE_CATEGORIES = [
  'Decoration', 'Food', 'Pooja', 'Maintenance', 'Utilities',
  'Repairs', 'Cleaning', 'Security', 'Garden', 'Staff', 'Miscellaneous',
] as const;

export const PAYMENT_TYPES = ['No Extra Payment', 'Advance Share Payment', 'Extra Loan Payment'] as const;
export const LOAN_TYPES = ['normal', 'special'] as const;
export const USER_ROLES = ['admin', 'member'] as const;
