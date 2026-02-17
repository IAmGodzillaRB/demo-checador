import { User } from "./User";

// Re-exportar la interfaz User para mantener compatibilidad
export type { User };

// Subcolección: users/{userId}/vacaciones/datos
export interface DatosVacaciones {
  fechaIngreso: Date;
  diasDisponibles: number;
  diasTomados: number;
  diasVencidos: number;
  ultimaActualizacion: Date;
}

// Subcolección: users/{userId}/vacaciones/solicitud_{timestamp}
export interface SolicitudVacaciones {
  id: string;
  empleadoId: string;
  fechaInicio: Date;
  fechaFin: Date;
  diasSolicitados: number;
  diasHabiles: number; // Excluyendo fines de semana/festivos
  motivo?: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada' | 'cancelada';
  fechaSolicitud: Date;
  fechaRespuesta?: Date;
  aprobadoPor?: string; // userId del supervisor/RH
  comentarios?: string;
  
  // Para el cálculo
  periodosAfectados: {
    año: number;
    diasUtilizados: number;
  }[];
  
  // Historial
  historial: {
    fecha: Date;
    accion: string;
    usuario: string;
    comentario?: string;
  }[];
}

// Subcolección: users/{userId}/vacaciones/historial
export interface HistorialVacaciones {
  periodos: {
    año: number;
    diasCorresponden: number;
    diasTomados: number;
    diasVencidos: number;
    fechaVencimiento: Date;
    solicitudesIds: string[];
  }[];
  
  resumenActual: {
    totalAcumuladas: number;
    totalTomadas: number;
    totalDisponibles: number;
    totalVencidas: number;
    ultimaActualizacion: Date;
  };
}

// Interfaces para formularios y UI
export interface FormularioSolicitud {
  fechaInicio: Date;
  fechaFin: Date;
  motivo: string;
  // Auto-calculado:
  diasSolicitados: number;
  diasDisponibles: number;
  periodosAfectados: Array<{año: number, diasUtilizados: number}>;
}

// Interfaces para cálculos y validaciones
export interface VacationUsage {
  disponiblesUsados: number;
  vencidosUsados: number;
  adelantoSolicitado: number;
  totalUsados: number;
  maximoDisponible: number;
  maximoConAdelanto: number;
  puedeSolicitar: boolean;
  necesitaVencidos: boolean;
  necesitaAdelanto: boolean;
  detalleUso: {
    disponibles: number;
    vencidos: number;
    adelanto: number;
    proximoPeriodoDisponible: number;
  };
}

export interface PeriodoVacaciones {
  año: number;
  diasPorAño: number;
  finAñoLaboral: string;
  fechaVencimiento: string;
  estaVencido: boolean;
  diasUsados: number;
  diasTomados: number;
  detallesDiasTomados: DetalleDiaTomado[];
  esAnteriorA2022?: boolean;
  // Vacaciones proporcionales (política de empresa)
  vacacionesProporcionales?: {
    disponibleA6Meses: number; // Días disponibles a los 6 meses (50% del total anual)
    fechaDisponibilidad6Meses: string; // Fecha cuando se pueden tomar (6 meses después del ingreso)
    usadosAntesDel6Meses: number; // Días ya usados antes de completar 6 meses
    usadosEntre6MesesYAño: number; // Días usados entre 6 meses y año completo
  };
}

export interface DetalleDiaTomado {
  fecha: string;
  diasTomados: number;
}

export interface VacationBalance {
  id?: string;
  userId: string;
  year: number;
  fechaInicioPeriodo: Date;
  fechaFinPeriodo: Date;
  fechaVencimiento: Date;
  diasCorresponden: number;
  diasDisponibles: number;
  diasTomados: number;
  diasVencidos: number;
  ajusteManual?: number;
  motivoAjuste?: string;
  fechaAjuste?: Date;
  adjustedBy?: string;
  status: 'activo' | 'vencido' | 'usado';
  createdAt: Date;
  updatedAt: Date;
}

export interface VacationPeriodSummary {
  year: number;
  fechaInicioPeriodo: Date;
  fechaFinPeriodo: Date;
  fechaVencimiento: Date;
  diasCorresponden: number;
  diasDisponibles: number;
  diasTomados: number;
  diasVencidos: number;
  status: 'activo' | 'vencido' | 'usado';
  ajusteManual?: number;
  motivoAjuste?: string;
}

export interface AjusteSaldo {
  nuevoSaldo: number;
  motivo: string;
}

