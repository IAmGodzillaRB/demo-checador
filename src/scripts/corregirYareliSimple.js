// Script simplificado para ejecutar con las dependencias existentes del proyecto
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, query, where, getDocs, doc, getDoc, updateDoc } from 'firebase/firestore';

// Configuración de Firebase (usar la misma del proyecto)
const firebaseConfig = {
  // Aquí van las credenciales de Firebase del proyecto
  // Copia la configuración de tu firebaseConfig.ts
};

// Inicializar Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function corregirVacacionesYareli() {
  console.log('🚀 [CORRECCION] Iniciando corrección para YARELI...');
  
  try {
    const yareliId = 'hjLNtsazeTf0WKfd0kYraru5Zqu1';
    
    // 1. Obtener configuración actual
    console.log('📊 [CORRECCION] Obteniendo configuración actual...');
    const datosRef = doc(db, 'usuarios', yareliId, 'vacaciones', 'datos');
    const datosDoc = await getDoc(datosRef);
    
    if (!datosDoc.exists()) {
      console.error('❌ No se encontró configuración de vacaciones para YARELI');
      return { exito: false, error: 'Configuración no encontrada' };
    }
    
    const configuracionActual = datosDoc.data();
    console.log('📊 Configuración actual de YARELI:', {
      diasDisponibles: configuracionActual.diasDisponibles,
      diasTomados: configuracionActual.diasTomados,
      diasVencidos: configuracionActual.diasVencidos
    });
    
    // 2. Buscar solicitudes de vacaciones aprobadas
    console.log('🔍 [CORRECCION] Buscando solicitudes aprobadas...');
    const solicitudesQuery = query(
      collection(db, 'solicitudesVacacionesPermisos'),
      where('empleadoId', '==', yareliId),
      where('tipo', '==', 'VACACIONES'),
      where('estado', '==', 'APROBADA')
    );
    
    const solicitudesSnapshot = await getDocs(solicitudesQuery);
    console.log(`📋 [CORRECCION] Encontradas ${solicitudesSnapshot.size} solicitudes aprobadas`);
    
    if (solicitudesSnapshot.empty) {
      console.log('ℹ️ No hay solicitudes de vacaciones aprobadas para procesar');
      return { exito: true, mensaje: 'No hay solicitudes para procesar' };
    }
    
    // 3. Calcular total de días a descontar
    let totalDiasADescontar = 0;
    const solicitudesProcesadas = [];
    
    solicitudesSnapshot.forEach(docSnapshot => {
      const solicitud = { id: docSnapshot.id, ...docSnapshot.data() };
      console.log(`📝 Solicitud ${solicitud.folio || solicitud.id}:`, {
        diasSolicitados: solicitud.diasSolicitados,
        fechaInicio: solicitud.fechaInicio?.toDate?.() || solicitud.fechaInicio,
        fechaFin: solicitud.fechaFin?.toDate?.() || solicitud.fechaFin
      });
      
      totalDiasADescontar += solicitud.diasSolicitados || 0;
      solicitudesProcesadas.push(solicitud);
    });
    
    console.log(`📊 [CORRECCION] Total de días a descontar: ${totalDiasADescontar}`);
    
    // 4. Aplicar corrección
    console.log('🔄 [CORRECCION] Aplicando corrección...');
    
    const nuevaConfiguracion = {
      diasDisponibles: Math.max(0, configuracionActual.diasDisponibles - totalDiasADescontar),
      diasTomados: configuracionActual.diasTomados + totalDiasADescontar,
      ultimaActualizacion: new Date()
    };
    
    await updateDoc(datosRef, nuevaConfiguracion);
    
    // 5. Mostrar resultado
    console.log('✅ [CORRECCION] Corrección aplicada exitosamente!');
    console.log('📊 [CORRECCION] Resumen de cambios:');
    console.log(`   Días disponibles: ${configuracionActual.diasDisponibles} → ${nuevaConfiguracion.diasDisponibles}`);
    console.log(`   Días tomados: ${configuracionActual.diasTomados} → ${nuevaConfiguracion.diasTomados}`);
    console.log(`   Días vencidos: ${configuracionActual.diasVencidos} (sin cambios)`);
    console.log(`   Solicitudes procesadas: ${solicitudesProcesadas.length}`);
    
    return {
      exito: true,
      solicitudesProcesadas: solicitudesProcesadas.length,
      diasDescontados: totalDiasADescontar,
      configuracionAnterior: configuracionActual,
      configuracionNueva: nuevaConfiguracion
    };
    
  } catch (error) {
    console.error('❌ [CORRECCION] Error en la corrección:', error);
    return { exito: false, error: error.message };
  }
}

// Ejecutar el script
corregirVacacionesYareli()
  .then(resultado => {
    if (resultado.exito) {
      console.log('🎉 Script ejecutado exitosamente');
    } else {
      console.error('💥 Script falló:', resultado.error);
    }
  })
  .catch(error => {
    console.error('💥 Error fatal:', error);
  });
