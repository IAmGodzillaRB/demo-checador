import { db, collection, getDocs, doc, getDoc, setDoc, query, where, addDoc, updateDoc } from './firebaseConfig';
import { Ubicacion } from '../types/Ubicacion';
import { User } from '../types/User';
import { Horario } from '../types/Horario';
import { AttendanceStatus } from '../types/RegistroAsistencia';
import { Timestamp, serverTimestamp } from 'firebase/firestore';

export const fetchUbicacionesAsignadas = async (
  userId: string,
  setUbicacionesAsignadas: (ubicaciones: Ubicacion[]) => void,
  setSelectedUbicacion: (ubicacion: Ubicacion | null) => void,
  setAttendanceStatus: (status: AttendanceStatus) => void,
  setLocationError: (error: string | null) => void,
  setLoading: (loading: boolean) => void
) => {
  try {
    setLoading(true);
    const userDoc = await getDoc(doc(db, 'usuarios', userId));

    if (!userDoc.exists()) {
      setLocationError('Usuario no encontrado.');
      return;
    }

    const userData = { id: userDoc.id, ...userDoc.data() } as User;

    if (!userData.ubicacionesAsignadas || userData.ubicacionesAsignadas.length === 0) {
      setLocationError('No tienes ubicaciones de verificación asignadas. Contacta a tu supervisor.');
      return;
    }

    const today = new Intl.DateTimeFormat('es-ES', { weekday: 'long' }).format(new Date()).toLowerCase();
    const diaSemana = today.charAt(0).toUpperCase() + today.slice(1);

    const ubicacionesPromises = userData.ubicacionesAsignadas.map(async (ubicacionId: string) => {
      const ubicacionDoc = await getDoc(doc(db, 'ubicaciones', ubicacionId));
      if (ubicacionDoc.exists()) {
        const ubicacionData = { id: ubicacionDoc.id, ...ubicacionDoc.data() } as Ubicacion;
        if (ubicacionData.activa) {
          // Buscar horario específico para esta ubicación y día
          const horarioQuery = query(
            collection(db, 'horarios'),
            where('userId', '==', userId),
            where('ubicacionId', '==', ubicacionId),
            where('diaSemana', '==', diaSemana)
          );

          const horarioSnapshot = await getDocs(horarioQuery);
          const horario = horarioSnapshot.empty ? null : {
            id: horarioSnapshot.docs[0].id,
            ...horarioSnapshot.docs[0].data(),
          } as Horario;

          return {
            ...ubicacionData,
            horaEntrada: horario?.horaEntrada,
            horaSalida: horario?.horaSalida,
            tieneComida: horario?.tieneComida ?? false,
          };
        }
      }
      return null;
    });

    const ubicaciones = (await Promise.all(ubicacionesPromises)).filter((loc: Ubicacion | null): loc is Ubicacion => loc !== null);

    if (ubicaciones.length === 0) {
      setLocationError('No hay ubicaciones activas asignadas.');
      return;
    }

    // Detectar si el usuario es de campo y usar la función correspondiente
    if (userData.roles?.includes('usuario_campo')) {
      // Para usuarios de campo, no llamar a setAttendanceStatus
      // El estado se maneja internamente en el hook
      setUbicacionesAsignadas(ubicaciones as Ubicacion[]);
      setSelectedUbicacion(null);
    } else {
      // Para usuarios normales, usar el estado normal
      const status = await obtenerEstadoAsistenciaHoy(userId);
      setAttendanceStatus(status);
      setUbicacionesAsignadas(ubicaciones as Ubicacion[]);
      setSelectedUbicacion(null);
    }
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Error desconocido';
    setLocationError(errorMessage);
    console.error('fetchUbicacionesAsignadas: Error:', err);
  } finally {
    setLoading(false);
  }
};

