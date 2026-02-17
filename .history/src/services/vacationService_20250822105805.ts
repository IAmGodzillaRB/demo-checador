// src/services/vacationService.ts
import { 
  db, 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc,
  doc, 
  query, 
  getDocs,
  orderBy 
} from './firebaseConfig';
import { RegistroVacacion } from '../hooks/useVacationManagement';

export const vacationService = {
  // Obtener todos los registros de vacaciones
  async getVacationRecords(): Promise<RegistroVacacion[]> {
    try {
      const q = query(
        collection(db, 'registrosVacaciones'),
        orderBy('createdAt', 'desc')
      );
      const querySnapshot = await getDocs(q);
      const records: RegistroVacacion[] = [];
      
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        records.push({
          id: doc.id,
          ...data,
          fechaInicio: data.fechaInicio.toDate(),
          fechaFin: data.fechaFin.toDate(),
          createdAt: data.createdAt.toDate(),
        } as RegistroVacacion);
      });
      
      return records;
    } catch (error) {
      console.error('Error fetching vacation records:', error);
      throw new Error('No se pudieron cargar los registros de vacaciones');
    }
  },

  // Agregar nuevo registro de vacaciones
  async addVacationRecord(record: Omit<RegistroVacacion, 'id' | 'createdAt'>): Promise<string> {
    try {
      const newRecord = {
        ...record,
        createdAt: new Date(),
        status: record.status || 'aprobado'
      };

      const docRef = await addDoc(collection(db, 'registrosVacaciones'), newRecord);
      return docRef.id;
    } catch (error) {
      console.error('Error adding vacation record:', error);
      throw new Error('No se pudo registrar el período de vacaciones');
    }
  },

  // Actualizar registro de vacaciones
  async updateVacationRecord(id: string, updates: Partial<RegistroVacacion>): Promise<void> {
    try {
      const updateData = {
        ...updates,
        updatedAt: new Date()
      };

      await updateDoc(doc(db, 'registrosVacaciones', id), updateData);
    } catch (error) {
      console.error('Error updating vacation record:', error);
      throw new Error('No se pudo actualizar el registro de vacaciones');
    }
  },

  // Eliminar registro de vacaciones
  async deleteVacationRecord(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'registrosVacaciones', id));
    } catch (error) {
      console.error('Error deleting vacation record:', error);
      throw new Error('No se pudo eliminar el registro de vacaciones');
    }
  },

  // Obtener registros de un usuario específico
  async getUserVacationRecords(userId: string): Promise<RegistroVacacion[]> {
    try {
      const allRecords = await this.getVacationRecords();
      return allRecords.filter(record => record.userId === userId);
    } catch (error) {
      console.error('Error fetching user vacation records:', error);
      throw new Error('No se pudieron cargar los registros del usuario');
    }
  }
};