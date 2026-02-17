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
  CONFIGURACION_PERMISOS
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
 * 🆕 Generar flujo de aprobación considerando adelantos
 */
private async generarFlujoAprobacionConAdelanto(
  usuarioId: string, 
  tipo: TipoPermiso, 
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
}