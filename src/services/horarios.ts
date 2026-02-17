import { db, collection, addDoc, getDocs, query, where, updateDoc, doc } from './firebaseConfig';

export const crearOActualizarHorario = async (
  userId: string,
  ubicacionId: string | undefined,
  diaSemana: string | undefined,
  horaEntrada: string,
  horaSalida: string,
  toleranciaMinutos?: number
): Promise<string> => {

  try {
    // Validar que ubicacionId y diaSemana estén definidos
    if (!ubicacionId) {
      throw new Error('El ID de la ubicación es requerido');
    }
    if (!diaSemana) {
      throw new Error('El día de la semana es requerido');
    }

    // Calcular tieneComida basado en la duración del horario
    const [entradaHours, entradaMinutes] = horaEntrada.split(':').map(Number);
    const [salidaHours, salidaMinutes] = horaSalida.split(':').map(Number);
    const entradaTotal = entradaHours * 60 + entradaMinutes;
    const salidaTotal = salidaHours * 60 + salidaMinutes;
    const duracionMinutos = salidaTotal - entradaTotal;
    const tieneComida = duracionMinutos > 6 * 60; // Más de 6 horas

    // Buscar si ya existe un horario para este usuario, ubicación y día
    const horariosQuery = query(
      collection(db, 'horarios'),
      where('userId', '==', userId),
      where('ubicacionId', '==', ubicacionId),
      where('diaSemana', '==', diaSemana)
    );
    const horariosSnapshot = await getDocs(horariosQuery);
    if (!horariosSnapshot.empty) {
      // Si existe, actualiza el primero encontrado
      const horarioDoc = horariosSnapshot.docs[0];
      await updateDoc(doc(db, 'horarios', horarioDoc.id), {
        horaEntrada,
        horaSalida,
        tieneComida,
        toleranciaMinutos: toleranciaMinutos ?? null,
      });

      return horarioDoc.id;
    } else {
      // Si no existe, crea uno nuevo
      const nuevoHorario = {
        userId,
        ubicacionId,
        diaSemana,
        horaEntrada,
        horaSalida,
        tieneComida,
        toleranciaMinutos: toleranciaMinutos ?? null,
      };

      const docRef = await addDoc(collection(db, 'horarios'), nuevoHorario);
      return docRef.id;
    }
  } catch (error: any) {
    throw new Error(`Error al guardar el horario: ${error.message}`);
  }
};