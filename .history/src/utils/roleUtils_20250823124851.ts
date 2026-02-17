// utils/roleUtils.ts
import { User, UserRole, hasPermission, ROLE_PERMISSIONS } from '../types/User';

/**
 * Hook personalizado para verificar permisos del usuario actual
 */
export const useUserPermissions = (user: User | null) => {
  const roles = (user?.roles || []) as UserRole[]; // Aserción de tipo para corregir el problema

  return {
    isAdmin: roles.includes('administrador') || roles.includes('admin'),
    isJefe: roles.includes('jefe'),
    isRH: roles.includes('recursos_humanos'),
    isEditor: roles.includes('editor'),
    isUsuario: roles.includes('usuario'),
    isUsuarioCampo: roles.includes('usuario_campo'),
    
    // Permisos específicos
    canManageUsers: hasPermission(roles, 'canManageUsers'),
    canViewAttendance: hasPermission(roles, 'canViewAttendance'),
    canApprovePermissions: hasPermission(roles, 'canApprovePermissions'),
    canManageHR: hasPermission(roles, 'canManageHR'),
    
    // Verificar si tiene algún rol específico
    hasRole: (role: UserRole) => roles.includes(role),
    
    // Verificar si tiene alguno de los roles especificados
    hasAnyRole: (requiredRoles: UserRole[]) => requiredRoles.some(role => roles.includes(role)),
    
    // Obtener el nivel más alto de autoridad
    getHighestAuthority: () => {
      if (roles.includes('administrador') || roles.includes('admin')) return 'administrador';
      if (roles.includes('jefe')) return 'jefe';
      if (roles.includes('recursos_humanos')) return 'recursos_humanos';
      if (roles.includes('editor')) return 'editor';
      if (roles.includes('usuario')) return 'usuario';
      if (roles.includes('usuario_campo')) return 'usuario_campo';
      return null;
    }
  };
};

/**
 * Función para determinar las rutas accesibles por un usuario
 */
export const getAccessibleRoutes = (userRoles: UserRole[]): string[] => {
  const routes: string[] = ['/dashboard']; // Dashboard siempre accesible

  if (hasPermission(userRoles, 'canManageUsers')) {
    routes.push('/dashboard/users', '/dashboard/puestos', '/dashboard/locations', '/dashboard/horarios');
  }

  if (hasPermission(userRoles, 'canViewAttendance')) {
    routes.push('/dashboard/asistencias', '/dashboard/asistencias-inventarios', '/dashboard/attendanceHistory');
  }

  if (hasPermission(userRoles, 'canApprovePermissions')) {
    routes.push('/dashboard/solicitudes-permisos', '/dashboard/jerarquia');
  }

  if (hasPermission(userRoles, 'canManageHR')) {
    routes.push('/dashboard/permisos-aprobados', '/dashboard/gestion-papeleria');
  }

  // Rutas específicas por rol
  if (userRoles.includes('usuario')) {
    routes.push('/dashboard/attendance', '/dashboard/permisos', '/dashboard/solicitudes-papeleria');
  }

  if (userRoles.includes('usuario_campo')) {
    routes.push('/dashboard/asistencia-campo', '/dashboard/permisos', '/dashboard/solicitudes-papeleria');
  }

  if (userRoles.includes('jefe')) {
    routes.push('/dashboard/solicitudes-papeleria');
  }

  return [...new Set(routes)]; // Eliminar duplicados
};

/**
 * Función para validar si un usuario puede acceder a una ruta específica
 */
export const canAccessRoute = (userRoles: UserRole[], route: string): boolean => {
  const accessibleRoutes = getAccessibleRoutes(userRoles);
  return accessibleRoutes.includes(route);
};

/**
 * Función para obtener el componente de protección de ruta
 */
export const createRouteProtection = (requiredRoles: UserRole[]) => {
  return (userRoles: UserRole[]): boolean => {
    // Administrador siempre puede acceder
    if (userRoles.includes('administrador') || userRoles.includes('admin')) {
      return true;
    }
    
    // Verificar si tiene alguno de los roles requeridos
    return requiredRoles.some(role => userRoles.includes(role));
  };
};

/**
 * Configuración de protección para cada ruta
 */
export const ROUTE_PROTECTIONS = {
  '/dashboard': createRouteProtection(['administrador', 'jefe', 'recursos_humanos', 'editor', 'usuario', 'usuario_campo']),
  '/dashboard/users': createRouteProtection(['administrador', 'editor']),
  '/dashboard/puestos': createRouteProtection(['administrador', 'editor']),
  '/dashboard/locations': createRouteProtection(['administrador', 'editor']),
  '/dashboard/horarios': createRouteProtection(['administrador', 'editor']),
  '/dashboard/asistencias': createRouteProtection(['administrador', 'editor', 'jefe']),
  '/dashboard/asistencias-inventarios': createRouteProtection(['administrador', 'editor', 'jefe']),
  '/dashboard/attendance': createRouteProtection(['usuario']),
  '/dashboard/attendanceHistory': createRouteProtection(['administrador', 'editor', 'jefe', 'usuario']),
  '/dashboard/asistencia-campo': createRouteProtection(['usuario_campo']),
  '/dashboard/jerarquia': createRouteProtection(['administrador', 'jefe']),
  '/dashboard/permisos': createRouteProtection(['usuario', 'usuario_campo']),
  '/dashboard/solicitudes-permisos': createRouteProtection(['administrador', 'jefe']),
  '/dashboard/permisos-aprobados': createRouteProtection(['administrador', 'recursos_humanos']),
  '/dashboard/solicitudes-papeleria': createRouteProtection(['usuario', 'usuario_campo', 'jefe']),
  '/dashboard/gestion-papeleria': createRouteProtection(['administrador', 'recursos_humanos']),
} as const;

/**
 * Función helper para mostrar nombres de roles en español
 */
export const getRoleDisplayName = (role: UserRole): string => {
  const roleNames: Record<UserRole, string> = {
    administrador: 'Administrador',
    jefe: 'Jefe',
    recursos_humanos: 'Recursos Humanos',
    editor: 'Editor',
    usuario: 'Usuario',
    usuario_campo: 'Usuario de Campo',
    admin: 'Administrador (Legacy)'
  };
  
  return roleNames[role] || role;
};

/**
 * Función para obtener descripción del rol
 */
export const getRoleDescription = (role: UserRole): string => {
  return ROLE_PERMISSIONS[role]?.description || 'Rol sin descripción';
};