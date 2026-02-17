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
  const routes: string[] = [];

  // Dashboard - Solo para administrador, admin y recursos_humanos
  if (hasPermission(userRoles, 'canViewDashboard')) {
    routes.push('/dashboard');
  }

  // Gestión de usuarios - Solo administrador/admin
  if (hasPermission(userRoles, 'canManageUsers')) {
    routes.push('/dashboard/users');
  }

  // Puestos - administrador, admin, recursos_humanos
  if (hasPermission(userRoles, 'canManagePuestos')) {
    routes.push('/dashboard/puestos');
  }

  // Ubicaciones - administrador, admin, recursos_humanos
  if (hasPermission(userRoles, 'canManageLocations')) {
    routes.push('/dashboard/locations');
  }

  // Horarios - administrador, admin, recursos_humanos
  if (hasPermission(userRoles, 'canManageSchedules')) {
    routes.push('/dashboard/horarios');
  }

  // Control de asistencias - administrador, admin, recursos_humanos
  if (hasPermission(userRoles, 'canManageAttendance')) {
    routes.push('/dashboard/asistencias');
  }

  // Control de asistencias inventarios - administrador, admin, recursos_humanos
  if (hasPermission(userRoles, 'canViewInventoryAttendance')) {
    routes.push('/dashboard/asistencias-inventarios');
  }

  // Verificar asistencia - usuario, jefe, administrador, admin
  if (hasPermission(userRoles, 'canVerifyAttendance')) {
    routes.push('/dashboard/attendance');
  }

  // Verificar asistencia de campo - usuario_campo, administrador, admin
  if (hasPermission(userRoles, 'canVerifyFieldAttendance')) {
    routes.push('/dashboard/asistencia-campo');
  }

  // Historial de asistencias - usuario, usuario_campo, jefe, administrador, admin
  if (hasPermission(userRoles, 'canViewAttendanceHistory')) {
    routes.push('/dashboard/attendanceHistory');
  }

  // Control de colaboradores - recursos_humanos, administrador, admin
  if (hasPermission(userRoles, 'canManageCollaborators')) {
    routes.push('/dashboard/jerarquia');
  }

  // Solicitar permisos - usuario, usuario_campo, jefe, administrador, admin
  if (hasPermission(userRoles, 'canRequestPermissions')) {
    routes.push('/dashboard/permisos');
  }

  // Aprobar permisos - jefe, recursos_humanos, administrador, admin
  if (hasPermission(userRoles, 'canApprovePermissions')) {
    routes.push('/dashboard/solicitudes-permisos');
  }

  // Gestión de RH - recursos_humanos, administrador, admin
  if (hasPermission(userRoles, 'canManageHR')) {
    routes.push('/dashboard/permisos-aprobados', '/dashboard/gestion-papeleria');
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
  // Dashboard - Solo administrador, admin, recursos_humanos
  '/dashboard': createRouteProtection(['administrador', 'admin', 'recursos_humanos']),
  
  // Gestión - Solo administrador y admin
  '/dashboard/users': createRouteProtection(['administrador', 'admin']),
  
  // Configuración del sistema - administrador, admin, recursos_humanos
  '/dashboard/puestos': createRouteProtection(['administrador', 'admin', 'recursos_humanos']),
  '/dashboard/locations': createRouteProtection(['administrador', 'admin', 'recursos_humanos']),
  '/dashboard/horarios': createRouteProtection(['administrador', 'admin', 'recursos_humanos']),
  
  // Control de asistencias - administrador, admin, recursos_humanos
  '/dashboard/asistencias': createRouteProtection(['administrador', 'admin', 'recursos_humanos']),
  '/dashboard/asistencias-inventarios': createRouteProtection(['administrador', 'admin', 'recursos_humanos']),
  
  // Verificación de asistencia individual
  '/dashboard/attendance': createRouteProtection(['usuario', 'jefe', 'administrador', 'admin']),
  '/dashboard/asistencia-campo': createRouteProtection(['usuario_campo', 'administrador', 'admin']),
  
  // Historial de asistencias
  '/dashboard/attendanceHistory': createRouteProtection(['usuario', 'usuario_campo', 'jefe', 'administrador', 'admin']),
  
  // Gestión de colaboradores - recursos_humanos, administrador, admin
  '/dashboard/jerarquia': createRouteProtection(['recursos_humanos', 'administrador', 'admin']),
  
  // Sistema de permisos
  '/dashboard/permisos': createRouteProtection(['usuario', 'usuario_campo', 'jefe', 'administrador', 'admin']),
  '/dashboard/solicitudes-permisos': createRouteProtection(['jefe', 'recursos_humanos', 'administrador', 'admin']),
  
  // Gestión de RH
  '/dashboard/permisos-aprobados': createRouteProtection(['recursos_humanos', 'administrador', 'admin']),
  '/dashboard/gestion-papeleria': createRouteProtection(['recursos_humanos', 'administrador', 'admin']),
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