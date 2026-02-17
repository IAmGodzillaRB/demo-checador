import { 
  collection, 
  getDocs, 
  query, 
  where, 
  doc, 
  getDoc, 
  runTransaction,
  Transaction
} from 'firebase/firestore';
import { db } from '../services/firebaseConfig';
import { vacationService } from '../services/vacationService';
import { SolicitudVacacionPermiso } from '../types/SolicitudVacacionesPermisos';

/**
 * Script para corregir retroactivamente las solicitudes de vacaciones aprobadas
 * que no se descontaron correctamente debido al bug en descontarDiasVacaciones
 */

interface UsuarioVacaciones {
  diasDisponibles: number;
  diasTomados: number;
  diasVencidos: number;
  fechaIngreso: any;
  ultimaActualizacion: any;
}

interface SolicitudProcesada {
  solicitudId: string;
  empleadoId: string;
  empleadoNombre: string;
  diasSolicitados: number;
  diasVencidosUtilizados: number;
  diasDisponiblesUtilizados: number;
  fechaAprobacion: Date;
  yaDescontada: boolean;
  accion: 'YA_PROCESADA' | 'DESCONTADA' | 'ERROR';
  error?: string;
}

class CorreccionVacacionesService {
  
  /**
   * Función principal para ejecutar la corrección
   */
  async ejecutarCorreccion(soloUsuario?: string): Promise<SolicitudProcesada[]> {
    console.log('🚀 [CORRECCION] Iniciando corrección de vacaciones aprobadas...');
    
    try {
      // 1. Obtener todas las solicitudes de vacaciones aprobadas
      const solicitudesAprobadas = await this.obtenerSolicitudesVacacionesAprobadas(soloUsuario);
      console.log(`📋 [CORRECCION] Encontradas ${solicitudesAprobadas.length} solicitudes de vacaciones aprobadas`);
      
      const resultados: SolicitudProcesada[] = [];
      
      // 2. Procesar cada solicitud
      for (const solicitud of solicitudesAprobadas) {
        console.log(`\n🔄 [CORRECCION] Procesando solicitud ${solicitud.id} - ${solicitud.empleadoNombre}`);
        
        try {
          const resultado = await this.procesarSolicitud(solicitud);
          resultados.push(resultado);
          
          // Pequeña pausa para no sobrecargar Firestore
          await this.esperar(100);
        } catch (error) {
          console.error(`❌ [CORRECCION] Error procesando solicitud ${solicitud.id}:`, error);
          resultados.push({
            solicitudId: solicitud.id,
            empleadoId: solicitud.empleadoId,
            empleadoNombre: solicitud.empleadoNombre,
            diasSolicitados: solicitud.diasSolicitados,
            diasVencidosUtilizados: solicitud.diasVencidosUtilizados || 0,
            diasDisponiblesUtilizados: solicitud.diasDisponiblesUtilizados || 0,
            fechaAprobacion: solicitud.fechaRespuesta || new Date(),
            yaDescontada: false,
            accion: 'ERROR',
            error: (error as Error).message
          });
        }
      }
      
      // 3. Mostrar resumen
      this.mostrarResumen(resultados);
      
      return resultados;
    } catch (error) {
      console.error('❌ [CORRECCION] Error general en la corrección:', error);
      throw error;
    }
  }
  
