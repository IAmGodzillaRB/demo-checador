export interface RegistroVacacion {
  id: string;
  userId: string;
  fechaInicio: Date;
  fechaFin: Date;
  diasTomados: number;
  tipo: 'vacaciones';
  observaciones?: string;
  createdAt: Date;
}

export interface VacationUsage {
  disponiblesUsados: number;
  vencidosUsados: number;
  totalUsados: number;
  maximoDisponible: number;
  puedeSolicitar: boolean;
  necesitaVencidos: boolean;
}