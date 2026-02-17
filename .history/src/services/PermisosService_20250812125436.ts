import { 
  collection, 
  addDoc, 
  doc, 
  updateDoc, 
  getDocs, 
  query, 
  where, 
  getDoc,
  Timestamp,
  orderBy,
  limit
} from 'firebase/firestore';
import { db, auth } from './firebaseConfig';
import { JerarquiaService } from './JerarquiaService';
import { NotificacionesService } from './NotificacionesService';
import { User } from '../types/User';
import { 
  SolicitudPermiso, 
  TipoPermiso, 
  EstadoSolicitud, 
  FlujoAprobacion, 
  ComentarioSolicitud,
  CONFIGURACION_PERMISOS 
} from '../types/solicitudPermiso';

export class PermisosService {
  private jerarquiaService: JerarquiaService;
  private notificacionesService: NotificacionesService;

  constructor(jerarquiaService: JerarquiaService, notificacionesService: NotificacionesService) {
    this.jerarquiaService = jerarquiaService;
    this.notificacionesService = notificacionesService;
  }

  async crearSolicitud(
    usuarioSolicitanteId: string,
    tipo: TipoPermiso,
    fechaInicio: Date,
    fechaFin: Date,
    motivo: string,
    documentos?: string[],
    esBorrador = false
  ): Promise<string> {
    try {
      const userId = auth.currentUser?.uid;
      if (!userId || userId !== usuarioSolicitanteId) {
        throw new Error('Usuario no autenticado o no autorizado');
      }

      // Validaciones de negocio
      await this.validarSolicitud(usuarioSolicitanteId, tipo, fechaInicio, fechaFin, documentos);

      // Determinar flujo de aprobación
      const flujoAprobacion = await this.determinarFlujoAprobacion(usuarioSolicitanteId, tipo);
      if (flujoAprobacion.length === 0 && !esBorrador) {
        throw new Error('No se pudo determinar el flujo de aprobación para esta solicitud');
      }

      const solicitud: SolicitudPermiso = {
        id: '',
        usuarioSolicitanteId,
        tipo,
        fechaInicio: Timestamp.fromDate(fechaInicio),
        fechaFin: Timestamp.fromDate(fechaFin),
        motivo,
        documentos,
        estado: esBorrador ? 'BORRADOR' : 'ENVIADO',
        flujoAprobacion,
        fechaCreacion: Timestamp.now(),
        comentarios: []
      };

      const docRef = await addDoc(collection(db, 'permissions'), solicitud);
      solicitud.id = docRef.id;
      await updateDoc(doc(db, 'permissions', docRef.id), { id: docRef.id });

      // Si no es borrador, enviar notificaciones
      if (!esBorrador && flujoAprobacion.length > 0) {
        const primerAprobador = flujoAprobacion[0];
        await this.notificacionesService.enviarNotificacion(
          primerAprobador.aprobadorId,
          'SOLICITUD_PENDIENTE',
          {
            solicitudId: docRef.id,
            tipoPermiso: solicitud.tipo,
            motivo: solicitud.motivo,
            fechaInicio: solicitud.fechaInicio,
            fechaFin: solicitud.fechaFin,
            usuarioSolicitanteId: usuarioSolicitanteId
          }
        );
      }

      return docRef.id;
    } catch (error) {
      throw new Error(`Error al crear solicitud: ${String(error)}`);
    }
  }

  private async validarSolicitud(
    usuarioId: string,
    tipo: TipoPermiso,
    fechaInicio: Date,
    fechaFin: Date,
    documentos?: string[]
  ): Promise<void> {
    const config = CONFIGURACION_PERMISOS[tipo];
    
    // Validar fechas
    if (fechaInicio > fechaFin) {
      throw new Error('La fecha de inicio debe ser anterior a la fecha de fin');
    }
    
    if (fechaInicio < new Date()) {
      throw new Error('La fecha de inicio no puede ser anterior a hoy');
    }

    // Validar días máximos
    if (config.diasMaximos) {
      const dias = Math.ceil((fechaFin.getTime() - fechaInicio.getTime()) / (1000 * 60 * 60 * 24));
      if (dias > config.diasMaximos) {
        throw new Error(`El permiso de ${tipo} no puede exceder ${config.diasMaximos} días`);
      }
    }

    // Validar documentos requeridos
    if (config.requiereDocumentos && (!documentos || documentos.length === 0)) {
      throw new Error(`El permiso de ${tipo} requiere documentos adjuntos`);
    }

    // Validar conflictos con otros permisos
    await this.validarConflictosFechas(usuarioId, fechaInicio, fechaFin);
  }

