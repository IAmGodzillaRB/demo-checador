import { useState, useEffect, useCallback } from 'react';
import { obtenerEstadoAsistenciaHoy, registrarChequeoAsistencia } from '../services/attendanceService';
import { Ubicacion } from '../types/Ubicacion';
import { AttendanceStatus } from '../types/RegistroAsistencia';
import { notification } from 'antd';
import { calcularDistancia } from '../utils/geolocalizacion';

// Definimos tipos específicos para las acciones
type AccionAsistencia = "entrada" | "inicioComida" | "finComida" | "salida";
type BotonActivo = AccionAsistencia | "omitirComida";

const debounce = (func: (...args: any[]) => void, wait: number) => {
  let timeout: NodeJS.Timeout;
  return (...args: any[]) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};

const useAttendance = (
  userId: string | undefined,
  ubicacionesAsignadas: Ubicacion[],
  setSelectedUbicacion: (ubicacion: Ubicacion | null) => void,
  ignorarRetardo: boolean = false
) => {
  const [currentPosition, setCurrentPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [currentDistance, setCurrentDistance] = useState<number | null>(null);
  const [isWithinRadius, setIsWithinRadius] = useState(false);
  const [selectedUbicacion, setSelectedUbicacionModal] = useState<Ubicacion | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showEntradaExitosaModal, setShowEntradaExitosaModal] = useState(false);
  const [showRetardoModal, setShowRetardoModal] = useState(false);
  const [showInicioComidaModal, setShowInicioComidaModal] = useState(false);
  const [showFinComidaModal, setShowFinComidaModal] = useState(false);
  const [showSalidaModal, setShowSalidaModal] = useState(false);
  const [showOmitirComidaModal, setShowOmitirComidaModal] = useState(false);
  const [currentDay, setCurrentDay] = useState(new Date().toDateString());
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>({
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
  });

  // Crear mapa de nombres de ubicaciones
  const ubicacionNamesMap = new Map<string, string>();
  ubicacionesAsignadas.forEach(ubicacion => {
    ubicacionNamesMap.set(ubicacion.id, ubicacion.nombre);
  });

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

        if (ubicacionesAsignadas.length > 0) {
          let closestUbicacion: Ubicacion | null = null;
          let minDistance: number | null = null;

          ubicacionesAsignadas.forEach((ubicacion) => {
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
            setSelectedUbicacionModal(closestUbicacion);
            setSelectedUbicacion(closestUbicacion);
            setCurrentDistance(minDistance);
            setIsWithinRadius(true);
          } else {
            const distances = ubicacionesAsignadas.map((ubicacion) => ({
              nombre: ubicacion.nombre,
              distancia: calcularDistancia(pos.lat, pos.lng, ubicacion.latitud, ubicacion.longitud),
              radio: ubicacion.radio,
            }));
            const closest = distances.reduce((prev, curr) => (prev.distancia < curr.distancia ? prev : curr), distances[0]);
            setSelectedUbicacionModal(ubicacionesAsignadas.find(u => u.nombre === closest.nombre) || null);
            setSelectedUbicacion(ubicacionesAsignadas.find(u => u.nombre === closest.nombre) || null);
            setCurrentDistance(closest.distancia);
            setIsWithinRadius(closest.distancia <= closest.radio);
            if (closest.distancia > closest.radio) {
              setLocationError(`Estás a ${closest.distancia.toFixed(2)} metros de ${closest.nombre}. Debes estar dentro de ${closest.radio} metros.`);
            }
          }
        } else {
          setSelectedUbicacionModal(null);
          setSelectedUbicacion(null);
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
  }, [ubicacionesAsignadas, setSelectedUbicacion]);

  const debouncedGetCurrentPosition = useCallback(debounce(getCurrentPosition, 500), [getCurrentPosition]);

  useEffect(() => {
    if (ubicacionesAsignadas.length === 0) {
      return;
    }

    const today = new Date().toDateString();
    if (today !== currentDay) {
      setCurrentDay(today);
      setAttendanceStatus({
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
      });
      setSelectedUbicacion(null);
      setSelectedUbicacionModal(null);
    }

    debouncedGetCurrentPosition();

    const interval = setInterval(() => {
      debouncedGetCurrentPosition();
    }, 30000);

    return () => clearInterval(interval);
  }, [ubicacionesAsignadas, currentDay, debouncedGetCurrentPosition, setSelectedUbicacion]);

  useEffect(() => {
    if (!userId || ubicacionesAsignadas.length === 0) {
      return;
    }

    const checkAttendance = async () => {
      try {
        const status = await obtenerEstadoAsistenciaHoy(userId);
        setAttendanceStatus(status);
      } catch (err) {
        setLocationError('Error al verificar asistencia previa.');
      }
    };

    checkAttendance();
  }, [userId, ubicacionesAsignadas]);

  const applyOptimisticAttendanceUpdate = useCallback(
    (prev: AttendanceStatus, tipo: AccionAsistencia): AttendanceStatus => {
      const now = new Date();
      const next: AttendanceStatus = { ...prev };

      if (tipo === 'entrada') {
        next.entrada = true;
        next.esNoRegistro = false;
        next.entradaTimestamp = prev.entradaTimestamp ?? now;
        next.entradaUbicacionId = prev.entradaUbicacionId ?? selectedUbicacion?.id;
      } else if (tipo === 'inicioComida') {
        next.inicioComida = true;
        next.esNoRegistro = false;
        next.inicioComidaTimestamp = prev.inicioComidaTimestamp ?? now;
        next.inicioComidaUbicacionId = prev.inicioComidaUbicacionId ?? selectedUbicacion?.id;
      } else if (tipo === 'finComida') {
        next.finComida = true;
        next.esNoRegistro = false;
        next.finComidaTimestamp = prev.finComidaTimestamp ?? now;
        next.finComidaUbicacionId = prev.finComidaUbicacionId ?? selectedUbicacion?.id;
      } else if (tipo === 'salida') {
        next.salida = true;
        next.esNoRegistro = false;
        next.salidaTimestamp = prev.salidaTimestamp ?? now;
        next.salidaUbicacionId = prev.salidaUbicacionId ?? selectedUbicacion?.id;
      }

      return next;
    },
    [selectedUbicacion]
  );

  const handleCheckIn = async (tipo: AccionAsistencia, _omitirComida: boolean = false) => {
    if (!userId || !selectedUbicacion) {
      return;
    }

    setLoading(true);
    try {
      await registrarChequeoAsistencia(
        userId,
        selectedUbicacion,
        tipo,
        currentPosition,
        isWithinRadius,
        ignorarRetardo
      );

      setAttendanceStatus((prev) => applyOptimisticAttendanceUpdate(prev, tipo));

      // Obtener estado actualizado desde el servidor
      let updatedStatus: AttendanceStatus | null = null;
      let lastError: any = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          if (attempt > 0) {
            await new Promise((res) => setTimeout(res, 600));
          }
          updatedStatus = await obtenerEstadoAsistenciaHoy(userId);
          break;
        } catch (e) {
          lastError = e;
        }
      }

      if (!updatedStatus) {
        throw lastError;
      }

      // ✅ No modificar esRetardo aquí → ya viene correcto desde el backend

      setAttendanceStatus(updatedStatus);

      // Mostrar modales según el tipo
      switch (tipo) {
        case 'entrada':
          if (updatedStatus.entrada && updatedStatus.esRetardo && !ignorarRetardo) {
            setShowRetardoModal(true);
          } else if (updatedStatus.entrada) {
            setShowEntradaExitosaModal(true);
          }
          break;
        case 'inicioComida':
          setShowInicioComidaModal(true);
          break;
        case 'finComida':
          setShowFinComidaModal(true);
          break;
        case 'salida':
          setShowSalidaModal(true);
          break;
      }
    } catch (err: any) {
      notification.error({
        message: 'Error al registrar asistencia',
        description: err.message || 'Error desconocido',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOmitirComida = () => {
    setShowOmitirComidaModal(true);
  };

  const confirmOmitirComida = async () => {
    await handleCheckIn('salida', true);
    setShowOmitirComidaModal(false);
  };

  const getActiveButton = (): BotonActivo[] => {
    const activeButtons: BotonActivo[] = [];

    if (!selectedUbicacion || attendanceStatus.salida) {
      return activeButtons;
    }

    if (!attendanceStatus.entrada) {
      activeButtons.push('entrada');
    }

    if (selectedUbicacion.tieneComida && attendanceStatus.entrada) {
      if (!attendanceStatus.inicioComida) {
        activeButtons.push('inicioComida');
        activeButtons.push('omitirComida');
      }

      if (attendanceStatus.inicioComida && !attendanceStatus.finComida) {
        activeButtons.push('finComida');
      }
    }

    if (attendanceStatus.entrada && !attendanceStatus.salida) {
      if (selectedUbicacion.tieneComida) {
        if (attendanceStatus.finComida) {
          activeButtons.push('salida');
        }
      } else {
        activeButtons.push('salida');
      }
    }

    return activeButtons;
  };

  // Función temporalmente deshabilitada hasta actualizar para usar subcolección
  const getStatusMessage = async (): Promise<string | null> => {
    return null;
  };

  return {
    isWithinRadius,
    currentDistance,
    currentPosition,
    locationLoading,
    locationError,
    loading,
    handleCheckIn,
    handleOmitirComida,
    confirmOmitirComida,
    setShowOmitirComidaModal,
    showOmitirComidaModal,
    getActiveButton,
    getStatusMessage,
    getCurrentPosition: debouncedGetCurrentPosition,
    showEntradaExitosaModal,
    setShowEntradaExitosaModal,
    showRetardoModal,
    setShowRetardoModal,
    showInicioComidaModal,
    setShowInicioComidaModal,
    showFinComidaModal,
    setShowFinComidaModal,
    showSalidaModal,
    setShowSalidaModal,
    selectedUbicacion,
    attendanceStatus,
    ubicacionNamesMap,
  };
};

export default useAttendance;