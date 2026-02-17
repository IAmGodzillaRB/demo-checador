import { Timestamp } from "firebase/firestore";

export type TipoPermiso =
  | 'VACACIONES'
  | 'ENFERMEDAD'
  | 'PERSONAL'
  | 'CAPACITACION'
  | 'MATERNIDAD'
  | 'PATERNIDAD'
  | 'OTRO';

export type EstadoSolicitud =
  | 'BORRADOR'
  | 'ENVIADO'
  | 'EN_REVISION'
  | 'APROBADO'
  | 'RECHAZADO'
  | 'CANCELADO';

export interface FlujoAprobacion {
  nivel: number; // 1 = Jefe directo, 2 = RRHH, 3 = Dirección
  aprobadorId: string;
  tipoAprobador: 'JEFE_DIRECTO' | 'JEFE_PUESTO' | 'RRHH' | 'DIRECCION';
  estado: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
  fechaAccion?: string | Timestamp;
  comentario?: string;
  plazoMaximo?: string | Timestamp;
}

export interface ComentarioSolicitud {
  id: string;
  usuarioId: string;
  comentario: string;
  fecha: string | Timestamp;
  esInterno: boolean; // Si es solo para aprobadores o también para solicitante
}

export interface SolicitudPermiso {
  id: string;
  usuarioSolicitanteId: string;
  tipo: TipoPermiso;
  fechaInicio: string | Timestamp;
  fechaFin: string | Timestamp;
  motivo: string;
  documentos?: string[]; // URLs de archivos adjuntos

  // FLUJO DE APROBACIÓN
  estado: EstadoSolicitud;
  flujoAprobacion: FlujoAprobacion[];

  // METADATOS
  fechaCreacion: string | Timestamp;
  fechaUltimaModificacion?: string | Timestamp;
  comentarios?: ComentarioSolicitud[];
}

// CONFIGURACIÓN DE TIPOS DE PERMISO
export interface ConfiguracionPermiso {
  tipo: TipoPermiso;
  diasMaximos?: number;
  requiereDocumentos: boolean;
  requiereAprobacionRRHH: boolean;
  requiereAprobacionDireccion: boolean;
  plazoAprobacionDias: number;
}

export const CONFIGURACION_PERMISOS: Record<TipoPermiso, ConfiguracionPermiso> = {
  VACACIONES: {
    tipo: 'VACACIONES',
    diasMaximos: 30,
    requiereDocumentos: false,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: false,
    plazoAprobacionDias: 5
  },
  ENFERMEDAD: {
    tipo: 'ENFERMEDAD',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: false,
    plazoAprobacionDias: 2
  },
  PERSONAL: {
    tipo: 'PERSONAL',
    diasMaximos: 5,
    requiereDocumentos: false,
    requiereAprobacionRRHH: false,
    requiereAprobacionDireccion: false,
    plazoAprobacionDias: 3
  },
  CAPACITACION: {
    tipo: 'CAPACITACION',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: true,
    plazoAprobacionDias: 7
  },
  MATERNIDAD: {
    tipo: 'MATERNIDAD',
    diasMaximos: 90,
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: true,
    plazoAprobacionDias: 1
  },
  PATERNIDAD: {
    tipo: 'PATERNIDAD',
    diasMaximos: 15,
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: false,
    plazoAprobacionDias: 1
  },
  OTRO: {
    tipo: 'OTRO',
    requiereDocumentos: false,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: true,
    plazoAprobacionDias: 5
  }
};