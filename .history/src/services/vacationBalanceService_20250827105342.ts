// src/services/vacationBalanceService.ts
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  query,
  where,
  orderBy,
  Timestamp
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import { VacationBalance, AjusteSaldo } from '../types/Vacaciones+';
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

  // Obtener todos los balances
  async getAllBalances(): Promise<VacationBalance[]> {
    const balancesRef = collection(db, this.collectionName);
    const querySnapshot = await getDocs(query(balancesRef, orderBy('year', 'desc')));
    return querySnapshot.docs.map(doc => this.docToVacationBalance(doc));
  }

  // Obtener balances de un usuario
  async getUserBalances(userId: string): Promise<VacationBalance[]> {
    const balancesRef = collection(db, this.collectionName);
    const q = query(
      balancesRef,
      where('userId', '==', userId),
      orderBy('year', 'desc')
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => this.docToVacationBalance(doc));
  }

  // Obtener balance activo de un usuario
  async getUserActiveBalance(userId: string): Promise<VacationBalance | null> {
    const balancesRef = collection(db, this.collectionName);
    const q = query(
      balancesRef,
      where('userId', '==', userId),
      where('status', '==', 'activo')
    );
    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) return null;
    return this.docToVacationBalance(querySnapshot.docs[0]);
  }

  // Crear nuevo balance
  async createBalance(balance: Omit<VacationBalance, 'id'>): Promise<string> {
    const balancesRef = collection(db, this.collectionName);
    const docRef = await addDoc(balancesRef, {
      ...balance,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    return docRef.id;
  }

  // Actualizar balance
  async updateBalance(id: string, updates: Partial<VacationBalance>): Promise<void> {
    const balanceRef = doc(db, this.collectionName, id);
    await updateDoc(balanceRef, {
      ...updates,
      updatedAt: new Date()
    });
  }

  // Ajustar saldo manualmente
  async ajustarSaldo(
    balanceId: string, 
    ajuste: AjusteSaldo,
    currentUserId: string,
    diasCorresponden: number
  ): Promise<void> {
    const balanceRef = doc(db, this.collectionName, balanceId);
    const ajusteManual = ajuste.nuevoSaldo - diasCorresponden;
    
    await updateDoc(balanceRef, {
      diasDisponibles: ajuste.nuevoSaldo,
      ajusteManual,
      motivoAjuste: ajuste.motivo,
      fechaAjuste: new Date(),
      adjustedBy: currentUserId,
      updatedAt: new Date()
    });
  }

  // Actualizar días tomados
  async updateDiasTomados(balanceId: string, diasTomados: number): Promise<void> {
    const balanceRef = doc(db, this.collectionName, balanceId);
    await updateDoc(balanceRef, {
      diasTomados,
      updatedAt: new Date()
    });
  }

  // Marcar balance como vencido
  async marcarComoVencido(balanceId: string, diasVencidos: number): Promise<void> {
    const balanceRef = doc(db, this.collectionName, balanceId);
    await updateDoc(balanceRef, {
      status: 'vencido',
      diasVencidos,
      diasDisponibles: 0,
      updatedAt: new Date()
    });
  }

  // Obtener balances que vencen hoy
  async getBalancesVencenHoy(): Promise<VacationBalance[]> {
    const today = dayjs().endOf('day').toDate();
    const balancesRef = collection(db, this.collectionName);
    const q = query(
      balancesRef,
      where('fechaVencimiento', '<=', today),
      where('status', '==', 'activo')
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => this.docToVacationBalance(doc));
  }

  // Eliminar balance
  async deleteBalance(id: string): Promise<void> {
    const balanceRef = doc(db, this.collectionName, id);
    await deleteDoc(balanceRef);
  }
}

export const vacationBalanceService = new VacationBalanceService();