import { useState, useEffect, useCallback } from 'react';
import { fetchUbicacionesAsignadas } from '../services/attendanceService';
// ✅ NUEVO: Importar el servicio especializado para campo
import { 
  registrarChequeoAsistenciaCampo, 
  obtenerEstadoAsistenciaCampoHoy, 
  getServerTime,
  validarTiempoMinimoEntreCampo 
} from '../services/attendanceFieldService';
import { Ubicacion } from '../types/Ubicacion';
import { notification } from 'antd';
import { calcularDistancia } from '../utils/geolocalizacion';

export interface EstadoCampo {
  entrada1: boolean;
  salida1: boolean;
  entrada2: boolean;
  salida2: boolean;
  esRetardo: boolean;
  entrada1Timestamp?: Date;
  salida1Timestamp?: Date;
  entrada2Timestamp?: Date;
  salida2Timestamp?: Date;
  entrada1UbicacionId?: string;
  salida1UbicacionId?: string;
  entrada2UbicacionId?: string;
  salida2UbicacionId?: string;
}

const useAttendanceCampo = (userId?: string) => {
  const [ubicacionesAsignadasState, setUbicacionesAsignadasState] = useState<Ubicacion[]>([]);
  const [selectedUbicacion, setSelectedUbicacionState] = useState<Ubicacion | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [estado, setEstado] = useState<EstadoCampo | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState<string | null>(null);
  // Geolocalización
  const [currentPosition, setCurrentPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [currentDistance, setCurrentDistance] = useState<number | null>(null);
  const [isWithinRadius, setIsWithinRadius] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [serverTime, setServerTime] = useState<Date | null>(null);

  // Funciones de validación de tiempo
  const canRegisterEntry = useCallback((ubicacion: Ubicacion, estado: EstadoCampo | null) => {
    if (!ubicacion.horaEntrada) {
      return { 
        canRegister: false, 
        message: 'No hay horario configurado para esta ubicación. Contacta a tu supervisor para configurar tu horario de trabajo.' 
      };
    }
    if (!serverTime) {
      return { canRegister: false, message: 'Sincronizando hora...' };
    }
    const now = serverTime;
    const currentDate = now.toISOString().split('T')[0];
    const horaEntrada = new Date(`${currentDate}T${ubicacion.horaEntrada}`);
    const horaSalida = ubicacion.horaSalida ? new Date(`${currentDate}T${ubicacion.horaSalida}`) : null;
    const horaAnticipada = new Date(horaEntrada.getTime() - 2 * 60 * 60 * 1000); // 2 horas antes
    
    // Convertir a minutos para comparación más precisa
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const horaSalidaMinutes = horaSalida ? horaSalida.getHours() * 60 + horaSalida.getMinutes() : null;
    const horaAnticipadaMinutes = horaAnticipada.getHours() * 60 + horaAnticipada.getMinutes();

    // Si ya hay entrada1 pero no salida1, verificar tiempo mínimo entre entrada y salida
    if (estado?.entrada1 && !estado.salida1) {
      const entrada1Time = estado.entrada1Timestamp ? new Date(estado.entrada1Timestamp) : null;
      if (entrada1Time) {
        const tiempoMinimoSalida = new Date(entrada1Time.getTime() + 30 * 60 * 1000); // 30 minutos
        if (now < tiempoMinimoSalida) {
          return {
            canRegister: false,
            message: '' // Sin mensaje de espera
          };
        }
      }
      return { canRegister: true, message: 'Puedes registrar primera salida' };
    }

    // Si ya registraste entrada1 y salida1, permitir segunda entrada (opcional)
    if (estado?.entrada1 && estado.salida1 && !estado.entrada2) {
      if (horaSalidaMinutes && nowMinutes > horaSalidaMinutes) {
        return { 
          canRegister: false, 
          message: `Fuera del horario laboral. El horario terminó a las ${horaSalida?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}` 
        };
      }
      return { canRegister: true, message: 'Puedes registrar segunda entrada (opcional)' };
    }

    // Si ya hay entrada2 pero no salida2
    if (estado?.entrada2 && !estado.salida2) {
      const entrada2Time = estado.entrada2Timestamp ? new Date(estado.entrada2Timestamp) : null;
      if (entrada2Time) {
        const tiempoMinimoSalida = new Date(entrada2Time.getTime() + 15 * 60 * 1000); // 15 minutos
        if (now < tiempoMinimoSalida) {
          return { 
            canRegister: false, 
            message: '' // Sin mensaje de espera
          };
        }
      }
      return { canRegister: true, message: 'Puedes registrar segunda salida' };
    }

    // Si ya registraste entrada1, validar solo horario de salida (para otros casos)
    if (estado?.entrada1) {
      if (horaSalida && horaSalidaMinutes && nowMinutes > horaSalidaMinutes) {
        return { 
          canRegister: false, 
          message: `Fuera del horario laboral. El horario terminó a las ${horaSalida.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}` 
        };
      }
      return { canRegister: true, message: 'Puedes registrar tu siguiente chequeo' };
    }

    // Si no has registrado entrada1, validar horario completo
    if (nowMinutes < horaAnticipadaMinutes) {
      return { 
        canRegister: false, 
        message: `Fuera del horario laboral. Puedes registrar entrada desde ${horaAnticipada.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}` 
      };
    }
    if (horaSalida && horaSalidaMinutes && nowMinutes > horaSalidaMinutes) {
      return { 
        canRegister: false, 
        message: `Fuera del horario laboral. El horario terminó a las ${horaSalida.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}` 
      };
    }
    // Si llegamos aquí, estamos dentro del horario y no hemos registrado entrada1
    return { canRegister: true, message: 'Puedes registrar primera entrada' };
  }, [serverTime]);

  // ✅ NUEVO: Función para detectar retardo con la nueva lógica (>10 minutos)
  const isLate = useCallback((ubicacion: Ubicacion) => {
    if (!ubicacion.horaEntrada || !serverTime) return false;
    
    const currentDate = serverTime.toISOString().split('T')[0];
    const horaEntrada = new Date(`${currentDate}T${ubicacion.horaEntrada}`);
    const horaRetardo = new Date(horaEntrada.getTime() + 10 * 60 * 1000); // 10 minutos después
    
    return serverTime > horaRetardo;
  }, [serverTime]);

  // Obtener ubicaciones asignadas al usuario
  useEffect(() => {
    if (userId) {
      fetchUbicacionesAsignadas(
        userId,
        setUbicacionesAsignadasState,
        setSelectedUbicacionState,
        () => {}, // Callback vacío para usuarios de campo
        setLocationError,
        setLoading
      );
    }
  }, [userId]);

  // Obtener estado de asistencias del día
  useEffect(() => {
    if (userId) {
      obtenerEstadoAsistenciaCampoHoy(userId).then(setEstado);
    }
  }, [userId, showSuccessModal]);

  // Obtener la hora del servidor al montar y antes de cada validación crítica
  const syncServerTime = useCallback(async () => {
    const time = await getServerTime();
    setServerTime(time);
  }, []);

  useEffect(() => {
    syncServerTime();
  }, [syncServerTime]);

  // Geolocalización y validación de radio
  const getCurrentPosition = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationError('La geolocalización no está soportada por tu navegador.');
      setLocationLoading(false);
      return;
    }
    setLocationLoading(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const pos = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setCurrentPosition(pos);
        
        if (ubicacionesAsignadasState.length > 0) {
          let closestUbicacion: Ubicacion | null = null;
          let minDistance: number | null = null;

          // Filtrar ubicaciones si ya se hizo entrada1 y salida1 en una ubicación
          let ubicacionesFiltradas = ubicacionesAsignadasState;
          if (estado?.entrada1 && estado?.salida1 && estado?.entrada1UbicacionId && estado?.salida1UbicacionId) {
            // Si entrada1 y salida1 fueron en la misma ubicación, excluirla para el segundo chequeo
            if (estado.entrada1UbicacionId === estado.salida1UbicacionId) {
              ubicacionesFiltradas = ubicacionesFiltradas.filter(u => u.id !== estado.entrada1UbicacionId);
            }
          }

          ubicacionesFiltradas.forEach((ubicacion) => {
            const distance = calcularDistancia(
              pos.lat,
              pos.lng,
              ubicacion.latitud,
              ubicacion.longitud
            );
            if (distance <= ubicacion.radio && (minDistance === null || distance < minDistance)) {
              closestUbicacion = ubicacion;
              minDistance = distance;
            }
          });

          if (closestUbicacion && minDistance !== null) {
            setSelectedUbicacionState(closestUbicacion);
            setCurrentDistance(minDistance);
            setIsWithinRadius(true);
          } else {
            const distances = ubicacionesFiltradas.map((ubicacion) => ({
              nombre: ubicacion.nombre,
              distancia: calcularDistancia(pos.lat, pos.lng, ubicacion.latitud, ubicacion.longitud),
              radio: ubicacion.radio,
            }));
            if (distances.length > 0) {
              const closest = distances.reduce((prev, curr) => (prev.distancia < curr.distancia ? prev : curr), distances[0]);
              setSelectedUbicacionState(ubicacionesFiltradas.find(u => u.nombre === closest.nombre) || null);
              setCurrentDistance(closest.distancia);
              setIsWithinRadius(closest.distancia <= closest.radio);
              if (closest.distancia > closest.radio) {
                setLocationError(`Estás a ${closest.distancia.toFixed(2)} metros de ${closest.nombre}. Debes estar dentro de ${closest.radio} metros.`);
              }
            } else {
              setSelectedUbicacionState(null);
              setCurrentDistance(null);
              setIsWithinRadius(false);
              setLocationError('No tienes ubicaciones disponibles para el segundo chequeo.');
            }
          }
        } else {
          setSelectedUbicacionState(null);
          setCurrentDistance(null);
          setIsWithinRadius(false);
          setLocationError('No tienes ubicaciones asignadas.');
        }
        setLocationLoading(false);
      },
      (error) => {
        let errorMessage = 'Error al obtener la ubicación.';
        if (error.code === error.PERMISSION_DENIED) {
          errorMessage = 'Permiso de ubicación denegado. Por favor, habilita la geolocalización en tu navegador.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          errorMessage = 'La ubicación no está disponible. Verifica tu conexión o dispositivo.';
        } else if (error.code === error.TIMEOUT) {
          errorMessage = 'Se agotó el tiempo para obtener la ubicación. Intenta de nuevo.';
        }
        setLocationError(errorMessage);
        setLocationLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, [ubicacionesAsignadasState, estado]);

  useEffect(() => {
    if (ubicacionesAsignadasState.length > 0) {
      getCurrentPosition();
    }
  }, [ubicacionesAsignadasState, getCurrentPosition]);

  // ✅ ACTUALIZADO: Registrar asistencia con el nuevo servicio
  const handleCheckIn = async (tipo: 'entrada1'|'salida1'|'entrada2'|'salida2') => {
    if (!userId || !selectedUbicacion) {
      notification.error({ message: 'Selecciona una ubicación válida.' });
      return;
    }

    // ✅ NUEVO: Validar tiempo mínimo antes de registrar salidas
    if (tipo === 'salida1' || tipo === 'salida2') {
      const validacion = await validarTiempoMinimoEntreCampo(userId, tipo);
      if (!validacion.valido) {
        notification.warning({
          message: 'No puedes registrar la salida',
          description: validacion.mensaje
        });
        return;
      }
    }

    if ((tipo === 'salida1' || tipo === 'salida2')) {
      await syncServerTime();
    }

    // Validar si la salida corresponde a la misma ubicación de la entrada
    if (tipo === 'salida1' && estado?.entrada1UbicacionId && selectedUbicacion.id !== estado.entrada1UbicacionId) {
      const entradaUbic = ubicacionesAsignadasState.find(u => u.id === estado.entrada1UbicacionId);
      notification.error({ message: `Debes registrar la salida en la misma ubicación donde hiciste la entrada: ${entradaUbic ? entradaUbic.nombre : 'Ubicación desconocida'}` });
      return;
    }
    if (tipo === 'salida2' && estado?.entrada2UbicacionId && selectedUbicacion.id !== estado.entrada2UbicacionId) {
      const entradaUbic = ubicacionesAsignadasState.find(u => u.id === estado.entrada2UbicacionId);
      notification.error({ message: `Debes registrar la segunda salida en la misma ubicación donde hiciste la segunda entrada: ${entradaUbic ? entradaUbic.nombre : 'Ubicación desconocida'}` });
      return;
    }

    // Validación extra: no permitir entrada2 en la misma ubicación que entrada1/salida1
    if (
      tipo === 'entrada2' &&
      estado?.entrada1UbicacionId &&
      estado?.salida1UbicacionId &&
      estado.entrada1UbicacionId === estado.salida1UbicacionId &&
      selectedUbicacion.id === estado.entrada1UbicacionId
    ) {
      notification.error({ message: 'No puedes registrar la segunda entrada en la misma ubicación que la primera.' });
      return;
    }

    // Validar si puede registrar
    const timeValidation = canRegisterEntry(selectedUbicacion, estado);
    if (!timeValidation.canRegister) {
      notification.warning({ 
        message: 'No puedes registrar ahora', 
        description: timeValidation.message 
      });
      return;
    }

    setLoading(true);
    try {
      // ✅ USAR EL NUEVO SERVICIO CON CÁLCULO DE RETARDOS
      const resultado = await registrarChequeoAsistenciaCampo(
        userId,
        selectedUbicacion,
        tipo,
        currentPosition,
        isWithinRadius,
      );

      // ✅ NUEVO: Mostrar notificación con información de retardo
      if (resultado.esRetardo && (tipo === 'entrada1' || tipo === 'entrada2')) {
        notification.warning({
          message: '⚠️ Registro con retardo',
          description: resultado.message,
          duration: 5
        });
      } else {
        notification.success({
          message: 'Registro exitoso',
          description: resultado.message,
          duration: 3
        });
      }

      // Esperar un pequeño tiempo para asegurar que el backend ya actualizó el timestamp real
      if (tipo === 'entrada1') {
        await new Promise(res => setTimeout(res, 1500)); // 1.5 segundos
      }

      // --- Refrescar estado tras cada registro ---
      const nuevoEstado = await obtenerEstadoAsistenciaCampoHoy(userId);
      setEstado(nuevoEstado);

      // Mostrar el modal solo después de que el estado esté actualizado
      setShowSuccessModal(tipo);

      // Solo recargar ubicaciones y posición si NO es entrada1
      if (tipo !== 'entrada1') {
        fetchUbicacionesAsignadas(
          userId,
          setUbicacionesAsignadasState,
          setSelectedUbicacionState,
          () => {},
          setLocationError,
          setLoading
        );
        getCurrentPosition();
      }
    } catch (err: any) {
      // Si el error es por tiempo insuficiente, mostrar el mensaje y NO refrescar el estado ni mostrar modal de éxito
      if (err.message && (err.message.includes('30 minutos') || err.message.includes('15 minutos'))) {
        notification.warning({
          message: 'No puedes registrar la salida',
          description: err.message
        });
        // No refrescar estado ni mostrar modal
        return;
      } else {
        notification.error({ message: 'Error', description: err.message });
      }
    } finally {
      setLoading(false);
    }
  };

  // Selección de ubicación (si hay varias)
  const handleSelectUbicacion = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    const ubic = ubicacionesAsignadasState.find(u => u.id === id) || null;
    setSelectedUbicacionState(ubic);
  };

  return {
    ubicacionesAsignadas: ubicacionesAsignadasState,
    selectedUbicacion,
    setSelectedUbicacion: setSelectedUbicacionState,
    locationError,
    loading,
    estado,
    showSuccessModal,
    setShowSuccessModal,
    handleCheckIn,
    handleSelectUbicacion,
    isWithinRadius,
    currentDistance,
    locationLoading,
    getCurrentPosition,
    canRegisterEntry,
    isLate,
  };
};

export default useAttendanceCampo;