// Función modificada para restaurar la detección de retardos
export const registrarChequeoAsistencia = async (
  userId: string,
  ubicacion: Ubicacion,
  tipo: 'entrada' | 'inicioComida' | 'finComida' | 'salida',
  currentPosition: { lat: number; lng: number } | null,
  isWithinRadius: boolean,
  ignorarRetardo: boolean = false,
) => {
  const isOffline = !navigator.onLine;

  // Solo advertimos si está offline
  if (isOffline && !currentPosition) {
    console.warn('Registrando sin ubicación debido a que está offline');
  }

  // Documento de asistencia del día (uno por usuario por día)
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const asistenciaQuery = query(
    collection(db, 'registros_asistencia'),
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
    const newDocRef = doc(collection(db, 'registros_asistencia'));
    await setDoc(newDocRef, {
      userId,
      timestamp: serverTimestamp(),
      comentario: null,
      trajoUniforme: true, // ✅ AGREGADO: Por defecto en true
    });
    registroDocId = newDocRef.id;
  }

  const chequeoDocRef = doc(db, 'registros_asistencia', registroDocId, 'chequeos', tipo);
  const chequeoData: any = {
    tipo,
    fecha: serverTimestamp(),
    ubicacionId: ubicacion.id,
    pendienteValidacionGeolocalizacion: isOffline || !isWithinRadius || !currentPosition,
  };

  // RESTAURADA: Validación de retardo para entrada
  if (tipo === 'entrada') {
    // Obtener la hora del servidor para cálculo preciso
    const serverTime = await getServerTime();

    // Obtener la hora de entrada programada de la ubicación
    const horaEntrada = ubicacion.horaEntrada; // Formato esperado: "HH:MM" (ej: "08:00")

    if (horaEntrada && !ignorarRetardo) {
      // Parsear la hora de entrada
      const [horasProgramadas, minutosProgramados] = horaEntrada.split(':').map(Number);

      // Crear fecha con la hora de entrada programada para hoy
      const horaEntradaProgramada = new Date(serverTime);
      horaEntradaProgramada.setHours(horasProgramadas, minutosProgramados, 0, 0);

      // Calcular la diferencia en minutos
      const diferenciaMinutos = (serverTime.getTime() - horaEntradaProgramada.getTime()) / (1000 * 60);

      // Si llega más de 10 minutos tarde, marcar como retardo
      if (diferenciaMinutos > 11) {
        chequeoData.esRetardo = true;
        console.log(`Retardo detectado: ${Math.round(diferenciaMinutos)} minutos tarde`);
      } else {
        chequeoData.esRetardo = false;
      }
    } else {
      // Si no hay hora programada o se ignora retardo
      chequeoData.esRetardo = ignorarRetardo ? false : false;
    }
  }

  // Para inicio de comida: solo validar que la ubicación tenga comida
  if (tipo === 'inicioComida') {
    if (!ubicacion.tieneComida) {
      throw new Error('Tu horario no permite registrar comida.');
    }
  }

  // Para fin de comida: validar secuencia básica
  if (tipo === 'finComida') {
    if (!ubicacion.tieneComida) {
      throw new Error('Tu horario no permite registrar comida.');
    }
    // Buscar inicio de comida en la subcolección
    const asistenciaSnapshot = await getDocs(asistenciaQuery);
    let registroDocIdFin: string | null = null;
    if (!asistenciaSnapshot.empty) {
      asistenciaSnapshot.forEach(doc => {
        registroDocIdFin = doc.id;
      });
    }
    if (registroDocIdFin) {
      const chequeosCol = collection(db, 'registros_asistencia', registroDocIdFin, 'chequeos');
      const chequeosSnapshot = await getDocs(chequeosCol);
      let inicioComidaTimestamp: Date | null = null;
      chequeosSnapshot.forEach((chequeoDoc) => {
        const data = chequeoDoc.data();
        if (data.tipo === 'inicioComida' && data.fecha) {
          inicioComidaTimestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
        }
      });
      if (!inicioComidaTimestamp) {
        throw new Error('Debes registrar el inicio de comida antes de registrar el fin de comida.');
      }
    }
  }

  // Para salida: permitir sin restricciones (manteniendo la funcionalidad actual)
  if (tipo === 'salida') {
    console.log('Registrando salida sin restricciones de horario');
  }

  // Registrar el chequeo en la subcolección
  await setDoc(chequeoDocRef, chequeoData, { merge: true });

  return {
    message: `Asistencia de ${tipo} registrada correctamente en ${ubicacion.nombre}.${isOffline ? ' Se sincronizará cuando tengas conexión.' : ''}`,
  };
};