  private async validarConflictosFechas(
    usuarioId: string,
    fechaInicio: Date,
    fechaFin: Date
  ): Promise<void> {
    const q = query(
      collection(db, 'permissions'),
      where('usuarioSolicitanteId', '==', usuarioId),
      where('estado', 'in', ['ENVIADO', 'EN_REVISION', 'APROBADO'])
    );
    
    const snapshot = await getDocs(q);
    const solicitudesExistentes = snapshot.docs.map(doc => doc.data() as SolicitudPermiso);

    for (const solicitud of solicitudesExistentes) {
      const inicioExistente = solicitud.fechaInicio instanceof Timestamp 
        ? solicitud.fechaInicio.toDate() 
        : new Date(solicitud.fechaInicio);
      const finExistente = solicitud.fechaFin instanceof Timestamp 
        ? solicitud.fechaFin.toDate() 
        : new Date(solicitud.fechaFin);

      // Verificar solapamiento
      if (
        (fechaInicio >= inicioExistente && fechaInicio <= finExistente) ||
        (fechaFin >= inicioExistente && fechaFin <= finExistente) ||
        (fechaInicio <= inicioExistente && fechaFin >= finExistente)
      ) {
        throw new Error(`Ya tienes un permiso en esas fechas: ${solicitud.tipo} (${inicioExistente.toDateString()} - ${finExistente.toDateString()})`);
      }
    }
  }

  private async determinarFlujoAprobacion(usuarioId: string, tipo: TipoPermiso): Promise<FlujoAprobacion[]> {
    const config = CONFIGURACION_PERMISOS[tipo];
    const flujo: FlujoAprobacion[] = [];
    let nivel = 1;

    // 1. Jefe Directo (siempre requerido)
    const jefeId = await this.jerarquiaService.determinarJefeEfectivo({ id: usuarioId } as User);
    if (jefeId) {
      const plazoMaximo = new Date();
      plazoMaximo.setDate(plazoMaximo.getDate() + config.plazoAprobacionDias);
      
      flujo.push({
        nivel: nivel++,
        aprobadorId: jefeId,
        tipoAprobador: 'JEFE_DIRECTO',
        estado: 'PENDIENTE',
        plazoMaximo: Timestamp.fromDate(plazoMaximo)
      });
    }

    // 2. RRHH (si es requerido)
    if (config.requiereAprobacionRRHH) {
      const rrhh = await this.obtenerUsuariosRRHH();
      if (rrhh.length > 0) {
        const plazoMaximo = new Date();
        plazoMaximo.setDate(plazoMaximo.getDate() + config.plazoAprobacionDias + 2);
        
        flujo.push({
          nivel: nivel++,
          aprobadorId: rrhh[0].id,
          tipoAprobador: 'RRHH',
          estado: 'PENDIENTE',
          plazoMaximo: Timestamp.fromDate(plazoMaximo)
        });
      }
    }

    // 3. Dirección (si es requerido)
    if (config.requiereAprobacionDireccion) {
      const directores = await this.obtenerUsuariosDireccion();
      if (directores.length > 0) {
        const plazoMaximo = new Date();
        plazoMaximo.setDate(plazoMaximo.getDate() + config.plazoAprobacionDias + 5);
        
        flujo.push({
          nivel: nivel++,
          aprobadorId: directores[0].id,
          tipoAprobador: 'DIRECCION',
          estado: 'PENDIENTE',
          plazoMaximo: Timestamp.fromDate(plazoMaximo)
        });
      }
    }

    return flujo;
  }

