import { supabase } from '../lib/supabase';
import type { Member } from '../types';

export interface CreateMemberInput {
  name: string;
  first_name?: string;
  last_name?: string;
  phone: string;
  email?: string;
  share_amount?: number;
  is_committee_member?: boolean;
  member_type?: string;
  committee_role_id?: string;
}

export const memberService = {
  async getMembers(societyId: string): Promise<Member[]> {
    const { data, error } = await supabase
      .from('members')
      .select('*')
      .eq('society_id', societyId)
      .order('created_at', { ascending: true });
    if (error) { console.error('getMembers error:', error); return []; }
    return data || [];
  },

  async getMember(memberId: string): Promise<Member | null> {
    const { data, error } = await supabase
      .from('members')
      .select('*')
      .eq('id', memberId)
      .single();
    if (error) { console.error('getMember error:', error); return null; }
    return data;
  },

  async addMember(societyId: string, input: CreateMemberInput): Promise<{ member: Member | null; error: string | null }> {
    // Validate phone
    if (!/^\d{10}$/.test(input.phone)) {
      return { member: null, error: 'Phone must be exactly 10 digits' };
    }

    // Split name into first/last if not provided
    let firstName = input.first_name;
    let lastName = input.last_name;
    if (!firstName && input.name) {
      const parts = input.name.trim().split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ') || '';
    }

    const { data, error } = await supabase
      .from('members')
      .insert({
        society_id: societyId,
        name: input.name.trim(),
        first_name: firstName,
        last_name: lastName,
        phone: input.phone.trim(),
        email: input.email?.trim() || null,
        share_amount: input.share_amount ?? 1000,
        is_committee_member: input.is_committee_member ?? false,
        member_type: input.member_type ?? 'Member',
        committee_role_id: input.committee_role_id || null,
      })
      .select()
      .single();

    if (error) return { member: null, error: error.message };
    return { member: data, error: null };
  },

  async updateMember(memberId: string, updates: Partial<CreateMemberInput>): Promise<{ error: string | null }> {
    if (updates.phone && !/^\d{10}$/.test(updates.phone)) {
      return { error: 'Phone must be exactly 10 digits' };
    }

    // Recalculate first/last name if name changed
    const updateData: any = { ...updates };
    if (updates.name) {
      const parts = updates.name.trim().split(/\s+/);
      updateData.first_name = parts[0] || '';
      updateData.last_name = parts.slice(1).join(' ') || '';
    }

    const { error } = await supabase
      .from('members')
      .update(updateData)
      .eq('id', memberId);
    return { error: error?.message ?? null };
  },

  async deleteMember(memberId: string): Promise<{ error: string | null }> {
    const { error } = await supabase
      .from('members')
      .delete()
      .eq('id', memberId);
    return { error: error?.message ?? null };
  },

  async searchMembers(societyId: string, query: string): Promise<Member[]> {
    const { data, error } = await supabase
      .from('members')
      .select('*')
      .eq('society_id', societyId)
      .or(`name.ilike.%${query}%,phone.ilike.%${query}%`)
      .order('created_at', { ascending: true });
    if (error) { console.error('searchMembers error:', error); return []; }
    return data || [];
  },
};
