export type TipoNotificacion =
  | 'SOLICITUD_PENDIENTE'
  | 'SOLICITUD_APROBADA'
  | 'SOLICITUD_RECHAZADA'
  | 'RECORDATORIO_APROBACION'
  | 'SOLICITUD_CANCELADA'; 


export interface Notificacion {
  id: string;
  usuarioId: string;
  tipo: TipoNotificacion;
  titulo: string;
  mensaje: string;
  fecha: string;
  leida: boolean;
  enlace?: string;
  prioridad: 'BAJA' | 'MEDIA' | 'ALTA';
}