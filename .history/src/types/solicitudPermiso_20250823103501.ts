// Actualiza tu archivo types/solicitudPermiso.ts

import { Timestamp } from 'firebase/firestore';
import { VacationUsage } from './Vacaciones';

export interface SolicitudPermiso {
  id: string;
  usuarioSolicitanteId: string;
  tipo: TipoPermiso;
  fechaInicio: Timestamp;
  fechaFin: Timestamp;
  motivo: string;
  documentos: string[];
  estado: EstadoSolicitud;
  flujoAprobacion: FlujoAprobacion[];
  fechaCreacion: Timestamp;
  fechaUltimaModificacion: Timestamp;
  comentarios: ComentarioSolicitud[];
  aprobadoresPendientes: string[]; 
  aprobadorActual: string | null; 
  nivelActual: number;  
  metadata?: {
    usarDiasVencidos?: boolean;
    diasSolicitados?: number;
    diasDisponibles?: number;
    diasVencidos?: number;
    usoVacaciones?: VacationUsage;
  };        
}

export type TipoPermiso = 
  | 'VACACIONES'
  | 'ENFERMEDAD'
  | 'PERSONAL'
  | 'MATERNIDAD'
  | 'PATERNIDAD'
  | 'COMPENSATORIO'
  | 'SIN_GOCE';

export type EstadoSolicitud = 
  | 'BORRADOR'
  | 'ENVIADO'
  | 'EN_REVISION'
  | 'APROBADO'
  | 'RECHAZADO'
  | 'CANCELADO';

export interface FlujoAprobacion {
  nivel: number;
  aprobadorId: string;
  tipoAprobador: 'JEFE_DIRECTO' | 'RRHH' | 'DIRECCION';
  estado: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
  fechaAccion?: Timestamp;
  comentario?: string;
  plazoMaximo?: Timestamp;
}

export interface ComentarioSolicitud {
  id: string;
  usuarioId: string;
  comentario: string;
  fecha: Timestamp;
  esInterno: boolean;
}

export interface ConfiguracionPermiso {
  tipo: TipoPermiso;
  requiereDocumentos: boolean;
  requiereAprobacionRRHH: boolean;
  requiereAprobacionDireccion: boolean;
  diasMaximos?: number;
  plazoAprobacionDias: number;
}

export const CONFIGURACION_PERMISOS: Record<TipoPermiso, ConfiguracionPermiso> = {
  VACACIONES: {
    tipo: 'VACACIONES',
    requiereDocumentos: false,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: false,
    diasMaximos: 30,
    plazoAprobacionDias: 5
  },
  ENFERMEDAD: {
    tipo: 'ENFERMEDAD',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: false,
    diasMaximos: 15,
    plazoAprobacionDias: 3
  },
  PERSONAL: {
    tipo: 'PERSONAL',
    requiereDocumentos: false,
    requiereAprobacionRRHH: false,
    requiereAprobacionDireccion: false,
    diasMaximos: 3,
    plazoAprobacionDias: 2
  },
  MATERNIDAD: {
    tipo: 'MATERNIDAD',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: true,
    diasMaximos: 120,
    plazoAprobacionDias: 7
  },
  PATERNIDAD: {
    tipo: 'PATERNIDAD',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: false,
    diasMaximos: 15,
    plazoAprobacionDias: 5
  },
  COMPENSATORIO: {
    tipo: 'COMPENSATORIO',
    requiereDocumentos: false,
    requiereAprobacionRRHH: false,
    requiereAprobacionDireccion: false,
    diasMaximos: 5,
    plazoAprobacionDias: 3
  },
  SIN_GOCE: {
    tipo: 'SIN_GOCE',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: true,
    plazoAprobacionDias: 10
  }
};