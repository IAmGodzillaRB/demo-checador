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