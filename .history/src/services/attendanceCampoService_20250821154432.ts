import { db, collection, getDocs, doc, getDoc, setDoc, query, where, addDoc, updateDoc } from './firebaseConfig';
import { Ubicacion } from '../types/Ubicacion';
import { Timestamp, serverTimestamp } from 'firebase/firestore';

// Interface para resultados de validación
interface ValidationResult {
  valid: boolean;
  canRegister: boolean;
  message: string;
  nextAction?: 'entrada1' | 'salida1' | 'entrada2' | 'salida2';
  isLate?: boolean;
  buttonText?: string;
}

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
 * VALIDACIÓN CENTRALIZADA - Todas las reglas de negocio aquí
 */
export const validateAttendanceAction = async (
  userId: string,
  ubicacion: Ubicacion,
  currentPosition: { lat: number; lng: number } | null,
  isWithinRadius: boolean,
): Promise<ValidationResult> => {
  
  try {
    // 1. Obtener estado actual y hora del servidor
    const estado = await obtenerEstadoAsistenciaCampoHoy(userId);
    const serverTime = await getServerTime();

    // 2. Determinar qué acción corresponde según el estado
    let tipoSiguiente: 'entrada1' | 'salida1' | 'entrada2' | 'salida2';
    let buttonText: string;
    
    if (!estado.entrada1) {
      tipoSiguiente = 'entrada1';
      buttonText = 'Registrar Primera Entrada';
    } else if (!estado.salida1) {
      tipoSiguiente = 'salida1';
      buttonText = 'Registrar Primera Salida';
    } else if (!estado.entrada2) {
      tipoSiguiente = 'entrada2';
      buttonText = 'Registrar Segunda Entrada';
    } else if (!estado.salida2) {
      tipoSiguiente = 'salida2';
      buttonText = 'Registrar Segunda Salida';
    } else {
      return {
        valid: true,
        canRegister: false,
        message: '✅ Jornada laboral completada',
        buttonText: 'Jornada Completada'
      };
    }

    // 3. Validaciones básicas de ubicación
    if (!ubicacion.horaEntrada) {
      return {
        valid: false,
        canRegister: false,
        message: 'No hay horario configurado para esta ubicación. Contacta a tu supervisor.',
        nextAction: tipoSiguiente,
        buttonText
      };
    }

    // 4. Preparar horarios para validaciones
    const now = serverTime;
    const currentDate = now.toISOString().split('T')[0];
    const horaEntrada = new Date(`${currentDate}T${ubicacion.horaEntrada}`);
    const horaSalida = ubicacion.horaSalida ? new Date(`${currentDate}T${ubicacion.horaSalida}`) : null;
    const horaAnticipada = new Date(horaEntrada.getTime() - 2 * 60 * 60 * 1000); // 2 horas antes
    const horaRetardo = new Date(horaEntrada.getTime() + 10 * 60 * 1000); // 10 minutos después

    // 5. Validaciones específicas por tipo de acción
    switch (tipoSiguiente) {
      case 'entrada1':
        // Validar horario de entrada
        if (now < horaAnticipada) {
          return {
            valid: false,
            canRegister: false,
            message: `⏰ Fuera del horario laboral. Puedes registrar entrada desde ${horaAnticipada.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`,
            nextAction: tipoSiguiente,
            buttonText
          };
        }
        
        if (horaSalida && now > horaSalida) {
          return {
            valid: false,
            canRegister: false,
            message: `⏰ Fuera del horario laboral. El horario terminó a las ${horaSalida.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`,
            nextAction: tipoSiguiente,
            buttonText
          };
        }
        
        // Detectar si llegará tarde
        const isLate = now > horaRetardo;
        const lateMessage = isLate ? ' (Llegarás con retardo)' : '';
        
        return {
          valid: true,
          canRegister: true,
          message: `✅ Puedes registrar primera entrada${lateMessage}`,
          nextAction: tipoSiguiente,
          isLate,
          buttonText
        };

      case 'salida1':
        // Validar que sea la misma ubicación que entrada1
        if (estado.entrada1UbicacionId !== ubicacion.id) {
          return {
            valid: false,
            canRegister: false,
            message: '📍 Debes registrar la salida en la misma ubicación donde hiciste la entrada',
            nextAction: tipoSiguiente,
            buttonText
          };
        }
        
        // Validar tiempo mínimo (30 minutos)
        if (estado.entrada1Timestamp) {
          const entrada1Time = new Date(estado.entrada1Timestamp);
          const tiempoMinimoSalida = new Date(entrada1Time.getTime() + 30 * 60 * 1000);
          
          if (now < tiempoMinimoSalida) {
            const minutosRestantes = Math.ceil((tiempoMinimoSalida.getTime() - now.getTime()) / (1000 * 60));
            return {
              valid: false,
              canRegister: false,
              message: `⏱️ Debes esperar ${minutosRestantes} minutos más (mínimo 30 minutos desde la entrada)`,
              nextAction: tipoSiguiente,
              buttonText
            };
          }
        }
        
        return {
          valid: true,
          canRegister: true,
          message: '✅ Puedes registrar primera salida',
          nextAction: tipoSiguiente,
          buttonText
        };

      case 'entrada2':
        // No puede ser la misma ubicación que entrada1/salida1 si fueron iguales
        if (estado.entrada1UbicacionId === estado.salida1UbicacionId && 
            ubicacion.id === estado.entrada1UbicacionId) {
          return {
            valid: false,
            canRegister: false,
            message: '📍 No puedes hacer la segunda entrada en la misma ubicación que la primera',
            nextAction: tipoSiguiente,
            buttonText
          };
        }
        
        // Validar horario (no después de hora de salida)
        if (horaSalida && now > horaSalida) {
          return {
            valid: false,
            canRegister: false,
            message: `⏰ Fuera del horario laboral. El horario terminó a las ${horaSalida.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`,
            nextAction: tipoSiguiente,
            buttonText
          };
        }
        
        return {
          valid: true,
          canRegister: true,
          message: '✅ Puedes registrar segunda entrada (opcional)',
          nextAction: tipoSiguiente,
          buttonText
        };

      case 'salida2':
        // Validar que sea la misma ubicación que entrada2
        if (estado.entrada2UbicacionId !== ubicacion.id) {
          return {
            valid: false,
            canRegister: false,
            message: '📍 Debes registrar la segunda salida en la misma ubicación donde hiciste la segunda entrada',
            nextAction: tipoSiguiente,
            buttonText
          };
        }
        
        // Validar tiempo mínimo (15 minutos)
        if (estado.entrada2Timestamp) {
          const entrada2Time = new Date(estado.entrada2Timestamp);
          const tiempoMinimoSalida = new Date(entrada2Time.getTime() + 15 * 60 * 1000);
          
          if (now < tiempoMinimoSalida) {
            const minutosRestantes = Math.ceil((tiempoMinimoSalida.getTime() - now.getTime()) / (1000 * 60));
            return {
              valid: false,
              canRegister: false,
              message: `⏱️ Debes esperar ${minutosRestantes} minutos más (mínimo 15 minutos desde la segunda entrada)`,
              nextAction: tipoSiguiente,
              buttonText
            };
          }
        }
        
        return {
          valid: true,
          canRegister: true,
          message: '✅ Puedes registrar segunda salida',
          nextAction: tipoSiguiente,
          buttonText
        };

      default:
        return {
          valid: false,
          canRegister: false,
          message: 'Error: Tipo de registro inválido',
          buttonText: 'Error'
        };
    }
  } catch (error: any) {
    console.error('Error en validateAttendanceAction:', error);
    return {
      valid: false,
      canRegister: false,
      message: 'Error al validar el registro. Intenta de nuevo.',
      buttonText: 'Error'
    };
  }
};

