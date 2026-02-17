import { db, collection, getDocs, query, where, getDoc, doc, setDoc, deleteDoc } from './firebaseConfig';
import { Timestamp } from 'firebase/firestore';
import { RegistroAsistenciaExtended, ChequeoAsistencia } from '../types/RegistroAsistencia';

export const getAsistencias = async (startDate: Timestamp, endDate: Timestamp, userId?: string) => {
  let q = query(
    collection(db, 'registros_asistencia'),
    where('timestamp', '>=', startDate),
    where('timestamp', '<=', endDate)
  );

  if (userId) {
    q = query(q, where('userId', '==', userId));
  }

  return await getDocs(q);
};

export const getChequeos = async (asistenciaId: string): Promise<ChequeoAsistencia[]> => {
  const chequeosSnapshot = await getDocs(collection(db, 'registros_asistencia', asistenciaId, 'chequeos'));
  return Promise.all(
    chequeosSnapshot.docs.map(async (chequeoDoc) => {
      const chequeoData = chequeoDoc.data();
      let ubicacionNombre = '';

      if (chequeoData.ubicacionId) {
        try {
          const ubicacionDoc = await getDoc(doc(db, 'ubicaciones', chequeoData.ubicacionId));
          const ubicacionData = ubicacionDoc.data();
          ubicacionNombre = ubicacionDoc.exists() ? (ubicacionData?.nombre || '') : '';
        } catch {
          ubicacionNombre = '';
        }
      } else if (chequeoData.ubicacion) {
        ubicacionNombre = chequeoData.ubicacion;
      }

      let fecha: Date;
      if (chequeoData.fecha instanceof Timestamp) {
        fecha = chequeoData.fecha.toDate();
      } else if (chequeoData.fecha instanceof Date) {
        fecha = chequeoData.fecha;
      } else {
        fecha = new Date(); // O asigna una fecha por defecto adecuada
      }

      return {
        id: chequeoDoc.id,
        tipo: chequeoData.tipo || '',
        fecha,
        ubicacion: chequeoData.ubicacion,
        ubicacionId: chequeoData.ubicacionId,
        ubicacionNombre,
        esRetardo: chequeoData.esRetardo,
        pendienteValidacionGeolocalizacion: chequeoData.pendienteValidacionGeolocalizacion,
      } as ChequeoAsistencia;
    })
  );
};

export const updateComentario = async (recordId: string, comentario: string | null) => {
  // Si es un registro virtual, crear un registro real de asistencia
  if (recordId.startsWith('virtual-ausente-')) {
    // Extraer userId y fecha del ID virtual: virtual-ausente-{userId}-{fecha}
    const parts = recordId.split('-');
    if (parts.length >= 4) {
      const userId = parts.slice(2, -1).join('-'); // Manejar userIds que pueden tener guiones
      const fecha = parts[parts.length - 1];
      
      console.log('🆕 Creando registro real para empleado ausente:', { userId, fecha, comentario });
      
      // Crear un nuevo registro de asistencia real
      const newRecordRef = doc(collection(db, 'registros_asistencia'));
      await setDoc(newRecordRef, {
        userId,
        timestamp: new Date(fecha + 'T00:00:00'),
        ubicacionId: '', // Sin ubicación para ausencias
        comentario,
        trajoUniforme: false,
        createdAt: new Date(),
        tipo: 'ausencia' // Marcar como ausencia
      });
      
      console.log('✅ Registro de ausencia creado con ID:', newRecordRef.id);
      return;
    }
  }
  
  // Para registros normales o virtuales con permisos, usar la lógica original
  await setDoc(
    doc(db, 'registros_asistencia', recordId),
    { comentario },
    { merge: true }
  );
};

export const updateUniforme = async (recordId: string, trajoUniforme: boolean) => {
  await setDoc(
    doc(db, 'registros_asistencia', recordId),
    { trajoUniforme },
    { merge: true }
  );
};

export const updateChequeo = async (recordId: string, chequeoId: string | null, chequeoData: any) => {
  const chequeosRef = collection(db, 'registros_asistencia', recordId, 'chequeos');
  if (chequeoId) {
    await setDoc(doc(chequeosRef, chequeoId), chequeoData);
  } else {
    await setDoc(doc(chequeosRef), chequeoData);
  }
};

