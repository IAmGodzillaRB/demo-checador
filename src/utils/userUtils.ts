// src/utils/userUtils.ts

import { Timestamp } from 'firebase/firestore';
import dayjs, { Dayjs } from 'dayjs';

export const normalizeToDayjs = (fecha: string | Timestamp | undefined | null): Dayjs | null => {
  if (!fecha) return null;

  try {
    if (typeof fecha === 'string') {
      return dayjs(fecha);
    }

    // ✅ Verificación segura con instanceof
    if (fecha instanceof Timestamp) {
      return dayjs(fecha.toDate());
    }

    return null;
  } catch (error) {
    console.warn('Invalid date value:', fecha, error);
    return null;
  }
};

export const parseUserDate = (value: string | Timestamp | undefined | null): Dayjs | undefined => {
  const result = normalizeToDayjs(value);
  return result === null ? undefined : result;
};