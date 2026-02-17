// src/hooks/useVacationManagement.ts (ACTUALIZADO)
import { useState, useEffect } from 'react';
import { notification } from 'antd';
import dayjs from 'dayjs';
import { vacationService } from '../services/vacationService';
import { vacationBalanceService } from '../services/vacationBalanceService';
import { VacationBalance, AjusteSaldo } from '../types/Vacaciones';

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
  balanceId?: string; // Nueva referencia al balance usado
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
  // Estados existentes
  vacationRecords: RegistroVacacion[];
  loading: boolean;
  
  // Nuevos estados para balances
  vacationBalances: VacationBalance[];
  balancesLoading: boolean;
  
  // Funciones existentes
  loadVacationRecords: () => Promise<void>;
  addVacationRecord: (record: Omit<RegistroVacacion, 'id' | 'createdAt'>) => Promise<void>;
  updateVacationRecord: (id: string, updates: Partial<RegistroVacacion>) => Promise<void>;
  deleteVacationRecord: (id: string) => Promise<void>;
  
  // Nuevas funciones para balances
  loadVacationBalances: () => Promise<void>;
  createUserBalance: (userId: string, year: number) => Promise<void>;
  ajustarSaldoVacaciones: (balanceId: string, ajuste: AjusteSaldo, currentUserId: string) => Promise<void>;
  procesarVencimientos: () => Promise<void>;
  getUserBalances: (userId: string) => VacationBalance[];
  getUserActiveBalance: (userId: string) => VacationBalance | null;
  
  // Funciones de cálculo actualizadas
  calcularAntiguedad: (fechaIngreso: any) => AntiguedadInfo;
  calcularDiasVacaciones: (fechaIngreso: any) => number;
  calcularVacacionesTomadas: (userId: string) => number;
  calcularFechaVencimientoVacaciones: (fechaIngreso: any) => dayjs.Dayjs;
  getUltimoRegistroVacaciones: (userId: string) => RegistroVacacion | null;
  getUserVacationRecords: (userId: string) => RegistroVacacion[];
  calculateVacationStats: (allUsers: any[]) => VacationStats;
  filterUsers: (users: any[], filter: string) => any[];
  
  // Funciones híbridas (balance + cálculo)
  getDiasDisponiblesActuales: (userId: string) => number;
  getDiasVencidosTotal: (userId: string) => number;
  requiresBalanceCreation: (userId: string) => boolean;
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

  // Crear balance para usuario
  const createUserBalance = async (userId: string, year: number) => {
    try {
      // Esta función debería llamarse cuando se detecte que un usuario necesita balance
      // Se implementaría la lógica de creación automática
      await loadVacationBalances();
    } catch (error) {
      console.error('Error creating user balance:', error);
    }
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
      }
    } catch (error) {
      console.error('Error processing expirations:', error);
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

  // Función híbrida: días disponibles actuales
  const getDiasDisponiblesActuales = (userId: string): number => {
    const activeBalance = getUserActiveBalance(userId);
    if (activeBalance) {
      return Math.max(0, activeBalance.diasDisponibles - activeBalance.diasTomados);
    }
    // Fallback al cálculo tradicional si no hay balance
    return Math.max(0, calcularDiasVacaciones(null) - calcularVacacionesTomadas(userId));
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

  const calcularFechaVencimientoVacaciones = (fechaIngreso: any) => {
    if (!fechaIngreso) return dayjs().add(1, 'year');

    let date: Date;
    if (fechaIngreso instanceof Date) {
      date = fechaIngreso;
    } else if (typeof fechaIngreso === 'object' && 'seconds' in fechaIngreso) {
      date = new Date(fechaIngreso.seconds * 1000);
    } else if (typeof fechaIngreso.toDate === 'function') {
      date = fechaIngreso.toDate();
    } else {
      return dayjs().add(1, 'year');
    }

    const ingreso = dayjs(date);
    const hoy = dayjs();
    const anosCumplidos = hoy.diff(ingreso, 'year');
    const aniversarioActual = ingreso.add(anosCumplidos, 'year');
    return aniversarioActual.add(1, 'year');
  };

  // Resto de funciones existentes...
  const addVacationRecord = async (record: Omit<RegistroVacacion, 'id' | 'createdAt'>) => {
    try {
      await vacationService.addVacationRecord(record);
      notification.success({
        message: 'Vacaciones registradas',
        description: `${record.diasTomados} días de vacaciones registrados correctamente`
      });
      await loadVacationRecords();
      
      // Actualizar balance si existe
      const activeBalance = getUserActiveBalance(record.userId);
      if (activeBalance) {
        const newDiasTomados = calcularVacacionesTomadas(record.userId) + record.diasTomados;
        await vacationBalanceService.updateDiasTomados(activeBalance.id!, newDiasTomados);
        await loadVacationBalances();
      }
    } catch (error) {
      console.error('Error adding vacation record:', error);
      notification.error({
        message: 'Error',
        description: 'No se pudieron registrar las vacaciones'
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
  };
};