// types/Vacaciones.ts
export interface RegistroVacacion {
  id?: string;
  userId: string;
  fechaInicio: Date;
  fechaFin: Date;
  diasTomados: number;
  tipo: 'vacaciones';
  observaciones?: string;
  createdAt: Date;
  status: 'aprobado' | 'pendiente' | 'rechazado';
  aprobadoPor?: string;
}

export interface VacationUsage {
  disponiblesUsados: number;
  vencidosUsados: number;
  adelantoSolicitado: number;        // 🆕 Nuevo campo
  totalUsados: number;
  maximoDisponible: number;
  maximoConAdelanto: number;         // 🆕 Máximo incluyendo adelanto del siguiente período
  puedeSolicitar: boolean;
  necesitaVencidos: boolean;
  necesitaAdelanto: boolean;         // 🆕 Nueva validación
  detalleUso: {                      // 🆕 Detalle del uso para mostrar al usuario
    disponibles: number;
    vencidos: number;
    adelanto: number;
    proximoPeriodoDisponible: number; // Días que tendrá el próximo año
  };
}

export interface VacationPeriod {
  year: number;
  inicio: Date;
  fin: Date;
  vencimiento: Date;
  diasCorresponden: number;
  diasTomados: number;
  disponibles: number;
  estaVencido: boolean;
  estado: 'vencido' | 'disponible' | 'usado';
}

// src/types/vacation.ts
export interface VacationBalance {
  id?: string;
  userId: string;
  year: number; // Año del periodo (1, 2, 3...)
  fechaInicioPeriodo: Date;
  fechaFinPeriodo: Date;
  fechaVencimiento: Date;
  diasCorresponden: number; // Calculado automáticamente
  diasDisponibles: number; // Ajustable manualmente
  diasTomados: number; // Suma de registros
  diasVencidos: number; // Calculado automáticamente
  ajusteManual?: number; // Diferencia del ajuste (+/-)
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