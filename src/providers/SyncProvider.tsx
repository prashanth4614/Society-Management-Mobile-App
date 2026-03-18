import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { syncService } from '../services/sync.service';
import { localDb } from '../lib/local-db';
import { useSociety } from './SocietyProvider';

interface SyncContextType {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  pendingChanges: number;
  syncNow: () => Promise<void>;
  syncError: string | null;
}

const SyncContext = createContext<SyncContextType>({
  isOnline: true, isSyncing: false, lastSyncedAt: null,
  pendingChanges: 0, syncNow: async () => {}, syncError: null,
});

export function useSyncContext() { return useContext(SyncContext); }

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { currentSociety } = useSociety();
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [pendingChanges, setPendingChanges] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const wasOffline = useRef(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasPulledRef = useRef<string | null>(null);

  const societyId = currentSociety?.id ?? null;

  const doSync = useCallback(async () => {
    if (!societyId || isSyncing) return;
    setIsSyncing(true);
    setSyncError(null);
    try {
      await syncService.sync(societyId);
      setLastSyncedAt(new Date());
    } catch (err: any) {
      setSyncError(err?.message ?? 'Sync failed');
      console.warn('[SyncProvider] sync error (non-fatal):', err?.message);
    } finally {
      setIsSyncing(false);
      try { setPendingChanges(await localDb.getPendingCount()); } catch {}
    }
  }, [societyId]);

  // Initial pull when society selected + online
  useEffect(() => {
    if (!societyId || !isOnline) return;
    if (hasPulledRef.current === societyId) return;
    hasPulledRef.current = societyId;
    (async () => {
      setIsSyncing(true);
      try {
        await syncService.pullAll(societyId);
        setLastSyncedAt(new Date());
      } catch (err: any) {
        setSyncError(err?.message ?? 'Initial pull failed');
        console.warn('[SyncProvider] initial pull error (non-fatal):', err?.message);
      } finally {
        setIsSyncing(false);
        try { setPendingChanges(await localDb.getPendingCount()); } catch {}
      }
    })();
  }, [societyId, isOnline]);

  // NetInfo subscription
  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const online = !!state.isConnected && !!state.isInternetReachable;
      setIsOnline((prev) => {
        if (!prev && online) wasOffline.current = true; // offline->online
        return online;
      });
    });
    return () => unsub();
  }, []);

  // Offline->online: immediate sync
  useEffect(() => {
    if (isOnline && wasOffline.current) {
      wasOffline.current = false;
      doSync();
    }
  }, [isOnline, doSync]);

  // Auto-sync every 30s when online
  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (isOnline && societyId) {
      intervalRef.current = setInterval(doSync, 30_000);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isOnline, societyId, doSync]);

  // Foreground sync
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && isOnline && societyId) doSync();
    });
    return () => sub.remove();
  }, [isOnline, societyId, doSync]);

  // Update pending count on society change
  useEffect(() => {
    (async () => {
      try { setPendingChanges(await localDb.getPendingCount()); } catch {}
    })();
  }, [societyId]);

  return (
    <SyncContext.Provider value={{ isOnline, isSyncing, lastSyncedAt, pendingChanges, syncNow: doSync, syncError }}>
      {children}
    </SyncContext.Provider>
  );
}
