// hooks/useHistorialAprobaciones.ts
import { useState, useEffect } from 'react';
import { notification } from 'antd';
import { auth } from '../services/firebaseConfig';
import { PermisosService } from '../services/PermisosService';
import { JerarquiaService } from '../services/JerarquiaService';
import { NotificacionesService } from '../services/NotificacionesService';
import { SolicitudPermiso } from '../types/solicitudPermiso';

interface UseHistorialAprobacionesResult {
  solicitudes: SolicitudPermiso[];
  loading: boolean;
  refresh: () => Promise<void>;
  error: string | null;
}

export const useHistorialAprobaciones = (): UseHistorialAprobacionesResult => {
  const [solicitudes, setSolicitudes] = useState<SolicitudPermiso[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const userId = auth.currentUser?.uid || '';

  const permisosService = new PermisosService(new JerarquiaService(), new NotificacionesService());

  const loadHistorial = async () => {
    if (!userId) {
      const errorMessage = 'No hay usuario autenticado';
      setError(errorMessage);
      notification.error({ message: 'Error', description: errorMessage });
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const todasSolicitudes = await permisosService.obtenerTodasSolicitudes();
      const misAcciones = todasSolicitudes.filter((solicitud) =>
        solicitud.flujoAprobacion.some(
          (paso) =>
            paso.aprobadorId === userId &&
            paso.estado !== 'PENDIENTE' &&
            paso.fechaAccion
        )
      );

      setSolicitudes(misAcciones);
    } catch (err) {
      const errorMessage = 'Error al cargar tu historial de aprobaciones';
      setError(errorMessage);
      notification.error({ message: 'Error', description: errorMessage });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistorial();
  }, [userId]);

  return { solicitudes, loading, refresh: loadHistorial, error };
};