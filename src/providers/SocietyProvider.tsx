import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthProvider';
import type { Society, SocietyMembership } from '../types';

interface SocietyContextType {
  currentSociety: Society | null;
  memberships: SocietyMembership[];
  currentRole: 'admin' | 'member' | null;
  isLoading: boolean;
  selectSociety: (societyId: string) => void;
  refreshMemberships: () => Promise<void>;
  isAdmin: boolean;
}

const SocietyContext = createContext<SocietyContextType>({
  currentSociety: null, memberships: [], currentRole: null, isLoading: true,
  selectSociety: () => {}, refreshMemberships: async () => {}, isAdmin: false,
});

export function useSociety() { return useContext(SocietyContext); }

export function SocietyProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();
  const [currentSociety, setCurrentSociety] = useState<Society | null>(null);
  const [memberships, setMemberships] = useState<SocietyMembership[]>([]);
  const [currentRole, setCurrentRole] = useState<'admin' | 'member' | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshMemberships = useCallback(async () => {
    if (!user) {
      setMemberships([]); setCurrentSociety(null); setCurrentRole(null);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('society_members')
        .select('id, society_id, user_id, role, joined_at, society:societies (*)')
        .eq('user_id', user.id);
      if (error) throw error;
      const typed = (data || []).map((m: any) => ({ ...m, society: m.society as Society })) as SocietyMembership[];
      setMemberships(typed);
      if (typed.length > 0 && !currentSociety) {
        setCurrentSociety(typed[0].society!);
        setCurrentRole(typed[0].role);
      }
    } catch (err) {
      console.error('Error fetching memberships:', err);
    }
  }, [user]);

  useEffect(() => {
    // Don't do anything until auth is done loading
    if (authLoading) return;

    if (!user) {
      setMemberships([]);
      setCurrentSociety(null);
      setCurrentRole(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    refreshMemberships().finally(() => setIsLoading(false));
  }, [user, authLoading]);

  function selectSociety(societyId: string) {
    const m = memberships.find((m) => m.society_id === societyId);
    if (m) { setCurrentSociety(m.society!); setCurrentRole(m.role); }
  }

  return (
    <SocietyContext.Provider value={{ currentSociety, memberships, currentRole, isLoading, selectSociety, refreshMemberships, isAdmin: currentRole === 'admin' }}>
      {children}
    </SocietyContext.Provider>
  );
}
