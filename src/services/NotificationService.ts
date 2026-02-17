import { 
  collection, 
  addDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  updateDoc,
  doc,
  limit
} from 'firebase/firestore';
import { db } from './firebaseConfig';

export interface Notification {
  id: string;
  tipo: 'SOLICITUD_CREADA' | 'SOLICITUD_APROBADA_JEFE' | 'SOLICITUD_RECHAZADA_JEFE' | 'SOLICITUD_PENDIENTE_RRHH' | 'SOLICITUD_APROBADA_RRHH' | 'SOLICITUD_RECHAZADA_RRHH';
  titulo: string;
  mensaje: string;
  usuarioId: string;
  leida: boolean;
  fechaCreacion: Date;
  metadata?: {
    solicitudId?: string;
    empleadoId?: string;
    empleadoNombre?: string;
    jefeId?: string;
    jefeNombre?: string;
    rrhhId?: string;
    rrhhNombre?: string;
    fechasSolicitud?: string;
    diasSolicitados?: number;
    motivo?: string;
    comentarios?: string;
  };
}

class NotificationService {
  private readonly COLLECTION_NAME = 'notificaciones';

  /**
   * Crear una nueva notificación
   */
  async crearNotificacion(notificacion: Omit<Notification, 'id' | 'fechaCreacion' | 'leida'>): Promise<string> {
    try {
      const nuevaNotificacion = {
        ...notificacion,
        fechaCreacion: new Date(),
        leida: false
      };

      const docRef = await addDoc(collection(db, this.COLLECTION_NAME), nuevaNotificacion);
      console.log('✅ Notificación creada:', docRef.id);
      return docRef.id;
    } catch (error) {
      console.error('Error al crear notificación:', error);
      throw error;
    }
  }

