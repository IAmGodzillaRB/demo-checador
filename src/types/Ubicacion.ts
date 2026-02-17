export interface Ubicacion {
  id: string;
  nombre: string;
  descripcion?: string;
  latitud: number;
  longitud: number;
  radio: number;
  activa: boolean;
  horaEntrada?: string;
  horaSalida?: string;
  tieneComida?: boolean;
  toleranciaDefaultMinutos?: number;
}