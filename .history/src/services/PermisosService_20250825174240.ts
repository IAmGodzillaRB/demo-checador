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
  Timestamp,
} from 'firebase/firestore';
import { db } from '../services/firebaseConfig';
import {
  SolicitudPermiso,
  TipoPermiso,
  EstadoSolicitud,
  FlujoAprobacion,
  CONFIGURACION_PERMISOS,
  ConfiguracionPermiso
} from '../types/solicitudPermiso';
import { JerarquiaService } from './JerarquiaService';
import { NotificacionesService } from './NotificacionesService';
import { TipoNotificacion } from '../types/notificaciones';
import { VacationUsage } from '../types/Vacaciones';

export class PermisosService {
  private jerarquiaService: JerarquiaService;
  private notificacionesService: NotificacionesService;
  private collectionName = 'solicitudesPermisos';

  constructor(jerarquiaService: JerarquiaService, notificacionesService: NotificacionesService) {
    this.jerarquiaService = jerarquiaService;
    this.notificacionesService = notificacionesService;
  }

  /**
   * 🆕 Crear una nueva solicitud de permiso con campos optimizados
   */
  async crearSolicitud(
    usuarioId: string,
    tipo: TipoPermiso,
    fechaInicio: Date,
    fechaFin: Date,
    motivo: string,
    documentos?: string[],
    options?: {
      esBorrador?: boolean;
      metadata?: {
        usarDiasVencidos?: boolean;
        solicitarAdelanto?: boolean;    // 🆕 Nuevo campo
        diasSolicitados?: number;
        diasDisponibles?: number;
        diasVencidos?: number;
        usoVacaciones?: VacationUsage;
      };
    }
  ): Promise<string> {
    const { esBorrador = false, metadata } = options || {};

    try {
      const configuracion = CONFIGURACION_PERMISOS[tipo];

      // Validar días máximos (tu lógica actual)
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

      // 🆕 LÓGICA ESPECIAL PARA ADELANTO DE VACACIONES
      let configuracionModificada = { ...configuracion };

      if (tipo === 'VACACIONES' && metadata?.solicitarAdelanto && metadata.usoVacaciones?.necesitaAdelanto) {
        // Si solicita adelanto, siempre requiere aprobación de dirección
        configuracionModificada.requiereAprobacionDireccion = true;
        configuracionModificada.plazoAprobacionDias += 3; // Más tiempo para decidir adelantos
      }

      // Generar flujo de aprobación con configuración modificada
      const flujoAprobacion = esBorrador ? [] : await this.generarFlujoAprobacionConAdelanto(
        usuarioId,
        tipo,
        configuracionModificada,
        metadata?.solicitarAdelanto || false
      );

      // Calcular campos optimizados para consultas
      const aprobadoresPendientes = flujoAprobacion
        .filter(f => f.estado === 'PENDIENTE')
        .map(f => f.aprobadorId);

      const primerAprobadorPendiente = flujoAprobacion
        .filter(f => f.estado === 'PENDIENTE')
        .sort((a, b) => a.nivel - b.nivel)[0];

      const aprobadorActual = primerAprobadorPendiente ? primerAprobadorPendiente.aprobadorId : null;
      const nivelActual = primerAprobadorPendiente ? primerAprobadorPendiente.nivel : 0;

      // Crear la solicitud con campos optimizados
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
        comentarios: [],
        aprobadoresPendientes,
        aprobadorActual,
        nivelActual,
        metadata: metadata || undefined
      };

      const docRef = await addDoc(collection(db, this.collectionName), solicitud);

      // Si no es borrador, enviar notificaciones
      if (!esBorrador && aprobadorActual) {
        await this.enviarNotificacionNuevaSolicitudConAdelanto(
          docRef.id,
          aprobadorActual,
          metadata?.solicitarAdelanto || false
        );
      }

      return docRef.id;
    } catch (error) {
      console.error('Error al crear solicitud:', error);
      throw error;
    }
  }

  /**
   * 🆕 Obtener solicitudes pendientes de aprobación (OPTIMIZADO)
   */
  async obtenerSolicitudesPendientesAprobacion(aprobadorId: string): Promise<SolicitudPermiso[]> {
    console.log(`[PermisosService] Obteniendo solicitudes pendientes para aprobadorId: ${aprobadorId}`);

    try {
      // 🚀 CONSULTA OPTIMIZADA: Usar el campo aprobadorActual
      const q = query(
        collection(db, this.collectionName),
        where('aprobadorActual', '==', aprobadorId),
        where('estado', 'in', ['ENVIADO', 'EN_REVISION']),
        orderBy('fechaCreacion', 'desc')
      );

      const querySnapshot = await getDocs(q);
      console.log(`[PermisosService] Query optimizada retornó: ${querySnapshot.size} documentos`);

      const solicitudes = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as SolicitudPermiso));

      // Validación adicional para asegurar consistencia
      const solicitudesValidas = solicitudes.filter(solicitud => {
        const pasoActual = solicitud.flujoAprobacion.find(
          flujo => flujo.aprobadorId === aprobadorId && flujo.estado === 'PENDIENTE'
        );

        if (!pasoActual) {
          console.warn(`[PermisosService] Inconsistencia detectada en solicitud ${solicitud.id}: no tiene paso pendiente para ${aprobadorId}`);
          return false;
        }

        // Verificar que sea realmente el siguiente en la cadena
        const primerPendiente = solicitud.flujoAprobacion
          .filter(f => f.estado === 'PENDIENTE')
          .sort((a, b) => a.nivel - b.nivel)[0];

        return primerPendiente && primerPendiente.aprobadorId === aprobadorId;
      });

      console.log(`[PermisosService] Solicitudes válidas: ${solicitudesValidas.length}`);
      console.log(`[PermisosService] Detalles:`,
        solicitudesValidas.map(s => ({
          id: s.id,
          tipo: s.tipo,
          estado: s.estado,
          usuarioSolicitante: s.usuarioSolicitanteId,
          aprobadorActual: s.aprobadorActual,
          nivelActual: s.nivelActual
        }))
      );

      return solicitudesValidas;

    } catch (error) {
      console.error(`[PermisosService] Error al obtener solicitudes pendientes:`, error);
      throw error;
    }
  }

  /**
   * 🆕 Obtener solicitudes para RRHH (aprobadas por jefes inmediatos)
   */
  async obtenerSolicitudesParaRRHH(): Promise<SolicitudPermiso[]> {
    console.log(`[PermisosService] Obteniendo solicitudes para RRHH`);

    try {
      // Obtener todas las solicitudes que requieren aprobación de RRHH
      const q = query(
        collection(db, this.collectionName),
        where('estado', 'in', ['ENVIADO', 'EN_REVISION']),
        orderBy('fechaCreacion', 'desc')
      );

      const querySnapshot = await getDocs(q);
      console.log(`[PermisosService] Query RRHH retornó: ${querySnapshot.size} documentos`);

      const solicitudes = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as SolicitudPermiso));

      // Filtrar solicitudes que tienen flujo de RRHH
      const solicitudesRRHH = solicitudes.filter(solicitud => {
        // Verificar si tiene flujo de RRHH
        const flujoRRHH = solicitud.flujoAprobacion.find(
          flujo => flujo.tipoAprobador === 'RRHH'
        );

        if (!flujoRRHH) {
          return false;
        }

        // Verificar que el jefe inmediato ya aprobó
        const flujoJefe = solicitud.flujoAprobacion.find(
          flujo => flujo.tipoAprobador === 'JEFE_DIRECTO'
        );

        // Solo incluir si el jefe ya aprobó o si no hay jefe (caso especial)
        return !flujoJefe || flujoJefe.estado === 'APROBADO';
      });

      console.log(`[PermisosService] Solicitudes para RRHH: ${solicitudesRRHH.length}`);
      console.log(`[PermisosService] Detalles RRHH:`,
        solicitudesRRHH.map(s => ({
          id: s.id,
          tipo: s.tipo,
          estado: s.estado,
          usuarioSolicitante: s.usuarioSolicitanteId,
          flujoRRHH: s.flujoAprobacion.find(f => f.tipoAprobador === 'RRHH')?.estado,
          flujoJefe: s.flujoAprobacion.find(f => f.tipoAprobador === 'JEFE_DIRECTO')?.estado
        }))
      );

      return solicitudesRRHH;

    } catch (error) {
      console.error(`[PermisosService] Error al obtener solicitudes para RRHH:`, error);
      throw error;
    }
  }

  /**
   * 🆕 Procesar aprobación con actualización de campos optimizados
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

      // 🆕 Recalcular campos optimizados
      const nuevosAprobadoresPendientes = flujoActualizado
        .filter(f => f.estado === 'PENDIENTE')
        .map(f => f.aprobadorId);

      const siguienteAprobador = flujoActualizado
        .filter(f => f.estado === 'PENDIENTE')
        .sort((a, b) => a.nivel - b.nivel)[0];

      const nuevoAprobadorActual = siguienteAprobador ? siguienteAprobador.aprobadorId : null;
      const nuevoNivelActual = siguienteAprobador ? siguienteAprobador.nivel : 0;

      // 🆕 Actualizar la solicitud con todos los campos
      await updateDoc(solicitudRef, {
        flujoAprobacion: flujoActualizado,
        estado: nuevoEstado,
        fechaUltimaModificacion: Timestamp.now(),
        aprobadoresPendientes: nuevosAprobadoresPendientes,
        aprobadorActual: nuevoAprobadorActual,
        nivelActual: nuevoNivelActual
      });

      // Enviar notificaciones
      await this.enviarNotificacionEstadoActualizado(solicitudId, solicitud.usuarioSolicitanteId, nuevoEstado, comentario);

      // Si hay siguiente aprobador, notificarle
      if (nuevoEstado === 'EN_REVISION' && nuevoAprobadorActual) {
        await this.enviarNotificacionNuevaSolicitud(solicitudId, nuevoAprobadorActual);
      }

      console.log(`[PermisosService] Solicitud ${solicitudId} procesada. Nuevo estado: ${nuevoEstado}, Siguiente aprobador: ${nuevoAprobadorActual}`);

    } catch (error) {
      console.error('Error al procesar aprobación:', error);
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

      return solicitudes;
    } catch (error) {
      console.error(`[PermisosService] Error al obtener todas las solicitudes:`, error);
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

      // 🆕 Actualizar estado y limpiar campos optimizados
      await updateDoc(solicitudRef, {
        estado: 'CANCELADO',
        fechaUltimaModificacion: Timestamp.now(),
        aprobadoresPendientes: [], // Limpiar aprobadores pendientes
        aprobadorActual: null,     // Limpiar aprobador actual
        nivelActual: 0            // Reset nivel actual
      });

      // Notificar a los aprobadores que tenían pendiente
      const aprobadoresPendientes = solicitud.aprobadoresPendientes || [];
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

  // ... resto de métodos privados (sin cambios) ...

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
   * Enviar notificación de nueva solicitud con información detallada de vacaciones
   */
  private async enviarNotificacionNuevaSolicitud(solicitudId: string, aprobadorId: string): Promise<void> {
    try {
      const solicitud = await this.obtenerSolicitudPorId(solicitudId);
      if (!solicitud) return;

      let datosNotificacion: any = { solicitudId };

      // 🆕 Información detallada para vacaciones
      if (solicitud.tipo === 'VACACIONES' && solicitud.metadata?.usoVacaciones) {
        const uso = solicitud.metadata.usoVacaciones;
        const diasSolicitados = solicitud.metadata.diasSolicitados || 0;
        
        datosNotificacion = {
          ...datosNotificacion,
          diasSolicitados,
          usoVacaciones: uso,
          tieneAdelanto: solicitud.metadata?.solicitarAdelanto,
          usaVencidos: solicitud.metadata?.usarDiasVencidos,
          // Información para mostrar en la notificación
          mensajeDetallado: this.generarMensajeDetalladoVacaciones(uso, diasSolicitados, solicitud.metadata)
        };
      }

      await this.notificacionesService.enviarNotificacion(aprobadorId, 'SOLICITUD_PENDIENTE', datosNotificacion);
    } catch (error) {
      console.error('Error al enviar notificación detallada:', error);
      // Fallback a notificación básica
      await this.notificacionesService.enviarNotificacion(aprobadorId, 'SOLICITUD_PENDIENTE', {
        solicitudId
      });
    }
  }

  /**
   * 🆕 Generar mensaje detallado para notificaciones de vacaciones
   */
  private generarMensajeDetalladoVacaciones(
    uso: VacationUsage, 
    diasSolicitados: number, 
    metadata: any
  ): string {
    let mensaje = `Solicitud de vacaciones: ${diasSolicitados} días\n\n`;
    
    mensaje += `📊 Desglose:\n`;
    mensaje += `• Días disponibles usados: ${uso.disponiblesUsados}\n`;
    
    if (uso.vencidosUsados > 0) {
      mensaje += `• Días vencidos usados: ${uso.vencidosUsados}\n`;
    }
    
    if (uso.adelantoSolicitado > 0) {
      mensaje += `• Adelanto solicitado: ${uso.adelantoSolicitado} días\n`;
      mensaje += `⚠️ Requiere aprobación especial de Dirección\n`;
    }
    
    if (metadata?.usarDiasVencidos) {
      mensaje += `\n🟠 El empleado ha aceptado usar días vencidos`;
    }
    
    if (metadata?.solicitarAdelanto) {
      mensaje += `\n🟡 El empleado ha solicitado adelanto del próximo período`;
    }
    
    return mensaje;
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
      return;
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

      if (solicitud.usuarioSolicitanteId !== usuarioId) {
        throw new Error('No tienes permisos para editar esta solicitud');
      }

      if (solicitud.estado !== 'BORRADOR') {
        throw new Error('Solo se pueden editar solicitudes en estado borrador');
      }

      await updateDoc(solicitudRef, {
        ...updates,
        fechaUltimaModificacion: Timestamp.now()
      });

    } catch (error) {
      console.error('Error al actualizar solicitud:', error);
      throw error;
    }
  }
  private async generarFlujoAprobacionConAdelanto(
    usuarioId: string,
    _tipo: TipoPermiso,
    configuracion: ConfiguracionPermiso,
    solicitaAdelanto: boolean = false
  ): Promise<FlujoAprobacion[]> {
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
            aprobadorId: rrhhIds[0],
            tipoAprobador: 'RRHH',
            estado: 'PENDIENTE',
            plazoMaximo: this.calcularPlazoMaximo(configuracion.plazoAprobacionDias + 2)
          });
        }
      }

      // 3. Dirección (requerido para adelantos de vacaciones)
      if (configuracion.requiereAprobacionDireccion) {
        const direccionIds = await this.jerarquiaService.obtenerUsuariosDireccion();
        if (direccionIds.length > 0) {
          const plazoAdicional = solicitaAdelanto ? 5 : 3; // Más tiempo para adelantos
          flujo.push({
            nivel: nivel++,
            aprobadorId: direccionIds[0],
            tipoAprobador: 'DIRECCION',
            estado: 'PENDIENTE',
            plazoMaximo: this.calcularPlazoMaximo(configuracion.plazoAprobacionDias + plazoAdicional)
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
   * 🆕 Enviar notificación especial para adelantos
   */
  private async enviarNotificacionNuevaSolicitudConAdelanto(
    solicitudId: string,
    aprobadorId: string,
    esAdelanto: boolean
  ): Promise<void> {
    if (esAdelanto) {
      // Notificación especial para adelantos
      await this.notificacionesService.enviarNotificacion(aprobadorId, 'SOLICITUD_PENDIENTE', {
        solicitudId,
        esAdelantoVacaciones: true,
        prioridad: 'ALTA' // Los adelantos tienen prioridad alta
      });
    } else {
      // Notificación normal
      await this.enviarNotificacionNuevaSolicitud(solicitudId, aprobadorId);
    }
  }
}

