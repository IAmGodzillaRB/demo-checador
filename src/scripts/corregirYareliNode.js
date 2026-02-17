// Script para ejecutar desde Node.js con ES modules
import admin from 'firebase-admin';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Obtener __dirname equivalente en ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Inicializar Firebase Admin
try {
  // Intentar cargar el service account
  const serviceAccountPath = join(__dirname, '../../../firebase-service-account.json');
  const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, 'utf8'));
  
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
} catch (error) {
  console.log('⚠️ No se encontró firebase-service-account.json, usando credenciales por defecto...');
  // Si no hay service account, usar credenciales por defecto del entorno
  admin.initializeApp();
}

const db = admin.firestore();

async function corregirVacacionesYareli() {
  console.log('🚀 [CORRECCION] Iniciando corrección para YARELI...');
  
  try {
    const yareliId = 'hjLNtsazeTf0WKfd0kYraru5Zqu1';
    
    // 1. Obtener configuración actual
    console.log('📊 [CORRECCION] Obteniendo configuración actual...');
    const datosRef = db.collection('usuarios').doc(yareliId).collection('vacaciones').doc('datos');
    const datosDoc = await datosRef.get();
    
    if (!datosDoc.exists) {
      console.error('❌ No se encontró configuración de vacaciones para YARELI');
      return;
    }
    
    const configuracionActual = datosDoc.data();
    console.log('📊 Configuración actual de YARELI:', {
      diasDisponibles: configuracionActual.diasDisponibles,
      diasTomados: configuracionActual.diasTomados,
      diasVencidos: configuracionActual.diasVencidos
    });
    
    // 2. Buscar solicitudes de vacaciones aprobadas
    console.log('🔍 [CORRECCION] Buscando solicitudes aprobadas...');
    const solicitudesQuery = db.collection('solicitudesVacacionesPermisos')
      .where('empleadoId', '==', yareliId)
      .where('tipo', '==', 'VACACIONES')
      .where('estado', '==', 'APROBADA');
    
    const solicitudesSnapshot = await solicitudesQuery.get();
    console.log(`📋 [CORRECCION] Encontradas ${solicitudesSnapshot.size} solicitudes aprobadas`);
    
    if (solicitudesSnapshot.empty) {
      console.log('ℹ️ No hay solicitudes de vacaciones aprobadas para procesar');
      return;
    }
    
    // 3. Calcular total de días a descontar
    let totalDiasADescontar = 0;
    const solicitudesProcesadas = [];
    
    solicitudesSnapshot.forEach(doc => {
      const solicitud = { id: doc.id, ...doc.data() };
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
      ...configuracionActual,
      diasDisponibles: Math.max(0, configuracionActual.diasDisponibles - totalDiasADescontar),
      diasTomados: configuracionActual.diasTomados + totalDiasADescontar,
      ultimaActualizacion: admin.firestore.FieldValue.serverTimestamp()
    };
    
    await datosRef.update(nuevaConfiguracion);
    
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
if (import.meta.url === `file://${process.argv[1]}`) {
  corregirVacacionesYareli()
    .then(resultado => {
      if (resultado.exito) {
        console.log('🎉 Script ejecutado exitosamente');
      } else {
        console.error('💥 Script falló:', resultado.error);
      }
      process.exit(resultado.exito ? 0 : 1);
    })
    .catch(error => {
      console.error('💥 Error fatal:', error);
      process.exit(1);
    });
}

export { corregirVacacionesYareli };
