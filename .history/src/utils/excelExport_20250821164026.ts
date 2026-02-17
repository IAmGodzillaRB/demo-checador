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

        let fechaColumna = fechaStr;
        if (diasInhabiles.includes(fechaISO)) {
          fechaColumna = `INHABIL (${fechaStr})`;
        } else if (diaSemana === 0) {
          fechaColumna = 'DOMINGO';
        }

        const horaEntrada = formatHora(entrada?.fecha);
        const ubicacionEntrada = entrada?.ubicacionNombre || record.ubicacionData?.nombre || '';
        const horaSalida = formatHora(salida?.fecha);
        const ubicacionSalida = salida?.ubicacionNombre || record.ubicacionData?.nombre || '';
        const horaInicioComida = formatHora(inicioComida?.fecha);
        const horaFinComida = formatHora(finComida?.fecha);

        let tiempoComida = '';
        if (inicioComida && finComida) {
          tiempoComida = formatTiempo(Math.abs(finComida.fecha.getTime() - inicioComida.fecha.getTime()));
        }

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

        // Determinar si llegó tarde
        const llegoTarde = entrada?.esRetardo === true;
        const valorRetardo = llegoTarde ? 'Sí' : 'No';

        return {
          'Nombre Completo': record.userData?.nombre || '',
          'Fecha': fechaColumna,
          'Entrada': horaEntrada,
          '¿Llegó tarde?': valorRetardo, // ← Nueva columna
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

    // Crear worksheet
    const worksheet = XLSX.utils.json_to_sheet(data, { skipHeader: false });

    // Definir estilos
    const estiloNaranja = {
      font: { color: { rgb: 'FF6600' }, bold: true },
      fill: { fgColor: { rgb: 'FFF3CF' } }, // Fondo naranja claro
    };

    // Aplicar estilos a celdas donde "¿Llegó tarde?" es "Sí"
    const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
    for (let rowNum = range.s.r + 1; rowNum <= range.e.r; rowNum++) {
      const cellAddress = XLSX.utils.encode_cell({ c: 3, r: rowNum }); // Columna D (índice 3)
      const cell = worksheet[cellAddress];
      if (cell && typeof cell.v === 'string' && cell.v === 'Sí') {
        cell.s = estiloNaranja;
      }
    }

    // Ajustar ancho de columnas
    const columnWidths = [
      { wch: 25 }, // Nombre Completo
      { wch: 12 }, // Fecha
      { wch: 10 }, // Entrada
      { wch: 12 }, // ¿Llegó tarde?
      { wch: 20 }, // Ubicación Entrada
      { wch: 15 }, // Inicio comida
      { wch: 15 }, // Fin comida
      { wch: 10 }, // Salida
      { wch: 20 }, // Ubicación Salida
      { wch: 15 }, // Tiempo de Comida
      { wch: 15 }, // Total de Horas
      { wch: 30 }, // Comentario
    ];
    worksheet['!cols'] = columnWidths;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Asistencias');
    const defaultFilename = `asistencias_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx`;
    XLSX.writeFile(workbook, filename || defaultFilename, { cellStyles: true });
  } catch (error) {
    console.error('Error al exportar a Excel:', error);
    throw new Error('No se pudo exportar el archivo Excel');
  }
};