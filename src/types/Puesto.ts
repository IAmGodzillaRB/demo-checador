export interface Puesto {
  id: string;
  nombre: string; // Nombre del puesto (e.g., "Gerente", "Analista")
  nivel: number; // Nivel jerárquico (e.g., 1 para CEO, 2 para Gerentes, etc.)
  jefePuestoId?: string; // ID del puesto superior en la jerarquía
  activo: boolean; // Indica si el puesto está activo
}