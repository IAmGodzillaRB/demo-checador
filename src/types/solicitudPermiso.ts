// types/solicitudPermiso.ts
import { Timestamp } from 'firebase/firestore';
import { VacationUsage } from './Vacaciones';

export interface SolicitudPermiso {
  id: string;
  folio?: string; // Folio único para identificación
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
    solicitarAdelanto?: boolean;        // 🆕 Nuevo campo para adelantos
    diasSolicitados?: number;
    diasDisponibles?: number;
    diasVencidos?: number;
    usoVacaciones?: VacationUsage;
    // 🆕 Campos adicionales para tracking
    adelantoAprobado?: boolean;         // Si el adelanto fue aprobado
    fechaAdelanto?: Timestamp;          // Cuándo se aprobó el adelanto
    comentarioAdelanto?: string;        // Comentario sobre el adelanto
    impactoProximoPeriodo?: number;     // Días que se descontarán del próximo período
  };        
}

export type TipoPermiso = 
  | 'VACACIONES'
  | 'ENFERMEDAD'
  | 'PERSONAL'
  | 'MATERNIDAD'
  | 'PATERNIDAD'
  | 'COMPENSATORIO'
  | 'SIN_GOCE'
  | 'DUELO_FAMILIAR'
  | 'COMISION';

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
  // 🆕 Campos para adelantos
  requiereAdelanto?: boolean;          // Si este paso específicamente evalúa el adelanto
  adelantoAprobado?: boolean;          // Si este aprobador aprobó el adelanto
}

export interface ComentarioSolicitud {
  id: string;
  usuarioId: string;
  comentario: string;
  fecha: Timestamp;
  esInterno: boolean;
  // 🆕 Campos para comentarios de adelanto
  esComentarioAdelanto?: boolean;      // Si el comentario es específico sobre el adelanto
  tipoComentario?: 'GENERAL' | 'ADELANTO' | 'RECHAZO' | 'APROBACION';
}

export interface ConfiguracionPermiso {
  tipo: TipoPermiso;
  requiereDocumentos: boolean;
  requiereAprobacionRRHH: boolean;
  requiereAprobacionDireccion: boolean;
  diasMaximos?: number;
  plazoAprobacionDias: number;
  // 🆕 Configuraciones para adelantos
  permiteAdelanto?: boolean;           // Si este tipo de permiso permite adelantos
  maxAdelantoDias?: number;            // Máximo días de adelanto permitidos
  requiereJustificacionAdelanto?: boolean; // Si requiere justificación especial
}

// 🆕 CONFIGURACIÓN ACTUALIZADA CON ADELANTOS
export const CONFIGURACION_PERMISOS: Record<TipoPermiso, ConfiguracionPermiso> = {
  VACACIONES: {
    tipo: 'VACACIONES',
    requiereDocumentos: false,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: false, // Se vuelve true dinámicamente si hay adelanto
    diasMaximos: 30,
    plazoAprobacionDias: 5,
    permiteAdelanto: true,              // 🆕 Las vacaciones permiten adelanto
    maxAdelantoDias: 15,                // 🆕 Máximo 15 días de adelanto
    requiereJustificacionAdelanto: true // 🆕 Requiere justificación especial
  },
  ENFERMEDAD: {
    tipo: 'ENFERMEDAD',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: false,
    diasMaximos: 15,
    plazoAprobacionDias: 3,
    permiteAdelanto: false              // 🆕 No permite adelanto
  },
  PERSONAL: {
    tipo: 'PERSONAL',
    requiereDocumentos: false,
    requiereAprobacionRRHH: false,
    requiereAprobacionDireccion: false,
    diasMaximos: 3,
    plazoAprobacionDias: 2,
    permiteAdelanto: false              // 🆕 No permite adelanto
  },
  MATERNIDAD: {
    tipo: 'MATERNIDAD',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: true,
    diasMaximos: 120,
    plazoAprobacionDias: 7,
    permiteAdelanto: false              // 🆕 No permite adelanto
  },
  PATERNIDAD: {
    tipo: 'PATERNIDAD',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: false,
    diasMaximos: 15,
    plazoAprobacionDias: 5,
    permiteAdelanto: false              // 🆕 No permite adelanto
  },
  COMPENSATORIO: {
    tipo: 'COMPENSATORIO',
    requiereDocumentos: false,
    requiereAprobacionRRHH: false,
    requiereAprobacionDireccion: false,
    diasMaximos: 5,
    plazoAprobacionDias: 3,
    permiteAdelanto: false              // 🆕 No permite adelanto
  },
  SIN_GOCE: {
    tipo: 'SIN_GOCE',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: true,
    plazoAprobacionDias: 10,
    permiteAdelanto: false              // 🆕 No permite adelanto
  },
  DUELO_FAMILIAR: {
    tipo: 'DUELO_FAMILIAR',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: false,
    diasMaximos: 5,
    plazoAprobacionDias: 2,
    permiteAdelanto: false              // 🆕 No permite adelanto
  },
  COMISION: {
    tipo: 'COMISION',
    requiereDocumentos: true,
    requiereAprobacionRRHH: true,
    requiereAprobacionDireccion: true,
    diasMaximos: 30,
    plazoAprobacionDias: 7,
    permiteAdelanto: false              // 🆕 No permite adelanto
  }
};

// 🆕 HELPER FUNCTIONS para adelantos
export const permiteAdelanto = (tipo: TipoPermiso): boolean => {
  return CONFIGURACION_PERMISOS[tipo].permiteAdelanto || false;
};

export const getMaxAdelanto = (tipo: TipoPermiso): number => {
  return CONFIGURACION_PERMISOS[tipo].maxAdelantoDias || 0;
};

export const requiereJustificacionAdelanto = (tipo: TipoPermiso): boolean => {
  return CONFIGURACION_PERMISOS[tipo].requiereJustificacionAdelanto || false;
};