  /**
   * Obtiene todas las solicitudes de vacaciones aprobadas
   */
  private async obtenerSolicitudesVacacionesAprobadas(soloUsuario?: string): Promise<SolicitudVacacionPermiso[]> {
    try {
      let q = query(
        collection(db, 'solicitudesVacacionesPermisos'),
        where('tipo', '==', 'VACACIONES'),
        where('estado', '==', 'APROBADA')
      );
      
      if (soloUsuario) {
        q = query(
          collection(db, 'solicitudesVacacionesPermisos'),
          where('tipo', '==', 'VACACIONES'),
          where('estado', '==', 'APROBADA'),
          where('empleadoId', '==', soloUsuario)
        );
      }
      
      const querySnapshot = await getDocs(q);
      
      return querySnapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          fechaInicio: data.fechaInicio?.toDate?.() || data.fechaInicio,
          fechaFin: data.fechaFin?.toDate?.() || data.fechaFin,
          fechaSolicitud: data.fechaSolicitud?.toDate?.() || data.fechaSolicitud,
          fechaRespuesta: data.fechaRespuesta?.toDate?.() || data.fechaRespuesta,
        } as SolicitudVacacionPermiso;
      });
    } catch (error) {
      console.error('❌ [CORRECCION] Error obteniendo solicitudes:', error);
      throw error;
    }
  }
  
  /**
   * Procesa una solicitud individual
   */
  private async procesarSolicitud(solicitud: SolicitudVacacionPermiso): Promise<SolicitudProcesada> {
    const resultado: SolicitudProcesada = {
      solicitudId: solicitud.id,
      empleadoId: solicitud.empleadoId,
      empleadoNombre: solicitud.empleadoNombre,
      diasSolicitados: solicitud.diasSolicitados,
      diasVencidosUtilizados: solicitud.diasVencidosUtilizados || 0,
      diasDisponiblesUtilizados: solicitud.diasDisponiblesUtilizados || 0,
      fechaAprobacion: solicitud.fechaRespuesta || new Date(),
      yaDescontada: false,
      accion: 'ERROR'
    };
    
    try {
      // 1. Obtener configuración actual del usuario
      const configuracionActual = await this.obtenerConfiguracionUsuario(solicitud.empleadoId);
      if (!configuracionActual) {
        throw new Error('No se encontró configuración de vacaciones para el usuario');
      }
      
      console.log(`📊 [CORRECCION] Configuración actual de ${solicitud.empleadoNombre}:`, {
        diasDisponibles: configuracionActual.diasDisponibles,
        diasTomados: configuracionActual.diasTomados,
        diasVencidos: configuracionActual.diasVencidos
      });
      
      // 2. Verificar si ya se descontó correctamente
      const yaDescontada = await this.verificarSiYaSeDesconto(solicitud, configuracionActual);
      resultado.yaDescontada = yaDescontada;
      
      if (yaDescontada) {
        console.log(`✅ [CORRECCION] Solicitud ${solicitud.id} ya está correctamente descontada`);
        resultado.accion = 'YA_PROCESADA';
        return resultado;
      }
      
      // 3. Aplicar el descuento correcto
      console.log(`🔄 [CORRECCION] Aplicando descuento para solicitud ${solicitud.id}...`);
      await this.aplicarDescuentoCorrecto(solicitud, configuracionActual);
      
      console.log(`✅ [CORRECCION] Descuento aplicado correctamente para ${solicitud.empleadoNombre}`);
      resultado.accion = 'DESCONTADA';
      
      return resultado;
    } catch (error) {
      console.error(`❌ [CORRECCION] Error procesando solicitud ${solicitud.id}:`, error);
      resultado.error = (error as Error).message;
      return resultado;
    }
  }
  
  /**
   * Obtiene la configuración actual de vacaciones de un usuario
   */
  private async obtenerConfiguracionUsuario(userId: string): Promise<UsuarioVacaciones | null> {
    try {
      const datosRef = doc(db, 'usuarios', userId, 'vacaciones', 'datos');
      const datosDoc = await getDoc(datosRef);
      
      if (!datosDoc.exists()) {
        console.warn(`⚠️ [CORRECCION] No se encontró configuración para usuario ${userId}`);
        return null;
      }
      
      return datosDoc.data() as UsuarioVacaciones;
    } catch (error) {
      console.error(`❌ [CORRECCION] Error obteniendo configuración de ${userId}:`, error);
      return null;
    }
  }
  
  /**
   * Verifica si una solicitud ya se descontó correctamente
   * Esto es complejo porque necesitamos inferir si el descuento ya se aplicó
   */
  private async verificarSiYaSeDesconto(
    solicitud: SolicitudVacacionPermiso, 
    configuracion: UsuarioVacaciones
  ): Promise<boolean> {
    try {
      // Estrategia: Si la solicitud tiene diasVencidosUtilizados y diasDisponiblesUtilizados
      // y la fecha de la solicitud es anterior a la última actualización de la configuración,
      // probablemente ya se descontó
      
      const tieneDesglose = (solicitud.diasVencidosUtilizados || 0) > 0 || (solicitud.diasDisponiblesUtilizados || 0) > 0;
      
      if (!tieneDesglose) {
        console.log(`⚠️ [CORRECCION] Solicitud ${solicitud.id} no tiene desglose de días - probablemente no se descontó`);
        return false;
      }
      
      // Verificar si la fecha de respuesta es anterior a la última actualización
      const fechaRespuesta = solicitud.fechaRespuesta;
      const ultimaActualizacion = configuracion.ultimaActualizacion?.toDate?.() || configuracion.ultimaActualizacion;
      
      if (fechaRespuesta && ultimaActualizacion && fechaRespuesta < ultimaActualizacion) {
        console.log(`✅ [CORRECCION] Solicitud ${solicitud.id} parece ya procesada (fecha respuesta < última actualización)`);
        return true;
      }
      
      // Si no podemos determinar con certeza, asumimos que NO se descontó
      console.log(`❓ [CORRECCION] No se puede determinar con certeza si la solicitud ${solicitud.id} ya se descontó - aplicando descuento`);
      return false;
    } catch (error) {
      console.error(`❌ [CORRECCION] Error verificando descuento para solicitud ${solicitud.id}:`, error);
      return false;
    }
  }
  
  /**
   * Aplica el descuento correcto para una solicitud
   */
  private async aplicarDescuentoCorrecto(
    solicitud: SolicitudVacacionPermiso,
    _configuracionActual: UsuarioVacaciones
  ): Promise<void> {
    try {
      // Usar transacción para garantizar consistencia
      await runTransaction(db, async (transaction: Transaction) => {
        const datosRef = doc(db, 'usuarios', solicitud.empleadoId, 'vacaciones', 'datos');
        
        // Volver a leer la configuración dentro de la transacción
        const datosDoc = await transaction.get(datosRef);
        if (!datosDoc.exists()) {
          throw new Error('Configuración de usuario no encontrada en transacción');
        }
        
        const configuracion = datosDoc.data() as UsuarioVacaciones;
        
        // Calcular el descuento correcto
        const diasSolicitados = solicitud.diasSolicitados;
        let diasVencidosAUsar = 0;
        let diasDisponiblesAUsar = 0;
        
        // Usar primero días vencidos, luego disponibles
        if (configuracion.diasVencidos > 0) {
          diasVencidosAUsar = Math.min(diasSolicitados, configuracion.diasVencidos);
          diasDisponiblesAUsar = diasSolicitados - diasVencidosAUsar;
        } else {
          diasDisponiblesAUsar = diasSolicitados;
        }
        
        console.log(`📊 [CORRECCION] Descuento calculado para ${solicitud.empleadoNombre}:`, {
          diasSolicitados,
          diasVencidosAUsar,
          diasDisponiblesAUsar,
          configuracionAntes: {
            diasDisponibles: configuracion.diasDisponibles,
            diasTomados: configuracion.diasTomados,
            diasVencidos: configuracion.diasVencidos
          }
        });
        
        // Aplicar el descuento
        const nuevaConfiguracion = {
          ...configuracion,
          diasDisponibles: Math.max(0, configuracion.diasDisponibles - diasDisponiblesAUsar),
          diasTomados: configuracion.diasTomados + diasSolicitados,
          diasVencidos: Math.max(0, configuracion.diasVencidos - diasVencidosAUsar),
          ultimaActualizacion: new Date()
        };
        
        console.log(`📊 [CORRECCION] Nueva configuración:`, {
          diasDisponibles: `${configuracion.diasDisponibles} → ${nuevaConfiguracion.diasDisponibles}`,
          diasTomados: `${configuracion.diasTomados} → ${nuevaConfiguracion.diasTomados}`,
          diasVencidos: `${configuracion.diasVencidos} → ${nuevaConfiguracion.diasVencidos}`
        });
        
        // Actualizar en Firestore
        transaction.update(datosRef, nuevaConfiguracion);
        
        console.log(`✅ [CORRECCION] Configuración actualizada para ${solicitud.empleadoNombre}`);
      });
      
      // Actualizar el caché del usuario
      await vacationService.setConfiguracionVacaciones(solicitud.empleadoId, {}, true);
      
    } catch (error) {
      console.error(`❌ [CORRECCION] Error aplicando descuento:`, error);
      throw error;
    }
  }
  
  /**
   * Muestra un resumen de los resultados
   */
  private mostrarResumen(resultados: SolicitudProcesada[]): void {
    console.log('\n' + '='.repeat(60));
    console.log('📊 RESUMEN DE CORRECCIÓN DE VACACIONES');
    console.log('='.repeat(60));
    
    const yaProceadas = resultados.filter(r => r.accion === 'YA_PROCESADA').length;
    const descontadas = resultados.filter(r => r.accion === 'DESCONTADA').length;
    const errores = resultados.filter(r => r.accion === 'ERROR').length;
    
    console.log(`📋 Total de solicitudes procesadas: ${resultados.length}`);
    console.log(`✅ Ya estaban correctas: ${yaProceadas}`);
    console.log(`🔄 Corregidas exitosamente: ${descontadas}`);
    console.log(`❌ Errores: ${errores}`);
    
    if (errores > 0) {
      console.log('\n❌ ERRORES ENCONTRADOS:');
      resultados.filter(r => r.accion === 'ERROR').forEach((resultado, index) => {
        console.log(`${index + 1}. ${resultado.empleadoNombre} (${resultado.solicitudId}): ${resultado.error}`);
      });
    }
    
    if (descontadas > 0) {
      console.log('\n✅ SOLICITUDES CORREGIDAS:');
      resultados.filter(r => r.accion === 'DESCONTADA').forEach((resultado, index) => {
        console.log(`${index + 1}. ${resultado.empleadoNombre}: ${resultado.diasSolicitados} días descontados`);
      });
    }
    
    console.log('='.repeat(60));
  }
  
  /**
   * Función auxiliar para pausas
   */
  private esperar(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Exportar la clase y funciones utilitarias
export const correccionVacacionesService = new CorreccionVacacionesService();

// Función específica para YARELI
export async function corregirVacacionesYareli(): Promise<SolicitudProcesada[]> {
  console.log('🎯 [YARELI] Iniciando corrección específica para YARELI SIRAHIT PEÑA CHÁVEZ...');
  
  // ID de YARELI según los datos proporcionados
  const yareliId = 'hjLNtsazeTf0WKfd0kYraru5Zqu1';
  
  return await correccionVacacionesService.ejecutarCorreccion(yareliId);
}

// Función para corregir todas las solicitudes
export async function corregirTodasLasVacaciones(): Promise<SolicitudProcesada[]> {
  console.log('🌍 [TODAS] Iniciando corrección para todas las solicitudes de vacaciones...');
  
  return await correccionVacacionesService.ejecutarCorreccion();
}

// Hacer las funciones disponibles en la consola del navegador
if (typeof window !== 'undefined') {
  (window as any).corregirVacacionesYareli = corregirVacacionesYareli;
  (window as any).corregirTodasLasVacaciones = corregirTodasLasVacaciones;
  
  console.log('🔧 Funciones de corrección disponibles:');
  console.log('- window.corregirVacacionesYareli() - Corrige solo las vacaciones de YARELI');
  console.log('- window.corregirTodasLasVacaciones() - Corrige todas las solicitudes de vacaciones');
}
