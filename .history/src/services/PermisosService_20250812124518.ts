import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  Timestamp,
  writeBatch
} from 'firebase/firestore';
import { db } from '../services/firebaseConfig';
import {
  SolicitudPermiso,
  TipoPermiso,
  EstadoSolicitud,
  FlujoAprobacion,
  ComentarioSolicitud,
  CONFIGURACION_PERMISOS
} from '../types/solicitudPermiso';
import { JerarquiaService } from './JerarquiaService';
import { NotificacionesService } from './NotificacionesService';
import { TipoNotificacion } from '../types/notificaciones';


export class PermisosService {
  private jerarquiaService: JerarquiaService;
  private notificacionesService: NotificacionesService;
  private collectionName = 'solicitudesPermisos';

  constructor(jerarquiaService: JerarquiaService, notificacionesService: NotificacionesService) {
    this.jerarquiaService = jerarquiaService;
    this.notificacionesService = notificacionesService;
  }

  /**
   * Crear una nueva solicitud de permiso
   */
  async crearSolicitud(
    usuarioId: string,
    tipo: TipoPermiso,
    fechaInicio: Date,
    fechaFin: Date,
    motivo: string,
    documentos?: string[],
    esBorrador: boolean = false
  ): Promise<string> {
    try {
      const configuracion = CONFIGURACION_PERMISOS[tipo];

      // Validar días máximos
      if (configuracion.diasMaximos) {
        const diasSolicitados = this.calcularDiasPermiso(fechaInicio, fechaFin);
        if (diasSolicitados > configuracion.diasMaximos) {
          throw new Error(`El permiso de ${tipo} no puede exceder ${configuracion.diasMaximos} días`);
        }
      }

      // Validar documentos requeridos
      if (configuracion.requiereDocumentos && !esBorrador && (!documentos || documentos.length === 0)) {
        throw new Error(`El permiso de ${tipo} requiere documentos adjuntos`);
      }

      // Generar flujo de aprobación
      const flujoAprobacion = esBorrador ? [] : await this.generarFlujoAprobacion(usuarioId, tipo);

      // Crear la solicitud
      const solicitud: Omit<SolicitudPermiso, 'id'> = {
        usuarioSolicitanteId: usuarioId,
        tipo,
        fechaInicio: Timestamp.fromDate(fechaInicio),
        fechaFin: Timestamp.fromDate(fechaFin),
        motivo,
        documentos: documentos || [],
        estado: esBorrador ? 'BORRADOR' : 'ENVIADO',
        flujoAprobacion,
        fechaCreacion: Timestamp.now(),
        fechaUltimaModificacion: Timestamp.now(),
        comentarios: []
      };

      const docRef = await addDoc(collection(db, this.collectionName), solicitud);

      // Si no es borrador, enviar notificaciones
      if (!esBorrador && flujoAprobacion.length > 0) {
        await this.enviarNotificacionNuevaSolicitud(docRef.id, flujoAprobacion[0].aprobadorId);
      }

      return docRef.id;
    } catch (error) {
      console.error('Error al crear solicitud:', error);
      throw error;
    }
  }

