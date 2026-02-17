// src/hooks/useVacationManagement.ts (MODIFICADO - con creación de balances)
import { useState, useEffect } from 'react';
import { notification } from 'antd';
import dayjs from 'dayjs';
import { vacationService } from '../services/vacationService';
import { vacationBalanceService } from '../services/vacationBalanceService';
import { VacationBalance, AjusteSaldo } from '../types/Vacaciones';
import { Timestamp } from 'firebase/firestore';
import { ensureDate } from '../utils/dateUtils';

export interface RegistroVacacion {
  id?: string;
  userId: string;
  fechaInicio: Date;
  fechaFin: Date;
  diasTomados: number;
  tipo: 'vacaciones';
  observaciones?: string;
  createdAt: Date;
  status: 'aprobado' | 'pendiente' | 'rechazado';
  aprobadoPor?: string;
  balanceId?: string;
}

export interface VacationStats {
  totalVacacionesDisponibles: number;
  totalVacacionesTomadas: number;
  vacacionesPendientes: number;
  empleadosConVacacionesVenciendo: number;
  totalVacacionesVencidas: number;
}

export interface AntiguedadInfo {
  años: number;
  meses: number;
  dias: number;
}

export interface UseVacationManagementReturn {
  vacationRecords: RegistroVacacion[];
  loading: boolean;
  vacationBalances: VacationBalance[];
  balancesLoading: boolean;

  // Funciones existentes
  loadVacationRecords: () => Promise<void>;
  addVacationRecord: (record: Omit<RegistroVacacion, 'id' | 'createdAt'>) => Promise<void>;
  updateVacationRecord: (id: string, updates: Partial<RegistroVacacion>) => Promise<void>;
  deleteVacationRecord: (id: string) => Promise<void>;

