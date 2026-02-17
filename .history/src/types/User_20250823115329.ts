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