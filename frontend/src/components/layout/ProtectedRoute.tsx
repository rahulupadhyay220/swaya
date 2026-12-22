import React from 'react';
import { useSelector } from 'react-redux';
import { Navigate } from 'react-router-dom';
import type { RootState } from '@/store';

export const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useSelector((s: RootState) => s.ui.isAuthenticated);
  if (!isAuthenticated) {
    return <Navigate to="/settings" replace />;
  }
  return <>{children}</>;
};
