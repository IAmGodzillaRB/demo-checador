// src/services/vacationBalanceService.ts (MEJORADO - con validaciones y transacciones)
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  Timestamp,
  runTransaction,
  writeBatch
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import { VacationBalance, AjusteSaldo } from '../types/Vacaciones';
import dayjs from 'dayjs';

export class VacationBalanceService {
  private collectionName = 'vacation_balances';

  // Convertir Firestore doc a VacationBalance
  private docToVacationBalance(doc: any): VacationBalance {
    const data = doc.data();
    return {
      id: doc.id,
      userId: data.userId,
      year: data.year,
      fechaInicioPeriodo: data.fechaInicioPeriodo instanceof Timestamp 
        ? data.fechaInicioPeriodo.toDate() 
        : data.fechaInicioPeriodo,
      fechaFinPeriodo: data.fechaFinPeriodo instanceof Timestamp 
        ? data.fechaFinPeriodo.toDate() 
        : data.fechaFinPeriodo,
      fechaVencimiento: data.fechaVencimiento instanceof Timestamp 
        ? data.fechaVencimiento.toDate() 
        : data.fechaVencimiento,
      diasCorresponden: data.diasCorresponden,
      diasDisponibles: data.diasDisponibles,
      diasTomados: data.diasTomados,
      diasVencidos: data.diasVencidos,
      ajusteManual: data.ajusteManual,
      motivoAjuste: data.motivoAjuste,
      fechaAjuste: data.fechaAjuste instanceof Timestamp 
        ? data.fechaAjuste.toDate() 
        : data.fechaAjuste,
      adjustedBy: data.adjustedBy,
      status: data.status,
      createdAt: data.createdAt instanceof Timestamp 
        ? data.createdAt.toDate() 
        : data.createdAt,
      updatedAt: data.updatedAt instanceof Timestamp 
        ? data.updatedAt.toDate() 
        : data.updatedAt,
    };
  }

  // Validar datos de balance antes de crear/actualizar
  private validateBalanceData(balance: Partial<VacationBalance>): string[] {
    const errors: string[] = [];

    if (balance.diasCorresponden !== undefined && (balance.diasCorresponden < 0 || balance.diasCorresponden > 50)) {
      errors.push('Los días que corresponden deben estar entre 0 y 50');
    }

    if (balance.diasDisponibles !== undefined && balance.diasDisponibles < 0) {
      errors.push('Los días disponibles no pueden ser negativos');
    }

    if (balance.diasTomados !== undefined && balance.diasTomados < 0) {
      errors.push('Los días tomados no pueden ser negativos');
    }

    if (balance.fechaInicioPeriodo && balance.fechaFinPeriodo && 
        dayjs(balance.fechaFinPeriodo).isBefore(dayjs(balance.fechaInicioPeriodo))) {
      errors.push('La fecha fin del período debe ser posterior a la fecha inicio');
    }

    if (balance.fechaVencimiento && balance.fechaFinPeriodo && 
        dayjs(balance.fechaVencimiento).isBefore(dayjs(balance.fechaFinPeriodo))) {
      errors.push('La fecha de vencimiento debe ser posterior al fin del período');
    }

    return errors;
  }

  // Obtener todos los balances
  async getAllBalances(): Promise<VacationBalance[]> {
    try {
      const balancesRef = collection(db, this.collectionName);
      const querySnapshot = await getDocs(query(balancesRef, orderBy('year', 'desc')));
      return querySnapshot.docs.map(doc => this.docToVacationBalance(doc));
    } catch (error) {
      console.error('Error fetching all balances:', error);
      throw new Error('No se pudieron cargar los balances de vacaciones');
    }
  }

