export type TipoSolicitud = 
  | 'VACACIONES'
  | 'PATERNIDAD'
  | 'MATERNIDAD'
  | 'COMISION'
  | 'ENFERMEDAD'
  | 'DUELO_FAMILIAR'
  | 'OTRO_MOTIVO';

export type EstadoSolicitud = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CANCELADA';

export interface ConfiguracionTipoSolicitud {
  nombre: string;
  descripcion: string;
  requiereAprobacion: boolean;
  descontarVacaciones: boolean;
  diasMaximos?: number;
  requiereDocumentacion: boolean;
  color: string;
  icon: string;
}

export interface SolicitudVacacionPermiso {
  id: string;
  empleadoId: string;
  empleadoNombre: string;
  tipo: TipoSolicitud;
  fechaInicio: Date;
  fechaFin: Date;
  diasSolicitados: number;
  motivo: string;
  documentacion?: string[];
  estado: EstadoSolicitud;
  fechaSolicitud: Date;
  fechaRespuesta?: Date;
  aprobadoPor?: string;
  comentarios?: string;
  
  // Para medio día (4 horas)
  esMedioDia?: boolean;
  tipoMedioDia?: 'MAÑANA' | 'TARDE'; // 9am-1pm o 2pm-6pm
  
  // Para vacaciones - desglose de días utilizados
  diasVencidosUtilizados?: number;
  diasDisponiblesUtilizados?: number;
  
  // Para aprobaciones parciales
  esAprobacionParcial?: boolean;
  diasAprobados?: number;
  fechasAprobadas?: Date[];
  
  // Flujo de aprobación
  flujoAprobacion: FlujoAprobacionItem[];
  
  // Historial de cambios
  historial: HistorialSolicitudItem[];
}

export interface FlujoAprobacionItem {
  nivel: number;
  aprobadorId: string;
  aprobadorNombre: string;
  tipoAprobador: 'JEFE_DIRECTO' | 'RRHH' | 'DIRECCION';
  estado: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
  fechaRespuesta?: Date;
  comentarios?: string;
  plazoMaximo: Date;
}

export interface HistorialSolicitudItem {
  fecha: Date;
  accion: string;
  usuario: string;
  usuarioNombre: string;
  comentario?: string;
}

export interface DetalleVacacionesUsuario {
  diasDisponibles: number;
  diasVencidos: number;
  diasTomados: number;
  proximoVencimiento?: Date;
  solicitudesPendientes: SolicitudVacacionPermiso[];
  solicitudesRecientes: SolicitudVacacionPermiso[];
  periodos: PeriodoVacaciones[];
}

export interface PeriodoVacaciones {
  año: number;
  diasCorresponden: number;
  diasTomados: number;
  diasVencidos: number;
  diasDisponibles: number;
  fechaVencimiento: Date;
  solicitudesIds: string[];
}

// Configuración de tipos de solicitud
export const CONFIGURACION_TIPOS_SOLICITUD: Record<TipoSolicitud, ConfiguracionTipoSolicitud> = {
  VACACIONES: {
    nombre: 'Vacaciones',
    descripcion: 'Período de descanso anual',
    requiereAprobacion: true,
    descontarVacaciones: true,
    requiereDocumentacion: false,
    color: '#1890ff',
    icon: 'CalendarOutlined'
  },
  PATERNIDAD: {
    nombre: 'Paternidad',
    descripcion: 'Permiso por nacimiento de hijo',
    requiereAprobacion: true,
    descontarVacaciones: false,
    diasMaximos: 5,
    requiereDocumentacion: true,
    color: '#52c41a',
    icon: 'UserOutlined'
  },
  MATERNIDAD: {
    nombre: 'Maternidad',
    descripcion: 'Permiso por maternidad',
    requiereAprobacion: true,
    descontarVacaciones: false,
    diasMaximos: 84,
    requiereDocumentacion: true,
    color: '#eb2f96',
    icon: 'HeartOutlined'
  },
  COMISION: {
    nombre: 'Comisión',
    descripcion: 'Actividades laborales fuera de la oficina',
    requiereAprobacion: true,
    descontarVacaciones: false,
    requiereDocumentacion: false,
    color: '#722ed1',
    icon: 'CarOutlined'
  },
  ENFERMEDAD: {
    nombre: 'Enfermedad',
    descripcion: 'Incapacidad por enfermedad',
    requiereAprobacion: false,
    descontarVacaciones: false,
    requiereDocumentacion: true,
    color: '#fa541c',
    icon: 'MedicineBoxOutlined'
  },
  DUELO_FAMILIAR: {
    nombre: 'Duelo Familiar',
    descripcion: 'Permiso por fallecimiento de familiar',
    requiereAprobacion: true,
    descontarVacaciones: false,
    diasMaximos: 3,
    requiereDocumentacion: true,
    color: '#434343',
    icon: 'HeartTwoTone'
  },
  OTRO_MOTIVO: {
    nombre: 'Otro Motivo',
    descripcion: 'Permiso por motivo personal',
    requiereAprobacion: true,
    descontarVacaciones: false,
    requiereDocumentacion: false,
    color: '#faad14',
    icon: 'QuestionCircleOutlined'
  }
};
