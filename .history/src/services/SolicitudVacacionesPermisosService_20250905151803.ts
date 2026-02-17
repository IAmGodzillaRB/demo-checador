import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
  writeBatch,
  arrayUnion
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import { 
  SolicitudVacacionPermiso, 
  TipoSolicitud, 
  EstadoSolicitud, 
  FlujoAprobacionItem,
  HistorialSolicitudItem,
  DetalleVacacionesUsuario
} from '../types/SolicitudVacacionesPermisos';

export interface OpcionesBusqueda {
  estadoItem?: 'APROBADO' | 'RECHAZADO' | 'PENDIENTE';
  soloVistas?: boolean;
  limite?: number;
  fechaDesde?: Date;
  fechaHasta?: Date;
}

export class SolicitudVacacionesPermisosService {
  private static instance: SolicitudVacacionesPermisosService;
  private collectionName = 'solicitudesVacacionesPermisos';

  static getInstance(): SolicitudVacacionesPermisosService {
    if (!SolicitudVacacionesPermisosService.instance) {
      SolicitudVacacionesPermisosService.instance = new SolicitudVacacionesPermisosService();
    }
    return SolicitudVacacionesPermisosService.instance;
  }

  private convertTimestampToDate(timestamp: any): Date {
    if (timestamp?.toDate) {
      return timestamp.toDate();
    }
    if (timestamp?.seconds) {
      return new Date(timestamp.seconds * 1000);
    }
    if (timestamp instanceof Date) {
      return timestamp;
    }
    return new Date(timestamp);
  }

  private convertSolicitudFromFirestore(data: any): SolicitudVacacionPermiso {
    return {
      ...data,
      fechaInicio: this.convertTimestampToDate(data.fechaInicio),
      fechaFin: this.convertTimestampToDate(data.fechaFin),
      fechaSolicitud: this.convertTimestampToDate(data.fechaSolicitud),
      fechaRespuesta: data.fechaRespuesta ? this.convertTimestampToDate(data.fechaRespuesta) : undefined,
      flujoAprobacion: data.flujoAprobacion?.map((item: any) => ({
        ...item,
        fechaAccion: item.fechaAccion ? this.convertTimestampToDate(item.fechaAccion) : undefined,
        fechaVisto: item.fechaVisto ? this.convertTimestampToDate(item.fechaVisto) : undefined,
        plazoMaximo: item.plazoMaximo ? this.convertTimestampToDate(item.plazoMaximo) : undefined
      })) || [],
      historial: data.historial?.map((item: any) => ({
        ...item,
        fecha: this.convertTimestampToDate(item.fecha)
      })) || [],
      fechasAprobadas: data.fechasAprobadas?.map((fecha: any) => this.convertTimestampToDate(fecha)) || []
    };
  }

  // Método para crear solicitud (versión simplificada para el formulario)
  async crearSolicitudSimple(usuarioId: string, datos: Partial<SolicitudVacacionPermiso>): Promise<string> {
    try {
      const solicitudData = {
        ...datos,
        usuarioId,
        fechaCreacion: Timestamp.now(),
        fechaActualizacion: Timestamp.now(),
        estado: 'PENDIENTE' as const,
        flujoAprobacion: [],
        historial: []
      };

      const docRef = await addDoc(collection(db, 'solicitudesVacacionesPermisos'), solicitudData);
      return docRef.id;
    } catch (error) {
      console.error('Error al crear solicitud:', error);
      throw error;
    }
  }

  async crearSolicitud(solicitud: Omit<SolicitudVacacionPermiso, 'id'>): Promise<string> {
    try {
      const solicitudData = {
        ...solicitud,
        fechaInicio: Timestamp.fromDate(solicitud.fechaInicio),
        fechaFin: Timestamp.fromDate(solicitud.fechaFin),
        fechaSolicitud: Timestamp.fromDate(solicitud.fechaSolicitud),
        fechaRespuesta: solicitud.fechaRespuesta ? Timestamp.fromDate(solicitud.fechaRespuesta) : null,
        flujoAprobacion: solicitud.flujoAprobacion.map(item => ({
          ...item,
          fechaAccion: item.fechaAccion ? Timestamp.fromDate(item.fechaAccion) : null,
          fechaVisto: item.fechaVisto ? Timestamp.fromDate(item.fechaVisto) : null,
          plazoMaximo: item.plazoMaximo ? Timestamp.fromDate(item.plazoMaximo) : null
        })),
        historial: solicitud.historial.map(item => ({
          ...item,
          fecha: Timestamp.fromDate(item.fecha)
        })),
        fechasAprobadas: solicitud.fechasAprobadas?.map(fecha => Timestamp.fromDate(fecha)) || []
      };

      const docRef = await addDoc(collection(db, this.collectionName), solicitudData);
      return docRef.id;
    } catch (error) {
      console.error('Error al crear solicitud:', error);
      throw error;
    }
  }

