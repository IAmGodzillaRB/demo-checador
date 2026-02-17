import { useState, useEffect, useCallback } from 'react';
import { fetchUbicacionesAsignadas } from '../services/attendanceService';
import {
  registrarChequeoAsistenciaCampo,
  obtenerEstadoAsistenciaCampoHoy,
  getServerTime,
  validarTiempoMinimoEntreCampo
} from '../services/attendanceCampoService';
import { Ubicacion } from '../types/Ubicacion';
import { notification } from 'antd';
import { calcularDistancia } from '../utils/geolocalizacion';
  import { registrarChequeoAsistenciaCampo } from '../services/attendanceCampoService';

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

  // Sincronizar hora del servidor
  const syncServerTime = useCallback(async () => {
    const time = await getServerTime();
    setServerTime(time);
  }, []);

  useEffect(() => {
    syncServerTime();
  }, [syncServerTime]);

  // Validación de horario para UX (solo frontend, no reemplaza backend)
  const canRegisterEntry = useCallback((ubicacion: Ubicacion, estado: EstadoCampo | null) => {
    if (!ubicacion.horaEntrada) {
      return {
        canRegister: false,
        message: 'No hay horario configurado para esta ubicación. Contacta a tu supervisor.'
      };
    }
    if (!serverTime) {
      return { canRegister: false, message: 'Sincronizando hora...' };
    }

    const now = serverTime;
    const currentDate = now.toISOString().split('T')[0];
    const horaEntrada = new Date(`${currentDate}T${ubicacion.horaEntrada}`);
    const horaSalida = ubicacion.horaSalida ? new Date(`${currentDate}T${ubicacion.horaSalida}`) : null;
    const horaAnticipada = new Date(horaEntrada.getTime() - 2 * 60 * 60 * 1000); // 2h antes

    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const horaSalidaMinutes = horaSalida ? horaSalida.getHours() * 60 + horaSalida.getMinutes() : null;
    const horaAnticipadaMinutes = horaAnticipada.getHours() * 60 + horaAnticipada.getMinutes();

    // Validar tiempos mínimos
    if (estado?.entrada1 && !estado.salida1) {
      const entrada1Time = estado.entrada1Timestamp ? new Date(estado.entrada1Timestamp) : null;
      if (entrada1Time) {
        const tiempoMinimoSalida = new Date(entrada1Time.getTime() + 30 * 60 * 1000);
        if (now < tiempoMinimoSalida) {
          return { canRegister: false, message: '' };
        }
      }
      return { canRegister: true, message: 'Puedes registrar primera salida' };
    }

    if (estado?.entrada1 && estado.salida1 && !estado.entrada2) {
      if (horaSalidaMinutes && nowMinutes > horaSalidaMinutes) {
        return {
          canRegister: false,
          message: `Fuera del horario laboral. El horario terminó a las ${horaSalida?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
        };
      }
      return { canRegister: true, message: 'Puedes registrar segunda entrada (opcional)' };
    }

    if (estado?.entrada2 && !estado.salida2) {
      const entrada2Time = estado.entrada2Timestamp ? new Date(estado.entrada2Timestamp) : null;
      if (entrada2Time) {
        const tiempoMinimoSalida = new Date(entrada2Time.getTime() + 15 * 60 * 1000);
        if (now < tiempoMinimoSalida) {
          return { canRegister: false, message: '' };
        }
      }
      return { canRegister: true, message: 'Puedes registrar segunda salida' };
    }

    if (estado?.entrada1 && horaSalidaMinutes && nowMinutes > horaSalidaMinutes) {
      return {
        canRegister: false,
        message: `Fuera del horario laboral. El horario terminó a las ${horaSalida?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
      };
    }

    if (nowMinutes < horaAnticipadaMinutes) {
      return {
        canRegister: false,
        message: `Fuera del horario laboral. Puedes registrar desde ${horaAnticipada.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
      };
    }

    return { canRegister: true, message: 'Puedes registrar primera entrada' };
  }, [serverTime]);

  // Eliminado: isLate → ya que es responsabilidad del backend

  // Obtener ubicaciones asignadas
  useEffect(() => {
    if (userId) {
      fetchUbicacionesAsignadas(
        userId,
        setUbicacionesAsignadasState,
        setSelectedUbicacionState,
        () => { },
        setLocationError,
        setLoading
      );
    }
  }, [userId]);

  // Obtener estado del día
  useEffect(() => {
    if (userId) {
      obtenerEstadoAsistenciaCampoHoy(userId).then(setEstado);
    }
  }, [userId, showSuccessModal]);

  // Geolocalización
  const getCurrentPosition = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationError('La geolocalización no está soportada.');
      return;
    }
    setLocationLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const pos = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setCurrentPosition(pos);

        let ubicacionesFiltradas = ubicacionesAsignadasState;

        if (estado?.entrada1 && estado.salida1 && estado.entrada1UbicacionId === estado.salida1UbicacionId) {
          ubicacionesFiltradas = ubicacionesFiltradas.filter(u => u.id !== estado.entrada1UbicacionId);
        }

        let closestUbicacion: Ubicacion | null = null;
        let minDistance: number | null = null;

        ubicacionesFiltradas.forEach((ubicacion) => {
          const distance = calcularDistancia(pos.lat, pos.lng, ubicacion.latitud, ubicacion.longitud);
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
          const distances = ubicacionesFiltradas.map((u) => ({
            nombre: u.nombre,
            distancia: calcularDistancia(pos.lat, pos.lng, u.latitud, u.longitud),
            radio: u.radio,
          }));
          if (distances.length > 0) {
            const closest = distances.reduce((a, b) => (a.distancia < b.distancia ? a : b));
            setSelectedUbicacionState(ubicacionesFiltradas.find(u => u.nombre === closest.nombre) || null);
            setCurrentDistance(closest.distancia);
            setIsWithinRadius(closest.distancia <= closest.radio);
            if (closest.distancia > closest.radio) {
              setLocationError(`Estás a ${closest.distancia.toFixed(2)}m de ${closest.nombre}. Debes estar dentro de ${closest.radio}m.`);
            }
          } else {
            setLocationError('No tienes ubicaciones disponibles.');
          }
        }
        setLocationLoading(false);
      },
      (error) => {
        let msg = 'Error al obtener ubicación.';
        if (error.code === error.PERMISSION_DENIED) msg = 'Permiso denegado.';
        else if (error.code === error.POSITION_UNAVAILABLE) msg = 'Ubicación no disponible.';
        else if (error.code === error.TIMEOUT) msg = 'Tiempo agotado.';
        setLocationError(msg);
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

  // Registrar asistencia
  // ✅ Importa el servicio en la parte superior del archivo


  // ...

  const handleCheckIn = async (tipo: 'entrada1' | 'salida1' | 'entrada2' | 'salida2') => {
    if (!userId || !selectedUbicacion) {
      notification.error({ message: 'Selecciona una ubicación válida.' });
      return;
    }

    // Validar tiempo mínimo antes de registrar salidas
    if (tipo === 'salida1' || tipo === 'salida2') {
      const validacion = await validarTiempoMinimoEntreCampo(userId, tipo);
      if (!validacion.valido) {
        notification.warning({
          message: 'No puedes registrar la salida',
          description: validacion.mensaje
        });
        return;
      }
      await syncServerTime();
    }

    // Validar que salida sea en misma ubicación de entrada
    if (tipo === 'salida1' && estado?.entrada1UbicacionId && selectedUbicacion.id !== estado.entrada1UbicacionId) {
      const entradaUbic = ubicacionesAsignadasState.find(u => u.id === estado.entrada1UbicacionId);
      notification.error({
        message: `Salida no permitida`,
        description: `Debes registrar la salida en ${entradaUbic?.nombre || 'la ubicación original'}.`
      });
      return;
    }
    if (tipo === 'salida2' && estado?.entrada2UbicacionId && selectedUbicacion.id !== estado.entrada2UbicacionId) {
      const entradaUbic = ubicacionesAsignadasState.find(u => u.id === estado.entrada2UbicacionId);
      notification.error({
        message: `Segunda salida no permitida`,
        description: `Debes registrarla en ${entradaUbic?.nombre || 'la ubicación de la segunda entrada'}.`
      });
      return;
    }

    // Validar si puede registrar (horario, etc.)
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
      // ✅ AQUÍ ESTABA EL FALLO: FALTABA ESTA LLAMADA
      const resultado = await registrarChequeoAsistenciaCampo(
        userId,
        selectedUbicacion,
        tipo,
        currentPosition, // Asegúrate de tener currentPosition en tu estado
        isWithinRadius
      );

      // ✅ Opcional: puedes usar `resultado.message` si lo necesitas en el modal
      console.log('Registro exitoso:', resultado.message);

      // Esperar un poco para asegurar que el timestamp del servidor esté listo
      if (tipo === 'entrada1') {
        await new Promise(res => setTimeout(res, 1500));
      }

      // ✅ Refrescar estado después del registro
      const nuevoEstado = await obtenerEstadoAsistenciaCampoHoy(userId);
      setEstado(nuevoEstado);

      // ✅ Mostrar solo el modal
      setShowSuccessModal(tipo);

      // Recargar ubicaciones y posición solo si no es entrada1
      if (tipo !== 'entrada1') {
        fetchUbicacionesAsignadas(
          userId,
          setUbicacionesAsignadasState,
          setSelectedUbicacionState,
          () => { },
          setLocationError,
          setLoading
        );
        getCurrentPosition();
      }
    } catch (err: any) {
      if (err.message && (err.message.includes('30 minutos') || err.message.includes('15 minutos'))) {
        notification.warning({
          message: 'No puedes registrar la salida',
          description: err.message
        });
      } else {
        notification.error({
          message: 'Error',
          description: err.message || 'No se pudo registrar el chequeo.'
        });
      }
    } finally {
      setLoading(false);
    }
  };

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
    // ✅ isLate eliminado → el estado.esRetardo es la fuente de verdad
  };
};

export default useAttendanceCampo;