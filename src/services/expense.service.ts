import { supabase } from '../lib/supabase';
import type { Expense, SocietyEvent } from '../types';

export interface CreateExpenseInput {
  date: string;
  category: string;
  event?: string;
  description?: string;
  amount: number;
}

export const expenseService = {
  async getExpenses(societyId: string): Promise<Expense[]> {
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('society_id', societyId)
      .order('date', { ascending: false });
    if (error) { console.error('getExpenses error:', error); return []; }
    return data || [];
  },

  async addExpense(societyId: string, input: CreateExpenseInput): Promise<{ expense: Expense | null; error: string | null }> {
    if (input.amount <= 0) return { expense: null, error: 'Amount must be positive' };
    const { data, error } = await supabase
      .from('expenses')
      .insert({ society_id: societyId, ...input })
      .select().single();
    if (error) return { expense: null, error: error.message };
    return { expense: data, error: null };
  },

  async updateExpense(expenseId: string, updates: Partial<CreateExpenseInput>): Promise<{ error: string | null }> {
    const { error } = await supabase.from('expenses').update(updates).eq('id', expenseId);
    return { error: error?.message ?? null };
  },

  async deleteExpense(expenseId: string): Promise<{ error: string | null }> {
    const { error } = await supabase.from('expenses').delete().eq('id', expenseId);
    return { error: error?.message ?? null };
  },

  async getExpensesByCategory(societyId: string): Promise<{ category: string; total: number }[]> {
    const expenses = await this.getExpenses(societyId);
    const map = new Map<string, number>();
    for (const e of expenses) {
      map.set(e.category, (map.get(e.category) || 0) + Number(e.amount));
    }
    return Array.from(map.entries()).map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
  },

  async getEvents(societyId: string): Promise<SocietyEvent[]> {
    const { data } = await supabase.from('events').select('*').eq('society_id', societyId).order('name');
    return data || [];
  },

  async addEvent(societyId: string, name: string): Promise<{ error: string | null }> {
    const { error } = await supabase.from('events').insert({ society_id: societyId, name });
    return { error: error?.message ?? null };
  },
};
