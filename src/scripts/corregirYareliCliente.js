// Script usando Firebase Client SDK (más simple)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, query, where, getDocs, doc, getDoc, updateDoc } from 'firebase/firestore';

// Configuración de Firebase (copia de tu firebaseConfig.ts)
const firebaseConfig = {
  apiKey: "AIzaSyDmvw4HvgGVaYBXELHn_kKNVcOYQGJYGvs",
  authDomain: "empleado-contagramm.firebaseapp.com",
  projectId: "empleado-contagramm",
  storageBucket: "empleado-contagramm.appspot.com",
  messagingSenderId: "1095583414675",
  appId: "1:1095583414675:web:2b8f2c8d8f8f8f8f8f8f8f"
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
      diasVencidos: configuracionActual.diasVencidos || 0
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
    
    // 3. Mostrar detalles de cada solicitud
    let totalDiasADescontar = 0;
    const solicitudesProcesadas = [];
    
    console.log('\n📝 [CORRECCION] Detalles de solicitudes encontradas:');
    solicitudesSnapshot.forEach((docSnapshot, index) => {
      const solicitud = { id: docSnapshot.id, ...docSnapshot.data() };
      
      console.log(`\n   ${index + 1}. Solicitud ${solicitud.folio || solicitud.id}:`);
      console.log(`      - Días solicitados: ${solicitud.diasSolicitados}`);
      console.log(`      - Fecha inicio: ${solicitud.fechaInicio?.toDate?.()?.toLocaleDateString() || 'N/A'}`);
      console.log(`      - Fecha fin: ${solicitud.fechaFin?.toDate?.()?.toLocaleDateString() || 'N/A'}`);
      console.log(`      - Motivo: ${solicitud.motivo || 'N/A'}`);
      console.log(`      - Días vencidos utilizados: ${solicitud.diasVencidosUtilizados || 0}`);
      console.log(`      - Días disponibles utilizados: ${solicitud.diasDisponiblesUtilizados || 0}`);
      
      totalDiasADescontar += solicitud.diasSolicitados || 0;
      solicitudesProcesadas.push(solicitud);
    });
    
    console.log(`\n📊 [CORRECCION] Total de días a descontar: ${totalDiasADescontar}`);
    
    // 4. Calcular nueva configuración
    const nuevaConfiguracion = {
      diasDisponibles: Math.max(0, configuracionActual.diasDisponibles - totalDiasADescontar),
      diasTomados: configuracionActual.diasTomados + totalDiasADescontar,
      diasVencidos: configuracionActual.diasVencidos || 0, // Mantener días vencidos
      ultimaActualizacion: new Date()
    };
    
    console.log('\n🔄 [CORRECCION] Cambios a aplicar:');
    console.log(`   Días disponibles: ${configuracionActual.diasDisponibles} → ${nuevaConfiguracion.diasDisponibles}`);
    console.log(`   Días tomados: ${configuracionActual.diasTomados} → ${nuevaConfiguracion.diasTomados}`);
    console.log(`   Días vencidos: ${configuracionActual.diasVencidos || 0} (sin cambios)`);
    
    // 5. Aplicar corrección
    console.log('\n🔄 [CORRECCION] Aplicando corrección a Firestore...');
    await updateDoc(datosRef, nuevaConfiguracion);
    
    // 6. Mostrar resultado final
    console.log('\n✅ [CORRECCION] ¡Corrección aplicada exitosamente!');
    console.log('\n📊 [CORRECCION] RESUMEN FINAL:');
    console.log('='.repeat(50));
    console.log(`👤 Usuario: YARELI SIRAHIT PEÑA CHÁVEZ`);
    console.log(`📋 Solicitudes procesadas: ${solicitudesProcesadas.length}`);
    console.log(`📅 Total días descontados: ${totalDiasADescontar}`);
    console.log(`📊 Configuración actualizada:`);
    console.log(`   • Días disponibles: ${configuracionActual.diasDisponibles} → ${nuevaConfiguracion.diasDisponibles} (${configuracionActual.diasDisponibles - nuevaConfiguracion.diasDisponibles} descontados)`);
    console.log(`   • Días tomados: ${configuracionActual.diasTomados} → ${nuevaConfiguracion.diasTomados} (+${totalDiasADescontar} sumados)`);
    console.log(`   • Días vencidos: ${configuracionActual.diasVencidos || 0} (sin cambios)`);
    console.log('='.repeat(50));
    
    return {
      exito: true,
      solicitudesProcesadas: solicitudesProcesadas.length,
      diasDescontados: totalDiasADescontar,
      configuracionAnterior: configuracionActual,
      configuracionNueva: nuevaConfiguracion
    };
    
  } catch (error) {
    console.error('\n❌ [CORRECCION] Error en la corrección:', error);
    console.error('Stack trace:', error.stack);
    return { exito: false, error: error.message };
  }
}

// Ejecutar el script
console.log('🔧 Script de Corrección de Vacaciones - YARELI');
console.log('='.repeat(50));

corregirVacacionesYareli()
  .then(resultado => {
    if (resultado.exito) {
      console.log('\n🎉 ¡Script ejecutado exitosamente!');
      if (resultado.mensaje) {
        console.log(`ℹ️ ${resultado.mensaje}`);
      }
    } else {
      console.error('\n💥 Script falló:', resultado.error);
    }
    process.exit(resultado.exito ? 0 : 1);
  })
  .catch(error => {
    console.error('\n💥 Error fatal:', error);
    process.exit(1);
  });
