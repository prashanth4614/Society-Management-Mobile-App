import { decode } from 'base64-arraybuffer';
import { supabase } from '../lib/supabase';
import { PREDEFINED_EVENTS, DEFAULT_COMMITTEE_ROLES } from '../lib/constants';
import type { Society, CommitteeRole } from '../types';

export interface CreateSocietyInput {
  name: string; address: string; city: string; state: string;
  pincode: string; contact: string; registration_number?: string;
  email?: string; established_date?: string;
  financial_year_start_month?: number; financial_year_end_month?: number;
}

export const societyService = {
  async createSociety(input: CreateSocietyInput): Promise<{ society: Society | null; error: string | null }> {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    console.log('DEBUG createSociety - user:', user?.id, 'error:', userError?.message);
    if (!user) return { society: null, error: 'Not authenticated' };

    const insertData = { ...input, created_by: user.id, financial_year_start_month: input.financial_year_start_month ?? 4, financial_year_end_month: input.financial_year_end_month ?? 3 };
    console.log('DEBUG createSociety - inserting:', JSON.stringify(insertData));

    const { data: society, error: societyError } = await supabase
      .from('societies')
      .insert(insertData)
      .select().single();
    console.log('DEBUG createSociety - result:', society?.id, 'error:', societyError?.message, societyError?.code, societyError?.details);
    if (societyError || !society) return { society: null, error: societyError?.message ?? 'Failed to create society' };

    await supabase.from('society_members').insert({ society_id: society.id, user_id: user.id, role: 'admin' });
    await supabase.from('events').insert(PREDEFINED_EVENTS.map((name) => ({ society_id: society.id, name })));
    await supabase.from('committee_roles').insert(DEFAULT_COMMITTEE_ROLES.map((r) => ({ society_id: society.id, ...r })));
    await supabase.from('settings').insert({ society_id: society.id, key: 'setup_complete', value: '1' });

    return { society, error: null };
  },

  async getSociety(societyId: string): Promise<Society | null> {
    const { data } = await supabase.from('societies').select('*').eq('id', societyId).single();
    return data;
  },

  async updateSociety(societyId: string, updates: Partial<CreateSocietyInput>): Promise<{ error: string | null }> {
    const { error } = await supabase.from('societies').update(updates).eq('id', societyId);
    return { error: error?.message ?? null };
  },

  async getCommitteeRoles(societyId: string): Promise<CommitteeRole[]> {
    const { data } = await supabase.from('committee_roles').select('*').eq('society_id', societyId).order('role_level');
    return data || [];
  },

  async addCommitteeRole(societyId: string, roleName: string, roleLevel: number) {
    const { error } = await supabase.from('committee_roles').insert({ society_id: societyId, role_name: roleName, role_level: roleLevel });
    return { error: error?.message ?? null };
  },

  async deleteCommitteeRole(roleId: string) {
    const { error } = await supabase.from('committee_roles').delete().eq('id', roleId);
    return { error: error?.message ?? null };
  },

  async uploadLogo(societyId: string, imageUri: string): Promise<{ url: string | null; error: string | null }> {
    try {
      const ext = imageUri.split('.').pop()?.toLowerCase() || 'jpg';
      const fileName = `${societyId}/logo.${ext}`;
      const contentType = ext === 'png' ? 'image/png' : 'image/jpeg';

      // Read file as base64 via fetch + FileReader
      const response = await fetch(imageUri);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          resolve(result.split(',')[1]); // strip data:...;base64, prefix
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const { error: uploadErr } = await supabase.storage
        .from('logos')
        .upload(fileName, decode(base64), { contentType, upsert: true });
      if (uploadErr) return { url: null, error: uploadErr.message };

      const { data: urlData } = supabase.storage.from('logos').getPublicUrl(fileName);
      const publicUrl = urlData.publicUrl + '?t=' + Date.now(); // cache bust

      const { error: updateErr } = await supabase
        .from('societies')
        .update({ logo_url: publicUrl })
        .eq('id', societyId);
      if (updateErr) return { url: null, error: updateErr.message };

      return { url: publicUrl, error: null };
    } catch (err: any) {
      return { url: null, error: err.message || 'Upload failed' };
    }
  },

  async removeLogo(societyId: string): Promise<{ error: string | null }> {
    const { error: dbErr } = await supabase
      .from('societies')
      .update({ logo_url: null })
      .eq('id', societyId);
    if (dbErr) return { error: dbErr.message };

    // Try to delete from storage (non-fatal if fails)
    await supabase.storage.from('logos').remove([`${societyId}/logo.jpg`, `${societyId}/logo.png`]);
    return { error: null };
  },
};
