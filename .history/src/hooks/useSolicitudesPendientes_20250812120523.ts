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
    if (!userId) {
      setError('No hay usuario autenticado');
      notification.error({
        message: 'Error',
        description: 'No hay usuario autenticado',
      });
      return;
    }

    try {
      setLoading(true);
      setError(null);
      let solicitudesData = await permisosService.obtenerSolicitudesPendientesAprobacion(userId);

      // Filtrar por búsqueda
      if (searchTerm.trim()) {
        solicitudesData = solicitudesData.filter(
          (s) =>
            s.tipo.toLowerCase().includes(searchTerm.toLowerCase()) ||
            s.motivo.toLowerCase().includes(searchTerm.toLowerCase())
        );
      }

      setSolicitudes(solicitudesData);
    } catch (err) {
      const errorMessage = 'No se pudieron cargar las solicitudes pendientes';
      setError(errorMessage);
      notification.error({
        message: 'Error al cargar solicitudes',
        description: errorMessage,
      });
      console.error('Error al cargar solicitudes pendientes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSolicitudesPendientes();
  }, [searchTerm, userId]);

  return {
    solicitudes,
    loading,
    refresh: loadSolicitudesPendientes,
    error,
  };
};