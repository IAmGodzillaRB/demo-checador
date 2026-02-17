import { collection, addDoc, getDocs, query, where } from 'firebase/firestore';
import { getMessaging, getToken } from 'firebase/messaging';
import { db } from './firebaseConfig';
import { Notificacion, TipoNotificacion } from '../types/notificaciones';

export class NotificacionesService {
  async enviarNotificacion(usuarioId: string, tipo: TipoNotificacion, datos: any): Promise<void> {
    const notificacion: Notificacion = {
      id: this.generarId(),
      usuarioId,
      tipo,
      titulo: this.generarTitulo(tipo, datos),
      mensaje: this.generarMensaje(tipo, datos),
      fecha: new Date().toISOString(),
      leida: false,
      enlace: this.generarMensaje(tipo, datos),
      prioridad: this.determinarPrioridad(tipo),
    };

    await this.guardarNotificacion(notificacion);
    await this.enviarPush(usuarioId, notificacion);
  }

  private generarTitulo(tipo: TipoNotificacion, _datos: any): string {
    const titulos = {
      SOLICITUD_PENDIENTE: 'Nueva solicitud de permiso pendiente',
      SOLICITUD_APROBADA: 'Tu solicitud ha sido aprobada',
      SOLICITUD_RECHAZADA: 'Tu solicitud ha sido rechazada',
      RECORDATORIO_APROBACION: 'Recordatorio: Solicitud pendiente de aprobación',
      SOLICITUD_CANCELADA: 'Solicitud cancelada',
    };
    return titulos[tipo] || 'Notificación';
  }

  private generarMensaje(tipo: TipoNotificacion, datos: any): string {
    const mensajes = {
      SOLICITUD_PENDIENTE: `Tienes una nueva solicitud de permiso (#${datos.solicitudId}) pendiente de revisión.`,
      SOLICITUD_APROBADA: `Tu solicitud de permiso (#${datos.solicitudId}) ha sido aprobada.`,
      SOLICITUD_RECHAZADA: `Tu solicitud de permiso (#${datos.solicitudId}) ha sido rechazada. ${datos.comentario || ''}`,
      RECORDATORIO_APROBACION: `Tienes una solicitud de permiso (#${datos.solicitudId}) pendiente de aprobar.`,
      SOLICITUD_CANCELADA: `Tu solicitud de permiso (#${datos.solicitudId}) ha sido cancelada por el solicitante.`,
    };
    return mensajes[tipo] || 'Nueva notificación';
  }

  private determinarPrioridad(tipo: TipoNotificacion): 'BAJA' | 'MEDIA' | 'ALTA' {
    const prioridades = {
      SOLICITUD_PENDIENTE: 'ALTA',
      SOLICITUD_APROBADA: 'MEDIA',
      SOLICITUD_RECHAZADA: 'ALTA',
      RECORDATORIO_APROBACION: 'ALTA',
      SOLICITUD_CANCELADA: 'MEDIA',
    };
    return (prioridades[tipo] as 'BAJA' | 'MEDIA' | 'ALTA') || 'MEDIA';
  }

  private generarId(): string {
    return Date.now().toString() + Math.random().toString(36).substr(2, 9);
  }

  private async guardarNotificacion(notificacion: Notificacion): Promise<void> {
    await addDoc(collection(db, 'notifications'), notificacion);
  }

  private async enviarPush(usuarioId: string, notificacion: Notificacion): Promise<void> {
    try {
      const userQuery = await getDocs(
        query(collection(db, 'users'), where('__name__', '==', usuarioId))
      );
      if (userQuery.empty) return;
      const user = userQuery.docs[0].data();
      const fcmToken = user.fcmToken;

      if (!fcmToken) return;

      const messaging = getMessaging();
      const token = await getToken(messaging);
      await fetch('https://fcm.googleapis.com/fcm/send', {
        method: 'POST',
        headers: {
          Authorization: `key=YOUR_FCM_SERVER_KEY`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: fcmToken,
          notification: {
            title: notificacion.titulo,
            body: notificacion.mensaje,
            data: { url: notificacion.enlace },
          },
        }),
      });
    } catch (error) {
      console.error('Error enviando notificación push:', error);
    }
  }
}