// Interfaces para reportes y estadísticas
export interface EstadisticasVacaciones {
  totalEmpleados: number;
  solicitudesPendientes: number;
  solicitudesAprobadas: number;
  solicitudesRechazadas: number;
  promedioDiasDisponibles: number;
  vencimientosProximos: number;
}

export interface VencimientoProximo {
  userId: string;
  nombre: string;
  diasVencidos: number;
  fechaVencimiento: Date;
  diasRestantes: number;
}

// Tipos para filtros y búsquedas
export interface FiltroSolicitudes {
  estado?: 'pendiente' | 'aprobada' | 'rechazada' | 'cancelada';
  fechaInicio?: Date;
  fechaFin?: Date;
  empleadoId?: string;
  aprobadoPor?: string;
}

// Constantes para el sistema
export const DIAS_VACACIONES_POR_DEFECTO = 12;

/**
 * REFORMA "VACACIONES DIGNAS" - LEY FEDERAL DEL TRABAJO
 * 
 * Fecha de entrada en vigor: 1 enero 2023
 * Publicada en DOF: 27 diciembre 2022
 * 
 * CAMBIO PRINCIPAL:
 * - PERÍODOS ANTES de 2023: Mínimo 6 días en el primer año
 * - PERÍODOS DESDE 2023: Mínimo 12 días en el primer año
 * 
 * IMPORTANTE: La reforma NO es retroactiva pero SÍ aplica para TODOS los trabajadores
 * desde 2023, independientemente de cuándo ingresaron.
 * 
 * Ejemplo: Empleado que ingresó en 2021:
 * - Período 2022-2023 (año 1): 6 días (ley anterior)
 * - Período 2023-2024 (año 2): 14 días (ley nueva: 12 + 2 por segundo año)
 * - Período 2024-2025 (año 3): 16 días (ley nueva)
 */

// Tabla de vacaciones ANTES de la reforma (empleados que ingresaron antes del 1 enero 2023)
export const DIAS_VACACIONES_ANTIGUEDAD_PRE_2023 = {
  1: 6,   // 1 año
  2: 8,   // 2 años
  3: 10,  // 3 años
  4: 12,  // 4 años
  5: 14,  // 5 años
  6: 16,  // 6-10 años
  7: 16,  // 6-10 años
  8: 16,  // 6-10 años
  9: 16,  // 6-10 años
  10: 16, // 6-10 años
  11: 18, // 11-15 años
  12: 18, // 11-15 años
  13: 18, // 11-15 años
  14: 18, // 11-15 años
  15: 18, // 11-15 años
  16: 20, // 16-20 años
  17: 20, // 16-20 años
  18: 20, // 16-20 años
  19: 20, // 16-20 años
  20: 20, // 16-20 años
  21: 22, // 21-25 años
  22: 22, // 21-25 años
  23: 22, // 21-25 años
  24: 22, // 21-25 años
  25: 22, // 21-25 años
  26: 24, // 26-30 años
  27: 24, // 26-30 años
  28: 24, // 26-30 años
  29: 24, // 26-30 años
  30: 24  // 26-30 años
};

// Tabla de vacaciones DESPUÉS de la reforma (empleados que ingresaron desde el 1 enero 2023)
export const DIAS_VACACIONES_ANTIGUEDAD_POST_2023 = {
  1: 12,  // 1 año
  2: 14,  // 2 años
  3: 16,  // 3 años
  4: 18,  // 4 años
  5: 20,  // 5 años
  6: 22,  // 6-10 años
  7: 22,  // 6-10 años
  8: 22,  // 6-10 años
  9: 22,  // 6-10 años
  10: 22, // 6-10 años
  11: 24, // 11-15 años
  12: 24, // 11-15 años
  13: 24, // 11-15 años
  14: 24, // 11-15 años
  15: 24, // 11-15 años
  16: 26, // 16-20 años
  17: 26, // 16-20 años
  18: 26, // 16-20 años
  19: 26, // 16-20 años
  20: 26, // 16-20 años
  21: 28, // 21-25 años
  22: 28, // 21-25 años
  23: 28, // 21-25 años
  24: 28, // 21-25 años
  25: 28, // 21-25 años
  26: 30, // 26-30 años
  27: 30, // 26-30 años
  28: 30, // 26-30 años
  29: 30, // 26-30 años
  30: 30  // 26-30 años
};

// Tabla legacy para compatibilidad (usa la nueva)
export const DIAS_VACACIONES_ANTIGUEDAD = DIAS_VACACIONES_ANTIGUEDAD_POST_2023;