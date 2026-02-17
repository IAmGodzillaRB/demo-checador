// hooks/useSolicitudesPermiso.ts
import { useState, useEffect } from 'react';
import { auth } from '../services/firebaseConfig';
import { PermisosService } from '../services/PermisosService';
import { JerarquiaService } from '../services/JerarquiaService';
import { NotificacionesService } from '../services/NotificacionesService';
import { SolicitudPermiso, TipoPermiso } from '../types/solicitudPermiso';

export interface UseSolicitudesPermisoOptions {
  autoLoad?: boolean;
  userId?: string; // Opcional: para ver solicitudes de otro usuario (admin)
}

export const useSolicitudesPermiso = (options: UseSolicitudesPermisoOptions = {}) => {
  const { autoLoad = true, userId: userIdOverride } = options;
  const [solicitudes, setSolicitudes] = useState<SolicitudPermiso[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const userId = userIdOverride || auth.currentUser?.uid;
  const permisosService = new PermisosService(new JerarquiaService(), new NotificacionesService());

  const cargarSolicitudes = async () => {
    if (!userId) {
      setError(new Error('Usuario no autenticado'));
      return;
    }

    setLoading(true);
    try {
      const data = await permisosService.obtenerSolicitudesPorUsuario(userId);
      setSolicitudes(data);
      setError(null);
    } catch (err) {
      setError(err as Error);
      console.error('Error al cargar solicitudes:', err);
    } finally {
      setLoading(false);
    }
  };

  const crearSolicitud = async (
    tipo: TipoPermiso,
    fechaInicio: Date,
    fechaFin: Date,
    motivo: string,
    documentos?: string[],
    esBorrador: boolean = false
  ): Promise<string | null> => {
    if (!userId) throw new Error('Usuario no autenticado');

    try {
      const id = await permisosService.crearSolicitud(
        userId,
        tipo,
        fechaInicio,
        fechaFin,
        motivo,
        documentos,
        esBorrador
      );
      if (!esBorrador) {
        await cargarSolicitudes(); // Recargar si no es borrador
      }
      return id;
    } catch (err) {
      setError(err as Error);
      throw err;
    }
  };

  const cancelarSolicitud = async (solicitudId: string) => {
    if (!userId) throw new Error('Usuario no autenticado');
    try {
      await permisosService.cancelarSolicitud(solicitudId, userId);
      setSolicitudes((prev) => prev.filter((s) => s.id !== solicitudId));
    } catch (err) {
      setError(err as Error);
      throw err;
    }
  };

  const actualizarSolicitud = async (
    solicitudId: string,
    updates: Partial<Omit<SolicitudPermiso, 'id'>>
  ) => {
    if (!userId) throw new Error('Usuario no autenticado');
    try {
      await permisosService.actualizarSolicitud(solicitudId, userId, updates);
      await cargarSolicitudes();
    } catch (err) {
      setError(err as Error);
      throw err;
    }
  };

  useEffect(() => {
    if (autoLoad) {
      cargarSolicitudes();
    }
  }, [autoLoad, userId]);

  return {
    solicitudes,
    loading,
    error,
    cargarSolicitudes,
    crearSolicitud,
    cancelarSolicitud,
    actualizarSolicitud,
  };
};