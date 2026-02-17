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
  orderBy,
  where,
} from './firebaseConfig';
import { RegistroVacacion, RegistroRenovacion } from '../hooks/useVacationManagement';
import dayjs from 'dayjs';
import { Timestamp } from 'firebase/firestore';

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
          updatedAt: data.updatedAt ? data.updatedAt.toDate() : undefined,
        } as RegistroVacacion);
      });

      return records;
    } catch (error) {
      console.error('Error fetching user vacation records:', error);
      throw new Error('No se pudieron cargar los registros del usuario');
    }
  },

  // Verificar renovaciones pendientes
  async verificarRenovacionesPendientes(): Promise<any[]> {
    try {
      // Esta función requiere acceso a los usuarios
      // Por simplicidad, retornamos array vacío y la lógica se maneja en el hook
      return [];
    } catch (error) {
      console.error('Error verificando renovaciones pendientes:', error);
      return [];
    }
  },

  // Procesar renovaciones automáticas
  async procesarRenovacionesAutomaticas(): Promise<{procesados: number, renovaciones: number}> {
    try {
      // Esta función necesitaría acceso a todos los usuarios
      // En una implementación real, harías:
      
      // 1. Obtener todos los usuarios
      // 2. Para cada usuario, verificar si su aniversario ya pasó
      // 3. Verificar si ya se procesó la renovación para este año
      // 4. Si no se procesó, calcular días vencidos y agregar nuevos días
      
      let procesados = 0;
      let renovaciones = 0;

      // Ejemplo de lógica (necesitarías implementar según tu estructura de usuarios):
      /*
      const usuarios = await obtenerTodosLosUsuarios();
      const hoy = dayjs();

      for (const usuario of usuarios) {
        const fechaIngreso = dayjs(usuario.fechaIngreso);
        const antiguedad = hoy.diff(fechaIngreso, 'year');
        const ultimoAniversario = fechaIngreso.add(antiguedad, 'year');

        // Verificar si el aniversario ya pasó este año
        if (ultimoAniversario.isBefore(hoy) || ultimoAniversario.isSame(hoy, 'day')) {
          // Verificar si ya existe renovación para este año
          const yaRenovado = await this.verificarRenovacionExistente(usuario.id, ultimoAniversario.year());
          
          if (!yaRenovado) {
            // Calcular días vencidos del período anterior
            const diasVencidos = await this.calcularDiasVencidos(usuario.id, ultimoAniversario);
            
            // Calcular nuevos días que corresponden
            const nuevosDias = this.calcularDiasPorAntiguedad(antiguedad);
            
            // Crear registro de renovación
            await this.addRenovacionRecord({
              userId: usuario.id,
              fechaAniversario: ultimoAniversario.toDate(),
              añoAniversario: ultimoAniversario.year(),
              diasOtorgados: nuevosDias,
              diasVencidos: diasVencidos,
              observaciones: `Renovación automática - ${nuevosDias} días otorgados, ${diasVencidos} días vencidos`
            });

            renovaciones++;
          }
        }
        procesados++;
      }
      */

      // Por ahora retornamos valores de ejemplo
      return { procesados: 0, renovaciones: 0 };
    } catch (error) {
      console.error('Error procesando renovaciones automáticas:', error);
      throw new Error('Error en el procesamiento de renovaciones automáticas');
    }
  },

  // Verificar si ya existe renovación para un usuario en un año específico
  async verificarRenovacionExistente(userId: string, año: number): Promise<boolean> {
    try {
      const q = query(
        collection(db, 'renovacionesVacaciones'),
        where('userId', '==', userId),
        where('añoAniversario', '==', año)
      );

      const querySnapshot = await getDocs(q);
      return !querySnapshot.empty;
    } catch (error) {
      console.error('Error verificando renovación existente:', error);
      return false;
    }
  },

  // Calcular días por antigüedad
  calcularDiasPorAntiguedad(años: number): number {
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
  },

  // Obtener estadísticas generales
  async getVacationStatistics(): Promise<any> {
    try {
      const records = await this.getVacationRecords();
      const renovaciones = await this.getRenovacionRecords();

      const totalRegistros = records.length;
      const registrosAprobados = records.filter(r => r.status === 'aprobado').length;
      const totalDiasTomados = records
        .filter(r => r.status === 'aprobado')
        .reduce((sum, r) => sum + r.diasTomados, 0);

      const totalRenovaciones = renovaciones.length;
      const totalDiasOtorgados = renovaciones.reduce((sum, r) => sum + r.diasOtorgados, 0);
      const totalDiasVencidos = renovaciones.reduce((sum, r) => sum + r.diasVencidos, 0);

      return {
        totalRegistros,
        registrosAprobados,
        totalDiasTomados,
        totalRenovaciones,
        totalDiasOtorgados,
        totalDiasVencidos
      };
    } catch (error) {
      console.error('Error obteniendo estadísticas:', error);
      throw new Error('No se pudieron obtener las estadísticas');
    }
  },

  // Limpiar registros antiguos (opcional, para mantenimiento)
  async limpiarRegistrosAntiguos(añosAtras: number = 5): Promise<number> {
    try {
      const fechaLimite = dayjs().subtract(añosAtras, 'year').toDate();
      
      const q = query(
        collection(db, 'registrosVacaciones'),
        where('createdAt', '<', Timestamp.fromDate(fechaLimite))
      );

      const querySnapshot = await getDocs(q);
      let eliminados = 0;

      // En lotes para evitar problemas de rendimiento
      const batch = [];
      querySnapshot.forEach((document) => {
        batch.push(deleteDoc(document.ref));
        eliminados++;
      });

      await Promise.all(batch);
      
      return eliminados;
    } catch (error) {
      console.error('Error limpiando registros antiguos:', error);
      throw new Error('No se pudieron limpiar los registros antiguos');
    }
  },

  // Exportar datos para respaldo
  async exportarDatos(): Promise<{vacaciones: RegistroVacacion[], renovaciones: RegistroRenovacion[]}> {
    try {
      const vacaciones = await this.getVacationRecords();
      const renovaciones = await this.getRenovacionRecords();

      return {
        vacaciones,
        renovaciones
      };
    } catch (error) {
      console.error('Error exportando datos:', error);
      throw new Error('No se pudieron exportar los datos');
    }
  }
};doc.id,
          ...data,
          fechaInicio: data.fechaInicio.toDate(),
          fechaFin: data.fechaFin.toDate(),
          createdAt: data.createdAt.toDate(),
          updatedAt: data.updatedAt ? data.updatedAt.toDate() : undefined,
        } as RegistroVacacion);
      });

      return records;
    } catch (error) {
      console.error('Error fetching vacation records:', error);
      throw new Error('No se pudieron cargar los registros de vacaciones');
    }
  },

  // Obtener registros de renovación
  async getRenovacionRecords(): Promise<RegistroRenovacion[]> {
    try {
      const q = query(
        collection(db, 'renovacionesVacaciones'),
        orderBy('createdAt', 'desc')
      );
      const querySnapshot = await getDocs(q);
      const records: RegistroRenovacion[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        records.push({
          id: doc.id,
          ...data,
          fechaAniversario: data.fechaAniversario.toDate(),
          createdAt: data.createdAt.toDate(),
        } as RegistroRenovacion);
      });

      return records;
    } catch (error) {
      console.error('Error fetching renovation records:', error);
      // No arrojar error aquí, ya que es opcional
      return [];
    }
  },

  // Agregar nuevo registro de vacaciones
  async addVacationRecord(record: Omit<RegistroVacacion, 'id' | 'createdAt'>): Promise<string> {
    try {
      const newRecord = {
        ...record,
        createdAt: Timestamp.now(),
        status: record.status || 'aprobado',
        tipo: 'vacaciones',
        fechaInicio: Timestamp.fromDate(record.fechaInicio),
        fechaFin: Timestamp.fromDate(record.fechaFin),
        editadoManualmente: record.editadoManualmente || false,
        diasOriginales: record.diasOriginales || record.diasTomados
      };

      console.log('Guardando registro de vacación:', newRecord);
      
      const docRef = await addDoc(collection(db, 'registrosVacaciones'), newRecord);
      
      console.log('Registro guardado con ID:', docRef.id);
      
      return docRef.id;
    } catch (error) {
      console.error('Error adding vacation record:', error);
      throw new Error('No se pudo registrar el período de vacaciones');
    }
  },

  // Agregar registro de renovación
  async addRenovacionRecord(record: Omit<RegistroRenovacion, 'id' | 'createdAt'>): Promise<string> {
    try {
      const newRecord = {
        ...record,
        createdAt: Timestamp.now(),
        fechaAniversario: Timestamp.fromDate(record.fechaAniversario)
      };

      const docRef = await addDoc(collection(db, 'renovacionesVacaciones'), newRecord);
      return docRef.id;
    } catch (error) {
      console.error('Error adding renovation record:', error);
      throw new Error('No se pudo registrar la renovación de vacaciones');
    }
  },

  // Actualizar registro de vacaciones
  async updateVacationRecord(id: string, updates: Partial<RegistroVacacion>): Promise<void> {
    try {
      const updateData: any = {
        ...updates,
        updatedAt: Timestamp.now()
      };

      // Convertir fechas a Timestamp si están presentes
      if (updates.fechaInicio) {
        updateData.fechaInicio = Timestamp.fromDate(updates.fechaInicio);
      }
      if (updates.fechaFin) {
        updateData.fechaFin = Timestamp.fromDate(updates.fechaFin);
      }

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
      const q = query(
        collection(db, 'registrosVacaciones'),
        where('userId', '==', userId),
        orderBy('fechaInicio', 'desc')
      );
      
      const querySnapshot = await getDocs(q);
      const records: RegistroVacacion[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        records.push({
          id: