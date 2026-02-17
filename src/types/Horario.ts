export interface Horario {
  id: string;
  userId: string;
  ubicacionId?: string;
  diaSemana?: string;
  horaEntrada: string;
  horaSalida: string;
  tieneComida: boolean;
  toleranciaMinutos?: number;
}