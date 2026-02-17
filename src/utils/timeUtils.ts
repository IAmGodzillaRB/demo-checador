import { DateTime } from 'luxon';
import { Dayjs } from 'dayjs';
import { Timestamp } from 'firebase/firestore';

// Format a time (Date, Timestamp, or Dayjs) to 12-hour string (e.g., "2:30 PM")
export const formatTimeTo12Hour = (time: Date | Timestamp | Dayjs): string => {
  let date: Date;
  if (time instanceof Timestamp) {
    date = time.toDate();
  } else if (time instanceof Date) {
    date = time;
  } else {
    date = time.toDate();
  }
  return date.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

// Interface for fortnight options and date ranges
interface FortnightOption {
  value: 'full' | 'first' | 'second';
  label: string;
}

interface FortnightDates {
  startDate: Timestamp;
  endDate: Timestamp;
}

interface FortnightResult {
  options: FortnightOption[];
  getDates: (period: 'full' | 'first' | 'second') => FortnightDates;
}

// Generate fortnight options and date ranges for a given month and year
export const getFortnightOptionsAndDates = (
  month: number,
  year: number,
  useDayjs: boolean = false
): FortnightResult => {
  // Use Luxon for DateTime or Dayjs based on the flag
  const date = useDayjs
    ? require('dayjs')(new Date(year, month - 1, 1))
    : DateTime.fromObject({ year, month, day: 1 }).setZone('America/Mexico_City');

  const lastDay = useDayjs ? date.endOf('month').date() : date.daysInMonth;

  const options: FortnightOption[] = [
    {
      value: 'full',
      label: `Todo ${useDayjs ? date.format('MMMM YYYY') : date.toFormat('MMMM yyyy', { locale: 'es' })}`,
    },
    {
      value: 'first',
      label: `1-15 de ${useDayjs ? date.format('MMMM YYYY') : date.toFormat('MMMM yyyy', { locale: 'es' })}`,
    },
    {
      value: 'second',
      label: `16-${lastDay} de ${useDayjs ? date.format('MMMM YYYY') : date.toFormat('MMMM yyyy', { locale: 'es' })}`,
    },
  ];

  // Function to get start and end dates for a period
  const getDates = (period: 'full' | 'first' | 'second'): FortnightDates => {
    let startDate: Date;
    let endDate: Date;

    if (period === 'full') {
      startDate = useDayjs ? date.startOf('month').toDate() : date.startOf('month').toJSDate();
      endDate = useDayjs ? date.endOf('month').toDate() : date.endOf('month').toJSDate();
    } else if (period === 'first') {
      startDate = useDayjs ? date.startOf('month').toDate() : date.startOf('month').toJSDate();
      endDate = useDayjs ? date.date(15).endOf('day').toDate() : date.set({ day: 15 }).endOf('day').toJSDate();
    } else {
      startDate = useDayjs ? date.date(16).startOf('day').toDate() : date.set({ day: 16 }).startOf('day').toJSDate();
      endDate = useDayjs ? date.endOf('month').toDate() : date.endOf('month').toJSDate();
    }

    return {
      startDate: Timestamp.fromDate(startDate),
      endDate: Timestamp.fromDate(endDate),
    };
  };

  return { options, getDates };
};