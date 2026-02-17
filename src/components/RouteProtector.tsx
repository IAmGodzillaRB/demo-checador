import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useRoleSystem } from '../hooks/useRoleSystem';

interface RouteProtectorProps {
  children: React.ReactNode;
  requiredRoute: string;
  fallback?: string;
}

export const RouteProtector: React.FC<RouteProtectorProps> = ({ 
  children, 
  requiredRoute, 
  fallback = '/dashboard' 
}) => {
  const { user } = useAuth();
  const { canAccessRoute, getAccessibleRoutes } = useRoleSystem(user);

  const hasAccess = canAccessRoute(requiredRoute);
  
  console.log('🔍 [DEBUG] RouteProtector:', {
    requiredRoute,
    hasAccess,
    user: user?.email,
    accessibleRoutes: getAccessibleRoutes(),
    fallback
  });

  if (!hasAccess) {
    console.log('❌ [REDIRECT] Redirigiendo a:', fallback);
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
};