// hooks/useVacationEligibility.ts
import { useState, useEffect } from 'react';
import { auth } from '../services/firebaseConfig';
import { useVacationManagement } from './useVacationManagement';
import { useUsersManagement } from './useUsers';
import { VacationUsage } from '../types/Vacaciones';

export const useVacationEligibility = () => {
  const [loading, setLoading] = useState(true);
  const [diasDisponibles, setDiasDisponibles] = useState(0);
  const [diasVencidos, setDiasVencidos] = useState(0);
  const [diasProximoPeriodo, setDiasProximoPeriodo] = useState(0);
  const [maxAdelantoPosible, setMaxAdelantoPosible] = useState(0);

  const { 
    calcularDiasVacaciones, 
    calcularVacacionesTomadas, 
    getDiasVencidos,
    calcularAntiguedad 
  } = useVacationManagement();
  
  const { getUserById } = useUsersManagement();

  useEffect(() => {
    const loadVacationData = async () => {
      const userId = auth.currentUser?.uid;
      if (!userId) {
        setLoading(false);
        return;
      }

      try {
        const user = await getUserById(userId);
        if (!user?.fechaIngreso) {
          setLoading(false);
          return;
        }

        // Calcular días del período actual
        const corresponden = calcularDiasVacaciones(user.fechaIngreso);
        const tomadas = calcularVacacionesTomadas(userId);
        const disponibles = Math.max(0, corresponden - tomadas);
        
        // Calcular días vencidos
        const vencidos = getDiasVencidos(user.fechaIngreso, userId);
        
        // Calcular días del próximo período (basado en la antigüedad que tendrá)
        const { años } = calcularAntiguedad(user.fechaIngreso);
        const proximoPeriodo = calcularDiasPorAntiguedad(años + 1);
        
        // Máximo adelanto permitido (ej: 50% del próximo período, máximo 15 días)
        const maxAdelanto = Math.min(15, Math.floor(proximoPeriodo * 0.5));

        setDiasDisponibles(disponibles);
        setDiasVencidos(vencidos);
        setDiasProximoPeriodo(proximoPeriodo);
        setMaxAdelantoPosible(maxAdelanto);
      } catch (error) {
        console.error('Error loading vacation data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadVacationData();
  }, []);

  // Función auxiliar para calcular días por antigüedad
  const calcularDiasPorAntiguedad = (años: number): number => {
    if (años < 1) return 0;
    if (años === 1) return 12;
    if (años === 2) return 14;
    if (años === 3) return 16;
    if (años === 4) return 18;
    if (años >= 5 && años <= 9) return 20;
    if (años >= 10 && años <= 14) return 22;
    if (años >= 15 && años <= 19) return 24;
    if (años >= 20 && años <= 24) return 26;
    if (años >= 25 && años <= 29) return 28;
    return 28 + Math.floor((años - 25) / 5) * 2;
  };

  const calcularUso = (diasSolicitados: number): VacationUsage => {
    // 1. Usar primero días disponibles del período actual
    const disponiblesUsados = Math.min(diasSolicitados, diasDisponibles);
    let restantes = diasSolicitados - disponiblesUsados;
    
    // 2. Usar días vencidos si es necesario
    const vencidosUsados = Math.min(restantes, diasVencidos);
    restantes = restantes - vencidosUsados;
    
    // 3. Solicitar adelanto si aún faltan días
    const adelantoSolicitado = Math.min(restantes, maxAdelantoPosible);
    const faltantes = restantes - adelantoSolicitado;

    const maximoDisponible = diasDisponibles + diasVencidos;
    const maximoConAdelanto = maximoDisponible + maxAdelantoPosible;
    
    return {
      disponiblesUsados,
      vencidosUsados,
      adelantoSolicitado,
      totalUsados: diasSolicitados,
      maximoDisponible,
      maximoConAdelanto,
      puedeSolicitar: faltantes === 0, // Solo puede solicitar si no faltan días
      necesitaVencidos: vencidosUsados > 0,
      necesitaAdelanto: adelantoSolicitado > 0,
      detalleUso: {
        disponibles: disponiblesUsados,
        vencidos: vencidosUsados,
        adelanto: adelantoSolicitado,
        proximoPeriodoDisponible: diasProximoPeriodo - adelantoSolicitado
      }
    };
  };

  return {
    loading,
    diasDisponibles,
    diasVencidos,
    diasProximoPeriodo,
    maxAdelantoPosible,
    calcularUso
  };
};