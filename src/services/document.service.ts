import { supabase } from '../lib/supabase';
import type { Document } from '../types';

export const documentService = {
  async getDocuments(societyId: string): Promise<Document[]> {
    const { data, error } = await supabase
      .from('documents')
      .select('*')
      .eq('society_id', societyId)
      .order('uploaded_at', { ascending: false });
    if (error) { console.error('getDocuments error:', error); return []; }
    return data || [];
  },

  async addDocument(societyId: string, name: string, storagePath: string, mimeType?: string, sizeBytes?: number, expenseId?: string): Promise<{ error: string | null }> {
    const { error } = await supabase.from('documents').insert({
      society_id: societyId,
      name,
      storage_path: storagePath,
      mime_type: mimeType || null,
      size_bytes: sizeBytes || null,
      expense_id: expenseId || null,
    });
    return { error: error?.message ?? null };
  },

  async deleteDocument(documentId: string): Promise<{ error: string | null }> {
    const { error } = await supabase.from('documents').delete().eq('id', documentId);
    return { error: error?.message ?? null };
  },
};
