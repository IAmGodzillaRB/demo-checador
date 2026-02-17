// 🔧 FRONTEND: useAttendanceCampo.ts - Solo UI y llamadas al backend
import { useState, useEffect, useCallback } from 'react';
import { fetchUbicacionesAsignadas } from '../services/attendanceService';
import {
  registrarChequeoAsistenciaCampo,
  obtenerEstadoAsistenciaCampoHoy,
  getServerTime,
  validateAttendanceAction // 🆕 Nueva función centralizada
} from '../services/attendanceCampoService';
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

  // Estados para el siguiente chequeo disponible
  const [nextAction, setNextAction] = useState<'entrada1' | 'salida1' | 'entrada2' | 'salida2' | null>(null);
  const [actionMessage, setActionMessage] = useState<string>('');
  const [canRegister, setCanRegister] = useState(false);

  // ✅ SIMPLIFICADO: Solo obtener validación del backend
  const updateActionStatus = useCallback(async () => {
    if (!userId || !selectedUbicacion || !estado) return;

    try {
      // Determinar próxima acción basada en estado
      let tipoSiguiente: 'entrada1' | 'salida1' | 'entrada2' | 'salida2';
      
      if (!estado.entrada1) tipoSiguiente = 'entrada1';
      else if (!estado.salida1) tipoSiguiente = 'salida1';
      else if (!estado.entrada2) tipoSiguiente = 'entrada2';
      else if (!estado.salida2) tipoSiguiente = 'salida2';
      else {
        setCanRegister(false);
        setActionMessage('Jornada completada');
        setNextAction(null);
        return;
      }

      // 🆕 VALIDACIÓN CENTRALIZADA EN BACKEND
      const validation = await validateAttendanceAction(
        userId,
        selectedUbicacion,
        tipoSiguiente,
        currentPosition,
        isWithinRadius
      );

      setCanRegister(validation.canRegister);
      setActionMessage(validation.message || '');
      setNextAction(validation.canRegister ? tipoSiguiente : null);

    } catch (error: any) {
      setCanRegister(false);
      setActionMessage(error.message || 'Error al validar');
      setNextAction(null);
    }
  }, [userId, selectedUbicacion, estado, currentPosition, isWithinRadius]);

  // Obtener ubicaciones asignadas al usuario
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

  // Obtener estado de asistencias del día
  useEffect(() => {
    if (userId) {
      obtenerEstadoAsistenciaCampoHoy(userId).then(setEstado);
    }
  }, [userId, showSuccessModal]);

  // Sincronizar hora del servidor
  const syncServerTime = useCallback(async () => {
    const time = await getServerTime();
    setServerTime(time);
  }, []);

  useEffect(() => {
    syncServerTime();
  }, [syncServerTime]);

  // Actualizar estado de acción cuando cambie cualquier dependencia
  useEffect(() => {
    updateActionStatus();
  }, [updateActionStatus]);

  // Geolocalización (sin cambios en la lógica)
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

          // Filtrar ubicaciones basado en el estado
          let ubicacionesFiltradas = ubicacionesAsignadasState;
          if (estado?.entrada1 && estado?.salida1 && estado?.entrada1UbicacionId && estado?.salida1UbicacionId) {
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

  // ✅ ULTRA SIMPLIFICADO: Solo llamar al backend
  const handleCheckIn = async () => {
    if (!userId || !selectedUbicacion || !nextAction) {
      notification.error({ message: 'No hay acción disponible para registrar.' });
      return;
    }

    setLoading(true);
    try {
      const resultado = await registrarChequeoAsistenciaCampo(
        userId,
        selectedUbicacion,
        nextAction,
        currentPosition,
        isWithinRadius,
      );

      notification.success({
        message: 'Registro exitoso',
        description: resultado.message,
        duration: 3
      });

      // Esperar y refrescar estado
      if (nextAction === 'entrada1') {
        await new Promise(res => setTimeout(res, 1500));
      }

      const nuevoEstado = await obtenerEstadoAsistenciaCampoHoy(userId);
      setEstado(nuevoEstado);
      setShowSuccessModal(nextAction);

      // Recargar ubicaciones si no es entrada1
      if (nextAction !== 'entrada1') {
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
      notification.error({ 
        message: 'Error al registrar', 
        description: err.message 
      });
    } finally {
      setLoading(false);
    }
  };

  // Selección manual de ubicación (si hay varias)
  const handleSelectUbicacion = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    const ubic = ubicacionesAsignadasState.find(u => u.id === id) || null;
    setSelectedUbicacionState(ubic);
  };

  return {
    // Estados básicos
    ubicacionesAsignadas: ubicacionesAsignadasState,
    selectedUbicacion,
    setSelectedUbicacion: setSelectedUbicacionState,
    locationError,
    loading,
    estado,
    showSuccessModal,
    setShowSuccessModal,
    
    // Geolocalización
    isWithinRadius,
    currentDistance,
    locationLoading,
    getCurrentPosition,
    
    // ✅ SIMPLIFICADO: Estados del próximo chequeo
    nextAction,
    actionMessage,
    canRegister,
    
    // Acciones
    handleCheckIn, // ✅ YA NO recibe parámetro, usa nextAction internamente
    handleSelectUbicacion,
  };
};

export default useAttendanceCampo;