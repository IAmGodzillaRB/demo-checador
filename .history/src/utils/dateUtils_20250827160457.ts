import { Timestamp } from 'firebase/firestore';

export const convertToDate = (date: Date | Timestamp | undefined | null): Date | null => {
  if (!date) return null;

  if (date instanceof Date) {
    return date;
  }

  // Si es un Timestamp de Firestore
  if ('seconds' in date && 'nanoseconds' in date) {
    return (date as Timestamp).toDate();
  }

  // Si es un objeto con .toDate() (como algunos tipos de Firebase)
  if (typeof (date as any)?.toDate === 'function') {
    return (date as any).toDate();
  }

  // Último intento: si es string o number
  const parsed = new Date(date as any);
  return isNaN(parsed.getTime()) ? null : parsed;
};