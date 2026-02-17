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