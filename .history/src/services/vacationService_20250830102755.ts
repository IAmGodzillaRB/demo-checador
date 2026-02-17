import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  addDoc, 
  updateDoc, 
  setDoc,
  deleteDoc, 
  query, 
  where, 
  orderBy, 
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import {
  SolicitudVacaciones,
  ConfiguracionVacaciones,
  HistorialVacaciones,
  FormularioSolicitud,
  FiltroSolicitudes,
  EstadisticasVacaciones,
  VencimientoProximo,
  DIAS_VACACIONES_POR_DEFECTO,
  DIAS_VACACIONES_ANTIGUEDAD
} from '../types/Vacaciones';

export class VacationService {
  private static instance: VacationService;

  public static getInstance(): VacationService {
    if (!VacationService.instance) {
      VacationService.instance = new VacationService();
    }
    return VacationService.instance;
  }

  /**
   * Convierte un Timestamp de Firestore a Date
   */
  private convertirTimestampADate(timestamp: any): Date | null {
    if (!timestamp) return null;
    if (timestamp.toDate && typeof timestamp.toDate === 'function') {
      return timestamp.toDate();
    }
    if (timestamp instanceof Date) {
      return timestamp;
    }
    if (typeof timestamp === 'string') {
      return new Date(timestamp);
    }
    return null;
  }

  // ===== CONFIGURACIÓN DE VACACIONES =====
  
