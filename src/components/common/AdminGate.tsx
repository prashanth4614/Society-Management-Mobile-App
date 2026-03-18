import React from 'react';
import { useSociety } from '../../providers/SocietyProvider';

interface AdminGateProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function AdminGate({ children, fallback = null }: AdminGateProps) {
  const { isAdmin } = useSociety();
  if (!isAdmin) return <>{fallback}</>;
  return <>{children}</>;
}
