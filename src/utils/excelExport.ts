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
 * Exporta los registros de asistencia a un archivo Excel con formato amigable y filtrado.
 * Incluye una columna "¿Llegó tarde?" que se resalta en naranja si el usuario llegó tarde (esRetardo = true).
 *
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
    console.log('📊 [exportAsistenciasToExcel] Iniciando con', registros.length, 'registros');
    console.log('📊 [exportAsistenciasToExcel] Registros con permisos:', registros.filter(r => r.permisoDelDia).length);
    
    const { fechaInicio, fechaFin, usuarios, diasInhabiles = [] } = options;

    // Filtrar por rango de fechas
    const registrosFiltrados = registros.filter((record) => {
      const fecha = dayjs(record.timestamp);
      return fecha.isSameOrAfter(fechaInicio, 'day') && fecha.isSameOrBefore(fechaFin, 'day');
    });

    // Filtrar usuarios si es necesario
    let usuariosIds: string[] = [];
    if (usuarios === 'conRegistros') {
      usuariosIds = Array.from(new Set(registrosFiltrados.map(r => r.userId)));
    }

    // Procesar y ordenar datos
    const data = registrosFiltrados
      .filter(record => usuarios === 'todos' || usuariosIds.includes(record.userId))
      .sort((a, b) => {
        const nombreA = (a.userData?.nombre || '').toLowerCase();
        const nombreB = (b.userData?.nombre || '').toLowerCase();
        if (nombreA !== nombreB) return nombreA.localeCompare(nombreB);
        return dayjs(a.timestamp).valueOf() - dayjs(b.timestamp).valueOf();
      })
      .map((record) => {
        const entrada = record.chequeos.find(c => c.tipo === 'entrada');
        const salida = record.chequeos.find(c => c.tipo === 'salida');
        const inicioComida = record.chequeos.find(c => c.tipo === 'inicioComida');
        const finComida = record.chequeos.find(c => c.tipo === 'finComida');

        const fecha = dayjs(record.timestamp);
        const fechaStr = fecha.format('DD/MM/YYYY');
        const fechaISO = fecha.format('YYYY-MM-DD');
        const diaSemana = fecha.day();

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
        const trajoUniforme = record.trajoUniforme === true;

        // Información de permisos con debugging
        const permiso = record.permisoDelDia;
        console.log('🔍 [Excel] Procesando registro:', {
          nombre: record.userData?.nombre,
          tienePermiso: !!permiso,
          permiso: permiso
        });
        
        const tienePermiso = !!permiso;
        const tipoPermiso = permiso?.tipo || '';
        const duracionPermiso = permiso?.esMedioDia ? 'Medio día' : (tienePermiso ? 'Día completo' : '');
        const horariosPermiso = permiso?.esMedioDia && permiso.horaInicio && permiso.horaFin 
          ? `${permiso.horaInicio} - ${permiso.horaFin}` 
          : '';
        const folioPermiso = permiso?.folio || '';
        const motivoPermiso = permiso?.motivo || '';

        return {
          'Nombre Completo': record.userData?.nombre || '',
          'Fecha': fechaColumna,
          'Tiene Permiso': tienePermiso ? 'Sí' : 'No',
          'Tipo de Permiso': tipoPermiso,
          'Duración Permiso': duracionPermiso,
          'Horarios Permiso': horariosPermiso,
          'Folio Permiso': folioPermiso,
          'Motivo Permiso': motivoPermiso,
          'Entrada': horaEntrada,
          '¿Llegó tarde?': llegoTarde ? 'Sí' : 'No', 
          '¿Trajo uniforme?': trajoUniforme ? 'Sí' : 'No', 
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

    // Crear hoja de cálculo
    const worksheet = XLSX.utils.json_to_sheet(data, { header: Object.keys(data[0] || {}) });

    // Estilos para diferentes tipos de celdas
    const estiloNaranja = {
      font: { color: { rgb: 'D35400' }, bold: true },
      fill: { fgColor: { rgb: 'FDEBD0' } }, // Fondo naranja claro
    };

    const estiloVerde = {
      font: { color: { rgb: '27AE60' }, bold: true },
      fill: { fgColor: { rgb: 'D5F4E6' } }, // Fondo verde claro
    };

    // Aplicar estilos
    const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
    for (let R = range.s.r + 1; R <= range.e.r; R++) {
      // Estilo para "¿Llegó tarde?" (columna 9, índice 8)
      const cellRefTarde = XLSX.utils.encode_cell({ c: 9, r: R });
      if (worksheet[cellRefTarde] && worksheet[cellRefTarde].v === 'Sí') {
        worksheet[cellRefTarde].s = estiloNaranja;
      }

      // Estilo para "Tiene Permiso" (columna 3, índice 2)
      const cellRefPermiso = XLSX.utils.encode_cell({ c: 2, r: R });
      if (worksheet[cellRefPermiso] && worksheet[cellRefPermiso].v === 'Sí') {
        worksheet[cellRefPermiso].s = estiloVerde;
      }
    }

    // Ajustar anchos de columna
    worksheet['!cols'] = [
      { wch: 25 }, // Nombre Completo
      { wch: 12 }, // Fecha
      { wch: 12 }, // Tiene Permiso
      { wch: 20 }, // Tipo de Permiso
      { wch: 15 }, // Duración Permiso
      { wch: 15 }, // Horarios Permiso
      { wch: 12 }, // Folio Permiso
      { wch: 30 }, // Motivo Permiso
      { wch: 10 }, // Entrada
      { wch: 12 }, // ¿Llegó tarde?
      { wch: 15 }, // ¿Trajo uniforme?
      { wch: 20 }, // Ubicación Entrada
      { wch: 15 }, // Inicio comida
      { wch: 15 }, // Fin comida
      { wch: 10 }, // Salida
      { wch: 20 }, // Ubicación Salida
      { wch: 15 }, // Tiempo de Comida
      { wch: 15 }, // Total de Horas
      { wch: 30 }, // Comentario
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Asistencias');
    const defaultFilename = `asistencias_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx`;
    XLSX.writeFile(workbook, filename || defaultFilename, { cellStyles: true });
  } catch (error) {
    console.error('Error al exportar a Excel:', error);
    throw new Error('No se pudo exportar el archivo Excel');
  }
};

/**
 * Exporta los registros de asistencia de campo a un archivo Excel con formato amigable y filtrado.
 * Incluye conteo de retardos, pero no resalta por entrada tardía (opcional).
 *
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

    const registrosFiltrados = registros.filter((record) => {
      const fecha = dayjs(record.timestamp);
      return fecha.isSameOrAfter(fechaInicio, 'day') && fecha.isSameOrBefore(fechaFin, 'day');
    });

    let usuariosIds: string[] = [];
    if (usuarios === 'conRegistros') {
      usuariosIds = Array.from(new Set(registrosFiltrados.map(r => r.userId)));
    }

    const data = registrosFiltrados
      .filter(record => usuarios === 'todos' || usuariosIds.includes(record.userId))
      .sort((a, b) => {
        const nombreA = (a.userData?.nombre || '').toLowerCase();
        const nombreB = (b.userData?.nombre || '').toLowerCase();
        if (nombreA !== nombreB) return nombreA.localeCompare(nombreB);
        return dayjs(a.timestamp).valueOf() - dayjs(b.timestamp).valueOf();
      })
      .map((record) => {
        const entrada1 = record.chequeos.find(c => c.tipo === 'entrada1');
        const salida1 = record.chequeos.find(c => c.tipo === 'salida1');
        const entrada2 = record.chequeos.find(c => c.tipo === 'entrada2');
        const salida2 = record.chequeos.find(c => c.tipo === 'salida2');

        const fecha = dayjs(record.timestamp);
        const fechaStr = fecha.format('DD/MM/YYYY');
        const fechaISO = fecha.format('YYYY-MM-DD');
        const diaSemana = fecha.day();

        let fechaColumna = fechaStr;
        if (diasInhabiles.includes(fechaISO)) {
          fechaColumna = `INHABIL (${fechaStr})`;
        } else if (diaSemana === 0) {
          fechaColumna = 'DOMINGO';
        }

        const horaEntrada1 = formatHora(entrada1?.fecha);
        const ubicacionEntrada1 = entrada1?.ubicacionNombre || '';
        const horaSalida1 = formatHora(salida1?.fecha);
        const ubicacionSalida1 = salida1?.ubicacionNombre || '';
        const horaEntrada2 = formatHora(entrada2?.fecha);
        const ubicacionEntrada2 = entrada2?.ubicacionNombre || '';
        const horaSalida2 = formatHora(salida2?.fecha);
        const ubicacionSalida2 = salida2?.ubicacionNombre || '';

        let tiempoTurno1 = 0;
        let tiempoTurno2 = 0;
        if (entrada1 && salida1) tiempoTurno1 = salida1.fecha.getTime() - entrada1.fecha.getTime();
        if (entrada2 && salida2) tiempoTurno2 = salida2.fecha.getTime() - entrada2.fecha.getTime();

        const totalHoras = formatTiempo(tiempoTurno1 + tiempoTurno2) || '';

        const retardos = record.chequeos.filter(c => c.esRetardo === true).length;
        

        return {
          'Nombre Completo': record.userData?.nombre || '',
          'Fecha': fechaColumna,
          'Entrada 1': horaEntrada1,
          'Retardo': entrada1?.esRetardo ? 'Sí' : 'No',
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
    worksheet['!cols'] = [
      { wch: 25 }, { wch: 12 }, { wch: 10 }, { wch: 20 },
      { wch: 10 }, { wch: 20 }, { wch: 10 }, { wch: 20 },
      { wch: 10 }, { wch: 20 }, { wch: 15 }, { wch: 10 }, { wch: 30 }
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Asistencias Campo');
    const defaultFilename = `asistencias_campo_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx`;
    XLSX.writeFile(workbook, filename || defaultFilename);
  } catch (error) {
    console.error('Error al exportar a Excel:', error);
    throw new Error('No se pudo exportar el archivo Excel');
  }
};