  /**
   * Obtiene la configuración de vacaciones de un usuario
   */
  async getConfiguracionVacaciones(userId: string): Promise<ConfiguracionVacaciones | null> {
    try {
      const configDoc = await getDoc(
        doc(db, 'usuarios', userId, 'vacaciones', 'configuracion')
      );
      
      if (configDoc.exists()) {
        const data = configDoc.data();
        // Convertir Timestamps a Date
        return {
          ...data,
          fechaIngreso: data.fechaIngreso?.toDate?.() || data.fechaIngreso,
          ultimoCalculo: data.ultimoCalculo?.toDate?.() || data.ultimoCalculo,
          ajustesManuales: data.ajustesManuales?.map((ajuste: any) => ({
            ...ajuste,
            fechaAjuste: ajuste.fechaAjuste?.toDate?.() || ajuste.fechaAjuste
          })) || []
        } as ConfiguracionVacaciones;
      }
      
      return null;
    } catch (error) {
      console.error('Error al obtener configuración de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Crea o actualiza la configuración de vacaciones
   */
  async setConfiguracionVacaciones(
    userId: string, 
    config: Partial<ConfiguracionVacaciones>,
    actualizarCache: boolean = false
  ): Promise<void> {
    try {
      const configRef = doc(db, 'usuarios', userId, 'vacaciones', 'configuracion');
      await setDoc(configRef, {
        ...config,
        ultimoCalculo: new Date()
      }, { merge: true });

      // Solo actualizar el caché si se solicita explícitamente
      if (actualizarCache) {
        await this.actualizarCacheUsuario(userId);
      }
    } catch (error) {
      console.error('Error al actualizar configuración de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Actualiza el caché de vacaciones en el documento principal del usuario
   */
  private async actualizarCacheUsuario(userId: string): Promise<void> {
    try {
      const diasDisponibles = await this.calcularVacacionesDisponibles(userId);
      
      // Verificar que el valor no sea undefined
      if (diasDisponibles === undefined || diasDisponibles === null) {
        console.warn('Días disponibles es undefined/null, no se actualizará el caché');
        return;
      }
      
      // Intentar actualizar en la colección 'usuarios' (que es donde están los usuarios)
      const userRef = doc(db, 'usuarios', userId);
      
      await updateDoc(userRef, {
        diasVacacionesDisponibles: diasDisponibles,
        ultimaActualizacionVacaciones: new Date()
      });
    } catch (error) {
      console.error('Error al actualizar caché del usuario:', error);
      // No lanzar error para no interrumpir el flujo principal
    }
  }

  /**
   * Inicializa la configuración de vacaciones para un nuevo usuario
   */
  async inicializarConfiguracionVacaciones(
    userId: string, 
    fechaIngreso: Date,
    actualizarCache: boolean = false
  ): Promise<void> {
    try {
      const configRef = doc(db, 'usuarios', userId, 'vacaciones', 'configuracion');
      const config: ConfiguracionVacaciones = {
        fechaIngreso,
        diasPersonalizadosPorAño: {},
        ajustesManuales: [],
        ultimoCalculo: new Date(),
        notas: 'Configuración inicial'
      };
      
      await setDoc(configRef, config);
      
      // Solo actualizar el caché si se solicita explícitamente
      if (actualizarCache) {
        await this.actualizarCacheUsuario(userId);
      }
    } catch (error) {
      console.error('Error al inicializar configuración de vacaciones:', error);
      throw error;
    }
  }

  // ===== SOLICITUDES DE VACACIONES =====

  /**
   * Crea una nueva solicitud de vacaciones
   */
  async crearSolicitudVacaciones(solicitud: Omit<SolicitudVacaciones, 'id'>): Promise<string> {
    try {
      const solicitudRef = collection(db, 'usuarios', solicitud.empleadoId, 'vacaciones');
      const docRef = await addDoc(solicitudRef, {
        ...solicitud,
        fechaSolicitud: new Date(),
        historial: [{
          fecha: new Date(),
          accion: 'Solicitud creada',
          usuario: solicitud.empleadoId,
          comentario: 'Nueva solicitud de vacaciones'
        }]
      });
      
      return docRef.id;
    } catch (error) {
      console.error('Error al crear solicitud de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Obtiene todas las solicitudes de un usuario
   */
  async getSolicitudesUsuario(
    userId: string, 
    filtros?: FiltroSolicitudes
  ): Promise<SolicitudVacaciones[]> {
    try {
      let q = query(
        collection(db, 'usuarios', userId, 'vacaciones'),
        orderBy('fechaSolicitud', 'desc')
      );

      if (filtros?.estado) {
        q = query(q, where('estado', '==', filtros.estado));
      }

      if (filtros?.fechaInicio) {
        q = query(q, where('fechaInicio', '>=', filtros.fechaInicio));
      }

      if (filtros?.fechaFin) {
        q = query(q, where('fechaFin', '<=', filtros.fechaFin));
      }

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => {
        const data = doc.data();
        // Convertir Timestamps a Date
        return {
          id: doc.id,
          ...data,
          fechaInicio: data.fechaInicio?.toDate?.() || data.fechaInicio,
          fechaFin: data.fechaFin?.toDate?.() || data.fechaFin,
          fechaSolicitud: data.fechaSolicitud?.toDate?.() || data.fechaSolicitud,
          fechaRespuesta: data.fechaRespuesta?.toDate?.() || data.fechaRespuesta,
          historial: data.historial?.map((item: any) => ({
            ...item,
            fecha: item.fecha?.toDate?.() || item.fecha
          })) || []
        } as SolicitudVacaciones;
      });
    } catch (error) {
      console.error('Error al obtener solicitudes de usuario:', error);
      throw error;
    }
  }

  /**
   * Obtiene una solicitud específica
   */
  async getSolicitudVacaciones(
    userId: string, 
    solicitudId: string
  ): Promise<SolicitudVacaciones | null> {
    try {
      const solicitudDoc = await getDoc(
        doc(db, 'usuarios', userId, 'vacaciones', 'solicitud_' + solicitudId)
      );
      
      if (solicitudDoc.exists()) {
        const data = solicitudDoc.data();
        // Convertir Timestamps a Date
        return {
          id: solicitudDoc.id,
          ...data,
          fechaInicio: data.fechaInicio?.toDate?.() || data.fechaInicio,
          fechaFin: data.fechaFin?.toDate?.() || data.fechaFin,
          fechaSolicitud: data.fechaSolicitud?.toDate?.() || data.fechaSolicitud,
          fechaRespuesta: data.fechaRespuesta?.toDate?.() || data.fechaRespuesta,
          historial: data.historial?.map((item: any) => ({
            ...item,
            fecha: item.fecha?.toDate?.() || item.fecha
          })) || []
        } as SolicitudVacaciones;
      }
      
      return null;
    } catch (error) {
      console.error('Error al obtener solicitud de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Aprueba o rechaza una solicitud de vacaciones
   */
  async procesarSolicitudVacaciones(
    userId: string,
    solicitudId: string,
    estado: 'aprobada' | 'rechazada',
    aprobadoPor: string,
    comentarios?: string
  ): Promise<void> {
    try {
      const solicitudRef = doc(db, 'usuarios', userId, 'vacaciones', 'solicitud_' + solicitudId);
      const solicitudDoc = await getDoc(solicitudRef);
      
      if (!solicitudDoc.exists()) {
        throw new Error('Solicitud no encontrada');
      }

      const solicitud = solicitudDoc.data() as SolicitudVacaciones;
      const historial = solicitud.historial || [];
      
      historial.push({
        fecha: new Date(),
        accion: estado === 'aprobada' ? 'Solicitud aprobada' : 'Solicitud rechazada',
        usuario: aprobadoPor,
        comentario: comentarios
      });

      await updateDoc(solicitudRef, {
        estado,
        fechaRespuesta: new Date(),
        aprobadoPor,
        comentarios,
        historial
      });

      // Si se aprueba, actualizar el historial de vacaciones
      if (estado === 'aprobada') {
        await this.actualizarHistorialVacaciones(userId, solicitud);
      }
    } catch (error) {
      console.error('Error al procesar solicitud de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Cancela una solicitud de vacaciones
   */
  async cancelarSolicitudVacaciones(
    userId: string,
    solicitudId: string,
    canceladoPor: string,
    motivo?: string
  ): Promise<void> {
    try {
      const solicitudRef = doc(db, 'usuarios', userId, 'vacaciones', 'solicitud_' + solicitudId);
      const solicitudDoc = await getDoc(solicitudRef);
      
      if (!solicitudDoc.exists()) {
        throw new Error('Solicitud no encontrada');
      }

      const solicitud = solicitudDoc.data() as SolicitudVacaciones;
      const historial = solicitud.historial || [];
      
      historial.push({
        fecha: new Date(),
        accion: 'Solicitud cancelada',
        usuario: canceladoPor,
        comentario: motivo
      });

      await updateDoc(solicitudRef, {
        estado: 'cancelada',
        fechaRespuesta: new Date(),
        historial
      });
    } catch (error) {
      console.error('Error al cancelar solicitud de vacaciones:', error);
      throw error;
    }
  }

  // ===== HISTORIAL DE VACACIONES =====

  /**
   * Obtiene el historial de vacaciones de un usuario
   */
  async getHistorialVacaciones(userId: string): Promise<HistorialVacaciones | null> {
    try {
      const historialDoc = await getDoc(
        doc(db, 'usuarios', userId, 'vacaciones', 'historial')
      );
      
      if (historialDoc.exists()) {
        const data = historialDoc.data();
        // Convertir Timestamps a Date
        return {
          ...data,
          periodos: data.periodos?.map((periodo: any) => ({
            ...periodo,
            fechaVencimiento: periodo.fechaVencimiento?.toDate?.() || periodo.fechaVencimiento
          })) || [],
          resumenActual: {
            ...data.resumenActual,
            ultimaActualizacion: data.resumenActual?.ultimaActualizacion?.toDate?.() || data.resumenActual?.ultimaActualizacion
          }
        } as HistorialVacaciones;
      }
      
      return null;
    } catch (error) {
      console.error('Error al obtener historial de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Actualiza el historial de vacaciones cuando se aprueba una solicitud
   */
  private async actualizarHistorialVacaciones(
    userId: string, 
    solicitud: SolicitudVacaciones
  ): Promise<void> {
    try {
      const historialRef = doc(db, 'usuarios', userId, 'vacaciones', 'historial');
      const historialDoc = await getDoc(historialRef);
      
      let historial: HistorialVacaciones;
      
      if (historialDoc.exists()) {
        historial = historialDoc.data() as HistorialVacaciones;
      } else {
        historial = {
          periodos: [],
          resumenActual: {
            totalAcumuladas: 0,
            totalTomadas: 0,
            totalDisponibles: 0,
            totalVencidas: 0,
            ultimaActualizacion: new Date()
          }
        };
      }

      // Actualizar períodos afectados
      solicitud.periodosAfectados.forEach(periodo => {
        const periodoExistente = historial.periodos.find(p => p.año === periodo.año);
        
        if (periodoExistente) {
          periodoExistente.diasTomados += periodo.diasUtilizados;
          if (!periodoExistente.solicitudesIds.includes(solicitud.id)) {
            periodoExistente.solicitudesIds.push(solicitud.id);
          }
        } else {
          historial.periodos.push({
            año: periodo.año,
            diasCorresponden: 0, // Se calculará después
            diasTomados: periodo.diasUtilizados,
            diasVencidos: 0,
            fechaVencimiento: new Date(periodo.año + 1, 11, 31), // 31 de diciembre
            solicitudesIds: [solicitud.id]
          });
        }
      });

      // Recalcular resumen
      historial.resumenActual.totalTomadas += solicitud.diasSolicitados;
      historial.resumenActual.ultimaActualizacion = new Date();

      await updateDoc(historialRef, historial);
    } catch (error) {
      console.error('Error al actualizar historial de vacaciones:', error);
      throw error;
    }
  }

  // ===== CÁLCULOS Y VALIDACIONES =====

  /**
   * Calcula los días de vacaciones disponibles para un usuario
   */
  async calcularVacacionesDisponibles(userId: string): Promise<number> {
    try {
      const config = await this.getConfiguracionVacaciones(userId);
      const historial = await this.getHistorialVacaciones(userId);
      
      if (!config) {
        console.log('No hay configuración de vacaciones para el usuario:', userId);
        return 0;
      }

      const fechaActual = new Date();
      const añosAntiguedad = this.calcularAñosAntiguedad(config.fechaIngreso, fechaActual);
      const diasCorresponden = this.calcularDiasCorresponden(añosAntiguedad, config);
      
      const diasTomados = historial?.resumenActual?.totalTomadas || 0;
      
      const resultado = Math.max(0, diasCorresponden - diasTomados);
      console.log(`Cálculo vacaciones para ${userId}:`, {
        añosAntiguedad,
        diasCorresponden,
        diasTomados,
        resultado
      });
      
      return resultado;
    } catch (error) {
      console.error('Error al calcular vacaciones disponibles:', error);
      return 0; // Retornar 0 en caso de error en lugar de lanzar excepción
    }
  }

  /**
   * Valida si una solicitud de vacaciones es válida
   */
  async validarSolicitudVacaciones(
    userId: string,
    fechaInicio: Date,
    fechaFin: Date
  ): Promise<{ esValida: boolean; errores: string[]; diasDisponibles: number }> {
    try {
      const errores: string[] = [];
      const diasDisponibles = await this.calcularVacacionesDisponibles(userId);
      const diasSolicitados = this.calcularDiasHabiles(fechaInicio, fechaFin);

      // Validar fechas
      if (fechaInicio < new Date()) {
        errores.push('La fecha de inicio no puede ser anterior a hoy');
      }

      if (fechaFin < fechaInicio) {
        errores.push('La fecha de fin no puede ser anterior a la fecha de inicio');
      }

      // Validar días disponibles
      if (diasSolicitados > diasDisponibles) {
        errores.push(`Solo tienes ${diasDisponibles} días disponibles`);
      }

      // Validar solapamientos
      const solapamientos = await this.verificarSolapamientos(userId, fechaInicio, fechaFin);
      if (solapamientos.length > 0) {
        errores.push('Existen solicitudes que se solapan con las fechas seleccionadas');
      }

      return {
        esValida: errores.length === 0,
        errores,
        diasDisponibles
      };
    } catch (error) {
      console.error('Error al validar solicitud de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Verifica si hay solapamientos con otras solicitudes
   */
  private async verificarSolapamientos(
    userId: string,
    fechaInicio: Date,
    fechaFin: Date
  ): Promise<SolicitudVacaciones[]> {
    try {
      const solicitudes = await this.getSolicitudesUsuario(userId, {
        estado: 'aprobada'
      });

      return solicitudes.filter(solicitud => {
        return (
          (fechaInicio <= solicitud.fechaFin && fechaFin >= solicitud.fechaInicio) ||
          (solicitud.fechaInicio <= fechaFin && solicitud.fechaFin >= fechaInicio)
        );
      });
    } catch (error) {
      console.error('Error al verificar solapamientos:', error);
      throw error;
    }
  }

  // ===== UTILIDADES =====

  /**
   * Calcula los años de antigüedad
   */
  private calcularAñosAntiguedad(fechaIngreso: Date | any, fechaActual: Date): number {
    const fechaIngresoDate = this.convertirTimestampADate(fechaIngreso);
    
    if (!fechaIngresoDate) {
      console.error('Fecha de ingreso inválida:', fechaIngreso);
      return 1; // Valor por defecto
    }
    
    const diffTime = Math.abs(fechaActual.getTime() - fechaIngresoDate.getTime());
    const diffYears = Math.ceil(diffTime / (1000 * 60 * 60 * 24 * 365));
    return Math.max(1, diffYears);
  }

  /**
   * Calcula los días que corresponden según la antigüedad
   */
  private calcularDiasCorresponden(añosAntiguedad: number, config: ConfiguracionVacaciones): number {
    try {
      // Verificar si hay configuración personalizada
      if (config.diasPersonalizadosPorAño && config.diasPersonalizadosPorAño[añosAntiguedad]) {
        return config.diasPersonalizadosPorAño[añosAntiguedad];
      }

      // Usar tabla por defecto
      const diasBase = DIAS_VACACIONES_ANTIGUEDAD[añosAntiguedad] || DIAS_VACACIONES_ANTIGUEDAD[10] || 20;
      
      // Aplicar ajustes manuales
      const ajusteTotal = config.ajustesManuales?.reduce((total, ajuste) => {
        return total + (ajuste.diasAjustados || 0);
      }, 0) || 0;

      const resultado = Math.max(0, diasBase + ajusteTotal);
      console.log(`Días corresponden para año ${añosAntiguedad}:`, {
        diasBase,
        ajusteTotal,
        resultado
      });
      
      return resultado;
    } catch (error) {
      console.error('Error al calcular días corresponden:', error);
      return 20; // Valor por defecto
    }
  }

  /**
   * Calcula los días hábiles entre dos fechas
   */
  private calcularDiasHabiles(fechaInicio: Date, fechaFin: Date): number {
    let diasHabiles = 0;
    const fecha = new Date(fechaInicio);
    
    while (fecha <= fechaFin) {
      const diaSemana = fecha.getDay();
      if (diaSemana !== 0 && diaSemana !== 6) { // Excluir sábado (6) y domingo (0)
        diasHabiles++;
      }
      fecha.setDate(fecha.getDate() + 1);
    }
    
    return diasHabiles;
  }

  // ===== REPORTES Y ESTADÍSTICAS =====

  /**
   * Obtiene estadísticas generales de vacaciones
   */
  async getEstadisticasVacaciones(): Promise<EstadisticasVacaciones> {
    try {
      // Esta función requeriría una colección de usuarios o una consulta más compleja
      // Por ahora retornamos datos de ejemplo
      return {
        totalEmpleados: 0,
        solicitudesPendientes: 0,
        solicitudesAprobadas: 0,
        solicitudesRechazadas: 0,
        promedioDiasDisponibles: 0,
        vencimientosProximos: 0
      };
    } catch (error) {
      console.error('Error al obtener estadísticas de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Obtiene vencimientos próximos de vacaciones
   */
  async getVencimientosProximos(): Promise<VencimientoProximo[]> {
    try {
      // Esta función requeriría una consulta más compleja
      // Por ahora retornamos array vacío
      return [];
    } catch (error) {
      console.error('Error al obtener vencimientos próximos:', error);
      throw error;
    }
  }
}

// Exportar instancia singleton
export const vacationService = VacationService.getInstance();
