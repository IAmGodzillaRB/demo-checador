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

const startOfDay = (d: Date): Date => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const ymdKey = (d: Date): string => {
  const x = startOfDay(d);
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const nthWeekdayOfMonth = (year: number, monthIndex0: number, weekday0Sun: number, nth: number): Date => {
  const first = new Date(year, monthIndex0, 1);
  first.setHours(0, 0, 0, 0);
  const offset = (weekday0Sun - first.getDay() + 7) % 7;
  return new Date(year, monthIndex0, 1 + offset + (nth - 1) * 7);
};

export const getMexicoOfficialHolidays = (year: number): Date[] => {
  const holidays: Date[] = [];
  holidays.push(new Date(year, 0, 1));
  holidays.push(nthWeekdayOfMonth(year, 1, 1, 1));
  holidays.push(nthWeekdayOfMonth(year, 2, 1, 3));
  holidays.push(new Date(year, 4, 1));
  holidays.push(new Date(year, 8, 16));
  holidays.push(nthWeekdayOfMonth(year, 10, 1, 3));
  holidays.push(new Date(year, 11, 25));
  return holidays.map(startOfDay);
};

export const isMexicoOfficialHoliday = (date: Date): boolean => {
  const year = startOfDay(date).getFullYear();
  const set = new Set(getMexicoOfficialHolidays(year).map(ymdKey));
  return set.has(ymdKey(date));
};