  // Obtener balances de un usuario
  async getUserBalances(userId: string): Promise<VacationBalance[]> {
    try {
      const balancesRef = collection(db, this.collectionName);
      const q = query(
        balancesRef,
        where('userId', '==', userId),
        orderBy('year', 'desc')
      );
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => this.docToVacationBalance(doc));
    } catch (error) {
      console.error('Error fetching user balances:', error);
      throw new Error('No se pudieron cargar los balances del usuario');
    }
  }

  // Obtener balance activo de un usuario
  async getUserActiveBalance(userId: string): Promise<VacationBalance | null> {
    try {
      const balancesRef = collection(db, this.collectionName);
      const q = query(
        balancesRef,
        where('userId', '==', userId),
        where('status', '==', 'activo')
      );
      const querySnapshot = await getDocs(q);
      
      if (querySnapshot.empty) return null;
      return this.docToVacationBalance(querySnapshot.docs[0]);
    } catch (error) {
      console.error('Error fetching active balance:', error);
      throw new Error('No se pudo cargar el balance activo');
    }
  }

  // MEJORADO: Crear nuevo balance con validaciones
  async createBalance(balance: Omit<VacationBalance, 'id'>): Promise<string> {
    try {
      // Validar datos
      const validationErrors = this.validateBalanceData(balance);
      if (validationErrors.length > 0) {
        throw new Error(validationErrors.join(', '));
      }

      // Verificar que no exista balance activo para el usuario
      const existingActive = await this.getUserActiveBalance(balance.userId);
      if (existingActive) {
        throw new Error('El usuario ya tiene un balance activo');
      }

      const balancesRef = collection(db, this.collectionName);
      const docRef = await addDoc(balancesRef, {
        ...balance,
        createdAt: new Date(),
        updatedAt: new Date()
      });
      
      return docRef.id;
    } catch (error) {
      console.error('Error creating balance:', error);
      throw error instanceof Error ? error : new Error('No se pudo crear el balance');
    }
  }

  // MEJORADO: Actualizar balance con validaciones
  async updateBalance(id: string, updates: Partial<VacationBalance>): Promise<void> {
    try {
      // Validar actualizaciones
      const validationErrors = this.validateBalanceData(updates);
      if (validationErrors.length > 0) {
        throw new Error(validationErrors.join(', '));
      }

      const balanceRef = doc(db, this.collectionName, id);
      
      // Verificar que el balance existe
      const balanceDoc = await getDoc(balanceRef);
      if (!balanceDoc.exists()) {
        throw new Error('El balance no existe');
      }

      await updateDoc(balanceRef, {
        ...updates,
        updatedAt: new Date()
      });
    } catch (error) {
      console.error('Error updating balance:', error);
      throw error instanceof Error ? error : new Error('No se pudo actualizar el balance');
    }
  }

  // MEJORADO: Ajustar saldo manualmente con transacción
  async ajustarSaldo(
    balanceId: string, 
    ajuste: AjusteSaldo,
    currentUserId: string,
    diasCorresponden: number
  ): Promise<void> {
    try {
      // Validar ajuste
      if (ajuste.nuevoSaldo < 0) {
        throw new Error('El nuevo saldo no puede ser negativo');
      }

      if (!ajuste.motivo || ajuste.motivo.trim().length < 10) {
        throw new Error('El motivo del ajuste debe tener al menos 10 caracteres');
      }

      await runTransaction(db, async (transaction) => {
        const balanceRef = doc(db, this.collectionName, balanceId);
        const balanceDoc = await transaction.get(balanceRef);
        
        if (!balanceDoc.exists()) {
          throw new Error('Balance no encontrado');
        }

        const balanceData = balanceDoc.data();
        if (balanceData.status === 'vencido') {
          throw new Error('No se pueden ajustar balances vencidos');
        }

        const ajusteManual = ajuste.nuevoSaldo - diasCorresponden;
        
        transaction.update(balanceRef, {
          diasDisponibles: ajuste.nuevoSaldo,
          ajusteManual,
          motivoAjuste: ajuste.motivo,
          fechaAjuste: new Date(),
          adjustedBy: currentUserId,
          updatedAt: new Date()
        });
      });
    } catch (error) {
      console.error('Error adjusting balance:', error);
      throw error instanceof Error ? error : new Error('No se pudo ajustar el saldo');
    }
  }

  // MEJORADO: Actualizar días tomados con transacción
  async updateDiasTomados(balanceId: string, diasTomados: number): Promise<void> {
    try {
      if (diasTomados < 0) {
        throw new Error('Los días tomados no pueden ser negativos');
      }

      await runTransaction(db, async (transaction) => {
        const balanceRef = doc(db, this.collectionName, balanceId);
        const balanceDoc = await transaction.get(balanceRef);
        
        if (!balanceDoc.exists()) {
          throw new Error('Balance no encontrado');
        }

        const balanceData = balanceDoc.data();
        if (balanceData.status !== 'activo') {
          throw new Error('Solo se pueden actualizar balances activos');
        }

        transaction.update(balanceRef, {
          diasTomados,
          updatedAt: new Date()
        });
      });
    } catch (error) {
      console.error('Error updating dias tomados:', error);
      throw error instanceof Error ? error : new Error('No se pudieron actualizar los días tomados');
    }
  }

  // Marcar balance como vencido
  async marcarComoVencido(balanceId: string, diasVencidos: number): Promise<void> {
    try {
      await runTransaction(db, async (transaction) => {
        const balanceRef = doc(db, this.collectionName, balanceId);
        const balanceDoc = await transaction.get(balanceRef);
        
        if (!balanceDoc.exists()) {
          throw new Error('Balance no encontrado');
        }

        transaction.update(balanceRef, {
          status: 'vencido',
          diasVencidos,
          diasDisponibles: 0, // Los días vencidos se pierden
          updatedAt: new Date()
        });
      });
    } catch (error) {
      console.error('Error marking as expired:', error);
      throw error instanceof Error ? error : new Error('No se pudo marcar el balance como vencido');
    }
  }

  // MEJORADO: Obtener balances que vencen hoy o ya están vencidos
  async getBalancesVencenHoy(): Promise<VacationBalance[]> {
    try {
      const today = dayjs().endOf('day').toDate();
      const balancesRef = collection(db, this.collectionName);
      const q = query(
        balancesRef,
        where('fechaVencimiento', '<=', today),
        where('status', '==', 'activo')
      );
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => this.docToVacationBalance(doc));
    } catch (error) {
      console.error('Error fetching expiring balances:', error);
      throw new Error('No se pudieron cargar los balances que vencen');
    }
  }

  // NUEVO: Procesar vencimientos en lote
  async procesarVencimientosEnLote(): Promise<{ procesados: number; errores: string[] }> {
    try {
      const balancesVencidos = await this.getBalancesVencenHoy();
      const errores: string[] = [];
      let procesados = 0;

      // Procesar en lotes de 500 (límite de Firestore para batch writes)
      const batchSize = 500;
      for (let i = 0; i < balancesVencidos.length; i += batchSize) {
        const batch = writeBatch(db);
        const lote = balancesVencidos.slice(i, i + batchSize);

        lote.forEach(balance => {
          try {
            if (balance.diasDisponibles > 0) {
              const balanceRef = doc(db, this.collectionName, balance.id!);
              batch.update(balanceRef, {
                status: 'vencido',
                diasVencidos: balance.diasDisponibles,
                diasDisponibles: 0,
                updatedAt: new Date()
              });
              procesados++;
            }
          } catch (error) {
            errores.push(`Error procesando balance ${balance.id}: ${error}`);
          }
        });

        await batch.commit();
      }

      return { procesados, errores };
    } catch (error) {
      console.error('Error processing batch expirations:', error);
      throw new Error('Error al procesar vencimientos en lote');
    }
  }

  // NUEVO: Obtener estadísticas de balances
  async getBalanceStats(): Promise<{
    totalActivos: number;
    totalVencidos: number;
    diasDisponiblesTotal: number;
    diasVencidosTotal: number;
  }> {
    try {
      const balances = await this.getAllBalances();
      
      const stats = balances.reduce((acc, balance) => {
        if (balance.status === 'activo') {
          acc.totalActivos++;
          acc.diasDisponiblesTotal += Math.max(0, balance.diasDisponibles - balance.diasTomados);
        } else if (balance.status === 'vencido') {
          acc.totalVencidos++;
          acc.diasVencidosTotal += balance.diasVencidos;
        }
        return acc;
      }, {
        totalActivos: 0,
        totalVencidos: 0,
        diasDisponiblesTotal: 0,
        diasVencidosTotal: 0
      });

      return stats;
    } catch (error) {
      console.error('Error getting balance stats:', error);
      throw new Error('No se pudieron obtener las estadísticas');
    }
  }

  // Eliminar balance
  async deleteBalance(id: string): Promise<void> {
    try {
      await runTransaction(db, async (transaction) => {
        const balanceRef = doc(db, this.collectionName, id);
        const balanceDoc = await transaction.get(balanceRef);
        
        if (!balanceDoc.exists()) {
          throw new Error('Balance no encontrado');
        }

        const balanceData = balanceDoc.data();
        if (balanceData.diasTomados > 0) {
          throw new Error('No se puede eliminar un balance con días tomados');
        }

        transaction.delete(balanceRef);
      });
    } catch (error) {
      console.error('Error deleting balance:', error);
      throw error instanceof Error ? error : new Error('No se pudo eliminar el balance');
    }
  }
}

export const vacationBalanceService = new VacationBalanceService();