/**
 * SERVICIO PRINCIPAL SIMPLIFICADO - Solo ejecuta después de validar
 */
export const registrarChequeoAsistenciaCampo = async (
  userId: string,
  ubicacion: Ubicacion,
  currentPosition: { lat: number; lng: number } | null,
  isWithinRadius: boolean,
): Promise<{ message: string; esRetardo: boolean; nextAction?: string }> => {
  
  // 1. VALIDACIÓN CENTRALIZADA PRIMERO
  const validation = await validateAttendanceAction(userId, ubicacion, currentPosition, isWithinRadius);
  
  if (!validation.valid || !validation.canRegister || !validation.nextAction) {
    throw new Error(validation.message);
  }

  const tipo = validation.nextAction;
  const isOffline = !navigator.onLine;

  try {
    // 2. Crear/obtener documento de asistencia del día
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
    
    if (!registroDocId) {
      const newDocRef = doc(collection(db, 'registros_asistencia_campo'));
      await setDoc(newDocRef, {
        userId,
        timestamp: serverTimestamp(),
        comentario: null,
      });
      registroDocId = newDocRef.id;
    }

    // 3. Registrar el chequeo específico
    const chequeoDocRef = doc(db, 'registros_asistencia_campo', registroDocId, 'chequeos', tipo);
    const chequeoData: any = {
      tipo,
      fecha: serverTimestamp(),
      ubicacionId: ubicacion.id,
      pendienteValidacionGeolocalizacion: isOffline || !isWithinRadius || !currentPosition,
    };

    // 4. Calcular retardo solo para entradas
    let esRetardo = false;
    if ((tipo === 'entrada1' || tipo === 'entrada2') && validation.isLate) {
      esRetardo = true;
      chequeoData.esRetardo = true;
    } else {
      chequeoData.esRetardo = false;
    }

    await setDoc(chequeoDocRef, chequeoData, { merge: true });

    // 5. Generar mensaje de respuesta
    let tipoDescripcion = '';
    let proximaAccion = '';
    
    switch (tipo) {
      case 'entrada1':
        tipoDescripcion = 'Primera entrada';
        proximaAccion = 'primera salida';
        break;
      case 'salida1':
        tipoDescripcion = 'Primera salida';
        proximaAccion = 'segunda entrada (opcional)';
        break;
      case 'entrada2':
        tipoDescripcion = 'Segunda entrada';
        proximaAccion = 'segunda salida';
        break;
      case 'salida2':
        tipoDescripcion = 'Segunda salida';
        proximaAccion = '¡Jornada completada!';
        break;
    }

    const retardoMsg = esRetardo ? ' (RETARDO DETECTADO)' : '';
    const offlineMsg = isOffline ? ' Se sincronizará cuando tengas conexión.' : '';
    
    return {
      message: `✅ ${tipoDescripcion} registrada en ${ubicacion.nombre}${retardoMsg}. Próximo: ${proximaAccion}.${offlineMsg}`,
      esRetardo,
      nextAction: proximaAccion,
    };

  } catch (error: any) {
    console.error('Error al registrar chequeo:', error);
    throw new Error('Error al guardar el registro. Intenta de nuevo.');
  }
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
      if (data.esRetardo) status.esRetardo = true;
    } else if (data.tipo === 'salida1') {
      status.salida1 = true;
      status.salida1Timestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.salida1UbicacionId = data.ubicacionId;
    } else if (data.tipo === 'entrada2') {
      status.entrada2 = true;
      status.entrada2Timestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.entrada2UbicacionId = data.ubicacionId;
      if (data.esRetardo) status.esRetardo = true;
    } else if (data.tipo === 'salida2') {
      status.salida2 = true;
      status.salida2Timestamp = data.fecha instanceof Timestamp ? data.fecha.toDate() : data.fecha;
      status.salida2UbicacionId = data.ubicacionId;
    }
  });
  
  return status;
};