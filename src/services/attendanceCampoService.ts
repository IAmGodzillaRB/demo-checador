import { db, collection, getDocs, doc, getDoc, setDoc, query, where, addDoc, updateDoc } from './firebaseConfig';
import { Ubicacion } from '../types/Ubicacion';
import { Timestamp, serverTimestamp } from 'firebase/firestore';

// Obtener la hora del servidor desde Firestore
export const getServerTime = async (): Promise<Date> => {
  // Creamos un documento temporal en una colección 'server_time' con un campo serverTimestamp
  const col = collection(db, 'server_time');
  const docRef = await addDoc(col, { serverTimestamp: serverTimestamp() });
  // Leemos el documento para obtener el timestamp real
  const snap = await getDoc(docRef);
  const data = snap.data();
  let serverTime: Date;
  if (data && data.serverTimestamp) {
    serverTime = data.serverTimestamp instanceof Timestamp ? data.serverTimestamp.toDate() : new Date(data.serverTimestamp);
  } else {
    serverTime = new Date(); // fallback
  }
  // Eliminamos el documento temporal
  await updateDoc(docRef, { deleted: true });
  return serverTime;
};

/**
 * Servicio especializado para registrar asistencia de usuarios de campo
 * Incluye cálculo de retardos: más de 10 minutos después de la hora programada
 */
export const registrarChequeoAsistenciaCampo = async (
  userId: string,
  ubicacion: Ubicacion,
  tipo: 'entrada1' | 'salida1' | 'entrada2' | 'salida2',
  currentPosition: { lat: number; lng: number } | null,
  isWithinRadius: boolean,
) => {
  const isOffline = !navigator.onLine;

  if (isOffline && !currentPosition) {
    console.warn('Registrando sin ubicación debido a que está offline');
  }

  // Documento de asistencia del día (uno por usuario por día)
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const asistenciaQuery = query(
    collection(db, 'registros_asistencia_campo'),
    where('userId', '==', userId),
    where('timestamp', '>=', Timestamp.fromDate(today)),
    where('timestamp', '<', Timestamp.fromDate(new Date(today.getTime() + 24 * 60 * 60 * 1000)))
  );
  const asistenciaSnapshot = await getDocs(asistenciaQuery);
  let registroDocId: string | null = null;
  
  if (!asistenciaSnapshot.empty) {
    asistenciaSnapshot.forEach(doc => {
      registroDocId = doc.id;
    });
  }
  
  // Si no existe, crear el documento principal
  if (!registroDocId) {
    const newDocRef = doc(collection(db, 'registros_asistencia_campo'));
    await setDoc(newDocRef, {
      userId,
      timestamp: serverTimestamp(),
      comentario: null,
    });
    registroDocId = newDocRef.id;
  }

  // Registrar el chequeo en la subcolección
  const chequeoDocRef = doc(db, 'registros_asistencia_campo', registroDocId, 'chequeos', tipo);
  const chequeoData: any = {
    tipo,
    fecha: serverTimestamp(),
    ubicacionId: ubicacion.id,
    pendienteValidacionGeolocalizacion: isOffline || !isWithinRadius || !currentPosition,
  };

  // ✅ NUEVO: Cálculo de retardo para entrada1 y entrada2
  if (tipo === 'entrada1' || tipo === 'entrada2') {
    // Obtener la hora del servidor para cálculo preciso
    const serverTime = await getServerTime();

    // Obtener la hora de entrada programada de la ubicación
    const horaEntrada = ubicacion.horaEntrada; // Formato esperado: "HH:MM" (ej: "08:00")

    if (horaEntrada) {
      // Parsear la hora de entrada
      const [horasProgramadas, minutosProgramados] = horaEntrada.split(':').map(Number);

      // Crear fecha con la hora de entrada programada para hoy
      const horaEntradaProgramada = new Date(serverTime);
      horaEntradaProgramada.setHours(horasProgramadas, minutosProgramados, 0, 0);

      // Calcular la diferencia en minutos
      const diferenciaMinutos = (serverTime.getTime() - horaEntradaProgramada.getTime()) / (1000 * 60);

      // ✅ NUEVO: Si llega más de 10 minutos tarde, marcar como retardo
      // Ejemplo: hora programada 09:00, retardo a partir de 09:11 (10+ minutos)
      if (diferenciaMinutos > 10) {
        chequeoData.esRetardo = true;
        console.log(`Retardo detectado para usuario de campo: ${Math.round(diferenciaMinutos)} minutos tarde`);
      } else {
        chequeoData.esRetardo = false;
        console.log(`Entrada a tiempo: ${Math.round(diferenciaMinutos)} minutos desde hora programada`);
      }
    } else {
      // Si no hay hora programada, no hay retardo
      chequeoData.esRetardo = false;
      console.log('No hay hora de entrada programada, sin cálculo de retardo');
    }
  }

  // Para salidas no calculamos retardo
  if (tipo === 'salida1' || tipo === 'salida2') {
    chequeoData.esRetardo = false;
  }

  await setDoc(chequeoDocRef, chequeoData, { merge: true });

  // Mensaje personalizado según el tipo
  let tipoDescripcion = '';
  switch (tipo) {
    case 'entrada1':
      tipoDescripcion = 'Primera entrada';
      break;
    case 'salida1':
      tipoDescripcion = 'Primera salida';
      break;
    case 'entrada2':
      tipoDescripcion = 'Segunda entrada';
      break;
    case 'salida2':
      tipoDescripcion = 'Segunda salida';
      break;
  }

  const retardoMsg = chequeoData.esRetardo ? ' (RETARDO)' : '';
  const offlineMsg = isOffline ? ' Se sincronizará cuando tengas conexión.' : '';

  return {
    message: `✅ ${tipoDescripcion} registrada en ${ubicacion.nombre}${retardoMsg}.${offlineMsg}`,
    esRetardo: chequeoData.esRetardo || false,
  };
};

