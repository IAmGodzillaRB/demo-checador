import { 
  db, 
  collection, 
  query, 
  where, 
  getDocs, 
  addDoc, 
  updateDoc, 
  doc, 
  getDoc,
  Timestamp
} from './firebaseConfig';
import { VacationBalance, AjusteSaldo } from '../types/vacation';
import { UserWithPuesto } from '../hooks/useUsers';
import dayjs from 'dayjs';

// Reglas de vacaciones
const getVacationDaysForYear = (year: number): number => {
  if (year >= 1 && year <= 5) return 10 + 2 * year;
  const extraPeriods = Math.floor((year - 1) / 5);
  return Math.min(12 + 2 * extraPeriods, 32);
};

export const vacationBalanceService = {
  // Obtener balances de un usuario
  async getBalancesByUser(userId: string): Promise<VacationBalance[]> {
    try {
      const q = query(
        collection(db, 'vacationBalances'),
        where('userId', '==', userId),
        orderBy('year', 'asc')
      );
      const querySnapshot = await getDocs(q);
      const balances: VacationBalance[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        balances.push({
          id: doc.id,
          ...data,
          fechaInicioPeriodo: data.fechaInicioPeriodo.toDate(),
          fechaFinPeriodo: data.fechaFinPeriodo.toDate(),
          fechaVencimiento: data.fechaVencimiento.toDate(),
          createdAt: data.createdAt.toDate(),
          updatedAt: data.updatedAt.toDate(),
        } as VacationBalance);
      });

      return balances;
    } catch (error) {
      console.error('Error fetching vacation balances:', error);
      throw new Error('No se pudieron cargar los saldos de vacaciones');
    }
  },

  // Generar balances iniciales al asignar fecha de ingreso
  async generateInitialBalances(user: UserWithPuesto): Promise<void> {
    const today = dayjs();
    const ingreso = dayjs(user.fechaIngreso);
    const yearsOfService = today.diff(ingreso, 'year', true); // 2.3 años

    const batch: Promise<void>[] = [];

    for (let year = 1; year <= Math.ceil(yearsOfService); year++) {
      const inicio = ingreso.add(year - 1, 'year');
      const fin = ingreso.add(year, 'year');
      const vencimiento = fin.add(6, 'month');

      const diasCorresponden = getVacationDaysForYear(year);
      const status = today.isAfter(vencimiento) ? 'vencido' : 'activo';

      const balanceData: Omit<VacationBalance, 'id'> = {
        userId: user.id,
        year,
        fechaInicioPeriodo: inicio.toDate(),
        fechaFinPeriodo: fin.toDate(),
        fechaVencimiento: vencimiento.toDate(),
        diasCorresponden,
        diasTomados: 0,
        diasDisponibles: status === 'vencido' ? 0 : diasCorresponden,
        diasVencidos: status === 'vencido' ? diasCorresponden : 0,
        status,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      batch.push(
        addDoc(collection(db, 'vacationBalances'), {
          ...balanceData,
          fechaInicioPeriodo: Timestamp.fromDate(balanceData.fechaInicioPeriodo),
          fechaFinPeriodo: Timestamp.fromDate(balanceData.fechaFinPeriodo),
          fechaVencimiento: Timestamp.fromDate(balanceData.fechaVencimiento),
          createdAt: Timestamp.fromDate(balanceData.createdAt),
          updatedAt: Timestamp.fromDate(balanceData.updatedAt),
        }).catch(err => console.error(`Error creando balance año ${year}:`, err))
      );
    }

    await Promise.all(batch);
  },

  // Actualizar saldo manualmente (ajuste)
  async ajustarSaldo(
    balanceId: string,
    ajuste: AjusteSaldo,
    motivo: string,
    userId: string
  ): Promise<void> {
    const balanceRef = doc(db, 'vacationBalances', balanceId);
    const balanceSnap = await getDoc(balanceRef);

    if (!balanceSnap.exists()) throw new Error('Balance no encontrado');

    const balance = balanceSnap.data() as VacationBalance;

    const nuevoDisponibles = ajuste.nuevoSaldo;
    const diferencia = nuevoDisponibles - balance.diasDisponibles;

    await updateDoc(balanceRef, {
      diasDisponibles: nuevoDisponibles,
      diasTomados: Math.max(0, balance.diasCorresponden - nuevoDisponibles),
      ajusteManual: diferencia,
      motivoAjuste: motivo,
      fechaAjuste: Timestamp.now(),
      adjustedBy: userId,
      updatedAt: Timestamp.now(),
    });
  },

  // Recalcular vencimientos (ejecutar diariamente o al abrir)
  async recalcularVencimientos(): Promise<void> {
    const today = dayjs();
    const q = query(collection(db, 'vacationBalances'));
    const querySnapshot = await getDocs(q);

    const updates = querySnapshot.docs
      .filter(doc => {
        const data = doc.data();
        const vencimiento = dayjs(data.fechaVencimiento.toDate());
        return !data.diasVencidos && today.isAfter(vencimiento);
      })
      .map(async (doc) => {
        const ref = doc.ref;
        const data = doc.data();
        await updateDoc(ref, {
          diasVencidos: data.diasDisponibles,
          diasDisponibles: 0,
          status: 'vencido',
          updatedAt: Timestamp.now(),
        });
      });

    await Promise.all(updates);
  },
};