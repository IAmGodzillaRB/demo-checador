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
  fechaNacimiento?: string | Timestamp;
  jefeDirectoId?: string | null;
  esJefe?: boolean;
  fcmToken?: string;
  diasVacacionesDisponibles?: number; // Cache para consultas rápidas
  ultimaActualizacionVacaciones?: Date;
}

export type UserRole =
  | 'administrador'
  | 'jefe'
  | 'recursos_humanos'
  | 'editor'
  | 'usuario'
  | 'usuario_campo'
  | 'admin';

export const ROLE_PERMISSIONS = {
  administrador: {
    canViewDashboard: true,
    canManageUsers: true,
    canManagePuestos: true,
    canManageLocations: true,
    canManageSchedules: true,
    canViewAttendance: true,
    canManageAttendance: true,
    canViewInventoryAttendance: true,
    canManageCollaborators: true,
    canApprovePermissions: true,
    canRequestPermissions: true,
    canViewAttendanceHistory: true,
    canVerifyAttendance: true,
    canVerifyFieldAttendance: true,
    canManageHR: true,
    description: 'Acceso completo al sistema'
  },
  jefe: {
    canViewDashboard: false,
    canManageUsers: false,
    canManagePuestos: false,
    canManageLocations: false,
    canManageSchedules: false,
    canViewAttendance: false,
    canManageAttendance: false,
    canViewInventoryAttendance: false,
    canManageCollaborators: false,
    canApprovePermissions: true,
    canRequestPermissions: true,
    canViewAttendanceHistory: true,
    canVerifyAttendance: true,
    canVerifyFieldAttendance: false,
    canManageHR: false,
    description: 'Puede verificar asistencia, aprobar y solicitar permisos'
  },
  recursos_humanos: {
    canViewDashboard: true,
    canManageUsers: false,
    canManagePuestos: true,
    canManageLocations: true,
    canManageSchedules: true,
    canViewAttendance: true,
    canManageAttendance: true,
    canViewInventoryAttendance: true,
    canManageCollaborators: true,
    canApprovePermissions: true,
    canRequestPermissions: false,
    canViewAttendanceHistory: false,
    canVerifyAttendance: false,
    canVerifyFieldAttendance: false,
    canManageHR: true,
    description: 'Gestiona configuración, asistencias y aprueba permisos'
  },
  editor: {
    canViewDashboard: false,
    canManageUsers: false,
    canManagePuestos: false,
    canManageLocations: false,
    canManageSchedules: false,
    canViewAttendance: false,
    canManageAttendance: false,
    canViewInventoryAttendance: false,
    canManageCollaborators: false,
    canApprovePermissions: false,
    canRequestPermissions: false,
    canViewAttendanceHistory: false,
    canVerifyAttendance: false,
    canVerifyFieldAttendance: false,
    canManageHR: false,
    description: 'Rol sin permisos específicos (puede ser eliminado)'
  },
  usuario: {
    canViewDashboard: false,
    canManageUsers: false,
    canManagePuestos: false,
    canManageLocations: false,
    canManageSchedules: false,
    canViewAttendance: false,
    canManageAttendance: false,
    canViewInventoryAttendance: false,
    canManageCollaborators: false,
    canApprovePermissions: false,
    canRequestPermissions: true,
    canViewAttendanceHistory: true,
    canVerifyAttendance: true,
    canVerifyFieldAttendance: false,
    canManageHR: false,
    description: 'Empleado regular - verifica asistencia, solicita permisos y ve historial'
  },
  usuario_campo: {
    canViewDashboard: false,
    canManageUsers: false,
    canManagePuestos: false,
    canManageLocations: false,
    canManageSchedules: false,
    canViewAttendance: false,
    canManageAttendance: false,
    canViewInventoryAttendance: false,
    canManageCollaborators: false,
    canApprovePermissions: false,
    canRequestPermissions: true,
    canViewAttendanceHistory: true,
    canVerifyAttendance: false,
    canVerifyFieldAttendance: true,
    canManageHR: false,
    description: 'Empleado de campo - verifica asistencia de campo, solicita permisos y ve historial'
  },
  admin: {
    // Compatibilidad con rol anterior - acceso total
    canViewDashboard: true,
    canManageUsers: true,
    canManagePuestos: true,
    canManageLocations: true,
    canManageSchedules: true,
    canViewAttendance: true,
    canManageAttendance: true,
    canViewInventoryAttendance: true,
    canManageCollaborators: true,
    canApprovePermissions: true,
    canRequestPermissions: true,
    canViewAttendanceHistory: true,
    canVerifyAttendance: true,
    canVerifyFieldAttendance: true,
    canManageHR: true,
    description: 'Rol administrativo (compatibilidad) - acceso completo'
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