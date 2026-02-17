import { useState, useEffect } from 'react';
import { db, collection, getDocs } from '../services/firebaseConfig';
import dayjs from 'dayjs';

export interface Cumpleaniero {
  nombre: string;
  fecha: string;
  photoUrl?: string | null;
}

export function useCumpleaniosMes() {
  const [cumpleaniosMes, setCumpleaniosMes] = useState<Cumpleaniero[]>([]);
  const [loadingCumpleanios, setLoadingCumpleanios] = useState<boolean>(true);

  useEffect(() => {
    const fetchCumpleaniosMes = async () => {
      setLoadingCumpleanios(true);
      try {
        const usuariosSnap = await getDocs(collection(db, 'usuarios'));
        const hoy = dayjs();
        const mesActual = hoy.month() + 1; // dayjs es 0-index para meses

        const cumpleanios = usuariosSnap.docs
          .map(doc => {
            const data = doc.data();
            if (!data.fechaNacimiento) return null;

            let fecha: dayjs.Dayjs | null = null;
            if (typeof data.fechaNacimiento === 'string') {
              fecha = dayjs(data.fechaNacimiento);
            } else if (data.fechaNacimiento?.toDate) {
              fecha = dayjs(data.fechaNacimiento.toDate());
            }

            if (!fecha) return null;
            if (fecha.month() + 1 !== mesActual) return null;

            return {
              nombre: data.nombre || 'Sin nombre',
              fecha: fecha.format('DD/MM'),
              photoUrl: data.photoUrl || null,
            };
          })
          .filter(Boolean) as Cumpleaniero[];

        cumpleanios.sort((a, b) => {
          const diaA = parseInt(a.fecha.split('/')[0], 10);
          const diaB = parseInt(b.fecha.split('/')[0], 10);
          return diaA - diaB;
        });

        setCumpleaniosMes(cumpleanios);
      } catch (err) {
        console.error('Error obteniendo cumpleaños:', err);
        setCumpleaniosMes([]);
      } finally {
        setLoadingCumpleanios(false);
      }
    };

    fetchCumpleaniosMes();
  }, []);

  return { cumpleaniosMes, loadingCumpleanios };
}