// Consulta los chequeos de la subcolección para el usuario y día actual
export const obtenerEstadoAsistenciaHoy = async (userId: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const asistenciaQuery = query(
    collection(db, 'registros_asistencia'),
    where('userId', '==', userId),
    where('timestamp', '>=', Timestamp.fromDate(today)),
    where('timestamp', '<', Timestamp.fromDate(new Date(today.getTime() + 24 * 60 * 60 * 1000)))
  );
  const asistenciaSnapshot = await getDocs(asistenciaQuery);
  if (asistenciaSnapshot.empty) {
    return {
      entrada: false,
      inicioComida: false,
      finComida: false,
      salida: false,
      esRetardo: false,
      esNoRegistro: true,
      entradaTimestamp: undefined,
      inicioComidaTimestamp: undefined,
      finComidaTimestamp: undefined,
      salidaTimestamp: undefined,
      entradaUbicacionId: undefined,
      inicioComidaUbicacionId: undefined,
      finComidaUbicacionId: undefined,
      salidaUbicacionId: undefined,
    };
  }

  const docSnap = asistenciaSnapshot.docs[0];
  const registroId = docSnap.id;
  const chequeosCol = collection(db, 'registros_asistencia', registroId, 'chequeos');
  const chequeosSnapshot = await getDocs(chequeosCol);
  let status = {
    entrada: false,
    inicioComida: false,
    finComida: false,
    salida: false,
    esRetardo: false,
    esNoRegistro: false,
    entradaTimestamp: undefined,
    inicioComidaTimestamp: undefined,
    finComidaTimestamp: undefined,
    salidaTimestamp: undefined,
    entradaUbicacionId: undefined,
    inicioComidaUbicacionId: undefined,
    finComidaUbicacionId: undefined,
    salidaUbicacionId: undefined,
  };
  chequeosSnapshot.forEach((chequeoDoc) => {
    const data = chequeoDoc.data();
    if (data.tipo === 'entrada') {
      status.entrada = true;
      status.entradaTimestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.entradaUbicacionId = data.ubicacionId;
      status.esRetardo = data.esRetardo || false;
    } else if (data.tipo === 'inicioComida') {
      status.inicioComida = true;
      status.inicioComidaTimestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.inicioComidaUbicacionId = data.ubicacionId;
    } else if (data.tipo === 'finComida') {
      status.finComida = true;
      status.finComidaTimestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.finComidaUbicacionId = data.ubicacionId;
    } else if (data.tipo === 'salida') {
      status.salida = true;
      status.salidaTimestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.salidaUbicacionId = data.ubicacionId;
    }
  });
  return status;
};

// === SERVICIOS PARA USUARIO DE CAMPO (SIN RESTRICCIONES) ===

export const registrarChequeoAsistenciaCampo = async (
  userId: string,
  ubicacion: Ubicacion,
  tipo: 'entrada1' | 'salida1' | 'entrada2' | 'salida2',
  currentPosition: { lat: number; lng: number } | null,
  isWithinRadius: boolean,
) => {
  const isOffline = !navigator.onLine;

  // RESTRICCIONES REMOVIDAS: Ya no validamos ubicación ni radio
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

  // RESTRICCIONES REMOVIDAS para entrada1: Ya no calculamos retardo
  if (tipo === 'entrada1') {
    chequeoData.esRetardo = false; // Siempre false
    const message = `✅ Entrada registrada en ${ubicacion.nombre}.${isOffline ? ' Se sincronizará cuando tengas conexión.' : ''}`;
    await setDoc(chequeoDocRef, chequeoData, { merge: true });
    return { message };
  }


  await setDoc(chequeoDocRef, chequeoData, { merge: true });
  return {
    message: `Asistencia de ${tipo} registrada correctamente en ${ubicacion.nombre}.${isOffline ? ' Se sincronizará cuando tengas conexión.' : ''}`,
  };
};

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
      status.esRetardo = data.esRetardo || false;
    } else if (data.tipo === 'salida1') {
      status.salida1 = true;
      status.salida1Timestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.salida1UbicacionId = data.ubicacionId;
    } else if (data.tipo === 'entrada2') {
      status.entrada2 = true;
      status.entrada2Timestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.entrada2UbicacionId = data.ubicacionId;
    } else if (data.tipo === 'salida2') {}{*
      ñ.-l 
    }
      status.salida2 = true;
      status.salida2Timestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.salida2UbicacionId = data.ubicacionId;
    }
  });
  return status;
};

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