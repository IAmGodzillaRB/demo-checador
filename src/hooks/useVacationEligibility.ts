import { useMemo, useState } from 'react';
import { VacationUsage } from '../types/Vacaciones';

/**
 * Minimal eligibility hook used by PermissionRequestForm.
 * In absence of backend balance endpoints, provides conservative defaults
 * and a local calcularUso() estimator.
 */
export const useVacationEligibility = () => {
  // In a full impl, these would come from Firestore or a service.
  const [diasDisponibles] = useState<number>(0);
  const [diasVencidos] = useState<number>(0);
  const [diasProximoPeriodo] = useState<number>(0);

  // Max adelanto: limit to available next period days
  const maxAdelantoPosible = useMemo(() => Math.max(0, diasProximoPeriodo), [diasProximoPeriodo]);

  const calcularUso = (diasSolicitados: number): VacationUsage => {
    const usarDisponibles = Math.min(diasSolicitados, Math.max(0, diasDisponibles));
    const restanteTrasDisponibles = Math.max(0, diasSolicitados - usarDisponibles);

    const usarVencidos = Math.min(restanteTrasDisponibles, Math.max(0, diasVencidos));
    const restanteTrasVencidos = Math.max(0, restanteTrasDisponibles - usarVencidos);

    const usarAdelanto = Math.min(restanteTrasVencidos, Math.max(0, maxAdelantoPosible));

    const totalUsados = usarDisponibles + usarVencidos + usarAdelanto;

    return {
      disponiblesUsados: usarDisponibles,
      vencidosUsados: usarVencidos,
      adelantoSolicitado: usarAdelanto,
      totalUsados,
      maximoDisponible: Math.max(0, diasDisponibles),
      maximoConAdelanto: Math.max(0, diasDisponibles + diasVencidos + maxAdelantoPosible),
      puedeSolicitar: totalUsados >= diasSolicitados,
      necesitaVencidos: usarVencidos > 0,
      necesitaAdelanto: usarAdelanto > 0,
      detalleUso: {
        disponibles: usarDisponibles,
        vencidos: usarVencidos,
        adelanto: usarAdelanto,
        proximoPeriodoDisponible: Math.max(0, diasProximoPeriodo - usarAdelanto),
      },
    };
  };

  return {
    diasDisponibles,
    diasVencidos,
    diasProximoPeriodo,
    maxAdelantoPosible,
    calcularUso,
    loading: false,
  };
};
