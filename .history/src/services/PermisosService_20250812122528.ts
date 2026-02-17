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
      console.log(`[PermisosService] Creando solicitud para usuarioId: ${usuarioId}, tipo: ${tipo}, esBorrador: ${esBorrador}`);
      const configuracion = CONFIGURACION_PERMISOS[tipo];

      // Validar días máximos
      if (configuracion.diasMaximos) {
        const diasSolicitados = this.calcularDiasPermiso(fechaInicio, fechaFin);
        console.log(`[PermisosService] Días solicitados: ${diasSolicitados}, máximo permitido: ${configuracion.diasMaximos}`);
        if (diasSolicitados > configuracion.diasMaximos) {
          throw new Error(`El permiso de ${tipo} no puede exceder ${configuracion.diasMaximos} días`);
        }
      }

      // Validar documentos requeridos
      if (configuracion.requiereDocumentos && !esBorrador && (!documentos || documentos.length === 0)) {
        console.log(`[PermisosService] Error: Se requieren documentos para tipo ${tipo}`);
        throw new Error(`El permiso de ${tipo} requiere documentos adjuntos`);
      }

      // Generar flujo de aprobación
      const flujoAprobacion = esBorrador ? [] : await this.generarFlujoAprobacion(usuarioId, tipo);
      console.log(`[PermisosService] Flujo de aprobación generado:`, flujoAprobacion);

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
      console.log(`[PermisosService] Solicitud creada con ID: ${docRef.id}`);

      // Si no es borrador, enviar notificaciones
      if (!esBorrador && flujoAprobacion.length > 0) {
        await this.enviarNotificacionNuevaSolicitud(docRef.id, flujoAprobacion[0].aprobadorId);
        console.log(`[PermisosService] Notificación enviada al aprobador: ${flujoAprobacion[0].aprobadorId}`);
      }

      return docRef.id;
    } catch (error) {
      console.error(`[PermisosService] Error al crear solicitud para usuarioId ${usuarioId}:`, error);
      throw error;
    }
  }

  /**
   * Obtener solicitudes por usuario
   */
  async obtenerSolicitudesPorUsuario(usuarioId: string): Promise<SolicitudPermiso[]> {
    try {
      console.log(`[PermisosService] Obteniendo solicitudes para usuarioId: ${usuarioId}`);
      const q = query(
        collection(db, this.collectionName),
        where('usuarioSolicitanteId', '==', usuarioId),
        orderBy('fechaCreacion', 'desc')
      );

      const querySnapshot = await getDocs(q);
      const solicitudes = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as SolicitudPermiso));
      console.log(`[PermisosService] Solicitudes recuperadas para usuarioId ${usuarioId}:`, 
        solicitudes.map(s => ({
          id: s.id,
          usuarioSolicitanteId: s.usuarioSolicitanteId,
          estado: s.estado,
          tipo: s.tipo,
          fechaCreacion: s.fechaCreacion.toDate().toISOString(),
          flujoAprobacion: s.flujoAprobacion
        }))
      );
      return solicitudes;
    } catch (error) {
      console.error(`[PermisosService] Error al obtener solicitudes por usuario ${usuarioId}:`, error);
      throw error;
    }
  }

  /**
   * Obtener solicitudes pendientes de aprobación para un aprobador
   */
  async obtenerSolicitudesPendientesAprobacion(aprobadorId: string): Promise<SolicitudPermiso[]> {
    console.log(`[PermisosService] Iniciando obtenerSolicitudesPendientesAprobacion para aprobadorId: ${aprobadorId}`);
    try {
      const q = query(
        collection(db, this.collectionName),
        where('flujoAprobacion', 'array-contains-any', [{
          aprobadorId: aprobadorId,
          estado: 'PENDIENTE'
        }])
      );
      console.log(`[PermisosService] Ejecutando consulta Firestore con filtro array-contains-any para aprobadorId: ${aprobadorId}, estado: PENDIENTE`);

      const querySnapshot = await getDocs(q);
      console.log(`[PermisosService] Total de documentos recuperados: ${querySnapshot.size}`);
      
      const solicitudes = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as SolicitudPermiso));
      console.log(`[PermisosService] Solicitudes recuperadas desde Firestore:`, 
        solicitudes.map(s => ({
          id: s.id,
          usuarioSolicitanteId: s.usuarioSolicitanteId,
          estado: s.estado,
          flujoAprobacion: s.flujoAprobacion.map(flujo => ({
            nivel: flujo.nivel,
            aprobadorId: flujo.aprobadorId,
            tipoAprobador: flujo.tipoAprobador,
            estado: flujo.estado,
            plazoMaximo: flujo.plazoMaximo ? flujo.plazoMaximo.toDate().toISOString() : null,
            comentario: flujo.comentario
          })),
          tipo: s.tipo,
          fechaCreacion: s.fechaCreacion.toDate().toISOString(),
          fechaInicio: s.fechaInicio.toDate().toISOString(),
          fechaFin: s.fechaFin.toDate().toISOString(),
          motivo: s.motivo
        }))
      );

      // Filtrar solo las que realmente están pendientes para este aprobador
      const solicitudesFiltradas = solicitudes.filter(solicitud => {
        const pasoPendiente = solicitud.flujoAprobacion.some(flujo => {
          const matches = flujo.aprobadorId.trim() === aprobadorId.trim() && 
                         flujo.estado.trim().toUpperCase() === 'PENDIENTE';
          console.log(`[PermisosService] Evaluando solicitud ${solicitud.id}, paso:`, {
            aprobadorId: flujo.aprobadorId,
            estado: flujo.estado,
            matches
          });
          return matches;
        });
        console.log(`[PermisosService] Evaluando solicitud ${solicitud.id}: pasoPendiente = ${pasoPendiente}`);
        return pasoPendiente;
      });
      console.log(`[PermisosService] Solicitudes después de filtro en cliente:`, 
        solicitudesFiltradas.map(s => ({
          id: s.id,
          usuarioSolicitanteId: s.usuarioSolicitanteId,
          estado: s.estado,
          flujoAprobacion: s.flujoAprobacion
        }))
      );

      return solicitudesFiltradas;
    } catch (error) {
      console.error(`[PermisosService] Error al obtener solicitudes pendientes para aprobadorId ${aprobadorId}:`, error);
      throw error;
    }
  }

  /**
   * Obtener todas las solicitudes (para depuración)
   */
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
          flujoAprobacion: s.flujoAprobacion.map(flujo => ({
            nivel: flujo.nivel,
            aprobadorId: flujo.aprobadorId,
            tipoAprobador: flujo.tipoAprobador,
            estado: flujo.estado,
            plazoMaximo: flujo.plazoMaximo ? flujo.plazoMaximo.toDate().toISOString() : null,
            comentario: flujo.comentario
          })),
          tipo: s.tipo,
          fechaCreacion: s.fechaCreacion.toDate().toISOString(),
          fechaInicio: s.fechaInicio.toDate().toISOString(),
          fechaFin: s.fechaFin.toDate().toISOString(),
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
      console.log(`[PermisosService] Procesando acción ${accion} para solicitudId: ${solicitudId}, aprobadorId: ${aprobadorId}`);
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
      console.log(`[PermisosService] Solicitud ${solicitudId} actualizada a estado: ${nuevoEstado}`);

      // Enviar notificaciones
      await this.enviarNotificacionEstadoActualizado(solicitudId, solicitud.usuarioSolicitanteId, nuevoEstado, comentario);

      // Si hay siguiente aprobador, notificarle
      if (nuevoEstado === 'EN_REVISION') {
        const siguientePaso = flujoActualizado.find(
          (flujo, index) => index > pasoActualIndex && flujo.estado === 'PENDIENTE'
        );
        if (siguientePaso) {
          await this.enviarNotificacionNuevaSolicitud(solicitudId, siguientePaso.aprobadorId);
          console.log(`[PermisosService] Notificación enviada al siguiente aprobador: ${siguientePaso.aprobadorId}`);
        }
      }
    } catch (error) {
      console.error(`[PermisosService] Error al procesar acción ${accion} para solicitudId ${solicitudId}:`, error);
      throw error;
    }
  }

  /**
   * Cancelar una solicitud
   */
  async cancelarSolicitud(solicitudId: string, usuarioId: string): Promise<void> {
    try {
      console.log(`[PermisosService] Cancelando solicitudId: ${solicitudId} para usuarioId: ${usuarioId}`);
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
      console.log(`[PermisosService] Solicitud ${solicitudId} cancelada`);

      // Notificar a los aprobadores pendientes
      const aprobadoresPendientes = solicitud.flujoAprobacion
        .filter(flujo => flujo.estado === 'PENDIENTE')
        .map(flujo => flujo.aprobadorId);

      for (const aprobadorId of aprobadoresPendientes) {
        await this.notificacionesService.enviarNotificacion(aprobadorId, 'SOLICITUD_PENDIENTE', {
          solicitudId: solicitudId
        });
        console.log(`[PermisosService] Notificación de cancelación enviada a aprobador: ${aprobadorId}`);
      }
    } catch (error) {
      console.error(`[PermisosService] Error al cancelar solicitud ${solicitudId}:`, error);
      throw error;
    }
  }

  /**
   * Generar flujo de aprobación basado en el tipo de permiso y jerarquía
   */
  private async generarFlujoAprobacion(usuarioId: string, tipo: TipoPermiso): Promise<FlujoAprobacion[]> {
    console.log(`[PermisosService] Generando flujo de aprobación para usuarioId: ${usuarioId}, tipo: ${tipo}`);
    const configuracion = CONFIGURACION_PERMISOS[tipo];
    const flujo: FlujoAprobacion[] = [];
    let nivel = 1;

    try {
      // 1. Jefe directo (siempre requerido)
      const jefeDirectoId = await this.jerarquiaService.determinarJefeEfectivo({ id: usuarioId } as any);
      console.log(`[PermisosService] Jefe directo determinado: ${jefeDirectoId}`);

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
        console.log(`[PermisosService] Usuarios RRHH:`, rrhhIds);
        if (rrhhIds.length > 0) {
          flujo.push({
            nivel: nivel++,
            aprobadorId: rrhhIds[0],
            tipoAprobador: 'RRHH',
            estado: 'PENDIENTE',
            plazoMaximo: this.calcularPlazoMaximo(configuracion.plazoAprobacionDias + 2)
          });
        }
      }

      // 3. Dirección (si es requerido)
      if (configuracion.requiereAprobacionDireccion) {
        const direccionIds = await this.jerarquiaService.obtenerUsuariosDireccion();
        console.log(`[PermisosService] Usuarios Dirección:`, direccionIds);
        if (direccionIds.length > 0) {
          flujo.push({
            nivel: nivel++,
            aprobadorId: direccionIds[0],
            tipoAprobador: 'DIRECCION',
            estado: 'PENDIENTE',
            plazoMaximo: this.calcularPlazoMaximo(configuracion.plazoAprobacionDias + 5)
          });
        }
      }

      console.log(`[PermisosService] Flujo de aprobación generado:`, flujo);
      return flujo;
    } catch (error) {
      console.error(`[PermisosService] Error al generar flujo de aprobación para usuarioId ${usuarioId}, tipo ${tipo}:`, error);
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
    console.log(`[PermisosService] Enviando notificación de nueva solicitud ${solicitudId} a aprobadorId: ${aprobadorId}`);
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
    console.log(`[PermisosService] Enviando notificación de estado actualizado para solicitudId: ${solicitudId}, nuevoEstado: ${nuevoEstado}`);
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
      console.log(`[PermisosService] Obteniendo solicitud por ID: ${solicitudId}`);
      const docRef = doc(db, this.collectionName, solicitudId);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        const solicitud = { id: docSnap.id, ...docSnap.data() } as SolicitudPermiso;
        console.log(`[PermisosService] Solicitud recuperada:`, {
          id: solicitud.id,
          usuarioSolicitanteId: solicitud.usuarioSolicitanteId,
          estado: solicitud.estado,
          flujoAprobacion: solicitud.flujoAprobacion
        });
        return solicitud;
      }

      console.log(`[PermisosService] No se encontró solicitud con ID: ${solicitudId}`);
      return null;
    } catch (error) {
      console.error(`[PermisosService] Error al obtener solicitud ${solicitudId}:`, error);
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
      console.log(`[PermisosService] Actualizando solicitudId: ${solicitudId} para usuarioId: ${usuarioId}`);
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
      console.log(`[PermisosService] Solicitud ${solicitudId} actualizada`);
    } catch (error) {
      console.error(`[PermisosService] Error al actualizar solicitud ${solicitudId}:`, error);
      throw error;
    }
  }
}