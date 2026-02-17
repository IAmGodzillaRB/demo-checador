// types/RegistroAsistencia.ts
import { User } from './User';
import { Ubicacion } from './Ubicacion';

export interface ChequeoAsistencia {
  id?: string;
  tipo: string;
  fecha: Date;
  ubicacion?: string;
  ubicacionId?: string;
  esRetardo?: boolean;
  pendienteValidacionGeolocalizacion?: boolean;
  ubicacionNombre?: string;
  trajoUniforme?: boolean;
}

export interface ChequeoCampoSubcoleccion {
  id: string;
  tipo: 'entrada1' | 'salida1' | 'entrada2' | 'salida2';
  fecha: Date;
  ubicacionId?: string;
  esRetardo?: boolean;
  pendienteValidacionGeolocalizacion?: boolean;
  ubicacionNombre?: string;
}

export interface RegistroAsistencia {
  id: string; // Obligatorio
  userId: string;
  ubicacionId: string;
  chequeos: ChequeoAsistencia[];
  timestamp: Date;
  comentario?: string | null;
  trajoUniforme?: boolean;
}

export interface RegistroAsistenciaCampo {
  id: string; // Obligatorio
  userId: string;
  chequeos: ChequeoCampoSubcoleccion[];
  timestamp: Date;
  comentario?: string | null;
  userData?: User;
}

export interface AttendanceStatus {
  entrada: boolean;
  inicioComida: boolean;
  finComida: boolean;
  salida: boolean;
  esRetardo: boolean;
  esNoRegistro: boolean;
  entradaTimestamp?: Date;
  inicioComidaTimestamp?: Date;
  finComidaTimestamp?: Date;
  salidaTimestamp?: Date;
  entradaUbicacionId?: string;
  inicioComidaUbicacionId?: string;
  finComidaUbicacionId?: string;
  salidaUbicacionId?: string;
  trajoUniforme?: boolean;
}

export interface PermisoDelDia {
  tipo: string;
  esMedioDia: boolean;
  horaInicio?: string;
  horaFin?: string;
  motivo: string;
  folio: string;
  color: string;
}

export interface RegistroAsistenciaExtended extends RegistroAsistencia {
  userData?: User;
  ubicacionData?: Ubicacion;
  permisoDelDia?: PermisoDelDia;
}