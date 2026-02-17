import { useEffect } from 'react';
import { SolicitudVacacionesPermisosService } from './services/SolicitudVacacionesPermisosService';

const BackfillPeriodoVacacionalOnce = () => {
  useEffect(() => {
    const run = async () => {
      try {
        const service = SolicitudVacacionesPermisosService.getInstance();
        await service.backfillPeriodoVacacionalLabel();
        console.log('✅ Backfill de periodoVacacionalLabel completado');
      } catch (e) {
        console.error('❌ Error en backfillPeriodoVacacionalLabel', e);
      }
    };

    run();
  }, []);

  return null;
};

export default BackfillPeriodoVacacionalOnce;
