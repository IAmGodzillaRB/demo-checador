// src/hooks/useVacationEligibility.ts
import { useState, useEffect } from 'react';
import { useVacationManagement } from './useVacationManagement';
import { useUsersManagement } from './useUsers';
import { auth } from '../services/firebaseConfig';

export interface VacationUsage {
  disponiblesUsados: number;
  vencidosUsados: number;
  totalUsados: number;
  maximoDisponible: number;
  puedeSolicitar: boolean;
  necesitaVencidos: boolean;
}

export interface VacationEligibility {
  diasCorresponden: number;
  diasTomados: number;
  diasDisponibles: number;
  diasVencidos: number;
  calcularUso: (diasSolicitados: number) => VacationUsage;
  loading: boolean;
}

export const useVacationEligibility = (): VacationEligibility => {
  const { calcularDiasVacaciones, calcularVacacionesTomadas, getDiasVencidos } = useVacationManagement();
  const { allUsers } = useUsersManagement();

  const [eligibility, setEligibility] = useState<VacationEligibility>({
    diasCorresponden: 0,
    diasTomados: 0,
    diasDisponibles: 0,
    diasVencidos: 0,
    calcularUso: () => ({
      disponiblesUsados: 0,
      vencidosUsados: 0,
      totalUsados: 0,
      maximoDisponible: 0,
      puedeSolicitar: false,
      necesitaVencidos: false,
    }),
    loading: true,
  });

  useEffect(() => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;

    const user = allUsers.find(u => u.id === userId);
    if (!user || !user.fechaIngreso) return;

    try {
      const diasCorresponden = calcularDiasVacaciones(user.fechaIngreso);
      const diasTomados = calcularVacacionesTomadas(userId);
      const diasDisponibles = diasCorresponden - diasTomados;
      const diasVencidos = getDiasVencidos(user.fechaIngreso, userId);

      const calcularUso = (diasSolicitados: number): VacationUsage => {
        if (diasSolicitados <= 0) {
          return {
            disponiblesUsados: 0,
            vencidosUsados: 0,
            totalUsados: 0,
            maximoDisponible: diasDisponibles + diasVencidos,
            puedeSolicitar: false,
            necesitaVencidos: false,
          };
        }

        const disponiblesUsados = Math.min(diasSolicitados, diasDisponibles);
        const faltantes = diasSolicitados - disponiblesUsados;
        const vencidosUsados = Math.min(faltantes, diasVencidos);
        const totalUsados = disponiblesUsados + vencidosUsados;

        const puedeSolicitar = totalUsados === diasSolicitados;
        const necesitaVencidos = faltantes > 0 && vencidosUsados > 0;

        return {
          disponiblesUsados,
          vencidosUsados,
          totalUsados,
          maximoDisponible: diasDisponibles + diasVencidos,
          puedeSolicitar,
          necesitaVencidos,
        };
      };

      setEligibility({
        diasCorresponden,
        diasTomados,
        diasDisponibles,
        diasVencidos,
        calcularUso,
        loading: false,
      });
    } catch (error) {
      console.error('Error calculating eligibility:', error);
      setEligibility(prev => ({ ...prev, loading: false }));
    }
  }, [
    allUsers,
    calcularDiasVacaciones,
    calcularVacacionesTomadas,
    getDiasVencidos,
  ]);

  return eligibility;
};