  private async obtenerUsuariosRRHH(): Promise<User[]> {
    const q = query(
      collection(db, 'users'),
      where('roles', 'array-contains', 'RRHH'),
      where('activo', '==', true),
      where('disabled', '==', false),
      limit(1)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User));
  }

  private async obtenerUsuariosDireccion(): Promise<User[]> {
    const q = query(
      collection(db, 'users'),
      where('roles', 'array-contains', 'DIRECTOR'),
      where('activo', '==', true),
      where('disabled', '==', false),
      limit(1)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User));
  }

  async procesarAprobacion(
    solicitudId: string,
    aprobadorId: string,
    accion: 'APROBADO' | 'RECHAZADO',
    comentario?: string
  ): Promise<void> {
    try {
      const userId = auth.currentUser?.uid;
      if (!userId || userId !== aprobadorId) {
        throw new Error('Usuario no autenticado o no autorizado');
      }

      const solicitudDoc = await getDoc(doc(db, 'permissions', solicitudId));
      if (!solicitudDoc.exists()) {
        throw new Error('Solicitud no encontrada');
      }

      const solicitud = solicitudDoc.data() as SolicitudPermiso;
      
      // Encontrar el nivel actual del aprobador
      const nivelActual = solicitud.flujoAprobacion.find(
        f => f.aprobadorId === aprobadorId && f.estado === 'PENDIENTE'
      );

      if (!nivelActual) {
        throw new Error('No tienes permisos para aprobar esta solicitud en este momento');
      }

      // Actualizar el flujo
      const flujoActualizado = solicitud.flujoAprobacion.map(entry =>
        entry.aprobadorId === aprobadorId && entry.nivel === nivelActual.nivel
          ? { 
              ...entry, 
              estado: accion, 
              comentario, 
              fechaAccion: Timestamp.now() 
            }
          : entry
      );

      // Determinar nuevo estado de la solicitud
      let nuevoEstado: EstadoSolicitud;
      if (accion === 'RECHAZADO') {
        nuevoEstado = 'RECHAZADO';
      } else {
        // Verificar si todos los niveles están aprobados
        const todosAprobados = flujoActualizado.every(f => f.estado === 'APROBADO');
        nuevoEstado = todosAprobados ? 'APROBADO' : 'EN_REVISION';
      }

      // Agregar comentario si existe
      const comentarios = solicitud.comentarios || [];
      if (comentario) {
        comentarios.push({
          id: this.generarId(),
          usuarioId: aprobadorId,
          comentario,
          fecha: Timestamp.now(),
          esInterno: false
        });
      }

      // Actualizar solicitud
      await updateDoc(doc(db, 'permissions', solicitudId), {
        flujoAprobacion: flujoActualizado,
        estado: nuevoEstado,
        fechaUltimaModificacion: Timestamp.now(),
        comentarios
      });

      // Enviar notificaciones
      if (accion === 'APROBADO' && nuevoEstado === 'EN_REVISION') {
        // Notificar al siguiente aprobador
        const siguienteAprobador = flujoActualizado.find(f => f.estado === 'PENDIENTE');
        if (siguienteAprobador) {
          await this.notificacionesService.enviarNotificacion(
            siguienteAprobador.aprobadorId,
            'SOLICITUD_PENDIENTE',
            {
              solicitudId,
              tipoPermiso: solicitud.tipo,
              motivo: solicitud.motivo,
              usuarioSolicitanteId: solicitud.usuarioSolicitanteId
            }
          );
        }
      }

      // Notificar al solicitante del resultado final
      if (nuevoEstado === 'APROBADO' || nuevoEstado === 'RECHAZADO') {
        const notifType = nuevoEstado === 'APROBADO' ? 'SOLICITUD_APROBADA' : 'SOLICITUD_RECHAZADA';
        await this.notificacionesService.enviarNotificacion(
          solicitud.usuarioSolicitanteId,
          notifType,
          {
            solicitudId,
            tipoPermiso: solicitud.tipo,
            motivo: solicitud.motivo,
            comentario,
            accion
          }
        );
      }

    } catch (error) {
      throw new Error(`Error al procesar aprobación: ${String(error)}`);
    }
  }

  async agregarComentario(
    solicitudId: string,
    usuarioId: string,
    comentario: string,
    esInterno: boolean = false
  ): Promise<void> {
    try {
      const userId = auth.currentUser?.uid;
      if (!userId || userId !== usuarioId) {
        throw new Error('Usuario no autenticado');
      }

      const solicitudDoc = await getDoc(doc(db, 'permissions', solicitudId));
      if (!solicitudDoc.exists()) {
        throw new Error('Solicitud no encontrada');
      }

      const solicitud = solicitudDoc.data() as SolicitudPermiso;
      const comentarios = solicitud.comentarios || [];

      comentarios.push({
        id: this.generarId(),
        usuarioId,
        comentario,
        fecha: Timestamp.now(),
        esInterno
      });

      await updateDoc(doc(db, 'permissions', solicitudId), {
        comentarios,
        fechaUltimaModificacion: Timestamp.now()
      });

    } catch (error) {
      throw new Error(`Error al agregar comentario: ${String(error)}`);
    }
  }

  async cancelarSolicitud(solicitudId: string, usuarioId: string): Promise<void> {
    try {
      const userId = auth.currentUser?.uid;
      if (!userId || userId !== usuarioId) {
        throw new Error('Usuario no autenticado');
      }

      const solicitudDoc = await getDoc(doc(db, 'permissions', solicitudId));
      if (!solicitudDoc.exists()) {
        throw new Error('Solicitud no encontrada');
      }

      const solicitud = solicitudDoc.data() as SolicitudPermiso;
      if (solicitud.usuarioSolicitanteId !== usuarioId) {
        throw new Error('Solo el solicitante puede cancelar su solicitud');
      }

      if (!['BORRADOR', 'ENVIADO', 'EN_REVISION'].includes(solicitud.estado)) {
        throw new Error('No se puede cancelar una solicitud que ya fue aprobada o rechazada');
      }

      await updateDoc(doc(db, 'permissions', solicitudId), {
        estado: 'CANCELADO',
        fechaUltimaModificacion: Timestamp.now()
      });

    } catch (error) {
      throw new Error(`Error al cancelar solicitud: ${String(error)}`);
    }
  }

  async obtenerSolicitudesPorUsuario(usuarioId: string): Promise<SolicitudPermiso[]> {
    try {
      const userIdAuth = auth.currentUser?.uid;
      if (!userIdAuth || userIdAuth !== usuarioId) {
        throw new Error('Usuario no autenticado o no autorizado');
      }

      const q = query(
        collection(db, 'permissions'),
        where('usuarioSolicitanteId', '==', usuarioId),
        orderBy('fechaCreacion', 'desc')
      );
      const snapshot = await getDocs(q);
      return snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as SolicitudPermiso[];
    } catch (error) {
      throw new Error(`Error al obtener solicitudes: ${String(error)}`);
    }
  }

  async obtenerSolicitudesPendientesAprobacion(aprobadorId: string): Promise<SolicitudPermiso[]> {
    try {
      const userId = auth.currentUser?.uid;
      if (!userId || userId !== aprobadorId) {
        throw new Error('Usuario no autenticado');
      }

      // Buscar solicitudes donde este usuario sea el aprobador actual
      const q = query(
        collection(db, 'permissions'),
        where('estado', 'in', ['ENVIADO', 'EN_REVISION']),
        orderBy('fechaCreacion', 'desc')
      );
      
      const snapshot = await getDocs(q);
      const todasSolicitudes = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as SolicitudPermiso));

      // Filtrar las que requieren aprobación de este usuario
      return todasSolicitudes.filter(solicitud => 
        solicitud.flujoAprobacion.some(f => 
          f.aprobadorId === aprobadorId && f.estado === 'PENDIENTE'
        )
      );

    } catch (error) {
      throw new Error(`Error al obtener solicitudes pendientes: ${String(error)}`);
    }
  }

  private generarId(): string {
    return Date.now().toString() + Math.random().toString(36).substr(2, 9);
  }
}