  // Funciones de balances mejoradas
  loadVacationBalances: () => Promise<void>;
  createUserBalance: (balanceData: Omit<VacationBalance, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  ajustarSaldoVacaciones: (balanceId: string, ajuste: AjusteSaldo, currentUserId: string) => Promise<void>;
  procesarVencimientos: () => Promise<void>;
  getUserBalances: (userId: string) => VacationBalance[];
  getUserActiveBalance: (userId: string) => VacationBalance | null;

  // Funciones de cálculo
  calcularAntiguedad: (fechaIngreso: any) => AntiguedadInfo;
  calcularDiasVacaciones: (fechaIngreso: any) => number;
  calcularVacacionesTomadas: (userId: string) => number;
  calcularFechaVencimientoVacaciones: (fechaIngreso: any) => dayjs.Dayjs;
  getUltimoRegistroVacaciones: (userId: string) => RegistroVacacion | null;
  getUserVacationRecords: (userId: string) => RegistroVacacion[];
  calculateVacationStats: (allUsers: any[]) => VacationStats;
  filterUsers: (users: any[], filter: string) => any[];

  // Funciones híbridas mejoradas
  getDiasDisponiblesActuales: (userId: string) => number;
  getDiasVencidosTotal: (userId: string) => number;
  requiresBalanceCreation: (userId: string) => boolean;

  // Nuevas funciones de validación
  validateBalanceCreation: (userId: string) => { canCreate: boolean; reasons: string[] };
  canTakeVacation: (userId: string, diasSolicitados: number) => { canTake: boolean; reasons: string[] };
}

export const useVacationManagement = (): UseVacationManagementReturn => {
  const [vacationRecords, setVacationRecords] = useState<RegistroVacacion[]>([]);
  const [vacationBalances, setVacationBalances] = useState<VacationBalance[]>([]);
  const [loading, setLoading] = useState(false);
  const [balancesLoading, setBalancesLoading] = useState(false);

  // Cargar registros de vacaciones
  const loadVacationRecords = async () => {
    setLoading(true);
    try {
      const records = await vacationService.getVacationRecords();
      setVacationRecords(records);
    } catch (error) {
      console.error('Error loading vacation records:', error);
      notification.error({
        message: 'Error',
        description: 'No se pudieron cargar los registros de vacaciones'
      });
    } finally {
      setLoading(false);
    }
  };

  // Cargar balances de vacaciones
  const loadVacationBalances = async () => {
    setBalancesLoading(true);
    try {
      const balances = await vacationBalanceService.getAllBalances();
      setVacationBalances(balances);
    } catch (error) {
      console.error('Error loading vacation balances:', error);
      notification.error({
        message: 'Error',
        description: 'No se pudieron cargar los saldos de vacaciones'
      });
    } finally {
      setBalancesLoading(false);
    }
  };

  // MEJORADO: Crear balance para usuario con datos completos
  const createUserBalance = async (balanceData: Omit<VacationBalance, 'id' | 'createdAt' | 'updatedAt'>) => {
    try {
      // Validar antes de crear
      const validation = validateBalanceCreation(balanceData.userId);
      if (!validation.canCreate) {
        throw new Error(validation.reasons.join(', '));
      }

      // Crear el balance
      await vacationBalanceService.createBalance({
        ...balanceData,
        diasTomados: 0, // Siempre inicia en 0
        diasVencidos: 0, // Siempre inicia en 0
        createdAt: new Date(),
        updatedAt: new Date()
      });

      notification.success({
        message: 'Balance creado',
        description: `Balance de ${balanceData.diasCorresponden} días creado correctamente`
      });

      // Recargar balances
      await loadVacationBalances();
    } catch (error) {
      console.error('Error creating balance:', error);
      notification.error({
        message: 'Error',
        description: error instanceof Error ? error.message : 'No se pudo crear el balance'
      });
      throw error;
    }
  };

  // MEJORADO: Validar creación de balance
  const validateBalanceCreation = (userId: string): { canCreate: boolean; reasons: string[] } => {
    const reasons: string[] = [];

    // Verificar si ya tiene balance activo
    const activeBalance = getUserActiveBalance(userId);
    if (activeBalance) {
      reasons.push('El usuario ya tiene un balance activo');
    }

    // Verificar si hay balances pendientes de procesar
    const userBalances = getUserBalances(userId);
    const hasUnprocessedBalances = userBalances.some(b =>
      b.status === 'activo' &&
      dayjs().isAfter(dayjs(b.fechaVencimiento)) &&
      b.diasDisponibles > 0
    );

    if (hasUnprocessedBalances) {
      reasons.push('Hay balances vencidos sin procesar');
    }

    return {
      canCreate: reasons.length === 0,
      reasons
    };
  };

  // NUEVA: Validar si puede tomar vacaciones
  const canTakeVacation = (userId: string, diasSolicitados: number): { canTake: boolean; reasons: string[] } => {
    const reasons: string[] = [];

    if (diasSolicitados <= 0) {
      reasons.push('Los días solicitados deben ser mayor a 0');
    }

    const disponibles = getDiasDisponiblesActuales(userId);
    if (diasSolicitados > disponibles) {
      reasons.push(`Solo tienes ${disponibles} días disponibles`);
    }

    const activeBalance = getUserActiveBalance(userId);
    if (!activeBalance) {
      reasons.push('No tienes un balance de vacaciones activo');
    }

    return {
      canTake: reasons.length === 0,
      reasons
    };
  };

  // Ajustar saldo de vacaciones
  const ajustarSaldoVacaciones = async (
    balanceId: string,
    ajuste: AjusteSaldo,
    currentUserId: string
  ) => {
    try {
      const balance = vacationBalances.find(b => b.id === balanceId);
      if (!balance) throw new Error('Balance no encontrado');

      await vacationBalanceService.ajustarSaldo(
        balanceId,
        ajuste,
        currentUserId,
        balance.diasCorresponden
      );

      notification.success({
        message: 'Saldo ajustado',
        description: `Saldo actualizado a ${ajuste.nuevoSaldo} días`
      });

      await loadVacationBalances();
    } catch (error) {
      console.error('Error adjusting balance:', error);
      notification.error({
        message: 'Error',
        description: 'No se pudo ajustar el saldo de vacaciones'
      });
      throw error;
    }
  };

  // Procesar vencimientos automáticos
  const procesarVencimientos = async () => {
    try {
      const vencidos = await vacationBalanceService.getBalancesVencenHoy();

      for (const balance of vencidos) {
        if (balance.diasDisponibles > 0) {
          await vacationBalanceService.marcarComoVencido(
            balance.id!,
            balance.diasDisponibles
          );
        }
      }

      if (vencidos.length > 0) {
        notification.warning({
          message: 'Vacaciones vencidas',
          description: `Se procesaron ${vencidos.length} saldos vencidos`
        });
        await loadVacationBalances();
      } else {
        notification.info({
          message: 'Proceso completado',
          description: 'No hay saldos para procesar'
        });
      }
    } catch (error) {
      console.error('Error processing expirations:', error);
      notification.error({
        message: 'Error',
        description: 'Error al procesar vencimientos'
      });
    }
  };

  // Obtener balances de usuario
  const getUserBalances = (userId: string): VacationBalance[] => {
    return vacationBalances.filter(b => b.userId === userId);
  };

  // Obtener balance activo de usuario
  const getUserActiveBalance = (userId: string): VacationBalance | null => {
    return vacationBalances.find(b => b.userId === userId && b.status === 'activo') || null;
  };

  // CORREGIDO: Función híbrida para días disponibles actuales
  const getDiasDisponiblesActuales = (userId: string): number => {
    const activeBalance = getUserActiveBalance(userId);
    if (activeBalance) {
      // diasDisponibles ya considera ajustes manuales
      // diasTomados se actualiza con cada registro de vacación
      // Por tanto, los días realmente disponibles son:
      return Math.max(0, activeBalance.diasDisponibles - activeBalance.diasTomados);
    }

    // Fallback al cálculo tradicional si no hay balance
    const diasCalculados = calcularDiasVacaciones(null);
    const diasTomados = calcularVacacionesTomadas(userId);
    return Math.max(0, diasCalculados - diasTomados);
  };

  // Función híbrida: total de días vencidos
  const getDiasVencidosTotal = (userId: string): number => {
    return getUserBalances(userId)
      .filter(b => b.status === 'vencido')
      .reduce((total, balance) => total + balance.diasVencidos, 0);
  };

  // Verificar si usuario requiere creación de balance
  const requiresBalanceCreation = (userId: string): boolean => {
    return !getUserActiveBalance(userId);
  };

  // Funciones de cálculo existentes (mantener para compatibilidad)
  const calcularAntiguedad = (fechaIngreso: any): AntiguedadInfo => {
    if (!fechaIngreso) return { años: 0, meses: 0, dias: 0 };

    let fecha: dayjs.Dayjs;

    if (typeof fechaIngreso === 'object' && 'seconds' in fechaIngreso) {
      fecha = dayjs(fechaIngreso.seconds * 1000);
    } else if (typeof fechaIngreso.toDate === 'function') {
      fecha = dayjs(fechaIngreso.toDate());
    } else if (typeof fechaIngreso === 'string') {
      fecha = dayjs(fechaIngreso);
    } else if (fechaIngreso instanceof Date) {
      fecha = dayjs(fechaIngreso);
    } else {
      return { años: 0, meses: 0, dias: 0 };
    }

    const hoy = dayjs();
    if (!fecha.isValid() || fecha.isAfter(hoy)) return { años: 0, meses: 0, dias: 0 };

    const años = hoy.diff(fecha, 'year');
    const mesInicial = fecha.add(años, 'year');
    const meses = hoy.diff(mesInicial, 'month');
    const diaInicial = mesInicial.add(meses, 'month');
    const dias = hoy.diff(diaInicial, 'day');

    return { años, meses, dias };
  };

  const calcularDiasVacaciones = (fechaIngreso: any): number => {
    const { años } = calcularAntiguedad(fechaIngreso);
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

  const calcularVacacionesTomadas = (userId: string): number => {
    const currentYear = dayjs().year();
    return vacationRecords
      .filter(record =>
        record.userId === userId &&
        dayjs(record.fechaInicio).year() === currentYear &&
        record.status === 'aprobado'
      )
      .reduce((sum, r) => sum + r.diasTomados, 0);
  };

  // src/hooks/useVacationManagement.ts

  const calcularFechaVencimientoVacaciones = (fechaIngreso: Date | Timestamp | undefined): dayjs.Dayjs => {
    if (!fechaIngreso) return dayjs().add(1, 'year');

    const fechaIngresoValida = ensureDate(fechaIngreso); // o convertToDate(fechaIngreso) ?? new Date();
    const ingreso = dayjs(fechaIngresoValida);
    const hoy = dayjs();

    // Años cumplidos (antigüedad completa)
    const añosCompletos = hoy.diff(ingreso, 'year');

    // La fecha en que adquirió los días de este año: ingreso + añosCompletos
    const fechaAdquisicion = ingreso.add(añosCompletos, 'year');

    // Las vacaciones vencen 1 año después de ser adquiridas
    return fechaAdquisicion.add(1, 'year'); // ← Esto es: 23/08/2026 si ingresó 23/08/2024 y ya cumplió 1 año
  };

  // MEJORADO: Agregar registro con validaciones
  const addVacationRecord = async (record: Omit<RegistroVacacion, 'id' | 'createdAt'>) => {
    try {
      // Validar antes de agregar
      const validation = canTakeVacation(record.userId, record.diasTomados);
      if (!validation.canTake) {
        throw new Error(validation.reasons.join(', '));
      }

      await vacationService.addVacationRecord(record);
      notification.success({
        message: 'Vacaciones registradas',
        description: `${record.diasTomados} días de vacaciones registrados correctamente`
      });

      await loadVacationRecords();

      // Actualizar balance si existe
      const activeBalance = getUserActiveBalance(record.userId);
      if (activeBalance) {
        const newDiasTomados = activeBalance.diasTomados + record.diasTomados;
        await vacationBalanceService.updateDiasTomados(activeBalance.id!, newDiasTomados);
        await loadVacationBalances();
      }
    } catch (error) {
      console.error('Error adding vacation record:', error);
      notification.error({
        message: 'Error',
        description: error instanceof Error ? error.message : 'No se pudieron registrar las vacaciones'
      });
      throw error;
    }
  };

  const updateVacationRecord = async (id: string, updates: Partial<RegistroVacacion>) => {
    try {
      await vacationService.updateVacationRecord(id, updates);
      notification.success({
        message: 'Registro actualizado',
        description: 'El registro de vacaciones ha sido actualizado'
      });
      await loadVacationRecords();
      await loadVacationBalances(); // Refrescar balances también
    } catch (error) {
      console.error('Error updating vacation record:', error);
      notification.error({
        message: 'Error',
        description: 'No se pudo actualizar el registro'
      });
      throw error;
    }
  };

  const deleteVacationRecord = async (id: string) => {
    try {
      await vacationService.deleteVacationRecord(id);
      notification.success({
        message: 'Registro eliminado',
        description: 'El registro de vacaciones ha sido eliminado'
      });
      await loadVacationRecords();
      await loadVacationBalances(); // Refrescar balances también
    } catch (error) {
      console.error('Error deleting vacation record:', error);
      notification.error({
        message: 'Error',
        description: 'No se pudo eliminar el registro'
      });
      throw error;
    }
  };

  const getUltimoRegistroVacaciones = (userId: string) => {
    const userRecords = vacationRecords
      .filter(r => r.userId === userId && r.status === 'aprobado')
      .sort((a, b) => dayjs(b.fechaFin).unix() - dayjs(a.fechaFin).unix());
    return userRecords[0] || null;
  };

  const getUserVacationRecords = (userId: string) => {
    return vacationRecords.filter(r => r.userId === userId);
  };

  const calculateVacationStats = (allUsers: any[]): VacationStats => {
    let totalDisponibles = 0;
    let totalTomadas = 0;
    let pendientes = 0;
    let venciendo = 0;
    let totalVencidas = 0;

    allUsers.forEach(user => {
      const diasDisponibles = getDiasDisponiblesActuales(user.id);
      totalDisponibles += diasDisponibles;
      totalTomadas += calcularVacacionesTomadas(user.id);
      totalVencidas += getDiasVencidosTotal(user.id);

      if (diasDisponibles > 0) {
        pendientes++;
        const fechaVencimiento = calcularFechaVencimientoVacaciones(user.fechaIngreso);
        if (fechaVencimiento.diff(dayjs(), 'days') <= 30) {
          venciendo++;
        }
      }
    });

    return {
      totalVacacionesDisponibles: totalDisponibles,
      totalVacacionesTomadas: totalTomadas,
      vacacionesPendientes: pendientes,
      empleadosConVacacionesVenciendo: venciendo,
      totalVacacionesVencidas: totalVencidas
    };
  };

  const filterUsers = (users: any[], filter: string) => {
    switch (filter) {
      case 'vencen_pronto':
        return users.filter(user => {
          const disponibles = getDiasDisponiblesActuales(user.id);
          const fechaVencimiento = calcularFechaVencimientoVacaciones(user.fechaIngreso);
          return disponibles > 0 && fechaVencimiento.diff(dayjs(), 'days') <= 30;
        });
      case 'disponibles':
        return users.filter(user => getDiasDisponiblesActuales(user.id) > 0);
      case 'sin_tomar':
        return users.filter(user => calcularVacacionesTomadas(user.id) === 0);
      default:
        return users;
    }
  };

  useEffect(() => {
    loadVacationRecords();
    loadVacationBalances();
  }, []);

  return {
    // Estados
    vacationRecords,
    vacationBalances,
    loading,
    balancesLoading,

    // Funciones de carga
    loadVacationRecords,
    loadVacationBalances,

    // Funciones de registros
    addVacationRecord,
    updateVacationRecord,
    deleteVacationRecord,

    // Funciones de balances
    createUserBalance,
    ajustarSaldoVacaciones,
    procesarVencimientos,
    getUserBalances,
    getUserActiveBalance,

    // Funciones de cálculo
    calcularAntiguedad,
    calcularDiasVacaciones,
    calcularVacacionesTomadas,
    calcularFechaVencimientoVacaciones,
    getUltimoRegistroVacaciones,
    getUserVacationRecords,
    calculateVacationStats,
    filterUsers,

    // Funciones híbridas
    getDiasDisponiblesActuales,
    getDiasVencidosTotal,
    requiresBalanceCreation,

    // Nuevas funciones de validación
    validateBalanceCreation,
    canTakeVacation,
  };
};