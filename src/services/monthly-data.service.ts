import { supabase } from '../lib/supabase';
import type { MonthlyData } from '../types';

export interface SaveMonthlyDataInput {
  share_amount: number;
  normal_loan_payment: number;
  normal_loan_interest: number;
  special_loan_payment: number;
  special_loan_interest: number;
  fine_amount: number;
  extra_payments: number;
  other_payments: number;
  other_payments_data?: { name: string; amount: number }[] | null;
  total_amount: number;
  payment_type: string;
  advance_months?: number;
  remarks?: string;
  // Loan fields — preserved on save so soft-delete+insert doesn't lose them
  loan_id?: string | null;
  loan_status?: string | null;
  total_tenure?: number;
  paid_months?: number;
  outstanding_normal_balance?: number;
  outstanding_special_balance?: number;
}

export const monthlyDataService = {
  async getMonthlyData(memberId: string, year: number, month: number): Promise<MonthlyData | null> {
    const { data, error } = await supabase
      .from('monthly_data')
      .select('*')
      .eq('member_id', memberId)
      .eq('year', year)
      .eq('month', month)
      .eq('flag', 'Y')
      .is('effective_to', null)
      .maybeSingle();
    if (error) { console.error('getMonthlyData error:', error); return null; }
    return data;
  },

  async saveMonthlyData(
    societyId: string,
    memberId: string,
    year: number,
    month: number,
    input: SaveMonthlyDataInput
  ): Promise<{ error: string | null }> {
    // Check if active record exists for this month
    const existing = await this.getMonthlyData(memberId, year, month);

    if (existing) {
      // Soft-delete old record (temporal versioning)
      await supabase
        .from('monthly_data')
        .update({ flag: 'N', effective_to: new Date().toISOString() })
        .eq('id', existing.id);
    }

    // Insert new record
    const { error } = await supabase
      .from('monthly_data')
      .insert({
        society_id: societyId,
        member_id: memberId,
        year,
        month,
        flag: 'Y',
        ...input,
        other_payments_data: input.other_payments_data ? JSON.stringify(input.other_payments_data) : null,
      });

    if (error) return { error: error.message };
    return { error: null };
  },

  async getMemberAllMonthlyData(memberId: string): Promise<MonthlyData[]> {
    const { data, error } = await supabase
      .from('monthly_data')
      .select('*')
      .eq('member_id', memberId)
      .eq('flag', 'Y')
      .is('effective_to', null)
      .order('year', { ascending: false })
      .order('month', { ascending: false });
    if (error) { console.error('getMemberAllMonthlyData error:', error); return []; }
    return data || [];
  },

  async getAllMembersMonthlyData(societyId: string, year: number, month: number): Promise<MonthlyData[]> {
    const { data, error } = await supabase
      .from('monthly_data')
      .select('*')
      .eq('society_id', societyId)
      .eq('year', year)
      .eq('month', month)
      .eq('flag', 'Y')
      .is('effective_to', null);
    if (error) { console.error('getAllMembersMonthlyData error:', error); return []; }
    return data || [];
  },

  /** Get distinct other payment names used across all members/months in this society */
  async getDistinctOtherPaymentNames(societyId: string): Promise<string[]> {
    const { data, error } = await supabase
      .from('monthly_data')
      .select('other_payments_data')
      .eq('society_id', societyId)
      .eq('flag', 'Y')
      .is('effective_to', null)
      .not('other_payments_data', 'is', null);
    if (error || !data) return [];
    const names = new Set<string>();
    for (const row of data) {
      try {
        const items = typeof row.other_payments_data === 'string'
          ? JSON.parse(row.other_payments_data) : row.other_payments_data;
        if (Array.isArray(items)) items.forEach((i: { name: string }) => { if (i.name) names.add(i.name); });
      } catch {}
    }
    return [...names].sort();
  },
};
