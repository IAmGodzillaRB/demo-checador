import { useEffect, useState } from 'react';
import { vacationService } from '../services/vacationService';

export const useAniversarios = () => {
  const [loading, setLoading] = useState(false);
  const [ultimaVerificacion, setUltimaVerificacion] = useState<Date | null>(null);

  /**
   * Verifica aniversarios de todos los usuarios
   */
  const verificarAniversarios = async () => {
    try {
      setLoading(true);
      // No existe una API para todos los usuarios actualmente.
      // Dejamos un placeholder que simplemente marca la verificación realizada.
      setUltimaVerificacion(new Date());
      // Para compatibilidad con componentes que esperan detalles, devolvemos campos por defecto
      return {
        ok: true,
        totalActualizados: 0,
        usuariosActualizados: [] as string[],
      } as const;
    } catch (error) {
      console.error('Error al verificar aniversarios:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Verifica aniversario de un usuario específico
   */
  const verificarAniversarioUsuario = async (userId: string) => {
    try {
      setLoading(true);
      // Usamos la API disponible para recalcular datos de vacaciones
      const datos = await vacationService.getConfiguracionVacaciones(userId);
      if (datos?.fechaIngreso) {
        await vacationService.calcularYActualizarDatosVacaciones(userId, datos.fechaIngreso);
      }
      setUltimaVerificacion(new Date());
      return { ok: true } as const;
    } catch (error) {
      console.error('Error al verificar aniversario del usuario:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Verifica aniversarios automáticamente al cargar el hook
   */
  useEffect(() => {
    // Verificar aniversarios al cargar (solo una vez por sesión)
    const verificarAlCargar = async () => {
      try {
        await verificarAniversarios();
      } catch (error) {
        console.error('Error en verificación automática de aniversarios:', error);
      }
    };

    verificarAlCargar();
  }, []);

  return {
    loading,
    ultimaVerificacion,
    verificarAniversarios,
    verificarAniversarioUsuario
  };
};

