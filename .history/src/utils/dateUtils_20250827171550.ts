// src/utils/dateUtils.ts
import { Timestamp } from 'firebase/firestore';

/**
 * Convierte cualquier tipo de fecha (Date, Timestamp, etc.) a un objeto Date.
 * Si el valor es nulo o inválido, devuelve null.
 */
export const convertToDate = (
  date: Date | Timestamp | undefined | null
): Date | null => {
  if (!date) return null;

  if (date instanceof Date) return date;

  // Si es un Timestamp de Firestore
  if ('seconds' in date && 'nanoseconds' in date) {
    return (date as Timestamp).toDate();
  }

  // Si tiene método .toDate() (como algunos tipos personalizados)
  if (typeof (date as any)?.toDate === 'function') {
    return (date as any).toDate();
  }

  // Intentar parsear como string o number
  const parsed = new Date(date as any);
  return isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Convierte cualquier tipo de fecha a un objeto Date.
 * Si el valor es nulo o inválido, devuelve la fecha actual.
 */
export const ensureDate = (
  date: Date | Timestamp | undefined | null
): Date => {
  return convertToDate(date) ?? new Date();
};