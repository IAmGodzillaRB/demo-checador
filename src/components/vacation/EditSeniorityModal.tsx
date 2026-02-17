import React from 'react';
import { Form, Button, Modal, DatePicker, InputNumber, Card, Row, Col, Alert, Typography, Statistic, Divider, message } from 'antd';
import { CalendarOutlined, UserOutlined, TrophyOutlined, ClockCircleOutlined, WarningOutlined, EditOutlined, UnorderedListOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { UserWithPuesto } from '../../hooks/useUsers';
import { vacationService } from '../../services/vacationService';
import { SolicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';
import DetallesDiasTomadosModal, { DetalleDiaTomado as DetalleDiaTomadoImport } from './DetallesDiasTomadosModal';

dayjs.extend(customParseFormat);
const { Text, Title } = Typography;

interface EditSeniorityModalProps {
  visible: boolean;
  user: UserWithPuesto | null;
  onClose: () => void;
  onSuccess: (updatedUser: UserWithPuesto) => void;
  calcularAntiguedad: (fechaIngreso: string | Date) => { años: number; meses: number; dias: number };
  calcularDiasVacaciones: (fechaIngreso: string | Date) => number;

}

// Usar el tipo importado
type DetalleDiaTomado = DetalleDiaTomadoImport;

interface PeriodoVacaciones {
  año: number;
  diasPorAño: number;
  finAñoLaboral: string;
  fechaVencimiento: string;
  estaVencido: boolean;
  diasUsados: number;
  diasTomados: number;
  detallesDiasTomados: DetalleDiaTomado[];
  esAnteriorA2022?: boolean;
  vacacionesProporcionales?: {
    disponibleA6Meses: number;
    fechaDisponibilidad6Meses: string;
    usadosAntesDel6Meses: number;
    usadosEntre6MesesYAño: number;
  };
  esProporcional?: boolean;
}

type ResultadoAsignacionVacacionesAprobadas = {
  diasTomados: { [key: number]: number };
  detalles: { [key: number]: DetalleDiaTomado[] };
  mensaje?: string;
  solicitudesProcesadas?: any[];
  solicitudesPorPeriodo?: { [key: number]: any[] };
  solicitudesAsignadasIds?: string[];
};

const EditSeniorityModal: React.FC<EditSeniorityModalProps> = ({
  visible,
  user,
  onClose,
  onSuccess,
  calcularAntiguedad,
  calcularDiasVacaciones,
}) => {
  const [form] = Form.useForm();
  const watchedFechaIngreso = Form.useWatch('fechaIngreso', form);
  const lastUserIdRef = React.useRef<string | null>(null);
  const [periodosPersonalizados, setPeriodosPersonalizados] = React.useState<{[key: number]: number}>({});
  const [diasTomadosPorPeriodo, setDiasTomadosPorPeriodo] = React.useState<{[key: number]: number}>({});
  const [detallesPorPeriodo, setDetallesPorPeriodo] = React.useState<{[key: number]: DetalleDiaTomado[]}>({});
  const [datosVacacionesCargados, setDatosVacacionesCargados] = React.useState(false);
  const initialSnapshotRef = React.useRef<string | null>(null);
  const initialSnapshotUserIdRef = React.useRef<string | null>(null);
  const [modalDetallesVisible, setModalDetallesVisible] = React.useState(false);
  const [periodoSeleccionado, setPeriodoSeleccionado] = React.useState<number | null>(null);

  const [loading, setLoading] = React.useState(false);
  const [solicitudesProcesadas, setSolicitudesProcesadas] = React.useState<any[]>([]);
  const [modalSolicitudesVisible, setModalSolicitudesVisible] = React.useState(false);
  const [solicitudesPorPeriodo, setSolicitudesPorPeriodo] = React.useState<{[key: number]: any[]}>({});
  const [periodoSolicitudSeleccionado, setPeriodoSolicitudSeleccionado] = React.useState<number | null>(null);
  const [solicitudesYaProcesadas, setSolicitudesYaProcesadas] = React.useState<Set<string>>(new Set());
  const [autoAsignacionPendiente, setAutoAsignacionPendiente] = React.useState<null | {
    detalles: { [key: number]: DetalleDiaTomado[] };
    solicitudesAsignadasIds: string[];
  }>(null);
  const solicitudService = SolicitudVacacionesPermisosService.getInstance();

  // Función para limpiar el estado de solicitudes al cerrar
  const limpiarEstadoSolicitudes = () => {
    setSolicitudesProcesadas([]);
    setSolicitudesPorPeriodo({});
    setSolicitudesYaProcesadas(new Set());
  };

  // Helper para normalizar Timestamp de Firestore a dayjs
  const toDayjs = (value: any) => {
    if (value && typeof value === 'object' && typeof value.toDate === 'function') {
      return dayjs(value.toDate());
    }
    return value ? dayjs(value) : null;
  };

  // Helper para normalizar a Date (Firestore Timestamp, dayjs, string)
  const toDateSafe = (value: any): Date | null => {
    if (!value) return null;
    if (value instanceof Date) return value;
    if (value && typeof value === 'object') {
      if (typeof (value as any).toDate === 'function') return (value as any).toDate();

      if ('seconds' in value && 'nanoseconds' in value) {
        const ms = (value as any).seconds * 1000 + Math.floor((value as any).nanoseconds / 1e6);
        return new Date(ms);
      }
    }
    // fallback for string/number
    return new Date(value);
  };

  // Función para asignar automáticamente vacaciones aprobadas a períodos disponibles
  const asignarVacacionesAprobadas = async (userId: string): Promise<ResultadoAsignacionVacacionesAprobadas> => {
    try {
      console.log('🔄 [MODAL] Iniciando asignación automática de vacaciones aprobadas...');
      
      // Obtener todas las solicitudes aprobadas
      const todasLasSolicitudes = await solicitudService.getSolicitudesUsuario(userId, { estado: 'APROBADA' });
      
      if (!todasLasSolicitudes || todasLasSolicitudes.length === 0) {
        console.log('📝 [MODAL] No hay solicitudes aprobadas para asignar');
        return { diasTomados: {}, detalles: {}, mensaje: 'No hay solicitudes aprobadas para asignar' };
      }

      const asignadoPorSolicitud: Record<string, { fechas: Set<string>; maxSuffix: number; ambiguo: boolean; totalDiasAsignados: number }> = {};
      
      try {
        // Obtener los datos reales de vacaciones del usuario desde Firebase
        const datosVacaciones = await vacationService.getDatosVacaciones(userId);
        console.log('🔍 [MODAL] Datos completos de vacaciones:', datosVacaciones);
        
        // Verificar si existe un registro de solicitudes ya procesadas
        const solicitudesAsignadasGuardadas = datosVacaciones?.solicitudesAsignadas || [];
        console.log('🔍 [MODAL] Campo solicitudesAsignadas encontrado:', solicitudesAsignadasGuardadas);
        
        const solicitudesRealmenteAsignadas: string[] = [];
        if (datosVacaciones?.historial?.periodos && Array.isArray(datosVacaciones.historial.periodos)) {
          console.log('🔍 [MODAL] Revisando períodos del historial:', datosVacaciones.historial.periodos.length);
          datosVacaciones.historial.periodos.forEach((periodo: any, periodoIndex: number) => {
            console.log(`🔍 [MODAL] Período ${periodoIndex + 1} (año ${periodo.año}):`, periodo);
            if (periodo.detallesDiasTomados && Array.isArray(periodo.detallesDiasTomados)) {
              periodo.detallesDiasTomados.forEach((detalle: any, detalleIndex: number) => {
                console.log(`🔍 [MODAL] Detalle ${detalleIndex}:`, { id: detalle.id, comentarios: detalle.comentarios });
                if (detalle.id?.startsWith('auto-')) {
                  const idResto = String(detalle.id).slice('auto-'.length);
                  const solicitudId = idResto.split('-')[0];
                  if (solicitudId) {
                    console.log(`✅ [MODAL] Encontrada solicitud asignada: ${solicitudId}`);
                    solicitudesRealmenteAsignadas.push(solicitudId);

                    if (!asignadoPorSolicitud[solicitudId]) {
                      asignadoPorSolicitud[solicitudId] = { fechas: new Set<string>(), maxSuffix: 0, ambiguo: false, totalDiasAsignados: 0 };
                    }

                    const parts = idResto.split('-').slice(1);
                    parts.forEach((p) => {
                      const n = Number.parseInt(String(p), 10);
                      if (!Number.isNaN(n)) {
                        asignadoPorSolicitud[solicitudId].maxSuffix = Math.max(asignadoPorSolicitud[solicitudId].maxSuffix, n);
                      }
                    });

                    const anio = typeof detalle?.año === 'number' ? detalle.año : (typeof detalle?.anio === 'number' ? detalle.anio : undefined);
                    const mes = typeof detalle?.mes === 'number' ? detalle.mes : undefined;
                    const dias = Array.isArray(detalle?.diasSeleccionados) ? detalle.diasSeleccionados : [];
                    const totalDiasDetalle = typeof detalle?.totalDias === 'number'
                      ? detalle.totalDias
                      : (typeof detalle?.total === 'number' ? detalle.total : 0);
                    asignadoPorSolicitud[solicitudId].totalDiasAsignados += totalDiasDetalle;

                    const anioValido = typeof anio === 'number' && anio >= 1900 && anio <= 2100;
                    const mesValido = typeof mes === 'number' && mes >= 1 && mes <= 12;
                    const tieneAnioMes = anioValido && mesValido;

                    // Si el detalle viene con año/período (p.ej. año=5) o mes inválido, NO intentar mapear fechas,
                    // porque eso genera claves 1905-* y provoca reasignaciones/duplicados.
                    if (!tieneAnioMes && totalDiasDetalle > 0) {
                      asignadoPorSolicitud[solicitudId].ambiguo = true;
                    } else if (tieneAnioMes && dias.length > 0) {
                      dias.forEach((d: any) => {
                        const dd = Number.parseInt(String(d), 10);
                        if (!Number.isNaN(dd) && dd >= 1 && dd <= 31) {
                          const key = dayjs(new Date(anio, mes - 1, dd)).format('YYYY-MM-DD');
                          asignadoPorSolicitud[solicitudId].fechas.add(key);
                        }
                      });
                    } else if (totalDiasDetalle > 0) {
                      asignadoPorSolicitud[solicitudId].ambiguo = true;
                    }
                  }
                }
              });
            }
          });
        }
        
        console.log('🔍 [MODAL] Solicitudes guardadas en registro:', solicitudesAsignadasGuardadas);
        console.log('🔍 [MODAL] Solicitudes realmente asignadas:', solicitudesRealmenteAsignadas);

        solicitudesAsignadasGuardadas.forEach((solicitudId: string) => {
          if (!asignadoPorSolicitud[solicitudId]) {
            asignadoPorSolicitud[solicitudId] = { fechas: new Set<string>(), maxSuffix: 0, ambiguo: false, totalDiasAsignados: 0 };
          }
        });

        const solicitudesALimpiar = solicitudesAsignadasGuardadas.filter(id => !solicitudesRealmenteAsignadas.includes(id));
        if (solicitudesALimpiar.length > 0) {
          console.log('🧹 [MODAL] Limpiando solicitudes que ya no están asignadas:', solicitudesALimpiar);
          solicitudesALimpiar.forEach((id) => {
            delete asignadoPorSolicitud[id];
          });
        }

        console.log('📋 [MODAL] Solicitudes ya asignadas en Firebase:', Object.keys(asignadoPorSolicitud));
      } catch (error) {
        console.warn('⚠️ [MODAL] Error al verificar solicitudes ya asignadas:', error);
      }

      console.log('🔍 [MODAL] Solicitudes ya asignadas en Firebase:', Object.keys(asignadoPorSolicitud));
      console.log('🔍 [MODAL] Solicitudes ya procesadas en sesión:', Array.from(solicitudesYaProcesadas));

      const faltantesPorSolicitud: Record<string, Date[]> = {};
      const solicitudesAsignacionAmbigua: Array<{ id: string; folio?: string }> = [];

      const obtenerFechasAprobadas = (solicitud: any): Date[] => {
        const esDateValida = (d: Date | null): d is Date => {
          return d instanceof Date && !Number.isNaN(d.getTime());
        };

        const fa = (solicitud as any).fechasAprobadas;
        if (Array.isArray(fa) && fa.length > 0) {
          return fa
            .map((x: any) => toDateSafe(x))
            .filter(esDateValida);
        }
        const di = (solicitud as any).diasIndividuales;
        if (Array.isArray(di) && di.length > 0) {
          return di
            .map((x: any) => toDateSafe(x))
            .filter(esDateValida);
        }
        return [];
      };

      // Filtrar solo las solicitudes que NO han sido procesadas aún (ni en Firebase ni en sesión)
      const solicitudesAprobadas = todasLasSolicitudes.filter(solicitud => 
        solicitud.tipo === 'VACACIONES' &&
        !solicitudesYaProcesadas.has(solicitud.id) &&
        (() => {
          const info = asignadoPorSolicitud[solicitud.id];
          if (!info) return true;

          if (info.ambiguo) {
            solicitudesAsignacionAmbigua.push({ id: solicitud.id, folio: (solicitud as any).folio });
            return false;
          }

          const fechasAprobadas = obtenerFechasAprobadas(solicitud);
          if (fechasAprobadas.length === 0) return false;

          const faltantes = fechasAprobadas.filter((f: Date) => {
            const key = dayjs(f).format('YYYY-MM-DD');
            return !info.fechas.has(key);
          });
          if (faltantes.length > 0) {
            faltantesPorSolicitud[solicitud.id] = faltantes;
            return true;
          }
          return false;
        })()
      );

      console.log('🔍 [MODAL] Total solicitudes aprobadas:', todasLasSolicitudes.length);
      console.log('🔍 [MODAL] Solicitudes ya procesadas en sesión:', solicitudesYaProcesadas.size);
      console.log('🔍 [MODAL] Solicitudes ya asignadas en Firebase:', Object.keys(asignadoPorSolicitud).length);
      console.log('🔍 [MODAL] Solicitudes nuevas a procesar:', solicitudesAprobadas.length);

      // Debug detallado de cada solicitud
      todasLasSolicitudes.forEach(solicitud => {
        if (solicitud.tipo === 'VACACIONES') {
          const yaEnSesion = solicitudesYaProcesadas.has(solicitud.id);
          const yaEnFirebase = asignadoPorSolicitud[solicitud.id] !== undefined;
          console.log(`📋 [MODAL] Solicitud ${solicitud.id}: sesión=${yaEnSesion}, firebase=${yaEnFirebase}, folio=${solicitud.folio}`);
        }
      });

      if (solicitudesAprobadas.length === 0) {
        console.log('✅ [MODAL] Todas las solicitudes ya han sido procesadas');
        const avisoAmbiguas = solicitudesAsignacionAmbigua.length > 0
          ? ` Se detectaron solicitudes ya asignadas sin días específicos en historial (auto- sin diasSeleccionados). No se reasignaron para evitar doble descuento: ${solicitudesAsignacionAmbigua.map(s => s.folio ? `#${s.folio}` : s.id).join(', ')}. Recomendación: revertir/eliminar auto-{solicitudId}* de esas solicitudes y volver a asignar.`
          : '';
        return { diasTomados: {}, detalles: {}, mensaje: `Todas las solicitudes de vacaciones ya han sido asignadas anteriormente.${avisoAmbiguas}` };
      }

      // Calcular días totales aprobados
      let diasTotalesAprobados = 0;
      const detallesVacaciones: DetalleDiaTomado[] = [];
      
      solicitudesAprobadas.forEach((solicitud, index) => {
        if (solicitud.tipo === 'VACACIONES') {
          console.log('🔍 [MODAL] Procesando solicitud completa:', solicitud);
          console.log('🔍 [MODAL] Campos específicos:', {
            id: solicitud.id,
            folio: solicitud.folio,
            numeroFolio: (solicitud as any).numeroFolio,
            folioNumero: (solicitud as any).folioNumero,
            diasSolicitados: solicitud.diasSolicitados,
            diasIndividuales: solicitud.diasIndividuales,
            diasSeleccionados: (solicitud as any).diasSeleccionados,
            fechas: (solicitud as any).fechas,
            fechasSeleccionadas: (solicitud as any).fechasSeleccionadas,
            fechaInicio: solicitud.fechaInicio,
            fechaFin: solicitud.fechaFin
          });
          
          const faltantes = faltantesPorSolicitud[solicitud.id];

          const diasDeSolicitud = Array.isArray(faltantes) && faltantes.length > 0
            ? faltantes.length
            : (solicitud as any).esAprobacionParcial && typeof (solicitud as any).diasAprobados === 'number'
              ? (solicitud as any).diasAprobados
              : (solicitud as any).esMedioDia
                ? 0.5
                : (solicitud.diasSolicitados || 0);

          diasTotalesAprobados += diasDeSolicitud;
          
          // Crear detalle para cada solicitud con información completa
          const fechaInicio = toDayjs(solicitud.fechaInicio) || dayjs(solicitud.fechaInicio);
          const fechaFin = toDayjs(solicitud.fechaFin) || dayjs(solicitud.fechaFin);
          
          let diasSeleccionados: number[] = [];

          // Intentar múltiples campos posibles para días específicos
          const camposDias = [
            (solicitud as any).diasIndividuales,
            (solicitud as any).diasSeleccionados, 
            (solicitud as any).fechas,
            (solicitud as any).dias,
            (solicitud as any).fechasSeleccionadas
          ];
          
          let diasEspecificos: any[] = [];
          for (const campo of camposDias) {
            if (campo && Array.isArray(campo) && campo.length > 0) {
              diasEspecificos = campo;
              console.log(' [MODAL] Encontrado campo de días específicos:', campo);
              break;
            }
          }
          
          if (Array.isArray(faltantes) && faltantes.length > 0) {
            diasSeleccionados = faltantes
              .map((d: Date) => dayjs(d).date())
              .filter((dia: number) => !isNaN(dia) && dia > 0 && dia <= 31);
          } else if (diasEspecificos.length > 0) {
            // Usar los días específicos de la solicitud
            diasSeleccionados = diasEspecificos.map((dia: any) => {
              const raw = (dia && typeof dia === 'object' && 'fecha' in dia) ? (dia as any).fecha : dia;
              const dt = toDateSafe(raw);
              if (dt) {
                return dayjs(dt).date();
              }
              if (typeof raw === 'string' && dayjs(raw).isValid()) {
                return dayjs(raw).date();
              }
              return typeof raw === 'number' ? raw : parseInt(raw);
            }).filter((dia: number) => !isNaN(dia) && dia > 0 && dia <= 31);
          } else {
            // Fallback: usar diasSolicitados para calcular días consecutivos desde fechaInicio
            const diasConsecutivos = solicitud.diasSolicitados || 1;
            let fechaActual = fechaInicio;
            
            let diasAgregados = 0;
            
            while (diasAgregados < diasConsecutivos && fechaActual.isSameOrBefore(fechaFin)) {
              // Solo agregar días laborables (lunes a viernes)
              if (fechaActual.day() !== 0 && fechaActual.day() !== 6) {
                diasSeleccionados.push(fechaActual.date());
                diasAgregados++;
              }
              fechaActual = fechaActual.add(1, 'day');
            }
            console.log('📅 [MODAL] Calculando días laborables limitados por diasSolicitados:', diasSeleccionados);
          }
          
          // Validación final: si no tenemos días, usar al menos el primer día del rango
          if (diasSeleccionados.length === 0) {
            diasSeleccionados = [fechaInicio.date()];
            console.log('⚠️ [MODAL] No se encontraron días específicos, usando primer día del rango:', diasSeleccionados);
          }
          
          const infoAsignado = asignadoPorSolicitud[solicitud.id];
          const baseAutoId = infoAsignado ? `auto-${solicitud.id}-${infoAsignado.maxSuffix + 1}` : `auto-${solicitud.id}`;

          detallesVacaciones.push({
            numero: index + 1,
            año: fechaInicio.year(),
            mes: fechaInicio.month() + 1,
            diasSeleccionados,
            quincena: Math.floor((fechaInicio.month()) * 2) + (fechaInicio.date() <= 15 ? 1 : 2),
            totalDias: diasDeSolicitud || diasSeleccionados.length,
            esMedioDia: (solicitud as any).esMedioDia,
            tipoMedioDia: (solicitud as any).tipoMedioDia,
            comentarios: `Folio: #${
              solicitud.folio || 
              (solicitud as any).numeroFolio || 
              (solicitud as any).folioNumero || 
              solicitud.id.substring(0, 8)
            }`,
            id: baseAutoId
          });
        }
      });

      console.log('📊 [MODAL] Total días aprobados a asignar:', diasTotalesAprobados);
      
      if (diasTotalesAprobados === 0) {
        return { diasTomados: {}, detalles: {}, mensaje: 'No hay días aprobados para asignar' };
      }

      // Asignar a períodos con disponibilidad (primero vencidos, luego vigentes)
      const diasTomadosCalculados: {[key: number]: number} = {};
      const detallesPorPeriodoCalculados: {[key: number]: DetalleDiaTomado[]} = {};
      const solicitudesPorPeriodoCalculadas: {[key: number]: any[]} = {};
      let diasRestantes = diasTotalesAprobados;

      const restantePorDetalle: { [id: string]: number } = {};
      const cursorPorDetalle: { [id: string]: number } = {};
      const partesPorDetalle: { [id: string]: number } = {};
      detallesVacaciones.forEach((d: any) => {
        restantePorDetalle[d.id] = typeof d?.totalDias === 'number' ? d.totalDias : 0;
        cursorPorDetalle[d.id] = 0;
        partesPorDetalle[d.id] = 0;
      });

      let idxDetalle = 0;

      // Obtener períodos ordenados por prioridad (vencidos primero)
      if (!user?.fechaIngreso) {
        console.error('❌ [MODAL] No hay fecha de ingreso del usuario');
        return { diasTomados: {}, detalles: {}, mensaje: 'No hay fecha de ingreso del usuario' };
      }
      
      const fechaIngreso = dayjs(toDateSafe(user.fechaIngreso));
      const antiguedad = calcularAntiguedad(toDateSafe(user.fechaIngreso) as Date);
      const now = dayjs();
      
      // Crear períodos manualmente basándose en la lógica existente
      const periodos: any[] = [];
      
      for (let año = 1; año <= antiguedad.años + 1; año++) {
        // Usar la tabla correcta según la LFT Art. 76
        let diasPorAño;
        if (periodosPersonalizados[año]) {
          diasPorAño = periodosPersonalizados[año];
        } else {
          // Tabla estándar LFT: 6,8,10,12,14,16,18,20,22
          if (año === 1) diasPorAño = 6;
          else if (año === 2) diasPorAño = 8;
          else if (año === 3) diasPorAño = 10;
          else if (año === 4) diasPorAño = 12;
          else if (año === 5) diasPorAño = 14;
          else if (año === 6) diasPorAño = 16;
          else if (año === 7) diasPorAño = 18;
          else if (año === 8) diasPorAño = 20;
          else diasPorAño = 22;
        }
        
        const finAñoLaboral = fechaIngreso.clone().add(año, 'year');
        const fechaVencimiento = finAñoLaboral.clone().add(1, 'year');
        const estaVencido = now.isAfter(fechaVencimiento);
        
        periodos.push({
          año,
          diasPorAño,
          estaVencido,
          finAñoLaboral: finAñoLaboral.format('YYYY-MM-DD'),
          fechaVencimiento: fechaVencimiento.format('YYYY-MM-DD')
        });
      }
      
      const periodosOrdenados = periodos.sort((a: any, b: any) => {
        if (a.estaVencido && !b.estaVencido) return -1;
        if (!a.estaVencido && b.estaVencido) return 1;
        return a.año - b.año;
      });

      for (const periodo of periodosOrdenados) {
        if (diasRestantes <= 0) break;
        
        // Considerar TANTO los días ya tomados manualmente COMO los que estamos asignando
        const diasYaTomados = diasTomadosPorPeriodo[periodo.año] || 0;
        const diasYaAsignados = diasTomadosCalculados[periodo.año] || 0;
        const diasDisponibles = periodo.diasPorAño - diasYaTomados - diasYaAsignados;
        
        console.log(`🔍 [MODAL] Período ${periodo.año}: ${periodo.diasPorAño} total, ${diasYaTomados} ya tomados, ${diasYaAsignados} ya asignados, ${diasDisponibles} disponibles`);
        
        if (diasDisponibles > 0) {
          const diasAAsignar = Math.min(diasRestantes, diasDisponibles);
          diasTomadosCalculados[periodo.año] = (diasTomadosCalculados[periodo.año] || 0) + diasAAsignar;
          
          // Asignar detalles específicos para este período
          const detallesParaEstePeriodo: DetalleDiaTomado[] = [];
          let diasAsignadosEnEstePeriodo = 0;

          while (diasAsignadosEnEstePeriodo < diasAAsignar && idxDetalle < detallesVacaciones.length) {
            const detalleBase: any = detallesVacaciones[idxDetalle];
            const restanteDetalle = restantePorDetalle[detalleBase.id] || 0;
            if (!(restanteDetalle > 0)) {
              idxDetalle++;
              continue;
            }

            const usar = Math.min(restanteDetalle, diasAAsignar - diasAsignadosEnEstePeriodo);
            const parteActual = partesPorDetalle[detalleBase.id] || 0;
            const detalleId = parteActual === 0 ? detalleBase.id : `${detalleBase.id}-${parteActual + 1}`;

            const cursor = cursorPorDetalle[detalleBase.id] || 0;
            const countDias = Math.min((detalleBase.diasSeleccionados?.length || 0) - cursor, Math.ceil(usar));
            const diasSegmento = Array.isArray(detalleBase.diasSeleccionados)
              ? detalleBase.diasSeleccionados.slice(cursor, cursor + countDias)
              : [];
            cursorPorDetalle[detalleBase.id] = cursor + countDias;

            const baseNumeroExistente = Array.isArray(detallesPorPeriodo[periodo.año])
              ? detallesPorPeriodo[periodo.año].length
              : 0;

            const detalleAjustado: DetalleDiaTomado = {
              ...detalleBase,
              id: detalleId,
              numero: baseNumeroExistente + detallesParaEstePeriodo.length + 1,
              totalDias: usar,
              diasSeleccionados: diasSegmento,
              periodoAsignado: periodo.año,
              comentarios: `${detalleBase.comentarios} - Asignado al período ${periodo.año}`
            };

            detallesParaEstePeriodo.push(detalleAjustado);
            diasAsignadosEnEstePeriodo += usar;
            restantePorDetalle[detalleBase.id] = restanteDetalle - usar;
            partesPorDetalle[detalleBase.id] = parteActual + 1;
          }
          
          if (detallesParaEstePeriodo.length > 0) {
            detallesPorPeriodoCalculados[periodo.año] = detallesParaEstePeriodo;
          }
          
          // Guardar las solicitudes originales asignadas a este período
          const solicitudesOriginales = solicitudesAprobadas.filter(sol => 
            detallesParaEstePeriodo.some((det: any) => typeof det?.id === 'string' && det.id.startsWith(`auto-${sol.id}`))
          );
          if (solicitudesOriginales.length > 0) {
            solicitudesPorPeriodoCalculadas[periodo.año] = solicitudesOriginales;
          }
          
          diasRestantes -= diasAAsignar;
          
          console.log(`✅ [MODAL] Asignados ${diasAAsignar} días al período ${periodo.año} (${periodo.estaVencido ? 'VENCIDO' : 'VIGENTE'})`);
        }
      }

      console.log('🎯 [MODAL] Asignación automática completada:', { diasTomadosCalculados, detallesPorPeriodoCalculados });
      
      return {
        diasTomados: diasTomadosCalculados,
        detalles: detallesPorPeriodoCalculados,
        solicitudesProcesadas: solicitudesAprobadas.filter(s => s.tipo === 'VACACIONES'),
        solicitudesPorPeriodo: solicitudesPorPeriodoCalculadas,
        solicitudesAsignadasIds: solicitudesAprobadas.filter(s => s.tipo === 'VACACIONES').map(s => s.id)
      };
      
    } catch (error) {
      console.error('❌ [MODAL] Error en asignación automática:', error);
      return { diasTomados: {}, detalles: {}, mensaje: 'Error en asignación automática' };
    }
  };

  // Cargar datos de vacaciones del usuario
  React.useEffect(() => {
    const cargarDatosVacaciones = async () => {
      if (!user?.id) return;
      
      try {
        setDatosVacacionesCargados(false);
        setLoading(true);
        const datos = await vacationService.getDatosVacaciones(user.id);
        
        // Cargar detalles existentes si los hay
        if (datos && datos.historial && datos.historial.periodos) {
          const diasTomados: {[key: number]: number} = {};
          const detallesPorPeriodo: {[key: number]: DetalleDiaTomado[]} = {};
          const overridesDesdeHistorial: {[key: number]: number} = {};

          const fi = toDayjs(user?.fechaIngreso);

          datos.historial.periodos.forEach((periodo: any) => {
            if (typeof periodo.diasTomados === 'number') {
              diasTomados[periodo.año] = periodo.diasTomados;
            }
            const diasCorrespondenHist = (typeof periodo.diasCorresponden === 'number')
              ? periodo.diasCorresponden
              : (typeof periodo.diasPorAño === 'number' ? periodo.diasPorAño : undefined);

            // Importante:
            // - Para periodos < 2023, NO debemos usar diasCorresponden del historial como override,
            //   porque puede estar contaminado por cálculos antiguos (post-2023) y romper la tabla (6/8/10...).
            // - Para periodos >= 2023 sí permitimos overrides (incluye proporcional 6 meses y ajustes manuales).
            if (fi && typeof periodo.año === 'number' && typeof diasCorrespondenHist === 'number') {
              const añoPeriodo = fi.year() + periodo.año;
              if (añoPeriodo >= 2023) {
                overridesDesdeHistorial[periodo.año] = diasCorrespondenHist;
              }
            }
            if (periodo.detallesDiasTomados && periodo.detallesDiasTomados.length > 0) {
              detallesPorPeriodo[periodo.año] = periodo.detallesDiasTomados;
            }
          });
          
          setDiasTomadosPorPeriodo(diasTomados);
          setDetallesPorPeriodo(detallesPorPeriodo);

          // Importante: hidratar periodosPersonalizados con lo guardado, para no “resetear” a baseline al reabrir.
          if (Object.keys(overridesDesdeHistorial).length > 0) {
            setPeriodosPersonalizados(prev => ({
              ...prev,
              ...overridesDesdeHistorial
            }));
          }
        } else {
          setDiasTomadosPorPeriodo({});
          setDetallesPorPeriodo({});
        }
        
        // Si no hay datos, crear iniciales
        if (!datos && user.fechaIngreso) {
          const fechaIngresoDate = toDateSafe(user.fechaIngreso);
          if (fechaIngresoDate) {
            await vacationService.inicializarDatosVacaciones(user.id, fechaIngresoDate);
          }
        }
      } catch (error) {
        console.error('Error al cargar datos de vacaciones:', error);
        message.error('Error al cargar los datos de vacaciones');
      } finally {
        setLoading(false);
        setDatosVacacionesCargados(true);
      }
    };

    if (visible && user?.id) {
      cargarDatosVacaciones();
    }
  }, [visible, user?.id]);

  React.useEffect(() => {
    if (user) {
      const userId = user?.id ?? null;
      const isDifferentUser = !!(userId && lastUserIdRef.current && userId !== lastUserIdRef.current);
      const isFirstUser = !!(userId && !lastUserIdRef.current);

      form.setFieldsValue({
        fechaIngreso: user.fechaIngreso ? toDayjs(user.fechaIngreso) : null,
        diasDisponibles: user.diasVacacionesDisponibles ?? (user.fechaIngreso ? calcularDiasVacaciones(toDateSafe(user.fechaIngreso) as Date) : 0),
      });
      // Calcular períodos personalizados basado en la antigüedad
      if (user.fechaIngreso) {
        const fechaIngreso = toDateSafe(user.fechaIngreso) as Date;
        
        const antiguedad = calcularAntiguedad(fechaIngreso);
        const periodosCalculados: {[key: number]: number} = {};
        
        // Calcular días por año según la LFT Art. 76 (reforma 2023)
        for (let año = 1; año <= antiguedad.años + 1; año++) {
          const antiguedadEnEseAño = año;
          
          // Calcular cuándo se CUMPLE cada año de servicio
          const añoCumpleServicio = fechaIngreso.getFullYear() + año;
          const esReformaAplicable = añoCumpleServicio >= 2023;
          
          if (esReformaAplicable) {
            // Nueva tabla (desde 2023): 12,14,16,18,20,22...
            if (antiguedadEnEseAño === 1) periodosCalculados[año] = 12;
            else if (antiguedadEnEseAño === 2) periodosCalculados[año] = 14;
            else if (antiguedadEnEseAño === 3) periodosCalculados[año] = 16;
            else if (antiguedadEnEseAño === 4) periodosCalculados[año] = 18;
            else if (antiguedadEnEseAño === 5) periodosCalculados[año] = 20;
            else if (antiguedadEnEseAño >= 6) periodosCalculados[año] = 22;
          } else {
            // Tabla anterior (antes de 2023): 6,8,10,12,14,16,18,20,22...
            if (antiguedadEnEseAño === 1) periodosCalculados[año] = 6;
            else if (antiguedadEnEseAño === 2) periodosCalculados[año] = 8;
            else if (antiguedadEnEseAño === 3) periodosCalculados[año] = 10;
            else if (antiguedadEnEseAño === 4) periodosCalculados[año] = 12;
            else if (antiguedadEnEseAño === 5) periodosCalculados[año] = 14;
            else if (antiguedadEnEseAño === 6) periodosCalculados[año] = 16;
            else if (antiguedadEnEseAño === 7) periodosCalculados[año] = 18;
            else if (antiguedadEnEseAño === 8) periodosCalculados[año] = 20;
            else if (antiguedadEnEseAño >= 9) periodosCalculados[año] = 22;
          }
        }
        
        console.log('🔧 [MODAL] Períodos personalizados calculados:', periodosCalculados);
        console.log('📅 [MODAL] Fecha ingreso:', fechaIngreso.getFullYear(), 'Antigüedad actual:', antiguedad.años);
        // Importante: este cálculo representa el baseline (tabla legal) según antigüedad.
        // Si ya hidratamos overrides desde historial (p.ej. proporcional 50% guardado), NO debemos pisarlos.
        // Por eso mergeamos: baseline primero y luego lo ya existente.
        setPeriodosPersonalizados(prev => ({
          ...periodosCalculados,
          ...prev
        }));
      } else {
        setPeriodosPersonalizados({});
      }

      // IMPORTANTE: Limpiar completamente el estado solo cuando CAMBIA el empleado
      if (isFirstUser || isDifferentUser) {
        setDiasTomadosPorPeriodo({});
        setDetallesPorPeriodo({});
        setDatosVacacionesCargados(false);
        initialSnapshotRef.current = null;
        initialSnapshotUserIdRef.current = null;
        setModalDetallesVisible(false);
        setPeriodoSeleccionado(null);
      }

      lastUserIdRef.current = userId;
    }
  }, [user, form, calcularDiasVacaciones]);

  // Limpiar estado cuando el modal se cierra
  React.useEffect(() => {
    if (!visible) {
      // Resetear todos los estados cuando se cierra el modal
      setPeriodosPersonalizados({});
      setDiasTomadosPorPeriodo({});
      setDetallesPorPeriodo({});
      setDatosVacacionesCargados(false);
      initialSnapshotRef.current = null;
      initialSnapshotUserIdRef.current = null;
      setAutoAsignacionPendiente(null);
      setModalDetallesVisible(false);
      setPeriodoSeleccionado(null);
      setModalSolicitudesVisible(false);
      setPeriodoSolicitudSeleccionado(null);
      form.resetFields();
    }
  }, [visible, form]);

  React.useEffect(() => {
    if (!visible || !user?.id) return;
    if (!datosVacacionesCargados) return;
    if (initialSnapshotUserIdRef.current === user.id && initialSnapshotRef.current) return;

    const normalizeNumberMap = (m: Record<number, number>) => {
      return Object.keys(m || {})
        .map((k) => Number.parseInt(String(k), 10))
        .filter((k) => !Number.isNaN(k))
        .sort((a, b) => a - b)
        .map((k) => [k, m[k]]);
    };

    const normalizeDetallesMap = (m: Record<number, DetalleDiaTomado[]>) => {
      return Object.keys(m || {})
        .map((k) => Number.parseInt(String(k), 10))
        .filter((k) => !Number.isNaN(k))
        .sort((a, b) => a - b)
        .map((k) => {
          const arr = Array.isArray(m[k]) ? m[k] : [];
          return [k, arr];
        });
    };

    const fi = form.getFieldValue('fechaIngreso');
    const fechaIngreso = fi && typeof fi?.toDate === 'function' ? fi.toDate() : null;

    const snapshot = JSON.stringify({
      fechaIngreso: fechaIngreso ? dayjs(fechaIngreso).format('YYYY-MM-DD') : null,
      periodosPersonalizados: normalizeNumberMap(periodosPersonalizados),
      diasTomadosPorPeriodo: normalizeNumberMap(diasTomadosPorPeriodo),
      detallesPorPeriodo: normalizeDetallesMap(detallesPorPeriodo),
    });

    initialSnapshotRef.current = snapshot;
    initialSnapshotUserIdRef.current = user.id;
  }, [visible, user?.id, datosVacacionesCargados, form, periodosPersonalizados, diasTomadosPorPeriodo, detallesPorPeriodo]);

  const hayCambios = React.useMemo(() => {
    if (!visible || !user?.id) return false;
    if (!datosVacacionesCargados) return false;
    if (!initialSnapshotRef.current) return false;

    const normalizeNumberMap = (m: Record<number, number>) => {
      return Object.keys(m || {})
        .map((k) => Number.parseInt(String(k), 10))
        .filter((k) => !Number.isNaN(k))
        .sort((a, b) => a - b)
        .map((k) => [k, m[k]]);
    };

    const normalizeDetallesMap = (m: Record<number, DetalleDiaTomado[]>) => {
      return Object.keys(m || {})
        .map((k) => Number.parseInt(String(k), 10))
        .filter((k) => !Number.isNaN(k))
        .sort((a, b) => a - b)
        .map((k) => {
          const arr = Array.isArray(m[k]) ? m[k] : [];
          return [k, arr];
        });
    };

    const fi = watchedFechaIngreso ?? form.getFieldValue('fechaIngreso');
    const fechaIngreso = fi && typeof fi?.toDate === 'function' ? fi.toDate() : null;

    const snapshotActual = JSON.stringify({
      fechaIngreso: fechaIngreso ? dayjs(fechaIngreso).format('YYYY-MM-DD') : null,
      periodosPersonalizados: normalizeNumberMap(periodosPersonalizados),
      diasTomadosPorPeriodo: normalizeNumberMap(diasTomadosPorPeriodo),
      detallesPorPeriodo: normalizeDetallesMap(detallesPorPeriodo),
    });

    return snapshotActual !== initialSnapshotRef.current;
  }, [visible, user?.id, datosVacacionesCargados, watchedFechaIngreso, form, periodosPersonalizados, diasTomadosPorPeriodo, detallesPorPeriodo]);

  const handleSubmit = async (values: any) => {
    console.log('🎯 [MODAL] handleSubmit INICIADO:', { values, user: user?.id });
    
    if (!user?.id) {
      console.log('❌ [MODAL] No hay user.id, saliendo');
      return;
    }
    
    const fechaIngreso = values.fechaIngreso ? values.fechaIngreso.toDate() : null;
    console.log('📅 [MODAL] fechaIngreso procesada:', fechaIngreso);
    
    if (!fechaIngreso) {
      console.log('❌ [MODAL] Error: fecha de ingreso faltante');
      message.error('La fecha de ingreso es obligatoria');
      return;
    }

    if (dayjs(fechaIngreso).isAfter(dayjs())) {
      console.log('❌ [MODAL] Error: fecha de ingreso futura');
      message.error('La fecha de ingreso no puede ser futura');
      return;
    }

    if (values.diasDisponibles < 0) {
      console.log('❌ [MODAL] Error: días disponibles negativos');
      message.error('Los días disponibles no pueden ser negativos');
      return;
    }

    console.log('✅ [MODAL] Validaciones pasadas, procediendo al guardado...');

    const normalizeNumberMap = (m: Record<number, number>) => {
      return Object.keys(m || {})
        .map((k) => Number.parseInt(String(k), 10))
        .filter((k) => !Number.isNaN(k))
        .sort((a, b) => a - b)
        .map((k) => [k, m[k]]);
    };

    const normalizeDetallesMap = (m: Record<number, DetalleDiaTomado[]>) => {
      return Object.keys(m || {})
        .map((k) => Number.parseInt(String(k), 10))
        .filter((k) => !Number.isNaN(k))
        .sort((a, b) => a - b)
        .map((k) => {
          const arr = Array.isArray(m[k]) ? m[k] : [];
          return [k, arr];
        });
    };

    const currentSnapshot = JSON.stringify({
      fechaIngreso: fechaIngreso ? dayjs(fechaIngreso).format('YYYY-MM-DD') : null,
      periodosPersonalizados: normalizeNumberMap(periodosPersonalizados),
      diasTomadosPorPeriodo: normalizeNumberMap(diasTomadosPorPeriodo),
      detallesPorPeriodo: normalizeDetallesMap(detallesPorPeriodo),
    });

    if (initialSnapshotRef.current && currentSnapshot === initialSnapshotRef.current) {
      message.info('No hay cambios para guardar');
      return;
    }

    try {
      setLoading(true);

      console.log('🚀 [MODAL] ENVIANDO al servicio:', {
        userId: user.id,
        fechaIngreso,
        periodosPersonalizados,
        diasTomadosPorPeriodo,
        detallesPorPeriodo
      });

      // Usar el método del servicio para calcular correctamente con overrides por período
      console.log('🔥 [MODAL] A punto de llamar al servicio...');
      try {
        await vacationService.calcularYActualizarDatosVacaciones(
          user.id,
          fechaIngreso,
          periodosPersonalizados,
          diasTomadosPorPeriodo,
          detallesPorPeriodo
        );
        console.log('✅ [MODAL] Servicio completado exitosamente');
      } catch (serviceError) {
        console.error('❌ [MODAL] Error en el servicio:', serviceError);
        throw serviceError;
      }

      if (autoAsignacionPendiente && autoAsignacionPendiente.solicitudesAsignadasIds.length > 0) {
        try {
          const { doc, getDoc, updateDoc } = await import('firebase/firestore');
          const { db } = await import('../../services/firebaseConfig');

          const porSolicitud: Record<string, { periodos: Set<number>; asignaciones: Array<{ periodo: number; dias: number; detalleId: string }> }> = {};

          Object.entries(autoAsignacionPendiente.detalles || {}).forEach(([año, detalles]) => {
            const periodoNum = Number.parseInt(String(año), 10);
            (detalles as any[]).forEach((det: any) => {
              const detalleId = typeof det?.id === 'string' ? det.id : '';
              if (!detalleId.startsWith('auto-')) return;

              const idResto = detalleId.slice('auto-'.length);
              const solicitudId = idResto.split('-')[0];
              if (!solicitudId) return;

              if (!porSolicitud[solicitudId]) {
                porSolicitud[solicitudId] = { periodos: new Set<number>(), asignaciones: [] };
              }

              porSolicitud[solicitudId].periodos.add(periodoNum);
              porSolicitud[solicitudId].asignaciones.push({
                periodo: periodoNum,
                dias: typeof det?.totalDias === 'number' ? det.totalDias : 0,
                detalleId,
              });
            });
          });

          for (const [solicitudId, data] of Object.entries(porSolicitud)) {
            const solicitudRef = doc(db, 'solicitudesVacacionesPermisos', solicitudId);
            const snap = await getDoc(solicitudRef);
            const actual = snap.exists() ? (snap.data() as any) : {};

            const periodosExistentes = Array.isArray(actual?.periodosAsignados) ? actual.periodosAsignados : [];
            const asignacionesExistentes = Array.isArray(actual?.asignacionesPeriodo) ? actual.asignacionesPeriodo : [];

            const periodosActualizados = [...new Set<number>([...periodosExistentes, ...Array.from(data.periodos)])];

            const asignacionesActualizadas = [...asignacionesExistentes];
            for (const a of data.asignaciones) {
              const yaExiste = asignacionesActualizadas.some((x: any) => x?.detalleId === a.detalleId);
              if (!yaExiste) asignacionesActualizadas.push(a);
            }

            await updateDoc(solicitudRef, {
              periodosAsignados: periodosActualizados,
              asignacionesPeriodo: asignacionesActualizadas,
            });
          }

          const datosActuales = await vacationService.getDatosVacaciones(user.id);
          const solicitudesExistentes = datosActuales?.solicitudesAsignadas || [];
          const solicitudesCombinadas = [...new Set([...solicitudesExistentes, ...autoAsignacionPendiente.solicitudesAsignadasIds])];
          await vacationService.guardarSolicitudesAsignadas(user.id, solicitudesCombinadas);

          setAutoAsignacionPendiente(null);
        } catch (error) {
          console.error('❌ [MODAL] Error al guardar periodosAsignados/asignacionesPeriodo en solicitudes:', error);
          message.warning('Se guardó el historial, pero no se pudo actualizar periodosAsignados/asignacionesPeriodo en solicitudes');
        }
      } else if (autoAsignacionPendiente) {
        setAutoAsignacionPendiente(null);
      }

      // Actualizar el usuario principal solo con la fecha de ingreso
      const updatedUser = {
        ...user,
        fechaIngreso,
      };
      
      await onSuccess(updatedUser);
    } catch (error) {
      message.error('Error al actualizar la información');
      console.error('Error al actualizar usuario:', error);
    } finally {
      setLoading(false);
    }
  };

  // Prevenir envío con Enter
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const currentValues = Form.useWatch([], form);

  const getCalculatedValues = () => {
    if (!currentValues?.fechaIngreso) {
      return {
        antiguedad: { años: 0, meses: 0, dias: 0 },
        diasCorresponden: 0,
        diasVencidos: 0,
        diasDisponibles: currentValues?.diasDisponibles || 0,
        totalAcumulados: 0,
        diasTomados: 0,
        proximoVencimiento: null,
        periodosDetalle: []
      };
    }

    const fechaIngreso = currentValues.fechaIngreso;
    
    const antiguedad = calcularAntiguedad(fechaIngreso.toDate());
    
    // Calcular días disponibles, tomados y vencidos correctamente
    const ingreso = fechaIngreso.toDate();
    const ahora = new Date();
    
    let diasDisponiblesCalculados = 0;
    let diasVencidos = 0;
    
    console.log('🔍 [MODAL] Calculando vacaciones:', {
      antiguedad,
      diasTomadosPorPeriodo
    });

    // Cálculo normal para empleados con 1+ años
    for (let año = 1; año <= antiguedad.años; año++) {
      // Determinar el año del período vacacional para este año específico
      const añoPeriodo = ingreso.getFullYear() + año;
      
      // Obtener la tabla correcta según el año del período (pre-2023 o post-2023)
      const tabla = vacationService.obtenerTablaVacacionesPorPeriodo(añoPeriodo);
      const diasPorAño = tabla[año] ?? tabla[30] ?? 30;
      const diasTomadosEsteAño = diasTomadosPorPeriodo[año] || 0;
      
      // Calcular fecha de vencimiento (12 meses después de completar el año)
      const finAñoLaboral = new Date(ingreso.getFullYear() + año, ingreso.getMonth(), ingreso.getDate());
      const fechaVencimiento = new Date(finAñoLaboral.getTime() + (12 * 30 * 24 * 60 * 60 * 1000)); // 12 meses
      
      const estaVencido = ahora > fechaVencimiento;
      const diasNoTomados = Math.max(0, diasPorAño - diasTomadosEsteAño);
      
      console.log(`📅 [MODAL] Año ${año}:`, {
        diasPorAño,
        diasTomadosEsteAño,
        diasNoTomados,
        estaVencido,
        fechaVencimiento: fechaVencimiento.toISOString().split('T')[0]
      });
      
      if (estaVencido) {
        // Los días no tomados ya vencieron
        diasVencidos += diasNoTomados;
      } else {
        // Los días no tomados aún están disponibles
        diasDisponiblesCalculados += diasNoTomados;
      }
    }

    console.log('📊 [MODAL] Totales calculados:', {
      diasDisponiblesCalculados,
      diasVencidos
    });
    
    // Cálculo de períodos de vacaciones según LFT

    const now = dayjs();
    const años = now.diff(fechaIngreso, 'year');
    let periodosDetalle: PeriodoVacaciones[] = [];
    
    let añosParaCalcular = años;

    for (let año = 1; año <= añosParaCalcular; año++) {
      // Determinar el año del período vacacional para este año específico
      const añoPeriodo = fechaIngreso.year() + año;
      
      // Obtener la tabla correcta según el año del período
      const tablaParaAño = vacationService.obtenerTablaVacacionesPorPeriodo(añoPeriodo);
      let diasPorAño = (periodosPersonalizados[año] ?? tablaParaAño[año] ?? tablaParaAño[30] ?? 30);
      
      // Calcular fechas importantes para cada período
      const finAñoLaboral = fechaIngreso.add(año, 'year');
      const fechaVencimiento = finAñoLaboral.add(12, 'month'); // Corregido a 12 meses

      const estaVencido = now.isAfter(fechaVencimiento);
      // Determinar si el período es anterior a 2022 (editable manualmente)
      const añoCalendario = fechaIngreso.year() + año;
      const esAnteriorA2022 = añoCalendario < 2022;
      
      // Detectar si este período tiene días proporcionales asignados
      const tablaParaAñoProporcional = vacationService.obtenerTablaVacacionesPorPeriodo(añoCalendario);
      const diasTablaCompleta = tablaParaAñoProporcional[año] ?? tablaParaAñoProporcional[30] ?? 30;

      const esProporcional = (typeof periodosPersonalizados[año] === 'number') && (periodosPersonalizados[año] < diasTablaCompleta);

      periodosDetalle.push({
        año,
        diasPorAño,
        finAñoLaboral: finAñoLaboral.format('DD/MM/YYYY'),
        fechaVencimiento: fechaVencimiento.format('DD/MM/YYYY'),
        estaVencido,
        diasUsados: 0, // Por ahora 0, se puede calcular más adelante
        diasTomados: diasTomadosPorPeriodo[año] || 0, // Días tomados para este período
        detallesDiasTomados: detallesPorPeriodo[año] || [], // Detalles de los días tomados
        esAnteriorA2022, // Nuevo campo para identificar períodos editables
        esProporcional,
      });
    }

    // Próximo vencimiento (del período más cercano que aún no ha vencido)
    const proximoPeriodoNoVencido = periodosDetalle.find(p => !p.estaVencido);
    const proximoVencimiento = proximoPeriodoNoVencido ? dayjs(proximoPeriodoNoVencido.fechaVencimiento, 'DD/MM/YYYY') : null;

    // Calcular totales
    const totalCorresponden = periodosDetalle.reduce((sum, p) => sum + p.diasPorAño, 0);
    const totalTomados = periodosDetalle.reduce((sum, p) => sum + p.diasTomados, 0);
    
    // Separar períodos vencidos y vigentes
    const periodosVencidos = periodosDetalle.filter(p => p.estaVencido);
    const periodosVigentes = periodosDetalle.filter(p => !p.estaVencido);
    
    // Los días vencidos son los días de períodos vencidos MENOS los que se tomaron de esos períodos
    const totalVencidos = periodosVencidos.reduce((sum, p) => sum + (p.diasPorAño - p.diasTomados), 0);
    
    // Los días vigentes son simplemente días que corresponden menos días tomados
    const totalDisponibles = periodosVigentes.reduce((sum, p) => {
      return sum + (p.diasPorAño - p.diasTomados);
    }, 0);

    return {
      antiguedad,
      diasCorresponden: totalCorresponden, // Total de todos los períodos
      diasVencidos: totalVencidos, // Días vencidos (períodos completos vencidos)
      diasDisponibles: totalDisponibles, // Días vigentes menos tomados
      totalAcumulados: totalCorresponden, // Total acumulado
      diasTomados: totalTomados, // Total tomados (se descuentan de vigentes)
      proximoVencimiento,
      periodosDetalle
    };
  };

  const calculatedValues = getCalculatedValues();

  React.useEffect(() => {
    if (!visible) return;
    if (!datosVacacionesCargados) return;

    if (!user?.fechaIngreso) return;

    const fechaIngreso = toDayjs(user.fechaIngreso);
    if (!fechaIngreso) return;

    const ahora = dayjs();
    const añosCompletos = ahora.diff(fechaIngreso, 'year');
    if (añosCompletos <= 0) return;

    let huboCambios = false;
    const periodosActualizados: { [key: number]: number } = { ...periodosPersonalizados };

    for (let año = 1; año <= añosCompletos; año++) {
      const añoPeriodo = fechaIngreso.year() + año;
      if (añoPeriodo < 2023) continue;

      const inicioPeriodo = fechaIngreso.add(año - 1, 'year');
      const finPeriodo = inicioPeriodo.add(1, 'year');
      if (ahora.isBefore(finPeriodo)) continue;

      const tablaParaAño = vacationService.obtenerTablaVacacionesPorPeriodo(añoPeriodo);
      const diasAñoCompleto = tablaParaAño[año] ?? tablaParaAño[30] ?? 30;
      const diasProporcionales = Math.floor(diasAñoCompleto / 2);
      const actual = periodosPersonalizados[año];

      if (typeof actual === 'number' && actual === diasProporcionales) {
        periodosActualizados[año] = diasAñoCompleto;
        huboCambios = true;
      }
    }

    if (huboCambios) {
      setPeriodosPersonalizados(periodosActualizados);
    }
  }, [visible, datosVacacionesCargados, user?.fechaIngreso, periodosPersonalizados]);

  const actualizarDiasTomadosPeriodo = (año: number, diasTomados: number) => {
    setDiasTomadosPorPeriodo(prev => ({
      ...prev,
      [año]: diasTomados
    }));
  };

  const abrirModalDetalles = (año: number) => {
    setPeriodoSeleccionado(año);
    setModalDetallesVisible(true);
  };

  const guardarDetallesPeriodo = (detalles: DetalleDiaTomado[]) => {
    if (periodoSeleccionado === null) return;
    
    setDetallesPorPeriodo(prev => ({
      ...prev,
      [periodoSeleccionado]: detalles
    }));
    
    // Actualizar automáticamente los días tomados basado en los detalles
    const totalDias = detalles.reduce((sum, detalle) => sum + detalle.totalDias, 0);
    actualizarDiasTomadosPeriodo(periodoSeleccionado, totalDias);
  };

  return (
    <Modal
      title={
        <div className="flex items-center space-x-3 py-2">
          <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl shadow-lg">
            <CalendarOutlined className="text-white text-xl" />
          </div>
          <div>
            <Title level={4} className="mb-0 text-gray-800">Gestión de Vacaciones y Antigüedad</Title>
          </div>
        </div>
      }
      open={visible}
      onCancel={() => {
        limpiarEstadoSolicitudes();
        onClose();
      }}
      footer={null}
      destroyOnClose
      width={1200}
      className="vacation-modal"
      maskClosable={false}
    >
      <div className="space-y-6" onKeyDown={handleKeyDown}>
        {/* Información del empleado */}
        <Alert
          message={
            <div className="flex items-center space-x-2">
              <UserOutlined className="text-blue-600" />
              <span className="font-semibold">Información del Empleado</span>
            </div>
          }
          description={
            <div className="mt-3 grid grid-cols-2 gap-4 text-sm">
              <div><span className="font-medium text-gray-600">Nombre:</span> <span className="text-gray-800">{user?.nombre}</span></div>
              <div><span className="font-medium text-gray-600">Días disponibles registrados:</span> <span className="text-gray-800">{user?.diasVacacionesDisponibles || 0} días</span></div>
            </div>
          }
          type="info"
          showIcon={false}
          className="border-l-4 border-l-blue-500 bg-blue-50"
        />

        <Form 
          form={form} 
          onFinish={handleSubmit} 
          onFinishFailed={(errorInfo) => {
            console.log('❌ [MODAL] Form validation failed:', errorInfo);
          }}
          layout="vertical"
        >
          <Row gutter={24}>
            {/* Formulario - Lado Izquierdo */}
            <Col span={8}>
              <Card title={
                <div className="flex items-center space-x-2">
                  <EditOutlined className="text-green-600" />
                  <span>Configuración</span>
                </div>
              } className="h-full">
                <div className="space-y-4">
                  <Form.Item
                    name="fechaIngreso"
                    label={<span className="font-medium">Fecha de Ingreso</span>}
                    rules={[
                      { required: true, message: 'Selecciona la fecha de ingreso' },
                      {
                        validator: (_, value) => {
                          if (value && dayjs(value).isAfter(dayjs())) {
                            return Promise.reject('La fecha de ingreso no puede ser futura');
                          }
                          return Promise.resolve();
                        }
                      }
                    ]}
                  >
                    <DatePicker
                      style={{ width: '100%' }}
                      format="DD/MM/YYYY"
                      placeholder="Selecciona fecha de ingreso"
                      size="large"
                      disabledDate={(current) => current && current.isAfter(dayjs())}
                      onChange={(date) => {
                        if (date) {
                          const diasCorresponden = calcularDiasVacaciones(date.toDate());
                          const currentDias = form.getFieldValue('diasDisponibles');
                          if (!currentDias || currentDias === 0) {
                            form.setFieldsValue({
                              diasDisponibles: diasCorresponden,
                            });
                          }
                        }
                        setPeriodosPersonalizados({}); // Reset períodos personalizados
                        setDiasTomadosPorPeriodo({}); // Reset días tomados
                        setDetallesPorPeriodo({}); // Reset detalles
                        setModalDetallesVisible(false);
                        setPeriodoSeleccionado(null);
                      }}
                    />
                  </Form.Item>


                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                    <div className="flex items-center space-x-2 mb-2">
                      <WarningOutlined className="text-amber-600" />
                      <Text className="font-medium text-amber-800">Ley Federal del Trabajo</Text>
                    </div>
                    <Text className="text-xs text-amber-700">
                      Los días disponibles representan el saldo actual de vacaciones del empleado. 
                      Las vacaciones vencen 12 meses después de completar cada año de servicio (Art. 81 LFT).
                    </Text>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Cálculos - Centro */}
            <Col span={8}>
              {currentValues?.fechaIngreso && (
                <Card 
                  title={
                    <div className="flex items-center space-x-2">
                      <TrophyOutlined className="text-orange-500" />
                      <span>Cálculos Automáticos</span>
                    </div>
                  } 
                  className="h-full bg-gradient-to-br from-orange-50 to-amber-50 border-orange-200"
                >
                  {/* Estadísticas principales */}
                  <Row gutter={[8, 16]} className="mb-4">
                    <Col span={12}>
                      <div className="text-center p-2 bg-white rounded-lg shadow-sm">
                        <Statistic
                          title="Antigüedad"
                          value={calculatedValues.antiguedad.años}
                          suffix="años"
                          valueStyle={{ color: '#1890ff', fontSize: '20px', fontWeight: 'bold' }}
                        />
                        <Text type="secondary" className="text-xs">
                          {calculatedValues.antiguedad.meses} meses, {calculatedValues.antiguedad.dias} días
                        </Text>
                      </div>
                    </Col>
                    <Col span={12}>
                      <div className="text-center p-2 bg-white rounded-lg shadow-sm">
                        <Statistic
                          title="Vigentes"
                          value={calculatedValues.diasDisponibles}
                          suffix="días"
                          valueStyle={{ color: '#52c41a', fontSize: '20px', fontWeight: 'bold' }}
                        />
                        <Text type="secondary" className="text-xs">Disponibles</Text>
                      </div>
                    </Col>
                    <Col span={12}>
                      <div className="text-center p-2 bg-white rounded-lg shadow-sm">
                        <Statistic
                          title="Vencidos"
                          value={calculatedValues.diasVencidos}
                          suffix="días"
                          valueStyle={{ color: '#ff4d4f', fontSize: '20px', fontWeight: 'bold' }}
                        />
                        <Text type="secondary" className="text-xs">Perdidos</Text>
                      </div>
                    </Col>
                    <Col span={12}>
                      <div className="text-center p-2 bg-white rounded-lg shadow-sm">
                        <Statistic
                          title="Tomadas"
                          value={calculatedValues.diasTomados}
                          suffix="días"
                          valueStyle={{ color: '#fa8c16', fontSize: '20px', fontWeight: 'bold' }}
                        />
                        <Text type="secondary" className="text-xs">Utilizadas</Text>
                      </div>
                    </Col>
                  </Row>

                  <Divider className="my-3" />

                  {/* Resumen detallado */}
                  <div className="bg-white rounded-lg p-3 space-y-2">
                    <div className="flex items-center space-x-2 mb-2">
                      <ClockCircleOutlined className="text-blue-600" />
                      <Text strong className="text-sm">
                        Resumen de Vacaciones
                      </Text>
                    </div>
                    
                    <div className="space-y-1 text-xs text-gray-600">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Total acumulados:</span>
                        <span className="font-semibold text-green-600">{calculatedValues.totalAcumulados} días</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Días tomados/usados:</span>
                        <span className="font-semibold text-orange-600">{calculatedValues.diasTomados} días</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Días perdidos (vencidos):</span>
                        <span className="font-semibold text-red-600">{calculatedValues.diasVencidos} días</span>
                      </div>
                      <div className="flex justify-between border-t pt-2">
                        <span className="text-gray-700 font-medium">
                          Disponibles actuales:
                        </span>
                        <span className="font-bold text-blue-600">{calculatedValues.diasDisponibles} días</span>
                      </div>
                    </div>

                    {calculatedValues.proximoVencimiento && (
                      <div className="mt-3 p-2 bg-yellow-50 border border-yellow-200 rounded">
                        <div className="flex items-center space-x-2">
                          <WarningOutlined className="text-yellow-600 text-xs" />
                          <Text className="text-xs font-medium text-yellow-800">
                            Próximo vencimiento: {calculatedValues.proximoVencimiento.format('DD/MM/YYYY')}
                          </Text>
                        </div>
                      </div>
                    )}

                    {calculatedValues.diasVencidos > 0 && (
                      <Alert
                        message="Días Vencidos Detectados"
                        description={
                          <div className="text-xs">
                            Este empleado tiene <strong>{calculatedValues.diasVencidos} días vencidos</strong>. 
                            Las vacaciones vencen 12 meses después de completar el año de servicio (LFT Art. 81).
                          </div>
                        }
                        type="error"
                        showIcon
                        className="mt-2"
                      />
                    )}
                  </div>
                </Card>
              )}
            </Col>

            {/* Detalle por períodos - Derecha */}
            <Col span={8}>
              {currentValues?.fechaIngreso && calculatedValues.periodosDetalle.length > 0 && (
                <Card 
                  title={
                    <div className="flex items-center space-x-2">
                      <CalendarOutlined className="text-purple-500" />
                      <span>Períodos de Vacaciones</span>
                    </div>
                  } 
                  className="h-full bg-gradient-to-br from-purple-50 to-pink-50 border-purple-200"
                >
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {calculatedValues.periodosDetalle.map((periodo, index) => (
                      <div 
                        key={index}
                        className={`p-3 rounded-lg border-2 ${
                          periodo.estaVencido 
                            ? 'bg-red-50 border-red-200' 
                            : 'bg-green-50 border-green-200'
                        }`}
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex-1">
                            <Text strong className="text-sm">
                              {`Año ${periodo.año}`}
                            </Text>
                            <div className={`text-xs px-2 py-1 rounded-full inline-block ml-2 ${
                              periodo.estaVencido 
                                ? 'bg-red-100 text-red-700' 
                                : 'bg-green-100 text-green-700'
                            }`}>
                              {periodo.estaVencido ? 'VENCIDO' : 'VIGENTE'}
                            </div>
                          </div>
                        </div>

                        {/* Edición de días */}
                        <div className="mb-3 space-y-2">
                          <div className="flex items-center space-x-2">
                            <Text className="text-xs text-gray-600 min-w-[60px]">Corresponden:</Text>
                            <InputNumber 
                              size="small" 
                              value={periodo.diasPorAño}
                              disabled
                              style={{ width: '60px', backgroundColor: '#f5f5f5' }}
                              formatter={(value) => `${value}`}
                            />
                            <Text className="text-xs text-gray-400">(LFT Art. 81)</Text>
                          </div>
                          
                          <div className="flex items-center space-x-2">
                            <Text className="text-xs text-gray-600 min-w-[60px]">Tomados:</Text>
                            {periodo.esAnteriorA2022 ? (
                              // Períodos anteriores a 2022: Campo editable
                              <div className="flex items-center space-x-1">
                                <InputNumber 
                                  size="small" 
                                  value={datosVacacionesCargados ? periodo.diasTomados : null}
                                  min={0}
                                  max={periodo.diasPorAño}
                                  disabled={!datosVacacionesCargados}
                                  style={{ width: '60px' }}
                                  onChange={(value) => {
                                    if (typeof value === 'number') {
                                      actualizarDiasTomadosPeriodo(periodo.año, value);
                                    }
                                  }}
                                />
                                <Text className="text-xs text-gray-500">días</Text>
                              </div>
                            ) : (
                              // Períodos de 2022 en adelante: Solo lectura con botón gestionar
                              <>
                                <div className="flex items-center space-x-1">
                                  <InputNumber 
                                    size="small" 
                                    value={datosVacacionesCargados ? periodo.diasTomados : null}
                                    disabled
                                    style={{ width: '60px', backgroundColor: '#f5f5f5' }}
                                    formatter={(value) => (value === null || value === undefined ? '' : `${value}`)}
                                  />
                                  <Text className="text-xs text-gray-400">(auto)</Text>
                                </div>
                                <div className="flex space-x-1">
                                  <Button 
                                    size="small" 
                                    type="primary"
                                    icon={<UnorderedListOutlined />}
                                    onClick={() => abrirModalDetalles(periodo.año)}
                                    className="text-xs h-6"
                                  >
                                    Gestionar
                                  </Button>
                                  
                                  {solicitudesPorPeriodo[periodo.año] && solicitudesPorPeriodo[periodo.año].length > 0 && (
                                    <Button 
                                      size="small" 
                                      type="default"
                                      onClick={() => {
                                        setPeriodoSolicitudSeleccionado(periodo.año);
                                        setModalSolicitudesVisible(true);
                                      }}
                                      className="text-xs h-6 bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100"
                                      title={`Ver ${solicitudesPorPeriodo[periodo.año].length} solicitud(es) asignada(s)`}
                                    >
                                      📋 {solicitudesPorPeriodo[periodo.año].length}
                                    </Button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                          
                          <div className="flex items-center space-x-2">
                            <Text className="text-xs text-gray-600 min-w-[60px]">Disponibles:</Text>
                            <Text className={`text-xs font-medium ${
                              (periodo.diasPorAño - periodo.diasTomados) > 0 ? 'text-green-600' : 
                              (periodo.diasPorAño - periodo.diasTomados) < 0 ? 'text-red-600' : 'text-gray-500'
                            }`}>
                              {periodo.diasPorAño - periodo.diasTomados} días
                            </Text>
                          </div>
                        </div>
                        
                        <div className="space-y-1 text-xs text-gray-600">
                          <div className="flex justify-between">
                            <span>Fin año laboral:</span>
                            <span className="font-medium">{periodo.finAñoLaboral}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>{periodo.estaVencido ? 'Venció el:' : 'Vence el:'}</span>
                            <span className={`font-medium ${
                              periodo.estaVencido ? 'text-red-600' : 'text-green-600'
                            }`}>
                              {periodo.fechaVencimiento}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  
                  <Divider className="my-3" />
                  
                  <div className="text-xs text-gray-500 bg-white p-2 rounded">
                    <div className="flex items-start space-x-2">
                      <WarningOutlined className="text-amber-500 mt-0.5" />
                      <div>
                        <Text className="text-xs font-medium text-gray-700">
                          Ley Federal del Trabajo (Art. 81):
                        </Text>
                        <div className="text-xs text-gray-600 mt-1">
                          • Las vacaciones deben concederse dentro de los 6 meses siguientes al cumplimiento del año de servicios.
                          <br />
                          • Si no se toman, vencen 12 meses después de completar el año de servicio.
                        </div>
                      </div>
                    </div>
                  </div>
                </Card>
              )}
            </Col>
          </Row>

          <Divider />

          <div className="flex justify-between items-center pt-4">
            <div className="flex flex-wrap gap-3">
              <Button 
                type="default"
                size="large"
                disabled={loading || !user?.id}
                onClick={async () => {
                if (!user?.id) return;
                try {
                  setLoading(true);
                  const resultado: ResultadoAsignacionVacacionesAprobadas = await asignarVacacionesAprobadas(user.id);
                  
                  // Construir nuevos estados localmente (para poder persistir en el mismo click)
                  const diasTomadosActualizados: { [key: number]: number } = { ...diasTomadosPorPeriodo };
                  Object.entries(resultado.diasTomados || {}).forEach(([año, dias]) => {
                    const añoNum = Number.parseInt(String(año), 10);
                    diasTomadosActualizados[añoNum] = (diasTomadosActualizados[añoNum] || 0) + (dias as number);
                  });

                  const detallesActualizados: { [key: number]: DetalleDiaTomado[] } = { ...detallesPorPeriodo };
                  Object.entries(resultado.detalles || {}).forEach(([año, detalles]) => {
                    const añoNum = Number.parseInt(String(año), 10);
                    const prevDetalles = Array.isArray(detallesActualizados[añoNum]) ? detallesActualizados[añoNum] : [];
                    detallesActualizados[añoNum] = [...prevDetalles, ...(detalles as DetalleDiaTomado[])];
                  });

                  setDiasTomadosPorPeriodo(diasTomadosActualizados);
                  setDetallesPorPeriodo(detallesActualizados);
                  
                  // Verificar si hay un mensaje especial (cuando no hay solicitudes nuevas)
                  if (resultado.mensaje) {
                    message.info(resultado.mensaje);
                    return;
                  }

                  setAutoAsignacionPendiente({
                    detalles: resultado.detalles || {},
                    solicitudesAsignadasIds: resultado.solicitudesAsignadasIds || [],
                  });
                  
                  // Guardar las solicitudes procesadas
                  if (resultado.solicitudesProcesadas && resultado.solicitudesProcesadas.length > 0) {
                    setSolicitudesProcesadas(prev => [...prev, ...(resultado.solicitudesProcesadas || [])]);
                    
                    // Marcar estas solicitudes como ya procesadas
                    const nuevasSolicitudesProcesadas = new Set(solicitudesYaProcesadas);
                    resultado.solicitudesProcesadas.forEach((sol: any) => {
                      nuevasSolicitudesProcesadas.add(sol.id);
                    });
                    setSolicitudesYaProcesadas(nuevasSolicitudesProcesadas);
                  }
                  
                  // Guardar las solicitudes organizadas por período
                  if (resultado.solicitudesPorPeriodo) {
                    setSolicitudesPorPeriodo(prev => ({
                      ...prev,
                      ...(resultado.solicitudesPorPeriodo || {})
                    }));
                  }

                  message.success(`${(resultado.solicitudesProcesadas || []).length} nuevas solicitudes de vacaciones asignadas automáticamente`);
                } catch (error) {
                  console.error('Error en asignación automática:', error);
                  message.error('Error al asignar vacaciones automáticamente');
                } finally {
                  setLoading(false);
                }
              }}
              className="bg-green-50 border-green-300 text-green-700 hover:bg-green-100"
            >
              🔄 Asignar Vacaciones Aprobadas
            </Button>
            
            {solicitudesProcesadas.length > 0 && (
              <Button 
                type="default"
                size="large"
                onClick={() => {
                  limpiarEstadoSolicitudes();
                  message.info('Estado de solicitudes restablecido. Ahora puedes volver a asignar vacaciones.');
                }}
                className="bg-orange-50 border-orange-300 text-orange-700 hover:bg-orange-100"
                title="Restablecer para poder volver a asignar las mismas solicitudes"
              >
                🔄 Restablecer
              </Button>
            )}
            </div>
            
            <div className="flex space-x-3">
              <Button onClick={() => {
                limpiarEstadoSolicitudes();
                onClose();
              }} size="large" disabled={loading}>
                Cancelar
              </Button>
            <Button 
              type="primary" 
              htmlType="submit" 
              size="large"
              loading={loading}
              disabled={loading || !user?.id || !datosVacacionesCargados || !hayCambios}
              className="bg-gradient-to-r from-blue-500 to-indigo-600 border-none"
            >
              Guardar Cambios
            </Button>
            </div>
          </div>
        </Form>
      </div>

      {/* Modal de detalles de días tomados */}
      {periodoSeleccionado !== null && (
        <DetallesDiasTomadosModal
          visible={modalDetallesVisible}
          onClose={() => {
            setModalDetallesVisible(false);
            setPeriodoSeleccionado(null);
          }}
          año={periodoSeleccionado}
          detalles={detallesPorPeriodo[periodoSeleccionado] || []}
          onSave={guardarDetallesPeriodo}
          maxDias={calculatedValues.periodosDetalle.find(p => p.año === periodoSeleccionado)?.diasPorAño || 0}
          fechaIngreso={currentValues?.fechaIngreso ? currentValues.fechaIngreso.toDate() : undefined}
        />
      )}

      {/* Modal de detalles de solicitudes procesadas */}
      <Modal
        title={
          periodoSolicitudSeleccionado 
            ? `📋 Solicitudes del Período ${periodoSolicitudSeleccionado}`
            : "📋 Todas las Solicitudes Procesadas"
        }
        open={modalSolicitudesVisible}
        onCancel={() => {
          setModalSolicitudesVisible(false);
          setPeriodoSolicitudSeleccionado(null);
        }}
        footer={[
          <Button key="close" onClick={() => {
            setModalSolicitudesVisible(false);
            setPeriodoSolicitudSeleccionado(null);
          }}>
            Cerrar
          </Button>
        ]}
        width={800}
      >
        <div className="space-y-4">
          {(() => {
            // Determinar qué solicitudes mostrar
            const solicitudesAMostrar = periodoSolicitudSeleccionado 
              ? (solicitudesPorPeriodo[periodoSolicitudSeleccionado] || [])
              : solicitudesProcesadas;
            
            return solicitudesAMostrar.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                {periodoSolicitudSeleccionado 
                  ? `No hay solicitudes asignadas al período ${periodoSolicitudSeleccionado}`
                  : "No hay solicitudes procesadas aún"
                }
              </div>
            ) : (
              solicitudesAMostrar.map((solicitud) => (
              <Card key={solicitud.id} size="small" className="border-l-4 border-l-green-500">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Text strong>ID Solicitud:</Text> {solicitud.id}
                  </div>
                  <div>
                    <Text strong>Folio:</Text> #{solicitud.folio}
                  </div>
                  <div>
                    <Text strong>Tipo:</Text> {solicitud.tipo}
                  </div>
                  <div>
                    <Text strong>Empleado:</Text> {solicitud.empleadoNombre}
                  </div>
                  <div>
                    <Text strong>Fecha Inicio:</Text> {
                      solicitud.fechaInicio ? 
                        dayjs(solicitud.fechaInicio).format('DD/MM/YYYY') : 
                        'No especificada'
                    }
                  </div>
                  <div>
                    <Text strong>Fecha Fin:</Text> {
                      solicitud.fechaFin ? 
                        dayjs(solicitud.fechaFin).format('DD/MM/YYYY') : 
                        'No especificada'
                    }
                  </div>
                  <div>
                    <Text strong>Días Solicitados:</Text> 
                    <span className="font-semibold text-blue-600">{solicitud.diasSolicitados}</span>
                  </div>
                  <div>
                    <Text strong>Estado:</Text> 
                    <span className="ml-2 px-2 py-1 bg-green-100 text-green-800 rounded text-xs font-semibold">
                      {solicitud.estado}
                    </span>
                  </div>
                  <div>
                    <Text strong>Días Vencidos Utilizados:</Text> 
                    <span className="text-red-600 font-semibold">{solicitud.diasVencidosUtilizados || 0}</span>
                  </div>
                  <div>
                    <Text strong>Días Disponibles Utilizados:</Text> 
                    <span className="text-green-600 font-semibold">{solicitud.diasDisponiblesUtilizados || 0}</span>
                  </div>
                  {solicitud.motivo && (
                    <div className="col-span-2">
                      <Text strong>Motivo:</Text> 
                      <div className="mt-1 p-2 bg-gray-50 rounded text-sm">
                        {solicitud.motivo}
                      </div>
                    </div>
                  )}
                  <div className="col-span-2">
                    <Text strong>Fecha de Solicitud:</Text> {
                      solicitud.fechaSolicitud ? 
                        dayjs(solicitud.fechaSolicitud).format('DD/MM/YYYY HH:mm') : 
                        'No especificada'
                    }
                  </div>
                  <div className="col-span-2">
                    <Text strong>Fecha de Aprobación:</Text> {
                      solicitud.fechaRespuesta ? 
                        dayjs(solicitud.fechaRespuesta).format('DD/MM/YYYY HH:mm') : 
                        'No especificada'
                    }
                  </div>
                </div>
              </Card>
            ))
            );
          })()}
        </div>
      </Modal>
    </Modal>
  );
};

export default EditSeniorityModal;