export const deleteChequeo = async (recordId: string, tipo: string) => {
  const chequeosRef = collection(db, 'registros_asistencia', recordId, 'chequeos');
  const chequeosSnapshot = await getDocs(chequeosRef);
  const chequeoToDelete = chequeosSnapshot.docs.find(doc => doc.data().tipo === tipo);
  if (chequeoToDelete) {
    await deleteDoc(doc(db, 'registros_asistencia', recordId, 'chequeos', chequeoToDelete.id));
  }
};

export const fetchAsistenciasPorRango = async ({ fechaInicio, fechaFin, userId }: { fechaInicio: any; fechaFin: any; userId?: string }) => {
  const { db, collection, getDocs, query, where, getDoc, doc } = await import('./firebaseConfig');
  const { Timestamp } = await import('firebase/firestore');

  const startDate = Timestamp.fromDate(fechaInicio.startOf('day').toDate());
  const endDate = Timestamp.fromDate(fechaFin.endOf('day').toDate());

  let q = query(
    collection(db, 'registros_asistencia'),
    where('timestamp', '>=', startDate),
    where('timestamp', '<=', endDate)
  );
  if (userId) {
    q = query(q, where('userId', '==', userId));
  }
  const querySnapshot = await getDocs(q);
  const results = await Promise.all(
    querySnapshot.docs.map(async (asistenciaDoc) => {
      const data = asistenciaDoc.data() as any;
      let userData = undefined;
      if (data.userId) {
        try {
          const userDoc = await getDoc(doc(db, 'usuarios', data.userId));
          if (userDoc.exists()) {
            const d = userDoc.data();
            userData = {
              nombre: d?.nombre,
              email: d?.email,
            };
          }
        } catch {
          userData = undefined;
        }
      }
      const chequeosSnapshot = await getDocs(collection(db, 'registros_asistencia', asistenciaDoc.id, 'chequeos'));
      const chequeosWithUbicacionNombre = await Promise.all(
        chequeosSnapshot.docs.map(async (chequeoDoc) => {
          const chequeoData = chequeoDoc.data();
          let ubicacionNombre = '';
          if (chequeoData.ubicacionId) {
            try {
              const ubicacionDoc = await getDoc(doc(db, 'ubicaciones', chequeoData.ubicacionId));
              const ubicacionData = ubicacionDoc.data();
              ubicacionNombre = ubicacionDoc.exists() ? (ubicacionData?.nombre || '') : '';
            } catch {
              ubicacionNombre = '';
            }
          } else if (chequeoData.ubicacion) {
            ubicacionNombre = chequeoData.ubicacion;
          }
          let fecha: Date;
          if (chequeoData.fecha instanceof Timestamp) {
            fecha = chequeoData.fecha.toDate();
          } else if (chequeoData.fecha instanceof Date) {
            fecha = chequeoData.fecha;
          } else {
            fecha = new Date();
          }
          return {
            id: chequeoDoc.id,
            tipo: chequeoData.tipo || '',
            fecha,
            ubicacion: chequeoData.ubicacion,
            ubicacionId: chequeoData.ubicacionId,
            esRetardo: chequeoData.esRetardo,
            pendienteValidacionGeolocalizacion: chequeoData.pendienteValidacionGeolocalizacion,
            ubicacionNombre,
          };
        })
      );
      let timestamp: Date;
      if (data.timestamp instanceof Timestamp) {
        timestamp = data.timestamp.toDate();
      } else if (data.timestamp instanceof Date) {
        timestamp = data.timestamp;
      } else {
        timestamp = new Date();
      }
      return {
        id: asistenciaDoc.id, // Siempre definido
        userId: data.userId || '',
        ubicacionId: data.ubicacionId || '',
        chequeos: chequeosWithUbicacionNombre,
        timestamp,
        comentario: data.comentario,
        trajoUniforme: data.trajoUniforme || false,
        userData,
      } as RegistroAsistenciaExtended;
    })
  );
  return results;
};