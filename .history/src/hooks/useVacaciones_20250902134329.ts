import { useState, useEffect, useCallback } from 'react';
import { vacationService } from '../services/vacationService';
import {
  SolicitudVacaciones,
  ConfiguracionVacaciones,
  HistorialVacaciones,
  FormularioSolicitud,
  FiltroSolicitudes,
  EstadisticasVacaciones,
  VencimientoProximo
} from '../types/Vacaciones';

export const useVacaciones = (userId: string) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [solicitudes, setSolicitudes] = useState<SolicitudVacaciones[]>([]);
  const [configuracion, setConfiguracion] = useState<ConfiguracionVacaciones | null>(null);
  const [historial, setHistorial] = useState<HistorialVacaciones | null>(null);
  const [diasDisponibles, setDiasDisponibles] = useState<number>(0);

  // ===== CONFIGURACIÓN =====

  const cargarConfiguracion = useCallback(async () => {
    if (!userId) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const config = await vacationService.getConfiguracionVacaciones(userId);
      setConfiguracion(config);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar configuración');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const actualizarConfiguracion = useCallback(async (config: Partial<ConfiguracionVacaciones>) => {
    if (!userId) return;
    
    setLoading(true);
    setError(null);
    
    try {
      await vacationService.setConfiguracionVacaciones(userId, config);
      await cargarConfiguracion(); // Recargar configuración
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al actualizar configuración');
    } finally {
      setLoading(false);
    }
  }, [userId, cargarConfiguracion]);

  const inicializarConfiguracion = useCallback(async (fechaIngreso: Date) => {
    if (!userId) return;
    
    setLoading(true);
    setError(null);
    
    try {
      await vacationService.inicializarConfiguracionVacaciones(userId, fechaIngreso);
      await cargarConfiguracion(); // Recargar configuración
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al inicializar configuración');
    } finally {
      setLoading(false);
    }
  }, [userId, cargarConfiguracion]);

  // ===== SOLICITUDES =====

  const cargarSolicitudes = useCallback(async (filtros?: FiltroSolicitudes) => {
    if (!userId) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const solicitudesData = await vacationService.getSolicitudesUsuario(userId, filtros);
      setSolicitudes(solicitudesData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar solicitudes');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const crearSolicitud = useCallback(async (formulario: FormularioSolicitud) => {
    if (!userId) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const solicitud: Omit<SolicitudVacaciones, 'id'> = {
        empleadoId: userId,
        fechaInicio: formulario.fechaInicio,
        fechaFin: formulario.fechaFin,
        diasSolicitados: formulario.diasSolicitados,
        diasHabiles: formulario.diasSolicitados, // Por ahora igual
        motivo: formulario.motivo,
        estado: 'pendiente',
        fechaSolicitud: new Date(),
        periodosAfectados: formulario.periodosAfectados,
        historial: []
      };

      await vacationService.crearSolicitudVacaciones(solicitud);
      await cargarSolicitudes(); // Recargar solicitudes
      await calcularDiasDisponibles(); // Recalcular días disponibles
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear solicitud');
    } finally {
      setLoading(false);
    }
  }, [userId, cargarSolicitudes]);

  const procesarSolicitud = useCallback(async (
    solicitudId: string,
    estado: 'aprobada' | 'rechazada',
    aprobadoPor: string,
    comentarios?: string
  ) => {
    if (!userId) return;
    
    setLoading(true);
    setError(null);
    
    try {
      await vacationService.procesarSolicitudVacaciones(userId, solicitudId, estado, aprobadoPor, comentarios);
      await cargarSolicitudes(); // Recargar solicitudes
      await cargarHistorial(); // Recargar historial
      await calcularDiasDisponibles(); // Recalcular días disponibles
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al procesar solicitud');
    } finally {
      setLoading(false);
    }
  }, [userId, cargarSolicitudes]);

  const cancelarSolicitud = useCallback(async (
    solicitudId: string,
    canceladoPor: string,
    motivo?: string
  ) => {
    if (!userId) return;
    
    setLoading(true);
    setError(null);
    
    try {
      await vacationService.cancelarSolicitudVacaciones(userId, solicitudId, canceladoPor, motivo);
      await cargarSolicitudes(); // Recargar solicitudes
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cancelar solicitud');
    } finally {
      setLoading(false);
    }
  }, [userId, cargarSolicitudes]);

  // ===== HISTORIAL =====

  const cargarHistorial = useCallback(async () => {
    if (!userId) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const historialData = await vacationService.getHistorialVacaciones(userId);
      setHistorial(historialData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar historial');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  // ===== CÁLCULOS =====

  const calcularDiasDisponibles = useCallback(async () => {
    if (!userId) return;
    
    try {
      const dias = await vacationService.calcularVacacionesDisponibles(userId);
      setDiasDisponibles(dias);
    } catch (err) {
      console.error('Error al calcular días disponibles:', err);
      setDiasDisponibles(0);
    }
  }, [userId]);

  const validarSolicitud = useCallback(async (
    fechaInicio: Date,
    fechaFin: Date
  ) => {
    if (!userId) return { esValida: false, errores: ['Usuario no válido'], diasDisponibles: 0 };
    
    try {
      return await vacationService.validarSolicitudVacaciones(userId, fechaInicio, fechaFin);
    } catch (err) {
      return {
        esValida: false,
        errores: [err instanceof Error ? err.message : 'Error de validación'],
        diasDisponibles: 0
      };
    }
  }, [userId]);

  // ===== CARGAR DATOS INICIALES =====

  useEffect(() => {
    if (userId) {
      cargarConfiguracion();
      cargarSolicitudes();
      cargarHistorial();
      calcularDiasDisponibles();
    }
  }, [userId, cargarConfiguracion, cargarSolicitudes, cargarHistorial, calcularDiasDisponibles]);

  return {
    // Estado
    loading,
    error,
    solicitudes,
    configuracion,
    historial,
    diasDisponibles,
    
    // Acciones de configuración
    cargarConfiguracion,
    actualizarConfiguracion,
    inicializarConfiguracion,
    
    // Acciones de solicitudes
    cargarSolicitudes,
    crearSolicitud,
    procesarSolicitud,
    cancelarSolicitud,
    
    // Acciones de historial
    cargarHistorial,
    
    // Cálculos y validaciones
    calcularDiasDisponibles,
    validarSolicitud,
    
    // Utilidades
    limpiarError: () => setError(null)
  };
};

// Hook para estadísticas (solo para administradores/RH)
export const useEstadisticasVacaciones = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [estadisticas, setEstadisticas] = useState<EstadisticasVacaciones | null>(null);
  const [vencimientosProximos, setVencimientosProximos] = useState<VencimientoProximo[]>([]);

  const cargarEstadisticas = useCallback(async () => {
    setLoading(true);
    setError(null);
    
    try {
      const stats = await vacationService.getEstadisticasVacaciones();
      const vencimientos = await vacationService.getVencimientosProximos();
      
      setEstadisticas(stats);
      setVencimientosProximos(vencimientos);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar estadísticas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarEstadisticas();
  }, [cargarEstadisticas]);

  return {
    loading,
    error,
    estadisticas,
    vencimientosProximos,
    recargarEstadisticas: cargarEstadisticas
  };
};

// Hook para solicitudes pendientes (para jefes/RH)
export const useSolicitudesPendientes = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [solicitudesPendientes, setSolicitudesPendientes] = useState<SolicitudVacaciones[]>([]);

  const cargarSolicitudesPendientes = useCallback(async () => {
    setLoading(true);
    setError(null);
    
    try {
      // Esta función requeriría una implementación más compleja
      // que consulte todas las solicitudes pendientes de todos los usuarios
      // Por ahora retornamos array vacío
      setSolicitudesPendientes([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar solicitudes pendientes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarSolicitudesPendientes();
  }, [cargarSolicitudesPendientes]);

  return {
    loading,
    error,
    solicitudesPendientes,
    recargarSolicitudes: cargarSolicitudesPendientes
  };
};
