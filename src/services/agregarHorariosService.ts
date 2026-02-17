import { db } from './firebaseConfig'; // Asegúrate de tener tu configuración de Firebase
import { collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { Horario } from '../types/Horario';

export const crearOActualizarHorario = async (
  userId: string,
  ubicacionId: string,
  diaSemana: string,
  horaEntrada: string,
  horaSalida: string,
  tieneComida: boolean = false
): Promise<string> => {
  const horarioRef = collection(db, 'horarios');
  const q = query(
    horarioRef,
    where('userId', '==', userId),
    where('ubicacionId', '==', ubicacionId),
    where('diaSemana', '==', diaSemana)
  );

  const querySnapshot = await getDocs(q);

  if (!querySnapshot.empty) {
    const docRef = querySnapshot.docs[0];
    await updateDoc(docRef.ref, { horaEntrada, horaSalida, tieneComida });
    return docRef.id;
  } else {
    const newDoc = await addDoc(horarioRef, {
      userId,
      ubicacionId,
      diaSemana,
      horaEntrada,
      horaSalida,
      tieneComida,
      createdAt: new Date(),
    });
    return newDoc.id;
  }
};

export const getHorariosByUbicacion = async (ubicacionId: string): Promise<Horario[]> => {
  const snapshot = await getDocs(query(collection(db, 'horarios'), where('ubicacionId', '==', ubicacionId)));
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Horario));
};

export const getUserCountByHorario = async (
  ubicacionId: string,
  diaSemana: string,
  horaEntrada: string,
  horaSalida: string
): Promise<number> => {
  const snapshot = await getDocs(
    query(
      collection(db, 'horarios'),
      where('ubicacionId', '==', ubicacionId),
      where('diaSemana', '==', diaSemana),
      where('horaEntrada', '==', horaEntrada),
      where('horaSalida', '==', horaSalida)
    )
  );
  return snapshot.docs.length;
};

export const deleteHorario = async (horarioId: string): Promise<void> => {
  await deleteDoc(doc(db, 'horarios', horarioId));
};