  /**
   * Obtener notificaciones de un usuario
   */
  async obtenerNotificacionesUsuario(userId: string, limite: number = 20): Promise<Notification[]> {
    try {
      const q = query(
        collection(db, this.COLLECTION_NAME),
        where('usuarioId', '==', userId),
        orderBy('fechaCreacion', 'desc'),
        limit(limite)
      );

      const querySnapshot = await getDocs(q);
      const notificaciones: Notification[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        notificaciones.push({
          id: doc.id,
          ...data,
          fechaCreacion: data.fechaCreacion?.toDate() || new Date()
        } as Notification);
      });

      return notificaciones;
    } catch (error) {
      console.error('Error al obtener notificaciones:', error);
      return [];
    }
  }

  /**
   * Marcar notificación como leída
   */
  async marcarComoLeida(notificacionId: string): Promise<void> {
    try {
      await updateDoc(doc(db, this.COLLECTION_NAME, notificacionId), {
        leida: true
      });
    } catch (error) {
      console.error('Error al marcar notificación como leída:', error);
    }
  }

  /**
   * Marcar todas las notificaciones de un usuario como leídas
   */
  async marcarTodasComoLeidas(userId: string): Promise<void> {
    try {
      const q = query(
        collection(db, this.COLLECTION_NAME),
        where('usuarioId', '==', userId),
        where('leida', '==', false)
      );

      const querySnapshot = await getDocs(q);
      const updatePromises = querySnapshot.docs.map(docSnapshot =>
        updateDoc(doc(db, this.COLLECTION_NAME, docSnapshot.id), { leida: true })
      );

      await Promise.all(updatePromises);
    } catch (error) {
      console.error('Error al marcar todas las notificaciones como leídas:', error);
    }
  }

  /**
   * Obtener contador de notificaciones no leídas
   */
  async obtenerContadorNoLeidas(userId: string): Promise<number> {
    try {
      const notificaciones = await this.obtenerNotificacionesUsuario(userId);
      return notificaciones.filter(n => !n.leida).length;
    } catch (error) {
      console.error('Error al obtener contador de no leídas:', error);
      return 0;
    }
  }

  /**
   * Notificar nueva solicitud de vacaciones
   */
  async notificarNuevaSolicitud(solicitud: any, empleado: any, jefe: any, rrhh: any[]): Promise<void> {
    try {
      const fechaInicio = solicitud.fechaInicio instanceof Date ? solicitud.fechaInicio.toLocaleDateString() : new Date(solicitud.fechaInicio).toLocaleDateString();
      const fechaFin = solicitud.fechaFin instanceof Date ? solicitud.fechaFin.toLocaleDateString() : new Date(solicitud.fechaFin).toLocaleDateString();
      
      const metadata = {
        solicitudId: solicitud.id,
        empleadoId: empleado.id,
        empleadoNombre: empleado.nombre || empleado.email,
        fechasSolicitud: `${fechaInicio} - ${fechaFin}`,
        diasSolicitados: solicitud.diasSolicitados,
        motivo: solicitud.motivo
      };

      // Notificar al jefe directo
      if (jefe) {
        await this.crearNotificacion({
          tipo: 'SOLICITUD_CREADA',
          titulo: `Nueva solicitud de ${empleado.nombre || empleado.email}`,
          mensaje: `${empleado.nombre || empleado.email} ha solicitado ${solicitud.diasSolicitados} días de vacaciones del ${fechaInicio} al ${fechaFin}`,
          usuarioId: jefe.id,
          metadata
        });
      }

      // Notificar a RRHH
      for (const rrhhUser of rrhh) {
        await this.crearNotificacion({
          tipo: 'SOLICITUD_CREADA',
          titulo: `Nueva solicitud de ${empleado.nombre || empleado.email}`,
          mensaje: `${empleado.nombre || empleado.email} ha solicitado ${solicitud.diasSolicitados} días de vacaciones del ${fechaInicio} al ${fechaFin}`,
          usuarioId: rrhhUser.id,
          metadata
        });
      }
    } catch (error) {
      console.error('Error al notificar nueva solicitud:', error);
    }
  }

  /**
   * Notificar aprobación por jefe
   */
  async notificarAprobacionJefe(solicitud: any, empleado: any, jefe: any, rrhh: any[]): Promise<void> {
    try {
      const fechaInicio = solicitud.fechaInicio instanceof Date ? solicitud.fechaInicio.toLocaleDateString() : new Date(solicitud.fechaInicio).toLocaleDateString();
      const fechaFin = solicitud.fechaFin instanceof Date ? solicitud.fechaFin.toLocaleDateString() : new Date(solicitud.fechaFin).toLocaleDateString();
      
      const metadata = {
        solicitudId: solicitud.id,
        empleadoId: empleado.id,
        empleadoNombre: empleado.nombre || empleado.email,
        jefeId: jefe.id,
        jefeNombre: jefe.nombre || jefe.email,
        fechasSolicitud: `${fechaInicio} - ${fechaFin}`,
        diasSolicitados: solicitud.diasSolicitados
      };

      // Notificar al empleado
      await this.crearNotificacion({
        tipo: 'SOLICITUD_APROBADA_JEFE',
        titulo: 'Solicitud aprobada por jefe',
        mensaje: `Tu jefe ${jefe.nombre || jefe.email} ha aprobado tu solicitud. Ahora está pendiente de aprobación por RRHH.`,
        usuarioId: empleado.id,
        metadata
      });

      // Notificar a RRHH
      for (const rrhhUser of rrhh) {
        await this.crearNotificacion({
          tipo: 'SOLICITUD_PENDIENTE_RRHH',
          titulo: `Solicitud pendiente de ${empleado.nombre || empleado.email}`,
          mensaje: `${empleado.nombre || empleado.email} tiene una solicitud de ${solicitud.diasSolicitados} días aprobada por jefe, pendiente de tu aprobación.`,
          usuarioId: rrhhUser.id,
          metadata
        });
      }
    } catch (error) {
      console.error('Error al notificar aprobación de jefe:', error);
    }
  }

  /**
   * Notificar aprobación final
   */
  async notificarAprobacionFinal(solicitud: any, empleado: any, rrhh: any): Promise<void> {
    try {
      const fechaInicio = solicitud.fechaInicio instanceof Date ? solicitud.fechaInicio.toLocaleDateString() : new Date(solicitud.fechaInicio).toLocaleDateString();
      const fechaFin = solicitud.fechaFin instanceof Date ? solicitud.fechaFin.toLocaleDateString() : new Date(solicitud.fechaFin).toLocaleDateString();
      
      const metadata = {
        solicitudId: solicitud.id,
        empleadoId: empleado.id,
        empleadoNombre: empleado.nombre || empleado.email,
        rrhhId: rrhh.id,
        rrhhNombre: rrhh.nombre || rrhh.email,
        fechasSolicitud: `${fechaInicio} - ${fechaFin}`,
        diasSolicitados: solicitud.diasSolicitados
      };

      await this.crearNotificacion({
        tipo: 'SOLICITUD_APROBADA_RRHH',
        titulo: '¡Solicitud aprobada!',
        mensaje: `Tu solicitud de vacaciones del ${fechaInicio} al ${fechaFin} ha sido aprobada completamente.`,
        usuarioId: empleado.id,
        metadata
      });
    } catch (error) {
      console.error('Error al notificar aprobación final:', error);
    }
  }

  /**
   * Notificar rechazo por jefe
   */
  async notificarRechazoJefe(solicitud: any, empleado: any, jefe: any): Promise<void> {
    try {
      const fechaInicio = solicitud.fechaInicio instanceof Date ? solicitud.fechaInicio.toLocaleDateString() : new Date(solicitud.fechaInicio).toLocaleDateString();
      const fechaFin = solicitud.fechaFin instanceof Date ? solicitud.fechaFin.toLocaleDateString() : new Date(solicitud.fechaFin).toLocaleDateString();
      
      const metadata = {
        solicitudId: solicitud.id,
        empleadoId: empleado.id,
        empleadoNombre: empleado.nombre || empleado.email,
        jefeId: jefe.id,
        jefeNombre: jefe.nombre || jefe.email,
        fechasSolicitud: `${fechaInicio} - ${fechaFin}`,
        diasSolicitados: solicitud.diasSolicitados
      };

      await this.crearNotificacion({
        tipo: 'SOLICITUD_RECHAZADA_JEFE',
        titulo: 'Solicitud rechazada',
        mensaje: `Tu jefe ${jefe.nombre || jefe.email} ha rechazado tu solicitud de vacaciones.`,
        usuarioId: empleado.id,
        metadata
      });
    } catch (error) {
      console.error('Error al notificar rechazo de jefe:', error);
    }
  }

  /**
   * Notificar rechazo por RRHH
   */
  async notificarRechazoRRHH(solicitud: any, empleado: any, rrhh: any): Promise<void> {
    try {
      const fechaInicio = solicitud.fechaInicio instanceof Date ? solicitud.fechaInicio.toLocaleDateString() : new Date(solicitud.fechaInicio).toLocaleDateString();
      const fechaFin = solicitud.fechaFin instanceof Date ? solicitud.fechaFin.toLocaleDateString() : new Date(solicitud.fechaFin).toLocaleDateString();
      
      const metadata = {
        solicitudId: solicitud.id,
        empleadoId: empleado.id,
        empleadoNombre: empleado.nombre || empleado.email,
        rrhhId: rrhh.id,
        rrhhNombre: rrhh.nombre || rrhh.email,
        fechasSolicitud: `${fechaInicio} - ${fechaFin}`,
        diasSolicitados: solicitud.diasSolicitados
      };

      await this.crearNotificacion({
        tipo: 'SOLICITUD_RECHAZADA_RRHH',
        titulo: 'Solicitud rechazada por RRHH',
        mensaje: `RRHH ha rechazado tu solicitud de vacaciones del ${fechaInicio} al ${fechaFin}.`,
        usuarioId: empleado.id,
        metadata
      });
    } catch (error) {
      console.error('Error al notificar rechazo de RRHH:', error);
    }
  }
}

export const notificationService = new NotificationService();
