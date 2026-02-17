export type TipoSolicitud = 
  | 'VACACIONES'
  | 'PATERNIDAD'
  | 'MATERNIDAD'
  | 'COMISION'
  | 'ENFERMEDAD'
  | 'DUELO_FAMILIAR'
  | 'SIN_GOCE_SUELDO';

export type EstadoSolicitud = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CANCELADA';

export interface ConfiguracionTipoSolicitud {
  nombre: string;
  descripcion: string;
  requiereAprobacion: boolean;
  requiereRRHH?: boolean;
  requiereDireccion?: boolean;
  descontarVacaciones: boolean;
  diasMaximos?: number;
  requiereDocumentacion: boolean;
  color: string;
  icon: string;
}

export interface SolicitudVacacionPermiso {
  id: string;
  folio: string;
  empleadoId: string;
  empleadoNombre: string;
  tipo: TipoSolicitud;
  fechaInicio: Date;
  fechaFin: Date;
  diasSolicitados: number;
  motivo: string;
  documentacion?: string[]; // URLs de Firebase Storage
  estado: EstadoSolicitud;
  fechaSolicitud: Date;
  fechaRespuesta?: Date;
  aprobadoPor?: string;
  comentarios?: string;
  
  // Para medio día (4 horas)
  esMedioDia?: boolean;
  tipoMedioDia?: 'MAÑANA' | 'TARDE'; // 9am-1pm o 2pm-6pm
  
  // Para comisiones con horario específico
  tieneHorarioEspecifico?: boolean;
  horaInicio?: string; // Formato HH:mm
  horaFin?: string; // Formato HH:mm
  
  // Para vacaciones - desglose de días utilizados
  diasVencidosUtilizados?: number;
  diasDisponiblesUtilizados?: number;
  
  // Para aprobaciones parciales
  esAprobacionParcial?: boolean;
  diasAprobados?: number;
  fechasAprobadas?: Date[];
  
  // Para días individuales (no consecutivos)
  diasIndividuales?: Date[];
  
  // Para "Otro Motivo" - manejo de practicantes
  esPracticante?: boolean;
  descontarVacaciones?: boolean;
  
  // Etiqueta de período vacacional calculada al aprobar (PRIMER, SEGUNDO, TERCER, etc.)
  periodoVacacionalLabel?: string;
  periodosAsignados?: number[];
  asignacionesPeriodo?: Array<{ periodo: number; dias: number; detalleId?: string }>;
  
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
  estado: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'CANCELADO';
  fechaRespuesta?: Date;
  fechaVisto?: Date;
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
    requiereRRHH: true,
    descontarVacaciones: true,
    requiereDocumentacion: false,
    color: '#1890ff',
    icon: 'CalendarOutlined'
  },
  PATERNIDAD: {
    nombre: 'Paternidad',
    descripcion: 'Permiso por nacimiento de hijo',
    requiereAprobacion: true,
    requiereRRHH: true,
    descontarVacaciones: false,
    diasMaximos: 5,
    requiereDocumentacion: false,
    color: '#52c41a',
    icon: 'UserOutlined'
  },
  MATERNIDAD: {
    nombre: 'Maternidad',
    descripcion: 'Permiso por maternidad',
    requiereAprobacion: true,
    requiereRRHH: true,
    descontarVacaciones: false,
    diasMaximos: 84,
    requiereDocumentacion: false,
    color: '#eb2f96',
    icon: 'HeartOutlined'
  },
  COMISION: {
    nombre: 'Comisión',
    descripcion: 'Actividades laborales fuera de la oficina',
    requiereAprobacion: true,
    requiereRRHH: true,
    descontarVacaciones: false,
    requiereDocumentacion: false,
    color: '#722ed1',
    icon: 'CarOutlined'
  },
  ENFERMEDAD: {
    nombre: 'Salud',
    descripcion: 'Permiso por motivos de salud',
    requiereAprobacion: true,
    requiereRRHH: true,
    descontarVacaciones: false,
    requiereDocumentacion: true,
    color: '#fa541c',
    icon: 'MedicineBoxOutlined'
  },
  DUELO_FAMILIAR: {
    nombre: 'Duelo Familiar',
    descripcion: 'Permiso por fallecimiento de familiar',
    requiereAprobacion: true,
    requiereRRHH: true,
    descontarVacaciones: false,
    diasMaximos: 3,
    requiereDocumentacion: false,
    color: '#434343',
    icon: 'HeartTwoTone'
  },
  SIN_GOCE_SUELDO: {
    nombre: 'Sin Goce de Sueldo',
    descripcion: 'Permiso sin remuneración económica',
    requiereAprobacion: true,
    requiereRRHH: true,
    descontarVacaciones: false,
    requiereDocumentacion: false,
    color: '#ff7a45',
    icon: 'DollarCircleOutlined'
  }
};
