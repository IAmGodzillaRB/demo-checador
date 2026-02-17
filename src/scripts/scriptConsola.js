// Script simplificado para ejecutar en la consola del navegador
// Copia y pega este código completo en la consola

(async function corregirVacacionesYareli() {
  console.log('🚀 [CORRECCION] Iniciando corrección para YARELI...');
  
  try {
    // Importar Firebase
    const { collection, getDocs, query, where, doc, getDoc, runTransaction } = window.firebase.firestore;
    const db = window.firebase.firestore();
    
    // ID de YARELI
    const yareliId = 'hjLNtsazeTf0WKfd0kYraru5Zqu1';
    
    console.log('🔍 [CORRECCION] Buscando solicitudes de YARELI...');
    
    // Buscar solicitudes de vacaciones aprobadas de YARELI
    const solicitudesQuery = query(
      collection(db, 'solicitudesVacacionesPermisos'),
      where('tipo', '==', 'VACACIONES'),
      where('estado', '==', 'APROBADA'),
      where('empleadoId', '==', yareliId)
    );
    
    const solicitudesSnapshot = await getDocs(solicitudesQuery);
    console.log(`📋 [CORRECCION] Encontradas ${solicitudesSnapshot.size} solicitudes de YARELI`);
    
    if (solicitudesSnapshot.empty) {
      console.log('❌ No se encontraron solicitudes de vacaciones aprobadas para YARELI');
      return;
    }
    
    // Obtener configuración actual de YARELI
    const datosRef = doc(db, 'usuarios', yareliId, 'vacaciones', 'datos');
    const datosDoc = await getDoc(datosRef);
    
    if (!datosDoc.exists()) {
      console.log('❌ No se encontró configuración de vacaciones para YARELI');
      return;
    }
    
    const configuracionActual = datosDoc.data();
    console.log('📊 [CORRECCION] Configuración actual de YARELI:', {
      diasDisponibles: configuracionActual.diasDisponibles,
      diasTomados: configuracionActual.diasTomados,
      diasVencidos: configuracionActual.diasVencidos
    });
    
    // Procesar cada solicitud
    let totalDiasADescontar = 0;
    const solicitudesProcesadas = [];
    
    solicitudesSnapshot.docs.forEach(docSolicitud => {
      const solicitud = { id: docSolicitud.id, ...docSolicitud.data() };
      console.log(`🔍 [CORRECCION] Solicitud ${solicitud.id}:`, {
        diasSolicitados: solicitud.diasSolicitados,
        fechaInicio: solicitud.fechaInicio?.toDate?.() || solicitud.fechaInicio,
        fechaFin: solicitud.fechaFin?.toDate?.() || solicitud.fechaFin,
        folio: solicitud.folio
      });
      
      totalDiasADescontar += solicitud.diasSolicitados;
      solicitudesProcesadas.push(solicitud);
    });
    
    console.log(`📊 [CORRECCION] Total de días a descontar: ${totalDiasADescontar}`);
    
    // Aplicar corrección usando transacción
    await runTransaction(db, async (transaction) => {
      // Volver a leer la configuración dentro de la transacción
      const datosDocTx = await transaction.get(datosRef);
      if (!datosDocTx.exists()) {
        throw new Error('Configuración no encontrada en transacción');
      }
      
      const configuracion = datosDocTx.data();
      
      // Calcular nueva configuración
      const nuevaConfiguracion = {
        ...configuracion,
        diasDisponibles: Math.max(0, configuracion.diasDisponibles - totalDiasADescontar),
        diasTomados: configuracion.diasTomados + totalDiasADescontar,
        ultimaActualizacion: new Date()
      };
      
      console.log('📊 [CORRECCION] Aplicando nueva configuración:', {
        diasDisponibles: `${configuracion.diasDisponibles} → ${nuevaConfiguracion.diasDisponibles}`,
        diasTomados: `${configuracion.diasTomados} → ${nuevaConfiguracion.diasTomados}`,
        diasVencidos: `${configuracion.diasVencidos} → ${nuevaConfiguracion.diasVencidos}`
      });
      
      // Actualizar en Firestore
      transaction.update(datosRef, nuevaConfiguracion);
    });
    
    console.log('✅ [CORRECCION] Corrección aplicada exitosamente para YARELI');
    console.log('📊 [CORRECCION] Resumen:');
    console.log(`   - Solicitudes procesadas: ${solicitudesProcesadas.length}`);
    console.log(`   - Días descontados: ${totalDiasADescontar}`);
    console.log(`   - Nuevos días disponibles: ${configuracionActual.diasDisponibles - totalDiasADescontar}`);
    console.log(`   - Nuevos días tomados: ${configuracionActual.diasTomados + totalDiasADescontar}`);
    
    return {
      solicitudesProcesadas: solicitudesProcesadas.length,
      diasDescontados: totalDiasADescontar,
      exito: true
    };
    
  } catch (error) {
    console.error('❌ [CORRECCION] Error en la corrección:', error);
    return { exito: false, error: error.message };
  }
})();