/**
 * Obtener el estado de asistencia de campo del día actual
 */
export const obtenerEstadoAsistenciaCampoHoy = async (userId: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const asistenciaQuery = query(
    collection(db, 'registros_asistencia_campo'),
    where('userId', '==', userId),
    where('timestamp', '>=', Timestamp.fromDate(today)),
    where('timestamp', '<', Timestamp.fromDate(new Date(today.getTime() + 24 * 60 * 60 * 1000)))
  );
  const asistenciaSnapshot = await getDocs(asistenciaQuery);
  
  if (asistenciaSnapshot.empty) {
    return {
      entrada1: false,
      salida1: false,
      entrada2: false,
      salida2: false,
      esRetardo: false,
      entrada1Timestamp: undefined,
      salida1Timestamp: undefined,
      entrada2Timestamp: undefined,
      salida2Timestamp: undefined,
      entrada1UbicacionId: undefined,
      salida1UbicacionId: undefined,
      entrada2UbicacionId: undefined,
      salida2UbicacionId: undefined,
    };
  }
  
  const docSnap = asistenciaSnapshot.docs[0];
  const registroId = docSnap.id;
  const chequeosCol = collection(db, 'registros_asistencia_campo', registroId, 'chequeos');
  const chequeosSnapshot = await getDocs(chequeosCol);
  
  let status = {
    entrada1: false,
    salida1: false,
    entrada2: false,
    salida2: false,
    esRetardo: false,
    entrada1Timestamp: undefined,
    salida1Timestamp: undefined,
    entrada2Timestamp: undefined,
    salida2Timestamp: undefined,
    entrada1UbicacionId: undefined,
    salida1UbicacionId: undefined,
    entrada2UbicacionId: undefined,
    salida2UbicacionId: undefined,
  };
  
  chequeosSnapshot.forEach((chequeoDoc) => {
    const data = chequeoDoc.data();
    if (data.tipo === 'entrada1') {
      status.entrada1 = true;
      status.entrada1Timestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.entrada1UbicacionId = data.ubicacionId;
      // ✅ NUEVO: Detectar retardo desde cualquier entrada (entrada1 o entrada2)
      if (data.esRetardo) status.esRetardo = true;
    } else if (data.tipo === 'salida1') {
      status.salida1 = true;
      status.salida1Timestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.salida1UbicacionId = data.ubicacionId;
    } else if (data.tipo === 'entrada2') {
      status.entrada2 = true;
      status.entrada2Timestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.entrada2UbicacionId = data.ubicacionId;
      // ✅ NUEVO: Detectar retardo desde cualquier entrada (entrada1 o entrada2)
      if (data.esRetardo) status.esRetardo = true;
    } else if (data.tipo === 'salida2') {
      status.salida2 = true;
      status.salida2Timestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.salida2UbicacionId = data.ubicacionId;
    }
  });
  
  return status;
};

/**
 * Validar restricciones de tiempo mínimo entre registros
 * Esta función puede ser llamada antes de registrar para validar restricciones
 */
export const validarTiempoMinimoEntreCampo = async (
  userId: string,
  tipoRegistro: 'entrada1' | 'salida1' | 'entrada2' | 'salida2'
): Promise<{ valido: boolean; mensaje?: string }> => {
  const estado = await obtenerEstadoAsistenciaCampoHoy(userId);
  const serverTime = await getServerTime();

  // Validar tiempo mínimo entre entrada1 y salida1 (30 minutos)
  if (tipoRegistro === 'salida1' && estado.entrada1 && estado.entrada1Timestamp) {
    const entrada1Time = new Date(estado.entrada1Timestamp);
    const tiempoMinimoSalida = new Date(entrada1Time.getTime() + 30 * 60 * 1000); // 30 minutos
    
    if (serverTime < tiempoMinimoSalida) {
      const minutosRestantes = Math.ceil((tiempoMinimoSalida.getTime() - serverTime.getTime()) / (1000 * 60));
      return {
        valido: false,
        mensaje: `Debes esperar ${minutosRestantes} minutos más antes de registrar la primera salida (mínimo 30 minutos desde la entrada).`
      };
    }
  }

  // Validar tiempo mínimo entre entrada2 y salida2 (15 minutos)
  if (tipoRegistro === 'salida2' && estado.entrada2 && estado.entrada2Timestamp) {
    const entrada2Time = new Date(estado.entrada2Timestamp);
    const tiempoMinimoSalida = new Date(entrada2Time.getTime() + 15 * 60 * 1000); // 15 minutos
    
    if (serverTime < tiempoMinimoSalida) {
      const minutosRestantes = Math.ceil((tiempoMinimoSalida.getTime() - serverTime.getTime()) / (1000 * 60));
      return {
        valido: false,
        mensaje: `Debes esperar ${minutosRestantes} minutos más antes de registrar la segunda salida (mínimo 15 minutos desde la segunda entrada).`
      };
    }
  }

  return { valido: true };
};