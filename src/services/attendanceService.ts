import { db, collection, getDocs, doc, getDoc, setDoc, query, where, addDoc, updateDoc, orderBy, limit } from './firebaseConfig';
import { Ubicacion } from '../types/Ubicacion';
import { User } from '../types/User';
import { Horario } from '../types/Horario';
import { AttendanceStatus } from '../types/RegistroAsistencia';
import { Timestamp, serverTimestamp } from 'firebase/firestore';

const toDateSafe = (value: any): Date | undefined => {
  if (!value) return undefined;
  if (value instanceof Date) return value;
  if (value instanceof Timestamp) return value.toDate();
  if (typeof value?.toDate === 'function') return value.toDate();
  return undefined;
};

const mergeStatus = (base: AttendanceStatus, incoming: Partial<AttendanceStatus>): AttendanceStatus => {
  const merged: any = { ...base };
  const keys: Array<keyof AttendanceStatus> = ['entrada', 'inicioComida', 'finComida', 'salida'];

  for (const k of keys) {
    merged[k] = Boolean((merged as any)[k] || (incoming as any)[k]);
  }

  merged.esRetardo = Boolean((merged as any).esRetardo || (incoming as any).esRetardo);
  merged.esNoRegistro = Boolean((merged as any).esNoRegistro && !(incoming as any).entrada && !(incoming as any).inicioComida && !(incoming as any).finComida && !(incoming as any).salida);

  const tsFields: Array<keyof AttendanceStatus> = [
    'entradaTimestamp',
    'inicioComidaTimestamp',
    'finComidaTimestamp',
    'salidaTimestamp',
  ];

  for (const f of tsFields) {
    const a = toDateSafe((merged as any)[f]);
    const b = toDateSafe((incoming as any)[f]);
    if (b && (!a || b.getTime() > a.getTime())) {
      (merged as any)[f] = b;
    }
  }

  const idFields: Array<keyof AttendanceStatus> = [
    'entradaUbicacionId',
    'inicioComidaUbicacionId',
    'finComidaUbicacionId',
    'salidaUbicacionId',
  ];

  for (const f of idFields) {
    if ((incoming as any)[f] && !(merged as any)[f]) {
      (merged as any)[f] = (incoming as any)[f];
    }
  }

  return merged as AttendanceStatus;
};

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
  try {
    const isOffline = !navigator.onLine;

    // Solo advertimos si está offline
    if (isOffline && !currentPosition) {
      console.warn('Registrando sin ubicación debido a que está offline');
    }

    // Documento de asistencia del día (uno por usuario por día)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
    const asistenciaQuery = query(
      collection(db, 'registros_asistencia'),
      where('userId', '==', userId),
      where('timestamp', '>=', Timestamp.fromDate(today)),
      where('timestamp', '<', Timestamp.fromDate(tomorrow)),
      orderBy('timestamp', 'desc'),
      limit(1)
    );

    const asistenciaSnapshot = await getDocs(asistenciaQuery);
    let registroDocId: string | null = null;

    if (!asistenciaSnapshot.empty) {
      registroDocId = asistenciaSnapshot.docs[0].id;
    }

    if (!registroDocId) {
      const created = await addDoc(collection(db, 'registros_asistencia'), {
        userId,
        timestamp: serverTimestamp(),
        comentario: null,
        trajoUniforme: true,
      });
      registroDocId = created.id;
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
      const chequeosCol = collection(db, 'registros_asistencia', registroDocId, 'chequeos');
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

    // Para salida: permitir sin restricciones (manteniendo la funcionalidad actual)
    if (tipo === 'salida') {
      console.log('Registrando salida sin restricciones de horario');
    }

    // Registrar el chequeo en la subcolección
    await setDoc(chequeoDocRef, chequeoData, { merge: true });

    return {
      message: `Asistencia de ${tipo} registrada correctamente en ${ubicacion.nombre}.${isOffline ? ' Se sincronizará cuando tengas conexión.' : ''}`,
    };
  } catch (error) {
    console.error('Error al registrar chequeo de asistencia:', error);
    
    // En caso de error de IndexedDB, intentar registro básico
    if (error instanceof Error && (
      error.message.includes('IndexedDB') || 
      error.message.includes('unavailable') ||
      error.message.includes('Connection to IndexedDB server lost')
    )) {
      console.warn('Error de IndexedDB detectado, intentando registro básico');
      
      try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

        const asistenciaQuery = query(
          collection(db, 'registros_asistencia'),
          where('userId', '==', userId),
          where('timestamp', '>=', Timestamp.fromDate(today)),
          where('timestamp', '<', Timestamp.fromDate(tomorrow)),
          orderBy('timestamp', 'desc'),
          limit(1)
        );

        const asistenciaSnapshot = await getDocs(asistenciaQuery);
        let registroDocId: string | null = null;

        if (!asistenciaSnapshot.empty) {
          registroDocId = asistenciaSnapshot.docs[0].id;
        }

        if (!registroDocId) {
          const created = await addDoc(collection(db, 'registros_asistencia'), {
            userId,
            timestamp: serverTimestamp(),
            comentario: null,
            trajoUniforme: true,
          });
          registroDocId = created.id;
        }

        const chequeoDocRef = doc(db, 'registros_asistencia', registroDocId, 'chequeos', tipo);
        const chequeoData: any = {
          tipo,
          fecha: serverTimestamp(),
          ubicacionId: ubicacion.id,
          pendienteValidacionGeolocalizacion: true, // Marcar como pendiente por el error
        };
        
        await setDoc(chequeoDocRef, chequeoData, { merge: true });
        
        return {
          message: `Asistencia de ${tipo} registrada correctamente en ${ubicacion.nombre}. (Modo de recuperación por error de conexión)`,
        };
      } catch (fallbackError) {
        console.error('Error en registro de fallback:', fallbackError);
        throw new Error(`Error al registrar asistencia: ${error.message}. Intenta refrescar la página y volver a intentar.`);
      }
    }
    
    // Para otros errores, re-lanzar
    throw error;
  }
};

// Consulta los chequeos de la subcolección para el usuario y día actual
export const obtenerEstadoAsistenciaHoy = async (userId: string) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
    const asistenciaQuery = query(
      collection(db, 'registros_asistencia'),
      where('userId', '==', userId),
      where('timestamp', '>=', Timestamp.fromDate(today)),
      where('timestamp', '<', Timestamp.fromDate(tomorrow))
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


    // Si por cualquier motivo existen múltiples documentos el mismo día,
    // combinar todos los chequeos para que la UI no se quede "atorada".
    let combined: AttendanceStatus = {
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

    for (const docSnap of asistenciaSnapshot.docs) {
      const registroId = docSnap.id;
      const chequeosCol = collection(db, 'registros_asistencia', registroId, 'chequeos');
      const chequeosSnapshot = await getDocs(chequeosCol);

      let status: Partial<AttendanceStatus> = {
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
          status.esRetardo = Boolean(status.esRetardo || data.esRetardo);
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

      combined = mergeStatus(combined, status);
    }

    return combined;
  } catch (error) {
    console.error('Error al obtener estado de asistencia:', error);
    
    // En caso de error de IndexedDB, devolver estado por defecto que permita continuar
    if (error instanceof Error && (
      error.message.includes('IndexedDB') || 
      error.message.includes('unavailable') ||
      error.message.includes('Connection to IndexedDB server lost')
    )) {
      console.warn('Error de IndexedDB detectado, devolviendo estado por defecto para permitir registro de salida');
      return {
        entrada: true, // Asumimos que ya registró entrada para permitir salida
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
    }
    
    // Para otros errores, re-lanzar
    throw error;
  }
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