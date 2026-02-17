// utils/excelExport.ts
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';
import { RegistroAsistenciaExtended, RegistroAsistenciaCampo } from '../types/RegistroAsistencia';

dayjs.extend(isSameOrAfter);
dayjs.extend(isSameOrBefore);

interface ExportOptions {
  fechaInicio: dayjs.Dayjs;
  fechaFin: dayjs.Dayjs;
  usuarios: 'todos' | 'conRegistros';
  diasInhabiles?: string[];
}

function formatHora(date?: Date): string {
  if (!date) return '';
  return dayjs(date).format('h:mm a');
}

function formatTiempo(ms: number): string {
  if (!ms || ms <= 0) return '';
  const totalMinutes = Math.floor(ms / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  let result = '';
  if (hours > 0) result += `${hours} hora${hours > 1 ? 's' : ''}`;
  if (hours > 0 && minutes > 0) result += ' ';
  if (minutes > 0) result += `${minutes} minuto${minutes > 1 ? 's' : ''}`;
  return result.trim();
}

/**
 * Exporta los registros de asistencia a un archivo Excel con formato amigable y filtrado
 * @param registros - Array de registros de asistencia a exportar
 * @param options - Opciones de exportación (rango de fechas, usuarios, días inhábiles)
 * @param filename - Nombre del archivo (opcional)
 */
export const exportAsistenciasToExcel = (
  registros: RegistroAsistenciaExtended[],
  options: ExportOptions,
  filename?: string
): void => {
  try {
    const { fechaInicio, fechaFin, usuarios, diasInhabiles = [] } = options;
    // Filtrar por rango de fechas (incluir ambos extremos)
    const registrosFiltrados = registros.filter((record) => {
      const fecha = dayjs(record.timestamp);
      return fecha.isSameOrAfter(fechaInicio, 'day') && fecha.isSameOrBefore(fechaFin, 'day');
    });

    // Si solo usuarios con registros, filtrar
    let usuariosIds: string[] = [];
    if (usuarios === 'conRegistros') {
      usuariosIds = Array.from(new Set(registrosFiltrados.map(r => r.userId)));
    }

    // Agrupar y ordenar por usuario y fecha
    const data = registrosFiltrados
      .filter(record => usuarios === 'todos' || usuariosIds.includes(record.userId))
      .sort((a, b) => {
        // Primero por nombre de usuario, luego por fecha ascendente
        const nombreA = (a.userData?.nombre || '').toLowerCase();
        const nombreB = (b.userData?.nombre || '').toLowerCase();
        if (nombreA !== nombreB) return nombreA.localeCompare(nombreB);
        const fechaA = dayjs(a.timestamp).valueOf();
        const fechaB = dayjs(b.timestamp).valueOf();
        return fechaA - fechaB;
      })
      .map((record) => {
        const entrada = record.chequeos.find((c) => c.tipo === 'entrada');
        const salida = record.chequeos.find((c) => c.tipo === 'salida');
        const inicioComida = record.chequeos.find((c) => c.tipo === 'inicioComida');
        const finComida = record.chequeos.find((c) => c.tipo === 'finComida');

        // Fechas y horas
        const fecha = dayjs(record.timestamp);
        const fechaStr = fecha.format('DD/MM/YYYY');
        const fechaISO = fecha.format('YYYY-MM-DD');
        const diaSemana = fecha.day(); // 0 = domingo

        // Lógica de domingo e inhábil
        let fechaColumna = fechaStr;
        if (diasInhabiles.includes(fechaISO)) {
          fechaColumna = `INHABIL (${fechaStr})`;
        } else if (diaSemana === 0) {
          fechaColumna = 'DOMINGO';
        }

        // Horas y ubicaciones
        const horaEntrada = formatHora(entrada?.fecha);
        const ubicacionEntrada = entrada?.ubicacionNombre || record.ubicacionData?.nombre || '';
        const horaSalida = formatHora(salida?.fecha);
        const ubicacionSalida = salida?.ubicacionNombre || record.ubicacionData?.nombre || '';
        const horaInicioComida = formatHora(inicioComida?.fecha);
        const horaFinComida = formatHora(finComida?.fecha);

        // Tiempo de comida
        let tiempoComida = '';
        if (inicioComida && finComida) {
          tiempoComida = formatTiempo(Math.abs(finComida.fecha.getTime() - inicioComida.fecha.getTime()));
        }

        // Total de horas (entrada a salida menos comida)
        let totalHoras = '';
        if (entrada && salida) {
          let msDiff = salida.fecha.getTime() - entrada.fecha.getTime();
          if (inicioComida && finComida) {
            msDiff -= Math.abs(finComida.fecha.getTime() - inicioComida.fecha.getTime());
          }
          if (msDiff > 0) {
            totalHoras = formatTiempo(msDiff);
          }
        }

        return {
          'Nombre Completo': record.userData?.nombre || '',
          'Fecha': fechaColumna,
          'Entrada': horaEntrada,
          'Ubicación Entrada': ubicacionEntrada,
          'Inicio de comida': horaInicioComida,
          'Fin de comida': horaFinComida,
          'Salida': horaSalida,
          'Ubicación Salida': ubicacionSalida,
          'Tiempo de Comida': tiempoComida,
          'Total de Horas': totalHoras,
          'Comentario': record.comentario || '',
        };
      });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Asistencias');
    const defaultFilename = `asistencias_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx`;
    XLSX.writeFile(workbook, filename || defaultFilename);
  } catch (error) {
    console.error('Error al exportar a Excel:', error);
    throw new Error('No se pudo exportar el archivo Excel');
  }
};

/**
 * Exporta los registros de asistencia de campo a un archivo Excel con formato amigable y filtrado
 * @param registros - Array de registros de asistencia de campo a exportar
 * @param options - Opciones de exportación (rango de fechas, usuarios, días inhábiles)
 * @param filename - Nombre del archivo (opcional)
 */
export const exportAsistenciasCampoToExcel = (
  registros: RegistroAsistenciaCampo[],
  options: ExportOptions,
  filename?: string
): void => {
  try {
    const { fechaInicio, fechaFin, usuarios, diasInhabiles = [] } = options;
    // Filtrar por rango de fechas (incluir ambos extremos)
    const registrosFiltrados = registros.filter((record) => {
      const fecha = dayjs(record.timestamp);
      return fecha.isSameOrAfter(fechaInicio, 'day') && fecha.isSameOrBefore(fechaFin, 'day');
    });

    // Si solo usuarios con registros, filtrar
    let usuariosIds: string[] = [];
    if (usuarios === 'conRegistros') {
      usuariosIds = Array.from(new Set(registrosFiltrados.map(r => r.userId)));
    }

    // Agrupar y ordenar por usuario y fecha
    const data = registrosFiltrados
      .filter(record => usuarios === 'todos' || usuariosIds.includes(record.userId))
      .sort((a, b) => {
        // Primero por nombre de usuario, luego por fecha ascendente
        const nombreA = (a.userData?.nombre || '').toLowerCase();
        const nombreB = (b.userData?.nombre || '').toLowerCase();
        if (nombreA !== nombreB) return nombreA.localeCompare(nombreB);
        const fechaA = dayjs(a.timestamp).valueOf();
        const fechaB = dayjs(b.timestamp).valueOf();
        return fechaA - fechaB;
      })
      .map((record) => {
        const entrada1 = record.chequeos.find((c) => c.tipo === 'entrada1');
        const salida1 = record.chequeos.find((c) => c.tipo === 'salida1');
        const entrada2 = record.chequeos.find((c) => c.tipo === 'entrada2');
        const salida2 = record.chequeos.find((c) => c.tipo === 'salida2');

        // Fechas y horas
        const fecha = dayjs(record.timestamp);
        const fechaStr = fecha.format('DD/MM/YYYY');
        const fechaISO = fecha.format('YYYY-MM-DD');
        const diaSemana = fecha.day(); // 0 = domingo

        // Lógica de domingo e inhábil
        let fechaColumna = fechaStr;
        if (diasInhabiles.includes(fechaISO)) {
          fechaColumna = `INHABIL (${fechaStr})`;
        } else if (diaSemana === 0) {
          fechaColumna = 'DOMINGO';
        }

        // Horas y ubicaciones
        const horaEntrada1 = formatHora(entrada1?.fecha);
        const ubicacionEntrada1 = entrada1?.ubicacionNombre || '';
        const horaSalida1 = formatHora(salida1?.fecha);
        const ubicacionSalida1 = salida1?.ubicacionNombre || '';
        const horaEntrada2 = formatHora(entrada2?.fecha);
        const ubicacionEntrada2 = entrada2?.ubicacionNombre || '';
        const horaSalida2 = formatHora(salida2?.fecha);
        const ubicacionSalida2 = salida2?.ubicacionNombre || '';

        // Total de horas (suma de ambos turnos)
        let totalHoras = '';
        let tiempoTurno1 = 0;
        let tiempoTurno2 = 0;

        if (entrada1 && salida1) {
          tiempoTurno1 = salida1.fecha.getTime() - entrada1.fecha.getTime();
        }
        if (entrada2 && salida2) {
          tiempoTurno2 = salida2.fecha.getTime() - entrada2.fecha.getTime();
        }

        const tiempoTotal = tiempoTurno1 + tiempoTurno2;
        if (tiempoTotal > 0) {
          totalHoras = formatTiempo(tiempoTotal);
        }

        // Contar retardos
        const retardos = record.chequeos.filter(c => c.esRetardo === true).length;

        return {
          'Nombre Completo': record.userData?.nombre || '',
          'Fecha': fechaColumna,
          'Entrada 1': horaEntrada1,
          'Ubicación Entrada 1': ubicacionEntrada1,
          'Salida 1': horaSalida1,
          'Ubicación Salida 1': ubicacionSalida1,
          'Entrada 2': horaEntrada2,
          'Ubicación Entrada 2': ubicacionEntrada2,
          'Salida 2': horaSalida2,
          'Ubicación Salida 2': ubicacionSalida2,
          'Total de Horas': totalHoras,
          'Retardos': retardos,
          'Comentario': record.comentario || '',
        };
      });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Asistencias Campo');
    const defaultFilename = `asistencias_campo_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx`;
    XLSX.writeFile(workbook, filename || defaultFilename);
  } catch (error) {
    console.error('Error al exportar a Excel:', error);
    throw new Error('No se pudo exportar el archivo Excel');
  }
};