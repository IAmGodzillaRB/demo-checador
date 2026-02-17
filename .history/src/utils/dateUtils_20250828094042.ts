// src/utils/dateUtils.ts
import { Timestamp } from 'firebase/firestore';

export const convertToDate = (
  date: Date | Timestamp | undefined | null
): Date | null => {
  if (!date) return null;
  if (date instanceof Date) return date;
  if ('seconds' in date && 'nanoseconds' in date) return (date as Timestamp).toDate();
  if (typeof (date as any)?.toDate === 'function') return (date as any).toDate();
  const parsed = new Date(date as any);
  return isNaN(parsed.getTime()) ? null : parsed;
};

export const ensureDate = (
  date: Date | Timestamp | undefined | null
): Date => {
  return convertToDate(date) ?? new Date();
};