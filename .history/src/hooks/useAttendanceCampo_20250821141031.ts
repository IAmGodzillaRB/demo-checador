// 🔧 BACKEND: attendanceCampoService.ts - Validaciones centralizadas
import { db, collection, getDocs, doc, getDoc, setDoc, query, where, addDoc, updateDoc } from '../services/firebaseConfig';
import { Ubicacion } from '../types/Ubicacion';
import { Timestamp, serverTimestamp } from 'firebase/firestore';
import { getServerTime, obtenerEstadoAsistenciaCampoHoy } from '../services/attendanceService';

// Interface para resultados de validación
interface ValidationResult {
  valid: boolean;
  message?: string;
  canRegister: boolean;
  nextAction?: 'entrada1' | 'salida1' | 'entrada2' | 'salida2';
  isLate?: boolean;
}

/**
 * VALIDACIÓN CENTRALIZADA - Todas las reglas de negocio en un solo lugar
 */
export const validateAttendanceAction = async (
  userId: string,
  ubicacion: Ubicacion,
  tipo: 'entrada1' | 'salida1' | 'entrada2' | 'salida2',
  currentPosition: { lat: number; lng: number } | null,
  isWithinRadius: boolean,
): Promise<ValidationResult> => {
  
  // 1. Obtener estado actual
  const estado = await obtenerEstadoAsistenciaCampoHoy(userId);
  const serverTime = await getServerTime();

  // 2. Validaciones de horario laboral
  if (!ubicacion.horaEntrada) {
    return {
      valid: false,
      canRegister: false,
      message: 'No hay horario configurado para esta ubicación. Contacta a tu supervisor.'
    };
  }

  const now = serverTime;
  const currentDate = now.toISOString().split('T')[0];
  const horaEntrada = new Date(`${currentDate}T${ubicacion.horaEntrada}`);
  const horaSalida = ubicacion.horaSalida ? new Date(`${currentDate}T${ubicacion.horaSalida}`) : null;
  const horaAnticipada = new Date(horaEntrada.getTime() - 2 * 60 * 60 * 1000); // 2 horas antes

  // 3. Validaciones específicas por tipo de registro
  switch (tipo) {
    case 'entrada1':
      // Solo si no ha hecho entrada1 aún
      if (estado.entrada1) {
        return { valid: false, canRegister: false, message: 'Ya registraste la primera entrada' };
      }
      
      // Validar horario
      if (now < horaAnticipada) {
        return {
          valid: false,
          canRegister: false,
          message: `Fuera del horario laboral. Puedes registrar desde ${horaAnticipada.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
        };
      }
      
      if (horaSalida && now > horaSalida) {
        return {
          valid: false,
          canRegister: false,
          message: `Fuera del horario laboral. El horario terminó a las ${horaSalida.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
        };
      }
      
      // Detectar retardo
      const horaRetardo = new Date(horaEntrada.getTime() + 10 * 60 * 1000);
      const isLate = now > horaRetardo;
      
      return {
        valid: true,
        canRegister: true,
        message: isLate ? 'Entrada registrada (RETARDO)' : 'Entrada registrada',
        nextAction: 'salida1',
        isLate
      };

    case 'salida1':
      // Debe tener entrada1 pero no salida1
      if (!estado.entrada1) {
        return { valid: false, canRegister: false, message: 'Debes registrar la entrada primero' };
      }
      if (estado.salida1) {
        return { valid: false, canRegister: false, message: 'Ya registraste la primera salida' };
      }
      
      // Validar misma ubicación que entrada1
      if (estado.entrada1UbicacionId !== ubicacion.id) {
        return {
          valid: false,
          canRegister: false,
          message: 'Debes registrar la salida en la misma ubicación de la entrada'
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
            message: `Debes esperar ${minutosRestantes} minutos más (mínimo 30 minutos desde entrada)`
          };
        }
      }
      
      return {
        valid: true,
        canRegister: true,
        message: 'Primera salida registrada',
        nextAction: 'entrada2'
      };

    case 'entrada2':
      // Debe tener entrada1 y salida1, pero no entrada2
      if (!estado.entrada1 || !estado.salida1) {
        return { valid: false, canRegister: false, message: 'Debes completar el primer ciclo (entrada1 y salida1)' };
      }
      if (estado.entrada2) {
        return { valid: false, canRegister: false, message: 'Ya registraste la segunda entrada' };
      }
      
      // No puede ser la misma ubicación que entrada1/salida1 si fueron iguales
      if (estado.entrada1UbicacionId === estado.salida1UbicacionId && 
          ubicacion.id === estado.entrada1UbicacionId) {
        return {
          valid: false,
          canRegister: false,
          message: 'No puedes registrar la segunda entrada en la misma ubicación que la primera'
        };
      }
      
      // Validar horario
      if (horaSalida && now > horaSalida) {
        return {
          valid: false,
          canRegister: false,
          message: `Fuera del horario laboral. El horario terminó a las ${horaSalida.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
        };
      }
      
      return {
        valid: true,
        canRegister: true,
        message: 'Segunda entrada registrada',
        nextAction: 'salida2'
      };

    case 'salida2':
      // Debe tener entrada2 pero no salida2
      if (!estado.entrada2) {
        return { valid: false, canRegister: false, message: 'Debes registrar la segunda entrada primero' };
      }
      if (estado.salida2) {
        return { valid: false, canRegister: false, message: 'Ya registraste la segunda salida' };
      }
      
      // Validar misma ubicación que entrada2
      if (estado.entrada2UbicacionId !== ubicacion.id) {
        return {
          valid: false,
          canRegister: false,
          message: 'Debes registrar la segunda salida en la misma ubicación de la segunda entrada'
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
            message: `Debes esperar ${minutosRestantes} minutos más (mínimo 15 minutos desde segunda entrada)`
          };
        }
      }
      
      return {
        valid: true,
        canRegister: true,
        message: 'Segunda salida registrada. ¡Jornada completada!'
      };

    default:
      return { valid: false, canRegister: false, message: 'Tipo de registro inválido' };
  }
};

/**
 * SERVICIO PRINCIPAL SIMPLIFICADO - Solo ejecuta, no valida
 */
export const registrarChequeoAsistenciaCampo = async (
  userId: string,
  ubicacion: Ubicacion,
  tipo: 'entrada1' | 'salida1' | 'entrada2' | 'salida2',
  currentPosition: { lat: number; lng: number } | null,
  isWithinRadius: boolean,
): Promise<{ message: string; esRetardo: boolean; }> => {
  
  // 🔥 VALIDACIÓN CENTRALIZADA PRIMERO
  const validation = await validateAttendanceAction(userId, ubicacion, tipo, currentPosition, isWithinRadius);
  
  if (!validation.valid || !validation.canRegister) {
    throw new Error(validation.message || 'No se puede registrar en este momento');
  }

  const isOffline = !navigator.onLine;

  // Resto de la lógica de registro (sin cambios)...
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

  const chequeoDocRef = doc(db, 'registros_asistencia_campo', registroDocId, 'chequeos', tipo);
  const chequeoData: any = {
    tipo,
    fecha: serverTimestamp(),
    ubicacionId: ubicacion.id,
    pendienteValidacionGeolocalizacion: isOffline || !isWithinRadius || !currentPosition,
    esRetardo: validation.isLate || false,
  };

  await setDoc(chequeoDocRef, chequeoData, { merge: true });

  const retardoMsg = validation.isLate ? ' (RETARDO)' : '';
  const offlineMsg = isOffline ? ' Se sincronizará cuando tengas conexión.' : '';

  return {
    message: `${validation.message}${retardoMsg}.${offlineMsg}`,
    esRetardo: validation.isLate || false,
  };
};

// ❌ ELIMINAR - Ya no necesario
// export const validarTiempoMinimoEntreCampo = async (...) => { ... }