  async obtenerSolicitud(id: string): Promise<SolicitudVacacionPermiso | null> {
    try {
      const docRef = doc(db, this.collectionName, id);
      const docSnap = await getDoc(docRef);
      
      if (docSnap.exists()) {
        return this.convertSolicitudFromFirestore({ id: docSnap.id, ...docSnap.data() });
      }
      return null;
    } catch (error) {
      console.error('Error al obtener solicitud:', error);
      throw error;
    }
  }

  async getSolicitudesPendientesAprobacion(aprobadorId: string): Promise<SolicitudVacacionPermiso[]> {
    try {
      const q = query(
        collection(db, this.collectionName),
        where('flujoAprobacion', 'array-contains-any', [
          { aprobadorId, estado: 'PENDIENTE' }
        ]),
        orderBy('fechaSolicitud', 'desc')
      );

      const querySnapshot = await getDocs(q);
      const solicitudes: SolicitudVacacionPermiso[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        const solicitud = this.convertSolicitudFromFirestore({ id: doc.id, ...data });
        
        // Verificar que realmente tiene un item pendiente para este aprobador
        const tienePendiente = solicitud.flujoAprobacion.some(
          item => item.aprobadorId === aprobadorId && item.estado === 'PENDIENTE'
        );
        
        if (tienePendiente) {
          solicitudes.push(solicitud);
        }
      });

      return solicitudes;
    } catch (error) {
      console.error('Error al obtener solicitudes pendientes:', error);
      return [];
    }
  }

  async getSolicitudesPorAprobador(
    aprobadorId: string, 
    opciones: OpcionesBusqueda = {}
  ): Promise<SolicitudVacacionPermiso[]> {
    try {
      let q = query(
        collection(db, this.collectionName),
        orderBy('fechaSolicitud', 'desc')
      );

      if (opciones.limite) {
        q = query(q, limit(opciones.limite));
      }

      const querySnapshot = await getDocs(q);
      const solicitudes: SolicitudVacacionPermiso[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        const solicitud = this.convertSolicitudFromFirestore({ id: doc.id, ...data });
        
        // Filtrar por aprobador
        const tieneAprobador = solicitud.flujoAprobacion.some(
          item => item.aprobadorId === aprobadorId
        );
        
        if (!tieneAprobador) return;

        // Aplicar filtros
        if (opciones.estadoItem) {
          const tieneEstado = solicitud.flujoAprobacion.some(
            item => item.aprobadorId === aprobadorId && item.estado === opciones.estadoItem
          );
          if (!tieneEstado) return;
        }

        if (opciones.soloVistas) {
          const tieneVisto = solicitud.flujoAprobacion.some(
            item => item.aprobadorId === aprobadorId && item.fechaVisto
          );
          if (!tieneVisto) return;
        }

        solicitudes.push(solicitud);
      });

      return solicitudes;
    } catch (error) {
      console.error('Error al obtener solicitudes por aprobador:', error);
      return [];
    }
  }

  async procesarSolicitud(
    solicitudId: string,
    accion: 'APROBADA' | 'RECHAZADA',
    aprobadorId: string,
    comentarios?: string,
    fechasAprobadas?: Date[]
  ): Promise<void> {
    try {
      const solicitud = await this.obtenerSolicitud(solicitudId);
      if (!solicitud) throw new Error('Solicitud no encontrada');

      const batch = writeBatch(db);
      const solicitudRef = doc(db, this.collectionName, solicitudId);

      // Actualizar el flujo de aprobación
      const flujoActualizado = solicitud.flujoAprobacion.map(item => {
        if (item.aprobadorId === aprobadorId && item.estado === 'PENDIENTE') {
          return {
            ...item,
            estado: accion === 'APROBADA' ? 'APROBADO' : 'RECHAZADO',
            fechaAccion: new Date(),
            comentario: comentarios
          };
        }
        return item;
      });

      // Determinar el estado general de la solicitud
      let estadoGeneral: EstadoSolicitud = 'EN_REVISION';
      const todosProcesados = flujoActualizado.every(item => item.estado !== 'PENDIENTE');
      const algunoRechazado = flujoActualizado.some(item => item.estado === 'RECHAZADO');

      if (todosProcesados) {
        estadoGeneral = algunoRechazado ? 'RECHAZADO' : 'APROBADO';
      }

      // Agregar al historial
      const nuevoHistorial: HistorialSolicitudItem = {
        fecha: new Date(),
        accion: accion === 'APROBADA' ? 'Aprobada' : 'Rechazada',
        usuarioId: aprobadorId,
        usuarioNombre: 'Usuario', // Aquí deberías obtener el nombre real
        comentario: comentarios
      };

      const updateData: any = {
        flujoAprobacion: flujoActualizado.map(item => ({
          ...item,
          fechaAccion: item.fechaAccion ? Timestamp.fromDate(item.fechaAccion) : null,
          fechaVisto: item.fechaVisto ? Timestamp.fromDate(item.fechaVisto) : null,
          plazoMaximo: item.plazoMaximo ? Timestamp.fromDate(item.plazoMaximo) : null
        })),
        estado: estadoGeneral,
        historial: arrayUnion({
          ...nuevoHistorial,
          fecha: Timestamp.fromDate(nuevoHistorial.fecha)
        })
      };

      if (accion === 'APROBADA' && fechasAprobadas) {
        updateData.fechasAprobadas = fechasAprobadas.map(fecha => Timestamp.fromDate(fecha));
        updateData.diasAprobados = fechasAprobadas.length;
      }

      if (estadoGeneral !== 'EN_REVISION') {
        updateData.fechaRespuesta = Timestamp.fromDate(new Date());
        updateData.aprobadoPor = aprobadorId;
        if (comentarios) {
          updateData.comentarios = comentarios;
        }
      }

      batch.update(solicitudRef, updateData);
      await batch.commit();
    } catch (error) {
      console.error('Error al procesar solicitud:', error);
      throw error;
    }
  }

  async marcarComoVisto(solicitudId: string, aprobadorId: string): Promise<void> {
    try {
      const solicitud = await this.obtenerSolicitud(solicitudId);
      if (!solicitud) throw new Error('Solicitud no encontrada');

      const flujoActualizado = solicitud.flujoAprobacion.map(item => {
        if (item.aprobadorId === aprobadorId && !item.fechaVisto) {
          return {
            ...item,
            fechaVisto: new Date()
          };
        }
        return item;
      });

      const solicitudRef = doc(db, this.collectionName, solicitudId);
      await updateDoc(solicitudRef, {
        flujoAprobacion: flujoActualizado.map(item => ({
          ...item,
          fechaAccion: item.fechaAccion ? Timestamp.fromDate(item.fechaAccion) : null,
          fechaVisto: item.fechaVisto ? Timestamp.fromDate(item.fechaVisto) : null,
          plazoMaximo: item.plazoMaximo ? Timestamp.fromDate(item.plazoMaximo) : null
        }))
      });
    } catch (error) {
      console.error('Error al marcar como visto:', error);
      throw error;
    }
  }

  async getSolicitudesEmpleado(empleadoId: string): Promise<SolicitudVacacionPermiso[]> {
    try {
      const q = query(
        collection(db, this.collectionName),
        where('empleadoId', '==', empleadoId),
        orderBy('fechaSolicitud', 'desc')
      );

      const querySnapshot = await getDocs(q);
      const solicitudes: SolicitudVacacionPermiso[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        solicitudes.push(this.convertSolicitudFromFirestore({ id: doc.id, ...data }));
      });

      return solicitudes;
    } catch (error) {
      console.error('Error al obtener solicitudes del empleado:', error);
      return [];
    }
  }

  async getDetalleVacacionesUsuario(usuarioId: string): Promise<{
    diasDisponibles: number;
    diasVencidos: number;
    diasUsados: number;
    diasPendientes: number;
  }> {
    try {
      // Aquí deberías implementar la lógica para calcular los días de vacaciones
      // Por ahora retorno valores por defecto
      return {
        diasDisponibles: 15,
        diasVencidos: 5,
        diasUsados: 10,
        diasPendientes: 3
      };
    } catch (error) {
      console.error('Error al obtener detalle de vacaciones:', error);
      return {
        diasDisponibles: 0,
        diasVencidos: 0,
        diasUsados: 0,
        diasPendientes: 0
      };
    }
  }

  // Método para obtener balance de vacaciones
  async getBalanceVacaciones(usuarioId: string): Promise<{ disponibles: number; vencidos: number }> {
    try {
      // Implementar lógica para calcular balance real
      // Por ahora retorno valores por defecto
      return {
        disponibles: 15,
        vencidos: 5
      };
    } catch (error) {
      console.error('Error al obtener balance de vacaciones:', error);
      return {
        disponibles: 0,
        vencidos: 0
      };
    }
  }

  // Método para actualizar solicitud
  async actualizarSolicitud(solicitudId: string, datos: Partial<SolicitudVacacionPermiso>): Promise<void> {
    try {
      const solicitudRef = doc(db, 'solicitudesVacacionesPermisos', solicitudId);
      await updateDoc(solicitudRef, {
        ...datos,
        fechaActualizacion: Timestamp.now()
      });
    } catch (error) {
      console.error('Error al actualizar solicitud:', error);
      throw error;
    }
  }

}

export const solicitudVacacionesPermisosService = SolicitudVacacionesPermisosService.getInstance();
