// 🔧 FRONTEND COMPLETO: useAttendanceCampo.ts - Solo UI y llamadas
import { useState, useEffect, useCallback } from 'react';
import { fetchUbicacionesAsignadas } from '../services/attendanceService';
import {
  registrarChequeoAsistenciaCampo,
  obtenerEstadoAsistenciaCampoHoy,
  validateAttendanceAction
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

// 🆕 Interface para el estado del próximo chequeo
interface NextActionState {
  canRegister: boolean;
  message: string;
  buttonText: string;
  isLate: boolean;
  nextActionType: 'entrada1' | 'salida1' | 'entrada2' | 'salida2' | null;
}

const useAttendanceCampo = (userId?: string) => {
  // Estados básicos
  const [ubicacionesAsignadasState, setUbicacionesAsignadasState] = useState<Ubicacion[]>([]);
  const [selectedUbicacion, setSelectedUbicacionState] = useState<Ubicacion | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [estado, setEstado] = useState<EstadoCampo | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState<string | null>(null);
  
  // Estados de geolocalización
  const [currentPosition, setCurrentPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [currentDistance, setCurrentDistance] = useState<number | null>(null);
  const [isWithinRadius, setIsWithinRadius] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);

  // 🆕 Estado del próximo chequeo (centralizado desde backend)
  const [nextActionState, setNextActionState] = useState<NextActionState>({
    canRegister: false,
    message: 'Cargando...',
    buttonText: 'Cargando...',
    isLate: false,
    nextActionType: null
  });

  // ✅ FUNCIÓN SIMPLIFICADA: Solo pedir validación al backend
  const updateNextActionState = useCallback(async () => {
    if (!userId || !selectedUbicacion) {
      setNextActionState({
        canRegister: false,
        message: 'Selecciona una ubicación válida',
        buttonText: 'Sin ubicación',
        isLate: false,
        nextActionType: null
      });
      return;
    }

    try {
      // 🔥 UNA SOLA LLAMADA AL BACKEND PARA TODO
      const validation = await validateAttendanceAction(
        userId,
        selectedUbicacion,
        currentPosition,
        isWithinRadius
      );

      setNextActionState({
        canRegister: validation.canRegister,
        message: validation.message,
        buttonText: validation.buttonText || 'Registrar',
        isLate: validation.isLate || false,
        nextActionType: validation.nextAction || null
      });

      // Limpiar errores de ubicación si la validación es exitosa
      if (validation.valid && validation.canRegister) {
        setLocationError(null);
      }

    } catch (error: any) {
      console.error('Error al validar próxima acción:', error);
      setNextActionState({
        canRegister: false,
        message: 'Error al validar registro',
        buttonText: 'Error',
        isLate: false,
        nextActionType: null
      });
    }
  }, [userId, selectedUbicacion, currentPosition, isWithinRadius]);

  // 🔄 Obtener ubicaciones asignadas
  useEffect(() => {
    if (userId) {
      setLoading(true);
      fetchUbicacionesAsignadas(
        userId,
        setUbicacionesAsignadasState,
        setSelectedUbicacionState,
        () => {}, // Callback vacío para campo
        setLocationError,
        setLoading
      );
    }
  }, [userId]);

  // 🔄 Obtener estado de asistencias del día
  useEffect(() => {
    if (userId) {
      obtenerEstadoAsistenciaCampoHoy(userId)
        .then(setEstado)
        .catch(err => {
          console.error('Error al obtener estado:', err);
          setLocationError('Error al cargar el estado de asistencias');
        });
    }
  }, [userId, showSuccessModal]);

  // 🔄 Actualizar estado de próxima acción cuando cambien las dependencias
  useEffect(() => {
    updateNextActionState();
  }, [updateNextActionState]);

  // 📍 GEOLOCALIZACIÓN - Lógica completa para encontrar ubicación más cercana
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

          // 🎯 Filtrar ubicaciones según el estado del usuario
          let ubicacionesFiltradas = [...ubicacionesAsignadasState];
          
          // Si ya completó primer ciclo (entrada1 + salida1) en la misma ubicación, excluirla para entrada2
          if (estado?.entrada1 && estado?.salida1 && 
              estado?.entrada1UbicacionId && estado?.salida1UbicacionId &&
              estado.entrada1UbicacionId === estado.salida1UbicacionId && 
              !estado.entrada2) {
            ubicacionesFiltradas = ubicacionesFiltradas.filter(u => u.id !== estado.entrada1UbicacionId);
          }

          // Buscar la ubicación más cercana dentro del radio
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

          // Si encontramos ubicación dentro del radio
          if (closestUbicacion && minDistance !== null) {
            setSelectedUbicacionState(closestUbicacion);
            setCurrentDistance(minDistance);
            setIsWithinRadius(true);
            setLocationError(null);
          } else {
            // Si no hay ubicaciones en radio, mostrar la más cercana
            if (ubicacionesFiltradas.length > 0) {
              const distances = ubicacionesFiltradas.map((ubicacion) => ({
                ubicacion,
                distancia: calcularDistancia(pos.lat, pos.lng, ubicacion.latitud, ubicacion.longitud),
              }));
              
              const closest = distances.reduce((prev, curr) => 
                prev.distancia < curr.distancia ? prev : curr
              );
              
              setSelectedUbicacionState(closest.ubicacion);
              setCurrentDistance(closest.distancia);
              setIsWithinRadius(closest.distancia <= closest.ubicacion.radio);
              
              if (closest.distancia > closest.ubicacion.radio) {
                setLocationError(
                  `📍 Estás a ${closest.distancia.toFixed(0)}m de ${closest.ubicacion.nombre}. ` +
                  `Debes estar dentro de ${closest.ubicacion.radio}m para registrar.`
                );
              }
            } else {
              // No hay ubicaciones disponibles
              setSelectedUbicacionState(null);
              setCurrentDistance(null);
              setIsWithinRadius(false);
              setLocationError('No tienes ubicaciones disponibles para registrar.');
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
        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMessage = '❌ Permiso de ubicación denegado. Habilita la geolocalización en tu navegador.';
            break;
          case error.POSITION_UNAVAILABLE:
            errorMessage = '📍 Ubicación no disponible. Verifica tu conexión o dispositivo.';
            break;
          case error.TIMEOUT:
            errorMessage = '⏱️ Tiempo agotado para obtener ubicación. Intenta de nuevo.';
            break;
          default:
            errorMessage = '❌ Error desconocido al obtener ubicación.';
        }
        setLocationError(errorMessage);
        setLocationLoading(false);
      },
      { 
        enableHighAccuracy: true, 
        timeout: 15000, 
        maximumAge: 30000 // Usar ubicación de hasta 30 segundos de antigüedad
      }
    );
  }, [ubicacionesAsignadasState, estado]);

  // 🔄 Ejecutar geolocalización cuando cambien las ubicaciones
  useEffect(() => {
    if (ubicacionesAsignadasState.length > 0) {
      getCurrentPosition();
    }
  }, [ubicacionesAsignadasState, getCurrentPosition]);

  // ✅ FUNCIÓN PRINCIPAL SÚPER SIMPLIFICADA
  const handleCheckIn = async () => {
    if (!userId || !selectedUbicacion || !nextActionState.canRegister) {
      notification.error({
        message: 'No se puede registrar',
        description: nextActionState.message || 'Verifica tu ubicación y permisos.',
        duration: 4
      });
      return;
    }

    // Validación adicional de geolocalización si estamos online
    if (navigator.onLine && !isWithinRadius && currentPosition) {
      notification.warning({
        message: 'Fuera del área permitida',
        description: `Debes estar dentro de ${selectedUbicacion.radio}m de ${selectedUbicacion.nombre} para registrar.`,
        duration: 4
      });
      return;
    }

    setLoading(true);
    
    try {
      // 🔥 UNA SOLA LLAMADA - EL BACKEND MANEJA TODO
      const resultado = await registrarChequeoAsistenciaCampo(
        userId,
        selectedUbicacion,
        currentPosition,
        isWithinRadius
      );

      // ✅ Mostrar resultado exitoso
      notification.success({
        message: '🎉 Registro exitoso',
        description: resultado.message,
        duration: 5,
        placement: 'topRight'
      });

      // 🔄 Refrescar datos
      // Esperar un momento para asegurar consistencia del backend
      setTimeout(async () => {
        try {
          const nuevoEstado = await obtenerEstadoAsistenciaCampoHoy(userId);
          setEstado(nuevoEstado);
          
          // Mostrar modal de éxito
          setShowSuccessModal(nextActionState.nextActionType);
          
          // Recargar ubicaciones y posición si no es entrada1
          if (nextActionState.nextActionType !== 'entrada1') {
            fetchUbicacionesAsignadas(
              userId,
              setUbicacionesAsignadasState,
              setSelectedUbicacionState,
              () => {},
              setLocationError,
              () => {} // No cambiar loading aquí
            );
            // Pequeña pausa antes de recargar posición
            setTimeout(() => {
              getCurrentPosition();
            }, 500);
          }
        } catch (refreshError) {
          console.error('Error al refrescar estado:', refreshError);
        }
      }, nextActionState.nextActionType === 'entrada1' ? 1500 : 800);

    } catch (error: any) {
      console.error('Error en registro:', error);
      
      // 🚨 Manejar diferentes tipos de errores
      let errorTitle = 'Error al registrar';
      let errorDescription = error.message || 'Ocurrió un error inesperado';
      
      if (error.message?.includes('tiempo')) {
        errorTitle = '⏱️ Debes esperar más tiempo';
      } else if (error.message?.includes('ubicación')) {
        errorTitle = '📍 Error de ubicación';
      } else if (error.message?.includes('horario')) {
        errorTitle = '⏰ Fuera de horario';
      } else if (error.message?.includes('conexión')) {
        errorTitle = '🌐 Error de conexión';
      }
      
      notification.error({
        message: errorTitle,
        description: errorDescription,
        duration: 6,
        placement: 'topRight'
      });
    } finally {
      setLoading(false);
    }
  };

  // 🔄 Selección manual de ubicación (para casos con múltiples ubicaciones)
  const handleSelectUbicacion = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    const ubicacionSeleccionada = ubicacionesAsignadasState.find(u => u.id === id) || null;
    setSelectedUbicacionState(ubicacionSeleccionada);
    
    if (ubicacionSeleccionada) {
      // Recalcular distancia si tenemos posición actual
      if (currentPosition) {
        const distance = calcularDistancia(
          currentPosition.lat,
          currentPosition.lng,
          ubicacionSeleccionada.latitud,
          ubicacionSeleccionada.longitud
        );
        setCurrentDistance(distance);
        setIsWithinRadius(distance <= ubicacionSeleccionada.radio);
        
        if (distance > ubicacionSeleccionada.radio) {
          setLocationError(
            `📍 Estás a ${distance.toFixed(0)}m de ${ubicacionSeleccionada.nombre}. ` +
            `Debes estar dentro de ${ubicacionSeleccionada.radio}m.`
          );
        } else {
          setLocationError(null);
        }
      }
    }
  };

  // 🔄 Función para refrescar manualmente la posición
  const refreshLocation = useCallback(() => {
    getCurrentPosition();
  }, [getCurrentPosition]);

  // 📊 Función auxiliar para obtener el progreso de la jornada
  const getJorneyProgress = useCallback(() => {
    if (!estado) return { current: 0, total: 4, percentage: 0 };
    
    let completed = 0;
    if (estado.entrada1) completed++;
    if (estado.salida1) completed++;
    if (estado.entrada2) completed++;
    if (estado.salida2) completed++;
    
    return {
      current: completed,
      total: 4,
      percentage: (completed / 4) * 100
    };
  }, [estado]);

  // 📋 Función para obtener resumen del estado actual
  const getStatusSummary = useCallback(() => {
    if (!estado) return 'Cargando estado...';
    
    if (estado.salida2) return '✅ Jornada completada';
    if (estado.entrada2) return '🔄 En segunda ubicación';
    if (estado.salida1) return '✅ Primera ubicación completada';
    if (estado.entrada1) return '🔄 En primera ubicación';
    
    return '🏃‍♂️ Listo para iniciar jornada';
  }, [estado]);

  // 🎯 Determinar el color del botón según el estado
  const getButtonColor = useCallback(() => {
    if (!nextActionState.canRegister) return 'disabled';
    if (nextActionState.isLate) return 'warning'; // Naranja para retardos
    if (nextActionState.nextActionType === 'entrada1' || nextActionState.nextActionType === 'entrada2') {
      return 'primary'; // Azul para entradas
    }
    return 'success'; // Verde para salidas
  }, [nextActionState]);

  // 🚨 Verificar si hay problemas críticos
  const hasCriticalIssues = useCallback(() => {
    return (
      !selectedUbicacion ||
      (navigator.onLine && currentPosition && !isWithinRadius) ||
      locationError?.includes('denegado') ||
      locationError?.includes('no disponible')
    );
  }, [selectedUbicacion, currentPosition, isWithinRadius, locationError]);

  return {
    // 📊 Estados básicos
    ubicacionesAsignadas: ubicacionesAsignadasState,
    selectedUbicacion,
    setSelectedUbicacion: setSelectedUbicacionState,
    locationError,
    loading,
    estado,
    showSuccessModal,
    setShowSuccessModal,
    
    // 📍 Estados de geolocalización
    currentPosition,
    currentDistance,
    isWithinRadius,
    locationLoading,
    
    // 🎯 Estado del próximo chequeo (CENTRALIZADO)
    nextAction: nextActionState.nextActionType,
    nextActionMessage: nextActionState.message,
    canRegister: nextActionState.canRegister,
    buttonText: nextActionState.buttonText,
    isLate: nextActionState.isLate,
    buttonColor: getButtonColor(),
    
    // 📊 Estados derivados útiles para la UI
    journeyProgress: getJorneyProgress(),
    statusSummary: getStatusSummary(),
    hasCriticalIssues: hasCriticalIssues(),
    
    // 🔧 Funciones principales
    handleCheckIn, // ✅ YA NO recibe parámetros - todo automático
    handleSelectUbicacion,
    refreshLocation,
    getCurrentPosition,
    
    // 🔄 Función para refrescar validaciones manualmente
    refreshValidation: updateNextActionState,
  };
};

export default useAttendanceCampo;