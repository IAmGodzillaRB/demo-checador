import { Timestamp } from "firebase/firestore";

export interface User {
  id: string;
  email: string;
  nombre: string;
  roles: string[];
  photoUrl?: string | null;
  ubicacionesAsignadas: string[];
  disabled?: boolean;
  idPuesto?: string;
  ignorarRetardo?: boolean;
  fechaNacimiento?: string | Timestamp; // Mantenido como lo tienes
  jefeDirectoId?: string | null; // Añadido para jerarquías
  esJefe?: boolean; // Añadido para indicar si el usuario es jefe
  fcmToken?: string; // Añadido para notificaciones push
}

export type UserRole = 
  | 'administrador'  // Acceso total al sistema
  | 'jefe'          // Puede aprobar permisos y ver controles de asistencia
  | 'recursos_humanos' // Gestiona permisos aprobados y solicitudes de papelería
  | 'editor'        // Puede gestionar usuarios, puestos, ubicaciones (rol anterior)
  | 'usuario'       // Empleado regular que puede marcar asistencia y solicitar permisos
  | 'usuario_campo' // Empleado de campo que marca asistencia especial
  | 'admin';        // Compatibilidad con rol anterior


  
  export const ROLE_PERMISSIONS = {
  administrador: {
    canViewAll: true,
    canManageUsers: true,
    canManagePuestos: true,
    canManageLocations: true,
    canViewAttendance: true,
    canApprovePermissions: true,
    canManageHR: true,
    description: 'Acceso completo al sistema'
  },
  jefe: {
    canViewAll: false,
    canManageUsers: false,
    canManagePuestos: false,
    canManageLocations: false,
    canViewAttendance: true,
    canApprovePermissions: true,
    canManageHR: false,
    description: 'Puede aprobar permisos y ver asistencias de su equipo'
  },
  recursos_humanos: {
    canViewAll: false,
    canManageUsers: false,
    canManagePuestos: false,
    canManageLocations: false,
    canViewAttendance: false,
    canApprovePermissions: false,
    canManageHR: true,
    description: 'Gestiona permisos aprobados y solicitudes administrativas'
  },
  editor: {
    canViewAll: false,
    canManageUsers: true,
    canManagePuestos: true,
    canManageLocations: true,
    canViewAttendance: true,
    canApprovePermissions: false,
    canManageHR: false,
    description: 'Gestiona configuración del sistema y asistencias'
  },
  usuario: {
    canViewAll: false,
    canManageUsers: false,
    canManagePuestos: false,
    canManageLocations: false,
    canViewAttendance: false,
    canApprovePermissions: false,
    canManageHR: false,
    description: 'Empleado regular - marca asistencia y solicita permisos'
  },
  usuario_campo: {
    canViewAll: false,
    canManageUsers: false,
    canManagePuestos: false,
    canManageLocations: false,
    canViewAttendance: false,
    canApprovePermissions: false,
    canManageHR: false,
    description: 'Empleado de campo - asistencia especial y solicitudes'
  },
  admin: {
    // Compatibilidad con rol anterior
    canViewAll: true,
    canManageUsers: true,
    canManagePuestos: true,
    canManageLocations: true,
    canViewAttendance: true,
    canApprovePermissions: true,
    canManageHR: true,
    description: 'Rol administrativo (compatibilidad)'
  }
} as const;

// Función helper para verificar permisos
export const hasPermission = (userRoles: UserRole[], permission: keyof typeof ROLE_PERMISSIONS.administrador): boolean => {
  return userRoles.some(role => {
    const rolePermissions = ROLE_PERMISSIONS[role];
    return rolePermissions && rolePermissions[permission];
  });
};

// Función helper para verificar si un usuario puede ver un elemento del menú
export const canAccessMenuItem = (userRoles: UserRole[], requiredRoles: UserRole[]): boolean => {
  return userRoles.some(role => requiredRoles.includes(role));
};