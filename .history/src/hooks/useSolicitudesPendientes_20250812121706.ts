import { useState, useEffect } from 'react';
import { notification } from 'antd';
import { auth } from '../services/firebaseConfig';
import { PermisosService } from '../services/PermisosService';
import { JerarquiaService } from '../services/JerarquiaService';
import { NotificacionesService } from '../services/NotificacionesService';
import { SolicitudPermiso } from '../types/solicitudPermiso';

interface UseSolicitudesPendientesProps {
  searchTerm?: string;
}

interface UseSolicitudesPendientesResult {
  solicitudes: SolicitudPermiso[];
  loading: boolean;
  refresh: () => Promise<void>;
  error: string | null;
}

export const useSolicitudesPendientes = ({ searchTerm = '' }: UseSolicitudesPendientesProps): UseSolicitudesPendientesResult => {
  const [solicitudes, setSolicitudes] = useState<SolicitudPermiso[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const userId = auth.currentUser?.uid || '';

  const permisosService = new PermisosService(new JerarquiaService(), new NotificacionesService());

  const loadSolicitudesPendientes = async () => {
    console.log(`[useSolicitudesPendientes] Iniciando carga de solicitudes para userId: ${userId}, searchTerm: "${searchTerm}"`);
    
    if (!userId) {
      const errorMessage = 'No hay usuario autenticado';
      console.error(`[useSolicitudesPendientes] Error: ${errorMessage}`);
      setError(errorMessage);
      notification.error({
        message: 'Error',
        description: errorMessage,
      });
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Depuración: Obtener todas las solicitudes
      const todasSolicitudes = await permisosService.obtenerTodasSolicitudes();
      console.log(`[useSolicitudesPendientes] Todas las solicitudes para depuración:`, 
        todasSolicitudes.map(s => ({
          id: s.id,
          usuarioSolicitanteId: s.usuarioSolicitanteId,
          estado: s.estado,
          flujoAprobacion: s.flujoAprobacion,
          tipo: s.tipo,
          fechaCreacion: typeof s.fechaCreacion === 'object' && 'toDate' in s.fechaCreacion
            ? s.fechaCreacion.toDate().toISOString()
            : s.fechaCreacion,
          fechaInicio: typeof s.fechaInicio === 'object' && 'toDate' in s.fechaInicio
            ? s.fechaInicio.toDate().toISOString()
            : s.fechaInicio,
          fechaFin: typeof s.fechaFin === 'object' && 'toDate' in s.fechaFin
            ? s.fechaFin.toDate().toISOString()
            : s.fechaFin,
          motivo: s.motivo
        }))
      );

      const solicitudesData = await permisosService.obtenerSolicitudesPendientesAprobacion(userId);
      console.log(`[useSolicitudesPendientes] Solicitudes recuperadas desde Firestore:`, solicitudesData);

      let solicitudesFiltradas = solicitudesData;
      if (searchTerm.trim()) {
        console.log(`[useSolicitudesPendientes] Aplicando filtro de búsqueda con searchTerm: "${searchTerm}"`);
        solicitudesFiltradas = solicitudesData.filter(
          (s) =>
            s.tipo.toLowerCase().includes(searchTerm.toLowerCase()) ||
            s.motivo.toLowerCase().includes(searchTerm.toLowerCase())
        );
        console.log(`[useSolicitudesPendientes] Solicitudes después de filtro por searchTerm:`, solicitudesFiltradas);
      }

      setSolicitudes(solicitudesFiltradas);
      console.log(`[useSolicitudesPendientes] Estado solicitudes actualizado:`, solicitudesFiltradas);
    } catch (err) {
      const errorMessage = 'No se pudieron cargar las solicitudes pendientes';
      console.error(`[useSolicitudesPendientes] Error al cargar solicitudes:`, err);
      setError(errorMessage);
      notification.error({
        message: 'Error al cargar solicitudes',
        description: errorMessage,
      });
    } finally {
      setLoading(false);
      console.log(`[useSolicitudesPendientes] Carga finalizada, loading: ${false}`);
    }
  };

  useEffect(() => {
    console.log(`[useSolicitudesPendientes] Ejecutando useEffect con userId: ${userId}, searchTerm: "${searchTerm}"`);
    loadSolicitudesPendientes();
  }, [searchTerm, userId]);

  return {
    solicitudes,
    loading,
    refresh: loadSolicitudesPendientes,
    error,
  };
};