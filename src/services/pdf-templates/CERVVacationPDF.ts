import jsPDF from 'jspdf';
import { SolicitudVacacionPermiso } from '../../types/SolicitudVacacionesPermisos';
import { User } from '../../types/User';

export class CERVVacationPDF {
  static async generarConstancia(
    solicitud: SolicitudVacacionPermiso,
    empleado: User,
    puestoNombre: string,
    areaNombre?: string
  ): Promise<void> {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    let y = 40; // espacio para membrete

    const MESES = [
      'ENERO',
      'FEBRERO',
      'MARZO',
      'ABRIL',
      'MAYO',
      'JUNIO',
      'JULIO',
      'AGOSTO',
      'SEPTIEMBRE',
      'OCTUBRE',
      'NOVIEMBRE',
      'DICIEMBRE',
    ];

    const toDate = (value: any): Date => {
      return value instanceof Date ? value : new Date(value);
    };

    const formatFechaLarga = (date: Date): string => {
      const dia = date.getDate();
      const mes = MESES[date.getMonth()] || '';
      const anio = date.getFullYear();
      return `${dia} DE ${mes} DEL ${anio}`;
    };

    // Membrete / marca de agua
    try {
      // Archivo ubicado en public/cerv-membrete.webp
      const watermarkUrl = '/cerv-membrete.webp';
      doc.addImage(watermarkUrl, 'WEBP', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
    } catch {
      // Si falla la imagen, seguimos solo con texto
    }

    // jsPDF no incluye Arial nativo, usamos Helvetica que es equivalente
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);

    const fechaInicio = toDate(solicitud.fechaInicio);
    const fechaFin = toDate(solicitud.fechaFin);

    // Encabezado con fecha completa (alineado a la derecha)
    const encabezadoFecha = formatFechaLarga(fechaInicio);
    doc.text(`OAXACA DE JUÁREZ, OAXACA ${encabezadoFecha}`, pageWidth - margin, y, { align: 'right' });
    y += 10;

    // Líneas de EMPRESA y ASUNTO alineadas a la derecha, con solo la etiqueta en negritas
    const empresaLabel = 'EMPRESA:';
    const empresaValor = 'CERV -CONTROL EMPRESARIAL DE RECURSOS VANGUARDISTAS';
    const asuntoLabel = 'ASUNTO:';
    const asuntoValor = 'CONSTANCIA DE AUTORIZACIÓN DE VACACIONES';

    const empresaLabelWidth = doc.getTextWidth(empresaLabel);
    const empresaValorWidth = doc.getTextWidth(` ${empresaValor}`);
    const empresaTotalWidth = empresaLabelWidth + empresaValorWidth;
    const empresaStartX = pageWidth - margin - empresaTotalWidth;

    doc.setFont('helvetica', 'bold');
    doc.text(empresaLabel, empresaStartX, y);
    doc.setFont('helvetica', 'normal');
    doc.text(` ${empresaValor}`, empresaStartX + empresaLabelWidth, y);
    y += 8;

    const asuntoLabelWidth = doc.getTextWidth(asuntoLabel);
    const asuntoValorWidth = doc.getTextWidth(` ${asuntoValor}`);
    const asuntoTotalWidth = asuntoLabelWidth + asuntoValorWidth;
    const asuntoStartX = pageWidth - margin - asuntoTotalWidth;

    doc.setFont('helvetica', 'bold');
    doc.text(asuntoLabel, asuntoStartX, y);
    doc.setFont('helvetica', 'normal');
    doc.text(` ${asuntoValor}`, asuntoStartX + asuntoLabelWidth, y);
    y += 12;

    doc.setFont('helvetica', 'bold');
    doc.text('A QUIEN CORRESPONDA', margin, y);
    y += 10;

    doc.setFont('helvetica', 'normal');

    const nombreColaborador = empleado.nombre || 'NOMBRE DEL COLABORADOR';
    const areaTexto = areaNombre || '___________';
    const puestoTexto = puestoNombre || '__________ (PUESTO DEL COLABORADOR)';

    const parrafo1 =
      'EL QUE SUSCRIBE CP. RICARDO AQUINO ALVARADO, REPRESENTANTE LEGAL DE CERV -CONTROL EMPRESARIAL DE RECURSOS VANGUARDISTAS, POR ESTE CONDUCTO SE OFRECE LA AUTORIZACIÓN DE SUS VACACIONES SOLICITADAS:';

    // Texto dinámico para rango de fechas y número de días
    const diasBase =
      (solicitud as any).diasAprobados ??
      solicitud.diasSolicitados ??
      (solicitud.diasIndividuales?.length ?? 1);

    let textoDias: string;
    if (solicitud.esMedioDia) {
      textoDias = '0.5 DÍAS';
    } else if (diasBase === 1) {
      textoDias = '1 DÍA';
    } else {
      textoDias = `${diasBase} DÍAS`;
    }

    const ORDINAL_PERIODO: Record<number, string> = {
      1: 'PRIMER',
      2: 'SEGUNDO',
      3: 'TERCER',
      4: 'CUARTO',
      5: 'QUINTO',
      6: 'SEXTO',
      7: 'SÉPTIMO',
      8: 'OCTAVO',
      9: 'NOVENO',
      10: 'DÉCIMO',
    };

    const getPeriodoOrdinal = (n: number): string => ORDINAL_PERIODO[n] ?? `${n}°`;

    const periodosAsignadosRaw = Array.isArray((solicitud as any).periodosAsignados)
      ? (solicitud as any).periodosAsignados
      : [];
    const periodosAsignados = periodosAsignadosRaw
      .filter((p: any) => typeof p === 'number' && Number.isFinite(p))
      .sort((a: number, b: number) => a - b);

    const periodoVacacionalLabel = (solicitud as any).periodoVacacionalLabel as string | undefined;
    const labelsDesdePeriodos = periodosAsignados.map(getPeriodoOrdinal);
    const labelsDesdeCampo = typeof periodoVacacionalLabel === 'string' && periodoVacacionalLabel.trim()
      ? periodoVacacionalLabel.split('+').map(s => s.trim()).filter(Boolean)
      : [];
    const labels = (labelsDesdePeriodos.length > 0 ? labelsDesdePeriodos : labelsDesdeCampo);

    const periodoFrase = labels.length > 1
      ? ` DE SUS ${labels.join(' Y ')} PERÍODOS`
      : labels.length === 1
        ? ` DE SU ${labels[0]} PERÍODO`
        : ' DE SU _____ PERÍODO';

    const textoTotal = `${textoDias}${periodoFrase}`;

    let textoPeriodo: string;

    if (solicitud.esMedioDia) {
      const turnoTexto = solicitud.tipoMedioDia === 'TARDE'
        ? 'TURNO VESPERTINO (2:00 PM - 6:00 PM)'
        : 'TURNO MATUTINO (9:00 AM - 1:00 PM)';

      textoPeriodo = `SE HA AUTORIZADO MEDIO DÍA (0.5 DÍAS) EN ${turnoTexto} EL DÍA ${formatFechaLarga(
        fechaInicio
      )}, SIENDO UN TOTAL DE ${textoTotal}.`;
    } else if (solicitud.diasIndividuales && solicitud.diasIndividuales.length > 0) {
      const fechas = solicitud.diasIndividuales
        .filter((d) => !!d)
        .map((d) => toDate(d))
        .sort((a, b) => a.getTime() - b.getTime());

      if (fechas.length === 1) {
        textoPeriodo = `SE HA AUTORIZADO EL DÍA ${formatFechaLarga(fechas[0])}, SIENDO UN TOTAL DE ${textoTotal}.`;
      } else {
        const partes = fechas.map((d) => {
          const dia = d.getDate();
          const mes = MESES[d.getMonth()] || '';
          const anio = d.getFullYear();
          return `${dia} DE ${mes} DEL ${anio}`;
        });
        textoPeriodo = `SE HAN AUTORIZADO LOS DÍAS ${partes.join(', ')}, SIENDO UN TOTAL DE ${textoTotal}.`;
      }
    } else {
      if (fechaInicio.toDateString() === fechaFin.toDateString()) {
        textoPeriodo = `SE HA AUTORIZADO EL DÍA ${formatFechaLarga(fechaInicio)}, SIENDO UN TOTAL DE ${textoTotal}.`;
      } else {
        textoPeriodo = `SE HAN AUTORIZADO LOS DÍAS A DISFRUTAR DEL DÍA ${formatFechaLarga(
          fechaInicio
        )} AL ${formatFechaLarga(fechaFin)}, SIENDO UN TOTAL DE ${textoTotal}.`;
      }
    }

    const parrafo3 =
      `QUIEN DESEMPEÑA EL CARGO DE ${puestoTexto} EN EL ÁREA DE ${areaTexto}. ${textoPeriodo}`;

    const parrafo4 =
      'SIN MÁS POR EL MOMENTO, SE EXTIENDE LA PRESENTE, EL LUGAR Y FECHA SEÑALADOS AL MARGEN SUPERIOR DERECHO, PARA LOS EFECTOS QUE LA INTERESADA ASÍ CONVENGA.';

    const writeParagraph = (text: string) => {
      const maxWidth = pageWidth - margin * 2;
      const lineHeight = 5;

      const words = text.split(' ').filter((w) => w.length > 0);
      const lines: string[] = [];
      let currentLine = '';

      for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        const testWidth = doc.getTextWidth(testLine);
        if (testWidth > maxWidth && currentLine) {
          lines.push(currentLine);
          currentLine = word;
        } else {
          currentLine = testLine;
        }
      }

      if (currentLine) {
        lines.push(currentLine);
      }

      lines.forEach((lineText, index) => {
        const isLast = index === lines.length - 1;
        const lineWords = lineText.split(' ');

        if (isLast || lineWords.length === 1) {
          doc.text(lineText, margin, y);
        } else {
          const lineWidth = doc.getTextWidth(lineText);
          const spaceCount = lineWords.length - 1;
          const extraSpace = (maxWidth - lineWidth) / spaceCount;

          let x = margin;
          lineWords.forEach((word, i) => {
            doc.text(word, x, y);
            if (i < lineWords.length - 1) {
              x += doc.getTextWidth(word + ' ') + extraSpace;
            }
          });
        }

        y += lineHeight;
      });

      y += 4;
    };

    writeParagraph(parrafo1);
    doc.setFont('helvetica', 'bold');
    doc.text(`C. ${nombreColaborador}`, pageWidth / 2, y, { align: 'center' });
    y += 10;
    doc.setFont('helvetica', 'normal');
    writeParagraph(parrafo3);
    writeParagraph(parrafo4);

    y += 20;

    doc.text('__________________________________________', pageWidth / 2, y, { align: 'center' });
    y += 6;
    doc.text(nombreColaborador, pageWidth / 2, y, { align: 'center' });

    y += 20;

    doc.setFont('helvetica', 'bold');
    doc.text('ATENTAMENTE', pageWidth / 2, y, { align: 'center' });
    y += 8;
    doc.text('LAE. KEVIN JOSÉ HERRERA GUERRERO', pageWidth / 2, y, { align: 'center' });
    y += 6;
    doc.text('JEFE DE RECURSOS HUMANOS', pageWidth / 2, y, { align: 'center' });
    y += 6;
    doc.text('CERV -CONTROL EMPRESARIAL DE RECURSOS VANGUARDISTAS', pageWidth / 2, y, { align: 'center' });

    doc.save(`constancia-vacaciones-cerv-${nombreColaborador}.pdf`);
  }
}
