import { Timestamp } from "firebase/firestore";

export interface User {
  id: string;
  email: string;
  nombre: string;
  roles: string[];
  photoUrl?: string | null;
  ubicacionesAsignadas: string[];
  disabled?: boolean;
  disabledAt?: Date | Timestamp | null;
  idPuesto?: string;
  ignorarRetardo?: boolean;
  fechaNacimiento?: string | Timestamp;
  fechaIngreso?: Date | Timestamp; // Fecha de ingreso para cálculo de vacaciones
  jefeDirectoId?: string | null;
  esJefe?: boolean;
  // Área/Dirección a la que pertenece el colaborador
  areaDireccion?: string;
  fcmToken?: string;
  diasVacacionesDisponibles?: number; 
  ultimaActualizacionVacaciones?: Date;
  // Empresa a la que pertenece el usuario (multi-tenant)
  empresaId?: string; // opcional por compatibilidad; idealmente requerido en nuevos usuarios
  empresaNombre?: string; // denormalizado para mostrar rápido en UI

  // Número de colaborador (actual) y su historial
  numeroColaboradorActual?: string | null;
  historialNumeroColaborador?: Array<{
    numero: string;
    fechaInicio: string | Timestamp;
    fechaFin?: string | Timestamp;
    motivo?: string;
    puestoId?: string | null;
    empresaId?: string | null;
  }>;
}

export type UserRole =
  | 'administrador'
  | 'jefe'
  | 'recursos_humanos'
  | 'editor'
  | 'usuario'
  | 'usuario_campo'
  | 'admin'
  | 'direc_general';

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
    canViewWeeklyAbsences: true,
    canViewTeamAttendance: true,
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
    canViewWeeklyAbsences: false,
    canViewTeamAttendance: true,
    description: 'Puede verificar asistencia, aprobar y solicitar permisos, ver asistencias de su equipo'
  },
  recursos_humanos: {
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
    canViewAttendanceHistory: false,
    canVerifyAttendance: false,
    canVerifyFieldAttendance: false,
    canManageHR: true,
    canViewWeeklyAbsences: true,
    canViewTeamAttendance: true,
    description: 'Gestiona configuración, asistencias, usuarios y aprueba permisos'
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
    canViewWeeklyAbsences: false,
    canViewTeamAttendance: false,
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
    canViewAttendanceHistory: false,
    canVerifyAttendance: true,
    canVerifyFieldAttendance: false,
    canManageHR: false,
    canViewWeeklyAbsences: false,
    canViewTeamAttendance: false,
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
    canViewAttendanceHistory: false,
    canVerifyAttendance: false,
    canVerifyFieldAttendance: true,
    canManageHR: false,
    canViewWeeklyAbsences: false,
    canViewTeamAttendance: false,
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
    canViewWeeklyAbsences: true,
    canViewTeamAttendance: true,
    description: 'Rol administrativo (compatibilidad) - acceso completo'
  },
  direc_general: {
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
    canViewWeeklyAbsences: true,
    canViewTeamAttendance: false,
    description: 'Director General - acceso solo a ausencias semanales'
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