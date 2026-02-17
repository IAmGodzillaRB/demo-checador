import { useState, useEffect } from 'react';
import { db, collection, getDocs } from '../services/firebaseConfig';
import dayjs from 'dayjs';

export interface Cumpleaniero {
  id: string; // Agregado para coincidencia robusta
  nombre: string;
  fecha: string;
  photoUrl?: string | null;
}

export function useCumpleaniosMes(selectedMonth?: number) {
  const [cumpleaniosMes, setCumpleaniosMes] = useState<Cumpleaniero[]>([]);
  const [loadingCumpleanios, setLoadingCumpleanios] = useState<boolean>(true);
  const [errorCumpleanios, setErrorCumpleanios] = useState<string | null>(null);

  useEffect(() => {
    const fetchCumpleaniosMes = async () => {
      setLoadingCumpleanios(true);
      try {
        const usuariosSnap = await getDocs(collection(db, 'usuarios'));
        const hoy = dayjs();
        const mes = selectedMonth ?? (hoy.month() + 1);

        const cumpleanios = usuariosSnap.docs
          .map(doc => {
            const data = doc.data();
            if (data?.disabled) return null;
            if (!data.fechaNacimiento) return null;

            let fecha: dayjs.Dayjs | null = null;
            if (typeof data.fechaNacimiento === 'string') {
              fecha = dayjs(data.fechaNacimiento);
            } else if (data.fechaNacimiento?.toDate) {
              fecha = dayjs(data.fechaNacimiento.toDate());
            }

            if (!fecha || fecha.month() + 1 !== mes) return null;

            return {
              id: doc.id, // Incluir el ID del usuario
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
        setErrorCumpleanios(null);
      } catch (err) {
        console.error('Error obteniendo cumpleaños:', err);
        setErrorCumpleanios('Error al cargar los cumpleaños');
        setCumpleaniosMes([]);
      } finally {
        setLoadingCumpleanios(false);
      }
    };

    fetchCumpleaniosMes();
  }, [selectedMonth]);

  return { cumpleaniosMes, loadingCumpleanios, errorCumpleanios };
}