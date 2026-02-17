export interface Empresa {
  id: string;
  nombre: string;
  rfc?: string;
  telefono?: string;
  emailContacto?: string;
  direccion?: string;
  // Multi-tenant flags
  activa: boolean;
  creadaEn: Date;
  actualizadaEn?: Date;
  // Opcional: dueño o administradores de la empresa (uids)
  adminUserIds?: string[];
}