  /**
   * Obtener solicitudes por usuario
   */
  async obtenerSolicitudesPorUsuario(usuarioId: string): Promise<SolicitudPermiso[]> {
    try {
      const q = query(
        collection(db, this.collectionName),
        where('usuarioSolicitanteId', '==', usuarioId),
        orderBy('fechaCreacion', 'desc')
      );

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as SolicitudPermiso));
    } catch (error) {
      console.error('Error al obtener solicitudes por usuario:', error);
      throw error;
    }
  }

  /**
   * Obtener solicitudes pendientes de aprobación para un aprobador
   */
  async obtenerSolicitudesPendientesAprobacion(aprobadorId: string): Promise<SolicitudPermiso[]> {
    try {
      const q = query(
        collection(db, this.collectionName),
        where('flujoAprobacion', 'array-contains-any', [{
          aprobadorId: aprobadorId,
          estado: 'PENDIENTE'
        }])
      );

      const querySnapshot = await getDocs(q);
      const solicitudes = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as SolicitudPermiso));

      // Filtrar solo las que realmente están pendientes para este aprobador
      return solicitudes.filter(solicitud =>
        solicitud.flujoAprobacion.some(flujo =>
          flujo.aprobadorId === aprobadorId && flujo.estado === 'PENDIENTE'
        )
      );
    } catch (error) {
      console.error('Error al obtener solicitudes pendientes:', error);
      throw error;
    }
  }
  async obtenerTodasSolicitudes(): Promise<SolicitudPermiso[]> {
    console.log(`[PermisosService] Iniciando obtenerTodasSolicitudes`);
    try {
      const q = query(collection(db, this.collectionName));
      const querySnapshot = await getDocs(q);
      console.log(`[PermisosService] Total de documentos recuperados: ${querySnapshot.size}`);
      const solicitudes = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as SolicitudPermiso));
      console.log(`[PermisosService] Todas las solicitudes recuperadas:`,
        solicitudes.map(s => ({
          id: s.id,
          usuarioSolicitanteId: s.usuarioSolicitanteId,
          estado: s.estado,
          flujoAprobacion: s.flujoAprobacion,
          tipo: s.tipo,
          fechaCreacion: (typeof s.fechaCreacion === 'object' && 'toDate' in s.fechaCreacion)
            ? s.fechaCreacion.toDate().toISOString()
            : s.fechaCreacion,
          fechaInicio: (typeof s.fechaInicio === 'object' && 'toDate' in s.fechaInicio)
            ? s.fechaInicio.toDate().toISOString()
            : s.fechaInicio,
          fechaFin: (typeof s.fechaFin === 'object' && 'toDate' in s.fechaFin)
            ? s.fechaFin.toDate().toISOString()
            : s.fechaFin,
          motivo: s.motivo
        }))
      );
      return solicitudes;
    } catch (error) {
      console.error(`[PermisosService] Error al obtener todas las solicitudes:`, error);
      throw error;
    }
  }
  /**
   * Procesar aprobación/rechazo de una solicitud
   */
  async procesarAprobacion(
    solicitudId: string,
    aprobadorId: string,
    accion: 'APROBADO' | 'RECHAZADO',
    comentario?: string
  ): Promise<void> {
    try {
      const solicitudRef = doc(db, this.collectionName, solicitudId);
      const solicitudDoc = await getDoc(solicitudRef);

      if (!solicitudDoc.exists()) {
        throw new Error('Solicitud no encontrada');
      }

      const solicitud = { id: solicitudDoc.id, ...solicitudDoc.data() } as SolicitudPermiso;

      // Encontrar el paso actual del flujo para este aprobador
      const pasoActualIndex = solicitud.flujoAprobacion.findIndex(
        flujo => flujo.aprobadorId === aprobadorId && flujo.estado === 'PENDIENTE'
      );

      if (pasoActualIndex === -1) {
        throw new Error('No tienes permisos para procesar esta solicitud');
      }

      // Actualizar el paso actual
      const flujoActualizado = [...solicitud.flujoAprobacion];
      flujoActualizado[pasoActualIndex] = {
        ...flujoActualizado[pasoActualIndex],
        estado: accion,
        fechaAccion: Timestamp.now(),
        comentario
      };

      // Determinar el nuevo estado de la solicitud
      let nuevoEstado: EstadoSolicitud;

      if (accion === 'RECHAZADO') {
        nuevoEstado = 'RECHAZADO';
      } else {
        // Verificar si hay más pasos pendientes
        const hayPasosPendientes = flujoActualizado.some(
          (flujo, index) => index > pasoActualIndex && flujo.estado === 'PENDIENTE'
        );

        if (hayPasosPendientes) {
          nuevoEstado = 'EN_REVISION';
        } else {
          nuevoEstado = 'APROBADO';
        }
      }

      // Actualizar la solicitud
      await updateDoc(solicitudRef, {
        flujoAprobacion: flujoActualizado,
        estado: nuevoEstado,
        fechaUltimaModificacion: Timestamp.now()
      });

      // Enviar notificaciones
      await this.enviarNotificacionEstadoActualizado(solicitudId, solicitud.usuarioSolicitanteId, nuevoEstado, comentario);

      // Si hay siguiente aprobador, notificarle
      if (nuevoEstado === 'EN_REVISION') {
        const siguientePaso = flujoActualizado.find(
          (flujo, index) => index > pasoActualIndex && flujo.estado === 'PENDIENTE'
        );
        if (siguientePaso) {
          await this.enviarNotificacionNuevaSolicitud(solicitudId, siguientePaso.aprobadorId);
        }
      }

    } catch (error) {
      console.error('Error al procesar aprobación:', error);
      throw error;
    }
  }

  /**
   * Cancelar una solicitud
   */
  async cancelarSolicitud(solicitudId: string, usuarioId: string): Promise<void> {
    try {
      const solicitudRef = doc(db, this.collectionName, solicitudId);
      const solicitudDoc = await getDoc(solicitudRef);

      if (!solicitudDoc.exists()) {
        throw new Error('Solicitud no encontrada');
      }

      const solicitud = { id: solicitudDoc.id, ...solicitudDoc.data() } as SolicitudPermiso;

      // Verificar que el usuario puede cancelar
      if (solicitud.usuarioSolicitanteId !== usuarioId) {
        throw new Error('No tienes permisos para cancelar esta solicitud');
      }

      // Solo se puede cancelar si está en ciertos estados
      if (!['ENVIADO', 'EN_REVISION'].includes(solicitud.estado)) {
        throw new Error('Esta solicitud no se puede cancelar en su estado actual');
      }

      // Actualizar estado
      await updateDoc(solicitudRef, {
        estado: 'CANCELADO',
        fechaUltimaModificacion: Timestamp.now()
      });

      // Notificar a los aprobadores pendientes
      const aprobadoresPendientes = solicitud.flujoAprobacion
        .filter(flujo => flujo.estado === 'PENDIENTE')
        .map(flujo => flujo.aprobadorId);

      for (const aprobadorId of aprobadoresPendientes) {
        await this.notificacionesService.enviarNotificacion(aprobadorId, 'SOLICITUD_PENDIENTE', {
          solicitudId: solicitudId
        });
      }

    } catch (error) {
      console.error('Error al cancelar solicitud:', error);
      throw error;
    }
  }

  /**
   * Generar flujo de aprobación basado en el tipo de permiso y jerarquía
   */
  private async generarFlujoAprobacion(usuarioId: string, tipo: TipoPermiso): Promise<FlujoAprobacion[]> {
    const configuracion = CONFIGURACION_PERMISOS[tipo];
    const flujo: FlujoAprobacion[] = [];
    let nivel = 1;

    try {
      // 1. Jefe directo (siempre requerido)
      const jefeDirectoId = await this.jerarquiaService.determinarJefeEfectivo({ id: usuarioId } as any);

      if (jefeDirectoId) {
        flujo.push({
          nivel: nivel++,
          aprobadorId: jefeDirectoId,
          tipoAprobador: 'JEFE_DIRECTO',
          estado: 'PENDIENTE',
          plazoMaximo: this.calcularPlazoMaximo(configuracion.plazoAprobacionDias)
        });
      }

      // 2. RRHH (si es requerido)
      if (configuracion.requiereAprobacionRRHH) {
        const rrhhIds = await this.jerarquiaService.obtenerUsuariosRRHH();
        if (rrhhIds.length > 0) {
          flujo.push({
            nivel: nivel++,
            aprobadorId: rrhhIds[0], // Por ahora tomamos el primero
            tipoAprobador: 'RRHH',
            estado: 'PENDIENTE',
            plazoMaximo: this.calcularPlazoMaximo(configuracion.plazoAprobacionDias + 2)
          });
        }
      }

      // 3. Dirección (si es requerido)
      if (configuracion.requiereAprobacionDireccion) {
        const direccionIds = await this.jerarquiaService.obtenerUsuariosDireccion();
        if (direccionIds.length > 0) {
          flujo.push({
            nivel: nivel++,
            aprobadorId: direccionIds[0], // Por ahora tomamos el primero
            tipoAprobador: 'DIRECCION',
            estado: 'PENDIENTE',
            plazoMaximo: this.calcularPlazoMaximo(configuracion.plazoAprobacionDias + 5)
          });
        }
      }

      return flujo;
    } catch (error) {
      console.error('Error al generar flujo de aprobación:', error);
      throw error;
    }
  }

  /**
   * Calcular días de permiso
   */
  private calcularDiasPermiso(fechaInicio: Date, fechaFin: Date): number {
    const timeDiff = fechaFin.getTime() - fechaInicio.getTime();
    return Math.ceil(timeDiff / (1000 * 60 * 60 * 24)) + 1;
  }

  /**
   * Calcular plazo máximo para aprobación
   */
  private calcularPlazoMaximo(diasPlazo: number): Timestamp {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + diasPlazo);
    return Timestamp.fromDate(fecha);
  }

  /**
   * Enviar notificación de nueva solicitud
   */
  private async enviarNotificacionNuevaSolicitud(solicitudId: string, aprobadorId: string): Promise<void> {
    await this.notificacionesService.enviarNotificacion(aprobadorId, 'SOLICITUD_PENDIENTE', {
      solicitudId
    });
  }

  /**
   * Enviar notificación de cambio de estado
   */
  private async enviarNotificacionEstadoActualizado(
    solicitudId: string,
    usuarioId: string,
    nuevoEstado: EstadoSolicitud,
    comentario?: string
  ): Promise<void> {
    let tipo: TipoNotificacion;
    const datos: { solicitudId: string; comentario?: string } = { solicitudId };

    if (nuevoEstado === 'APROBADO') {
      tipo = 'SOLICITUD_APROBADA';
    } else if (nuevoEstado === 'RECHAZADO') {
      tipo = 'SOLICITUD_RECHAZADA';
      if (comentario) datos.comentario = comentario;
    } else {
      return; // No enviar notificación para otros estados
    }

    await this.notificacionesService.enviarNotificacion(usuarioId, tipo, datos);
  }

  /**
   * Obtener solicitud por ID
   */
  async obtenerSolicitudPorId(solicitudId: string): Promise<SolicitudPermiso | null> {
    try {
      const docRef = doc(db, this.collectionName, solicitudId);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        return {
          id: docSnap.id,
          ...docSnap.data()
        } as SolicitudPermiso;
      }

      return null;
    } catch (error) {
      console.error('Error al obtener solicitud:', error);
      throw error;
    }
  }

  /**
   * Actualizar solicitud (solo para borradores)
   */
  async actualizarSolicitud(
    solicitudId: string,
    usuarioId: string,
    updates: Partial<Omit<SolicitudPermiso, 'id'>>
  ): Promise<void> {
    try {
      const solicitudRef = doc(db, this.collectionName, solicitudId);
      const solicitudDoc = await getDoc(solicitudRef);

      if (!solicitudDoc.exists()) {
        throw new Error('Solicitud no encontrada');
      }

      const solicitud = { id: solicitudDoc.id, ...solicitudDoc.data() } as SolicitudPermiso;

      // Verificar permisos
      if (solicitud.usuarioSolicitanteId !== usuarioId) {
        throw new Error('No tienes permisos para editar esta solicitud');
      }

      if (solicitud.estado !== 'BORRADOR') {
        throw new Error('Solo se pueden editar solicitudes en estado borrador');
      }

      // Actualizar
      await updateDoc(solicitudRef, {
        ...updates,
        fechaUltimaModificacion: Timestamp.now()
      });

    } catch (error) {
      console.error('Error al actualizar solicitud:', error);
      throw error;
    }
  }
}