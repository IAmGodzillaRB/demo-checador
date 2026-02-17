import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  addDoc, 
  updateDoc, 
  setDoc,
  query, 
  where, 
  orderBy
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import {
  SolicitudVacaciones,
  HistorialVacaciones,
  FiltroSolicitudes,
  EstadisticasVacaciones,
  VencimientoProximo,
  DIAS_VACACIONES_ANTIGUEDAD_PRE_2023,
  DIAS_VACACIONES_ANTIGUEDAD_POST_2023,
  DatosVacaciones
} from '../types/Vacaciones';

export class VacationService {
  private static instance: VacationService;

  public static getInstance(): VacationService {
    if (!VacationService.instance) {
      VacationService.instance = new VacationService();
    }
    return VacationService.instance;
  }

  /*
   * Función comentada temporalmente para evitar warnings de TypeScript
   * Se puede descomentar si se necesita en el futuro
   * 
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
  */

  // ===== CONFIGURACIÓN DE VACACIONES =====
  
  /**
   * Obtiene los datos de vacaciones de un usuario
   */
  async getConfiguracionVacaciones(userId: string): Promise<DatosVacaciones | null> {
    try {
      const datosDoc = await getDoc(
        doc(db, 'usuarios', userId, 'vacaciones', 'datos')
      );

      if (datosDoc.exists()) {
        const data = datosDoc.data();
        return {
          ...data,
          fechaIngreso: data.fechaIngreso?.toDate?.() || data.fechaIngreso,
          ultimaActualizacion: data.ultimaActualizacion?.toDate?.() || data.ultimaActualizacion
        } as DatosVacaciones;
      }

      return null;
    } catch (error) {
      console.error('Error al obtener datos de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Crea o actualiza la configuración de vacaciones
   */
  async setConfiguracionVacaciones(
    userId: string, 
    config: Partial<DatosVacaciones>,
    actualizarCache: boolean = false
  ): Promise<void> {
    try {
      const datosRef = doc(db, 'usuarios', userId, 'vacaciones', 'datos');
      const configConFecha = {
        ...config,
        ultimaActualizacion: config.ultimaActualizacion || new Date()
      };
      
      await setDoc(datosRef, configConFecha, { merge: true });

      if (actualizarCache) {
        await this.actualizarCacheUsuario(userId);
      }
    } catch (error) {
      console.error('Error al actualizar datos de vacaciones:', error);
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
   * Devuelve datos combinados de vacaciones (config + historial) si existen
   * Usado por EditSeniorityModal para verificar inicialización
   */
  async getDatosVacaciones(userId: string): Promise<{ configuracion: DatosVacaciones | null; historial: HistorialVacaciones | null; solicitudesAsignadas?: string[] } | null> {
    try {
      const [config, historial, userDoc] = await Promise.all([
        this.getConfiguracionVacaciones(userId),
        this.getHistorialVacaciones(userId),
        getDoc(doc(db, 'usuarios', userId))
      ]);

      // Obtener solicitudes asignadas del documento del usuario
      const solicitudesAsignadas = userDoc.exists() ? userDoc.data()?.vacaciones?.solicitudesAsignadas : undefined;

      if (!config && !historial) return null;
      return { 
        configuracion: config, 
        historial,
        solicitudesAsignadas: solicitudesAsignadas || []
      };
    } catch (error) {
      console.error('Error al obtener datos de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Inicializa datos de vacaciones (configuración + historial base)
   */
  async inicializarDatosVacaciones(userId: string, fechaIngreso: Date): Promise<void> {
    try {
      // Crear configuración inicial
      await this.inicializarConfiguracionVacaciones(userId, fechaIngreso, /*actualizarCache*/ true);

      // Asegurar historial base
      const historialRef = doc(db, 'usuarios', userId, 'vacaciones', 'historial');
      const historialDocSnap = await getDoc(historialRef);
      if (!historialDocSnap.exists()) {
        const historialBase: HistorialVacaciones = {
          periodos: [],
          resumenActual: {
            totalAcumuladas: 0,
            totalTomadas: 0,
            totalDisponibles: 0,
            totalVencidas: 0,
            ultimaActualizacion: new Date()
          }
        };
        await setDoc(historialRef, historialBase as any);
      }
    } catch (error) {
      console.error('Error al inicializar datos de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Guarda los IDs de solicitudes ya asignadas para evitar duplicados
   */
  async guardarSolicitudesAsignadas(userId: string, solicitudesIds: string[]): Promise<void> {
    try {
      const userRef = doc(db, 'usuarios', userId);
      
      // Obtener solicitudes ya asignadas existentes
      const datosActuales = await this.getDatosVacaciones(userId);
      console.log('🔍 [SERVICE] Datos actuales completos:', datosActuales);
      
      const solicitudesExistentes = datosActuales?.solicitudesAsignadas || [];
      console.log('🔍 [SERVICE] Solicitudes existentes encontradas:', solicitudesExistentes);
      console.log('🔍 [SERVICE] Nuevas solicitudes a agregar:', solicitudesIds);
      
      // Si se pasa un array vacío, significa que queremos limpiar/actualizar la lista completa
      // Si se pasan IDs, los combinamos con los existentes
      let solicitudesCombinadas: string[];
      
      if (solicitudesIds.length === 0) {
        // Limpiar completamente
        solicitudesCombinadas = [];
      } else if (solicitudesIds.every(id => solicitudesExistentes.includes(id))) {
        // Si todos los IDs ya existen, usar solo los que se pasan (para limpiar)
        solicitudesCombinadas = solicitudesIds;
      } else {
        // Combinar con las nuevas (evitar duplicados)
        solicitudesCombinadas = [...new Set([...solicitudesExistentes, ...solicitudesIds])];
      }
      
      console.log('🔍 [SERVICE] Solicitudes combinadas:', solicitudesCombinadas);
      
      await updateDoc(userRef, {
        'vacaciones.solicitudesAsignadas': solicitudesCombinadas
      });
      
      console.log('✅ [SERVICE] Solicitudes asignadas guardadas en Firebase');
      
      // Verificar que se guardó correctamente
      const verificacion = await this.getDatosVacaciones(userId);
      console.log('🔍 [SERVICE] Verificación después de guardar:', verificacion?.solicitudesAsignadas);
    } catch (error) {
      console.error('❌ [SERVICE] Error al guardar solicitudes asignadas:', error);
      throw error;
    }
  }

  /**
   * Recalcula y actualiza datos de vacaciones tras cambiar fechaIngreso
   */
  async calcularYActualizarDatosVacaciones(
    userId: string,
    fechaIngreso: Date,
    overrides?: Record<number, number>,
    diasTomadosPorPeriodo?: Record<number, number>,
    detallesPorPeriodo?: Record<number, any[]>
  ): Promise<void> {
    try {
      console.log('🚀 [SERVICIO] INICIO calcularYActualizarDatosVacaciones:', {
        userId,
        fechaIngreso,
        overrides,
        'overrides type': typeof overrides,
        'overrides keys': overrides ? Object.keys(overrides) : 'undefined',
        'overrides values': overrides ? Object.values(overrides) : 'undefined',
        diasTomadosPorPeriodo,
        'diasTomadosPorPeriodo keys': diasTomadosPorPeriodo ? Object.keys(diasTomadosPorPeriodo) : 'undefined',
        'diasTomadosPorPeriodo length': diasTomadosPorPeriodo ? Object.keys(diasTomadosPorPeriodo).length : 0
      });

      // SIEMPRE usar los datos del modal si están disponibles
      let totalTomadas = 0;
      if (diasTomadosPorPeriodo && Object.keys(diasTomadosPorPeriodo).length > 0) {
        totalTomadas = Object.values(diasTomadosPorPeriodo).reduce((sum, dias) => sum + dias, 0);
        console.log('✅ [SERVICIO] Usando días tomados del MODAL:', diasTomadosPorPeriodo, 'Total:', totalTomadas);
      } else {
        const historial = await this.getHistorialVacaciones(userId);
        totalTomadas = historial?.resumenActual?.totalTomadas ?? 0;
        console.log('⚠️ [SERVICIO] Usando días tomados de FIREBASE (fallback):', totalTomadas);
      }

      // Los días adelantados no se manejan en esta versión del sistema

      // Cálculo de períodos y vencimiento según LFT Art. 81 (12 meses tras fin de año laboral)
      const ahora = new Date();
      const ingreso = new Date(fechaIngreso);

      // Años completos transcurridos
      let años = ahora.getFullYear() - ingreso.getFullYear();
      const aniversarioEsteAño = new Date(ingreso);
      aniversarioEsteAño.setFullYear(ingreso.getFullYear() + años);
      if (ahora < aniversarioEsteAño) años--;
      if (años < 0) años = 0;

      let totalVencidos = 0;
      let totalVigentes = 0;
      let totalCorresponden = 0;

      let añosParaCalcular = años;

      console.log('🔍 [SERVICIO] Calculando vacaciones:', {
        userId,
        años: añosParaCalcular,
        diasTomadosPorPeriodo,
        overrides
      });

      for (let i = 1; i <= añosParaCalcular; i++) {
        const finAnioLaboral = new Date(ingreso);
        finAnioLaboral.setFullYear(ingreso.getFullYear() + i);
        const fechaVencimiento = new Date(finAnioLaboral);
        fechaVencimiento.setMonth(fechaVencimiento.getMonth() + 12);

        const añoPeriodo = ingreso.getFullYear() + i;
        const tablaPeriodo = this.obtenerTablaVacacionesPorPeriodo(añoPeriodo);
        const diasTablaCompleta = tablaPeriodo[i] ?? tablaPeriodo[30] ?? 30;
        const override = overrides ? overrides[i] : undefined;

        let diasDelPeriodo = (typeof override === 'number') ? override : diasTablaCompleta;

        // Compatibilidad: si existe un override histórico con valor 50% y el período ya completó 1 año,
        // usar el total anual correspondiente (sin tocar días tomados/detalles).
        if (typeof override === 'number') {
          const inicioPeriodo = new Date(ingreso);
          inicioPeriodo.setFullYear(ingreso.getFullYear() + (i - 1));
          const finPeriodo = new Date(inicioPeriodo);
          finPeriodo.setFullYear(finPeriodo.getFullYear() + 1);

          const diasProporcionales = Math.floor(diasTablaCompleta / 2);
          if (override === diasProporcionales && ahora >= finPeriodo) {
            diasDelPeriodo = diasTablaCompleta;
          }
        }
        
        console.log(`🔧 [SERVICIO] Año ${i} - Override: ${overrides?.[i]}, Tabla: ${diasTablaCompleta}, Usado: ${diasDelPeriodo}`);
        const diasTomadosEsteAnio = diasTomadosPorPeriodo ? (diasTomadosPorPeriodo[i] || 0) : 0;
        
        totalCorresponden += diasDelPeriodo;
        
        const estaVencido = ahora > fechaVencimiento;
        const diasNoTomados = Math.max(0, diasDelPeriodo - diasTomadosEsteAnio);
        
        console.log(`📅 [SERVICIO] Año ${i}:`, {
          diasDelPeriodo,
          diasTomadosEsteAnio,
          diasNoTomados,
          estaVencido,
          fechaVencimiento: fechaVencimiento.toISOString().split('T')[0]
        });
        
        if (estaVencido) {
          // Período vencido: los días no tomados se consideran vencidos
          totalVencidos += diasNoTomados;
        } else {
          // Período vigente: los días no tomados están disponibles
          totalVigentes += diasNoTomados;
        }
      }

      console.log('📊 [SERVICIO] Totales calculados:', {
        totalCorresponden,
        totalVencidos,
        totalVigentes,
        totalTomadas
      });

      // Los disponibles son los días vigentes (no vencidos) menos los ya tomados
      const disponiblesNetos = totalVigentes;

      // Persistir SOLO los campos solicitados en usuarios/{id}/vacaciones/datos
      await this.setConfiguracionVacaciones(userId, {
        fechaIngreso: ingreso,
        diasDisponibles: disponiblesNetos,
        diasTomados: totalTomadas,
        diasVencidos: totalVencidos,
        ultimaActualizacion: new Date()
      }, /*actualizarCache*/ true);

      // Actualizar o crear historial con los datos de períodos individuales
      const historialRef = doc(db, 'usuarios', userId, 'vacaciones', 'historial');
      const historialSnap = await getDoc(historialRef);
      
      if (diasTomadosPorPeriodo) {
        // Crear/actualizar períodos individuales en el historial
        const periodos = [];
        for (let i = 1; i <= añosParaCalcular; i++) {
          const añoPeriodo = ingreso.getFullYear() + i;
          const tablaPeriodo = this.obtenerTablaVacacionesPorPeriodo(añoPeriodo);
          const diasTablaCompleta = tablaPeriodo[i] ?? tablaPeriodo[30] ?? 30;
          const override = overrides ? overrides[i] : undefined;

          let diasPorAño = (overrides && typeof overrides[i] === 'number') ? overrides[i]! : diasTablaCompleta;

          // Compatibilidad: si el historial/overrides trae 50% y ya pasó el aniversario del período, subir a total anual
          if (typeof override === 'number') {
            const inicioPeriodo = new Date(ingreso);
            inicioPeriodo.setFullYear(ingreso.getFullYear() + (i - 1));
            const finPeriodo = new Date(inicioPeriodo);
            finPeriodo.setFullYear(finPeriodo.getFullYear() + 1);

            const diasProporcionales = Math.floor(diasTablaCompleta / 2);
            if (override === diasProporcionales && ahora >= finPeriodo) {
              diasPorAño = diasTablaCompleta;
            }
          }

          const diasTomadosEsteAño = diasTomadosPorPeriodo[i] || 0;
          
          const finAnioLaboral = new Date(ingreso);
          finAnioLaboral.setFullYear(ingreso.getFullYear() + i);
          const fechaVencimiento = new Date(finAnioLaboral);
          fechaVencimiento.setMonth(fechaVencimiento.getMonth() + 12);
          
          // Calcular días vencidos para este período específico
          const diasNoTomados = Math.max(0, diasPorAño - diasTomadosEsteAño);
          const diasVencidosDelPeriodo = ahora > fechaVencimiento ? diasNoTomados : 0;
          
          periodos.push({
            año: i,
            diasCorresponden: diasPorAño,
            diasTomados: diasTomadosEsteAño,
            diasVencidos: diasVencidosDelPeriodo,
            fechaVencimiento: fechaVencimiento,
            solicitudesIds: [],
            detallesDiasTomados: detallesPorPeriodo ? (detallesPorPeriodo[i] || []) : []
          });
        }

        
        // Validar que todos los valores sean definidos antes de enviar a Firebase
        const historialData: HistorialVacaciones = {
          periodos: periodos.map(periodo => ({
            año: periodo.año || 0,
            diasCorresponden: periodo.diasCorresponden || 0,
            diasTomados: periodo.diasTomados || 0,
            diasVencidos: periodo.diasVencidos || 0,
            fechaVencimiento: periodo.fechaVencimiento || new Date(),
            solicitudesIds: periodo.solicitudesIds || [],
            detallesDiasTomados: (periodo.detallesDiasTomados || []).map((detalle: any) => {
              // Limpiar el objeto para que solo contenga las propiedades válidas
              const detalleClean: any = {};
              
              // Solo incluir propiedades que no sean undefined
              if (detalle.numero !== undefined) detalleClean.numero = detalle.numero;
              if (detalle.año !== undefined) detalleClean.año = detalle.año;
              if (detalle.mes !== undefined) detalleClean.mes = detalle.mes;
              if (detalle.diasSeleccionados !== undefined) detalleClean.diasSeleccionados = detalle.diasSeleccionados;
              if (detalle.quincena !== undefined) detalleClean.quincena = detalle.quincena;
              if (detalle.totalDias !== undefined) detalleClean.totalDias = detalle.totalDias;
              if (detalle.periodoAsignado !== undefined) detalleClean.periodoAsignado = detalle.periodoAsignado;
              if (detalle.comentarios !== undefined) detalleClean.comentarios = detalle.comentarios;
              if (detalle.id !== undefined) detalleClean.id = detalle.id;
              
              // No incluir propiedades como esAdelantado, esMedioDia que pueden causar problemas
              
              return detalleClean;
            })
          })),
          resumenActual: {
            totalAcumuladas: (totalVigentes + totalVencidos) || 0,
            totalTomadas: totalTomadas || 0,
            totalDisponibles: disponiblesNetos || 0,
            totalVencidas: totalVencidos || 0,
            ultimaActualizacion: new Date()
          }
        };
        
        console.log('Datos a guardar en Firebase:', JSON.stringify(historialData, null, 2));
        await setDoc(historialRef, historialData);
      } else if (historialSnap.exists()) {
        // Solo actualizar resumen si no hay datos de períodos individuales
        const hist = historialSnap.data() as HistorialVacaciones;
        const updateData = {
          resumenActual: {
            ...hist.resumenActual,
            totalDisponibles: disponiblesNetos || 0,
            totalTomadas: totalTomadas || 0,
            totalVencidas: totalVencidos || 0,
            ultimaActualizacion: new Date()
          }
        };
        
        console.log('Datos de actualización para Firebase:', JSON.stringify(updateData, null, 2));
        await updateDoc(historialRef, updateData);
      }
    } catch (error) {
      console.error('Error al calcular y actualizar datos de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Recalcula automáticamente las vacaciones para empleados que cumplieron aniversario
   */
  async recalcularVacacionesPorAniversario(userId: string, fechaIngreso: Date): Promise<boolean> {
    try {
      const ahora = new Date();
      const ingreso = new Date(fechaIngreso);
      
      // Calcular años completos actuales
      let añosActuales = ahora.getFullYear() - ingreso.getFullYear();
      const aniversarioEsteAño = new Date(ingreso);
      aniversarioEsteAño.setFullYear(ingreso.getFullYear() + añosActuales);
      if (ahora < aniversarioEsteAño) añosActuales--;
      
      // Obtener configuración actual
      const configActual = await this.getConfiguracionVacaciones(userId);
      if (!configActual) return false;
      
      // Calcular años según la configuración guardada
      const ingresoGuardado = new Date(configActual.fechaIngreso);
      let añosGuardados = ahora.getFullYear() - ingresoGuardado.getFullYear();
      const aniversarioGuardado = new Date(ingresoGuardado);
      aniversarioGuardado.setFullYear(ingresoGuardado.getFullYear() + añosGuardados);
      if (ahora < aniversarioGuardado) añosGuardados--;
      
      // Si hay diferencia en años, recalcular
      if (añosActuales > añosGuardados) {
        console.log(`Recalculando vacaciones para usuario ${userId}: ${añosGuardados} → ${añosActuales} años`);
        await this.calcularYActualizarDatosVacaciones(userId, fechaIngreso);
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Error al recalcular vacaciones por aniversario:', error);
      return false;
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
      const datosRef = doc(db, 'usuarios', userId, 'vacaciones', 'datos');
      const datos: DatosVacaciones = {
        fechaIngreso,
        diasDisponibles: 0,
        diasTomados: 0,
        diasVencidos: 0,
        ultimaActualizacion: new Date()
      };
      
      await setDoc(datosRef, datos);
      
      if (actualizarCache) {
        await this.actualizarCacheUsuario(userId);
      }
    } catch (error) {
      console.error('Error al inicializar datos de vacaciones:', error);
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

      // Escribir el objeto completo del historial con merge para evitar problemas de tipado de UpdateData
      await setDoc(historialRef, historial as any, { merge: true });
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
      console.log(`🔍 [VACACIONES] Iniciando cálculo para usuario: ${userId}`);
      
      const config = await this.getConfiguracionVacaciones(userId);
      
      console.log(`📋 [VACACIONES] Configuración obtenida:`, {
        tieneConfig: !!config,
        fechaIngreso: config?.fechaIngreso,
        diasDisponibles: config?.diasDisponibles,
        diasVencidos: config?.diasVencidos,
        diasTomados: config?.diasTomados
      });
      
      if (!config) {
        console.warn(`⚠️ [VACACIONES] No hay configuración de vacaciones para el usuario: ${userId}`);
        console.warn(`⚠️ [VACACIONES] Esto puede indicar que el usuario no tiene datos de vacaciones configurados en Firestore`);
        return 0;
      }

      // USAR LOS DATOS YA CALCULADOS Y ALMACENADOS EN FIREBASE
      // En lugar de recalcular desde cero, usar los valores almacenados
      const diasDisponibles = config.diasDisponibles || 0;
      const diasVencidos = config.diasVencidos || 0;
      
      // El total disponible es la suma de días disponibles + días vencidos
      const totalDisponible = diasDisponibles + diasVencidos;
      
      console.log(`✅ [VACACIONES] Cálculo completado para ${userId}:`, {
        diasDisponibles,
        diasVencidos,
        totalDisponible,
        metodo: 'DATOS_ALMACENADOS_FIREBASE',
        fechaIngreso: config.fechaIngreso
      });
      
      // Validación adicional
      if (totalDisponible === 0 && config.fechaIngreso) {
        console.warn(`⚠️ [VACACIONES] Usuario ${userId} tiene 0 días disponibles. Verificar si necesita actualización de datos.`);
      }
      
      return totalDisponible;
    } catch (error) {
      console.error(`❌ [VACACIONES] Error al calcular vacaciones disponibles para ${userId}:`, error);
      console.error(`❌ [VACACIONES] Stack trace:`, (error as Error)?.stack);
      
      // En lugar de retornar 0 silenciosamente, proporcionar más información
      throw new Error(`Error al calcular vacaciones disponibles para usuario ${userId}: ${(error as Error)?.message || 'Error desconocido'}`);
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
      // Permitir fechas pasadas para solicitudes retroactivas (ej: enfermedad)
      // if (fechaInicio < new Date()) {
      //   errores.push('La fecha de inicio no puede ser anterior a hoy');
      // }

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
   * Determina qué tabla de vacaciones usar basada en el año del período vacacional
   * 
   * REFORMA "VACACIONES DIGNAS" (1 enero 2023):
   * - Períodos ANTES de 2023: Aplica tabla PRE-2023 (6 días mínimo)
   * - Períodos DESDE 2023: Aplica tabla POST-2023 (12 días mínimo)
   * 
   * La reforma NO es retroactiva pero SÍ aplica para todos los trabajadores
   * desde 2023, independientemente de cuándo ingresaron.
   */
  public obtenerTablaVacacionesPorPeriodo(añoPeriodo: number): Record<number, number> {
    // Si el período es antes de 2023, usa la tabla pre-reforma
    if (añoPeriodo < 2023) {
      return DIAS_VACACIONES_ANTIGUEDAD_PRE_2023 as Record<number, number>;
    } else {
      return DIAS_VACACIONES_ANTIGUEDAD_POST_2023 as Record<number, number>;
    }
  }

  /*
   * Función comentada temporalmente para evitar warnings de TypeScript
   * Se puede descomentar si se necesita en el futuro
   * 
  private calcularAñosAntiguedad(fechaIngreso: Date | any, fechaActual: Date): number {
    const fechaIngresoDate = this.convertirTimestampADate(fechaIngreso);
    
    if (!fechaIngresoDate) {
      console.error('Fecha de ingreso inválida:', fechaIngreso);
      return 1;
    }
    
    const diffTime = Math.abs(fechaActual.getTime() - fechaIngresoDate.getTime());
    const diffYears = Math.ceil(diffTime / (1000 * 60 * 60 * 24 * 365));
    return Math.max(1, diffYears);
  }
  */

  /*
   * Función comentada temporalmente para evitar warnings de TypeScript
   * Se puede descomentar si se necesita en el futuro
   * 
  private calcularDiasCorresponden(añosAntiguedad: number, fechaIngreso?: Date): number {
    try {
      let tabla: Record<number, number>;
      
      if (fechaIngreso) {
        tabla = DIAS_VACACIONES_ANTIGUEDAD_POST_2023 as Record<number, number>;
      } else {
        tabla = DIAS_VACACIONES_ANTIGUEDAD as Record<number, number>;
      }
      
      const diasBase = tabla[añosAntiguedad] ?? tabla[30] ?? 30;
      return Math.max(0, diasBase);
    } catch (error) {
      console.error('Error al calcular días corresponden:', error);
      return 20;
    }
  }
  */

  /**
   * Calcula los días hábiles entre dos fechas
   */
  private calcularDiasHabiles(fechaInicio: Date, fechaFin: Date): number {
    let diasHabiles = 0;
    const fecha = new Date(fechaInicio);
    
    while (fecha <= fechaFin) {
      const diaSemana = fecha.getDay();
      if (diaSemana !== 0 && diaSemana !== 6) { 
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
