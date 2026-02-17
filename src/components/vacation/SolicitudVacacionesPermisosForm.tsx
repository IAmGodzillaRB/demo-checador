import React, { useState, useEffect } from 'react';
import {
  Button,
  Modal,
  Form,
  Input,
  DatePicker,
  Upload,
  message,
  Card,
  Typography,
  Row,
  Col,
  Tag,
  Alert,
  Divider,
  Radio,
  TimePicker,
  Checkbox,
  Statistic,
  Switch,
  
} from 'antd';
import type { UploadFile } from 'antd/es/upload/interface';
import {
  CalendarOutlined,
  ClockCircleOutlined,
  UploadOutlined,
  InfoCircleOutlined,
  WarningOutlined,
  LeftOutlined,
  RightOutlined,
  LoadingOutlined,
  CheckCircleOutlined
} from '@ant-design/icons';
import { uploadSolicitudDocuments } from '../../services/storageService';
import dayjs from 'dayjs';
import 'dayjs/locale/es';
import { auth } from '../../services/firebaseConfig';
import { solicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';
import { isMexicoOfficialHoliday } from '../../utils/dateUtils';
import {
  TipoSolicitud,
  DetalleVacacionesUsuario,
  CONFIGURACION_TIPOS_SOLICITUD,
  SolicitudVacacionPermiso
} from '../../types/SolicitudVacacionesPermisos';

const { Title, Text } = Typography;
const { TextArea } = Input;
const { RangePicker } = DatePicker;

dayjs.locale('es');

const getDayName = (dayNumber: number): string => {
  const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  return days[dayNumber];
};

// Componente de calendario grande
interface CalendarioGrandeProps {
  solicitudesExistentes: SolicitudVacacionPermiso[];
  duracionSeleccionada: 'UN_DIA' | 'VARIOS_DIAS' | 'MEDIO_DIA' | null;
  esMedioDia?: boolean;
  tipoMedioDia?: 'MAÑANA' | 'TARDE';
  onFechaSeleccionada: (fechas: [Date, Date] | null) => void;
  fechasSeleccionadas: [Date, Date] | null;
  fechaMinima?: dayjs.Dayjs | null;
  isFechaDeshabilitada?: (fecha: dayjs.Dayjs) => boolean;
}

const CalendarioGrande: React.FC<CalendarioGrandeProps> = ({
  solicitudesExistentes,
  duracionSeleccionada,
  esMedioDia,
  tipoMedioDia,
  onFechaSeleccionada,
  fechasSeleccionadas,
  fechaMinima,
  isFechaDeshabilitada
}) => {
  const [mesActual, setMesActual] = useState(dayjs().startOf('month'));
  const [fechaInicio, setFechaInicio] = useState<dayjs.Dayjs | null>(null);

  const esMismoDia = (a: dayjs.Dayjs, b: dayjs.Dayjs): boolean => a.isSame(b, 'day');

  const esComplementario = (solicitud: SolicitudVacacionPermiso, fecha: dayjs.Dayjs): boolean => {
    if (!esMedioDia || duracionSeleccionada !== 'MEDIO_DIA') return false;
    if (!tipoMedioDia) return false;
    if (!solicitud.esMedioDia || !solicitud.tipoMedioDia) return false;
    if (!esMismoDia(dayjs(solicitud.fechaInicio), dayjs(solicitud.fechaFin))) return false;
    if (!esMismoDia(fecha, dayjs(solicitud.fechaInicio))) return false;
    return (
      (tipoMedioDia === 'MAÑANA' && solicitud.tipoMedioDia === 'TARDE') ||
      (tipoMedioDia === 'TARDE' && solicitud.tipoMedioDia === 'MAÑANA')
    );
  };

  const diasSemana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const primerDiaMes = mesActual.startOf('month');
  const ultimoDiaMes = mesActual.endOf('month');
  const primerDiaCalendario = primerDiaMes.startOf('isoWeek');
  const ultimoDiaCalendario = ultimoDiaMes.endOf('isoWeek');

  const dias = [];
  let diaActual = primerDiaCalendario;
  while (diaActual.isBefore(ultimoDiaCalendario) || diaActual.isSame(ultimoDiaCalendario, 'day')) {
    dias.push(diaActual);
    diaActual = diaActual.add(1, 'day');
  }

  const tienePermiso = (fecha: dayjs.Dayjs): SolicitudVacacionPermiso | null => {
    return solicitudesExistentes.find(solicitud => {
      if (solicitud.estado === 'CANCELADA' || solicitud.estado === 'RECHAZADA') return false;
      
      // Si la solicitud tiene días individuales, verificar si la fecha coincide con alguno
      if (solicitud.diasIndividuales && solicitud.diasIndividuales.length > 0) {
        return solicitud.diasIndividuales.some(dia => {
          // Convertir a dayjs si es necesario (puede ser Timestamp de Firestore)
          const diaPermiso = dayjs(dia instanceof Date ? dia : (dia as any).toDate());
          return fecha.isSame(diaPermiso, 'day');
        });
      } else {
        // Solicitud de rango continuo - usar lógica original
        const fechaInicio = dayjs(solicitud.fechaInicio);
        const fechaFin = dayjs(solicitud.fechaFin);
        return fecha.isBetween(fechaInicio, fechaFin, 'day', '[]');
      }
    }) || null;
  };

  const estaSeleccionado = (fecha: dayjs.Dayjs): boolean => {
    if (!fechasSeleccionadas) return false;
    const inicio = dayjs(fechasSeleccionadas[0]);
    const fin = dayjs(fechasSeleccionadas[1]);
    return fecha.isBetween(inicio, fin, 'day', '[]');
  };

  const manejarClickFecha = (fecha: dayjs.Dayjs) => {
    if (fechaMinima && fecha.isBefore(fechaMinima, 'day')) return;
    if (isFechaDeshabilitada && isFechaDeshabilitada(fecha)) return;

    if (duracionSeleccionada === 'VARIOS_DIAS') {
      if (!fechaInicio) {
        setFechaInicio(fecha);
        onFechaSeleccionada([fecha.toDate(), fecha.toDate()]);
      } else {
        const inicio = fechaInicio.isBefore(fecha) ? fechaInicio : fecha;
        const fin = fechaInicio.isBefore(fecha) ? fecha : fechaInicio;
        onFechaSeleccionada([inicio.toDate(), fin.toDate()]);
        setFechaInicio(null);
      }
    } else {
      onFechaSeleccionada([fecha.toDate(), fecha.toDate()]);
    }
  };

  // Sincronizar con valores del formulario cuando se monta el componente
  useEffect(() => {
    if (fechasSeleccionadas) {
      const inicio = dayjs(fechasSeleccionadas[0]);
      setMesActual(inicio);
    }
  }, [fechasSeleccionadas]);

  return (
    <div className="bg-white border rounded-lg p-4">
      {/* Header del calendario */}
      <div className="flex justify-between items-center mb-4">
        <Button
          type="text"
          icon={<LeftOutlined />}
          onClick={() => setMesActual(mesActual.subtract(1, 'month'))}
        />
        <Title level={4} className="m-0">
          {mesActual.format('MMMM YYYY')}
        </Title>
        <Button
          type="text"
          icon={<RightOutlined />}
          onClick={() => setMesActual(mesActual.add(1, 'month'))}
        />
      </div>

      {/* Días de la semana */}
      <div className="grid grid-cols-7 gap-1 mb-2">
        {diasSemana.map(dia => (
          <div key={dia} className="text-center text-sm font-medium text-gray-500 py-2">
            {dia}
          </div>
        ))}
      </div>

      {/* Días del mes */}
      <div className="grid grid-cols-7 gap-1">
        {dias.map((dia, index) => {
          const permiso = tienePermiso(dia);
          const bloqueadoPorRegla = (fechaMinima && dia.isBefore(fechaMinima, 'day')) || (isFechaDeshabilitada ? isFechaDeshabilitada(dia) : false);

          return (
            <button
              key={index}
              type="button"
              onClick={() => manejarClickFecha(dia)}
              className={`
                h-10 w-10 rounded-lg flex items-center justify-center text-sm font-medium transition-all
                ${bloqueadoPorRegla ? 'opacity-40 cursor-not-allowed' : ''}
                ${dia.isSame(dayjs(), 'day') ? 'ring-2 ring-blue-300' : ''}
                ${dia.day() === 0 || dia.day() === 6 ? 'text-gray-400' : ''}
                ${dia.month() !== mesActual.month() ? 'text-gray-300' : ''}
                ${tienePermiso(dia) ? 'bg-orange-100 border border-orange-300' : 'hover:bg-blue-50'}
                ${estaSeleccionado(dia) ? 'bg-blue-500 text-white hover:bg-blue-600' : ''}
              `}
            >
              {dia.date()}
              {permiso && (
                <div className="absolute top-0 right-0 w-2 h-2 bg-orange-500 rounded-full"></div>
              )}
            </button>
          );
        })}
      </div>

      {/* Leyenda */}
      <div className="mt-4 flex flex-wrap gap-4 text-xs">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-blue-500 rounded"></div>
          <span>Seleccionado</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-orange-100 border border-orange-300 rounded"></div>
          <span>Con permiso existente</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-blue-100 rounded"></div>
          <span>Hoy</span>
        </div>
      </div>

      {/* Información de permisos */}
      {fechasSeleccionadas && (
        <div className="mt-4 p-3 bg-gray-50 rounded">
          <Text strong>Fechas seleccionadas:</Text>
          <div className="mt-1">
            {duracionSeleccionada === 'VARIOS_DIAS' ? (
              <div>
                <span>{dayjs(fechasSeleccionadas[0]).format('dddd, DD [de] MMMM [de] YYYY')} - {dayjs(fechasSeleccionadas[1]).format('dddd, DD [de] MMMM [de] YYYY')}</span>
                <div className="text-xs text-gray-500 mt-1">
                  ({dayjs(fechasSeleccionadas[0]).format('DD/MM/YYYY')} - {dayjs(fechasSeleccionadas[1]).format('DD/MM/YYYY')})
                </div>
              </div>
            ) : (
              <div>
                <span>{dayjs(fechasSeleccionadas[0]).format('dddd, DD [de] MMMM [de] YYYY')}</span>
                <div className="text-xs text-gray-500 mt-1">
                  ({dayjs(fechasSeleccionadas[0]).format('DD/MM/YYYY')})
                </div>
              </div>
            )}
          </div>

          {/* Mostrar conflictos si los hay */}
          {fechasSeleccionadas.some(fecha => {
            const dia = dayjs(fecha);
            return solicitudesExistentes.some(solicitud => {
              if (solicitud.estado === 'CANCELADA' || solicitud.estado === 'RECHAZADA') return false;
              
              // Si la solicitud tiene días individuales, verificar si la fecha coincide con alguno
              if (solicitud.diasIndividuales && solicitud.diasIndividuales.length > 0) {
                return solicitud.diasIndividuales.some(diaIndividual => {
                  const diaPermiso = dayjs(diaIndividual instanceof Date ? diaIndividual : (diaIndividual as any).toDate());
                  if (!dia.isSame(diaPermiso, 'day')) return false;
                  // Excepción: medio día complementario no es conflicto
                  if (esComplementario(solicitud, dia)) return false;
                  return true;
                });
              } else {
                // Solicitud de rango continuo - usar lógica original
                const fechaInicio = dayjs(solicitud.fechaInicio);
                const fechaFin = dayjs(solicitud.fechaFin);
                if (!dia.isBetween(fechaInicio, fechaFin, 'day', '[]')) return false;
                // Excepción: medio día complementario no es conflicto
                if (esComplementario(solicitud, dia)) return false;
                return true;
              }
            });
          }) && (
              <Alert
                message="Conflicto detectado"
                description="Una o más fechas seleccionadas ya tienen permisos solicitados."
                type="warning"
                showIcon
                className="mt-2"
              />
            )}
        </div>
      )}
    </div>
  );
};

interface HorarioUsuario {
  diaSemana: string;
  horaEntrada: string;
  horaSalida: string;
  tieneComida: boolean;
  ubicacionId: string;
  userId: string;
}

interface SolicitudVacacionesPermisosFormProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  usuarioNombre: string;
  empleadoId?: string;
  empleadoNombre?: string;
  modoRRHH?: boolean;
}

const SolicitudVacacionesPermisosForm: React.FC<SolicitudVacacionesPermisosFormProps> = ({
  visible,
  onClose,
  onSuccess,
  usuarioNombre,
  empleadoId,
  empleadoNombre,
  modoRRHH
}) => {
  // CSS para controlar el comportamiento responsive del RangePicker
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      /* Desktop: Forzar calendario horizontal */
      .desktop-range-picker .ant-picker-panels {
        display: flex !important;
        flex-direction: row !important;
      }
      
      .desktop-range-picker .ant-picker-panel {
        border-right: 1px solid #f0f0f0;
      }
      
      .desktop-range-picker .ant-picker-panel:last-child {
        border-right: none;
      }
      
      /* Mobile: Permitir calendario vertical */
      .mobile-range-picker .ant-picker-panels {
        display: flex !important;
        flex-direction: column !important;
      }
      
      .mobile-range-picker .ant-picker-panel {
        border-right: none;
        border-bottom: 1px solid #f0f0f0;
      }
      
      .mobile-range-picker .ant-picker-panel:last-child {
        border-bottom: none;
      }
      
      /* Evitar cambios automáticos de layout en desktop */
      @media (min-width: 768px) {
        .desktop-range-picker .ant-picker-panels {
          flex-direction: row !important;
        }
      }
    `;
    document.head.appendChild(style);

    return () => {
      document.head.removeChild(style);
    };
  }, []);
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [creandoSolicitud, setCreandoSolicitud] = useState(false);
  const [tipoSeleccionado, setTipoSeleccionado] = useState<TipoSolicitud | null>(null);
  const [detalleVacaciones, setDetalleVacaciones] = useState<DetalleVacacionesUsuario | null>(null);
  const [loadingDetalle, setLoadingDetalle] = useState(false);
  const [validacion, setValidacion] = useState<{
    esValida: boolean;
    errores: string[];
    advertencias: string[];
  } | null>(null);
  const [uploadingDocs, setUploadingDocs] = useState(false);
  const [documentacionFileList, setDocumentacionFileList] = useState<UploadFile[]>([]);
  const [fechasSeleccionadas, setFechasSeleccionadas] = useState<[Date, Date] | null>(null);
  const [esMedioDia, setEsMedioDia] = useState(false);
  const [tipoMedioDia, setTipoMedioDia] = useState<'MAÑANA' | 'TARDE'>('MAÑANA');
  const [tieneHorarioEspecifico, setTieneHorarioEspecifico] = useState(false);
  const [horaInicio, setHoraInicio] = useState<string>('');
  const [horaFin, setHoraFin] = useState<string>('');
  const [paso, setPaso] = useState<'TIPO' | 'DURACION' | 'FORMULARIO'>('TIPO');
  const [duracionSeleccionada, setDuracionSeleccionada] = useState<'UN_DIA' | 'VARIOS_DIAS' | 'MEDIO_DIA' | null>(null);
  const [horarioUsuario, setHorarioUsuario] = useState<HorarioUsuario[]>([]);
  const [loadingHorario, setLoadingHorario] = useState(false);
  const [solicitudesExistentes, setSolicitudesExistentes] = useState<SolicitudVacacionPermiso[]>([]);
  const [vistaCalendario, setVistaCalendario] = useState(false);
  const [modoSeleccion, setModoSeleccion] = useState<'rango' | 'individual'>('rango');
  const [diasIndividuales, setDiasIndividuales] = useState<Date[]>([]);
  const [esRRHHOAdmin, setEsRRHHOAdmin] = useState(false);
  const [excepcionAnticipacion, setExcepcionAnticipacion] = useState(false);

  const permisoMedioDiaOcupado = React.useMemo(() => {
    if (!esMedioDia || duracionSeleccionada !== 'MEDIO_DIA') {
      return { manana: false, tarde: false };
    }

    const fechaObjetivo = fechasSeleccionadas?.[0] ? dayjs(fechasSeleccionadas[0]).startOf('day') : null;
    if (!fechaObjetivo) return { manana: false, tarde: false };

    let manana = false;
    let tarde = false;

    (solicitudesExistentes || []).forEach((solicitud) => {
      if (!solicitud) return;
      if (solicitud.estado === 'CANCELADA' || solicitud.estado === 'RECHAZADA') return;
      if (!solicitud.esMedioDia || !solicitud.tipoMedioDia) return;

      const fechaInicioS = dayjs(solicitud.fechaInicio).startOf('day');
      const fechaFinS = dayjs(solicitud.fechaFin).startOf('day');

      const aplicaEnFecha = (() => {
        if (solicitud.diasIndividuales && solicitud.diasIndividuales.length > 0) {
          return solicitud.diasIndividuales.some((d) => {
            const dd = dayjs(d instanceof Date ? d : (d as any).toDate()).startOf('day');
            return dd.isSame(fechaObjetivo, 'day');
          });
        }
        return fechaObjetivo.isBetween(fechaInicioS, fechaFinS, 'day', '[]');
      })();

      if (!aplicaEnFecha) return;

      if (solicitud.tipoMedioDia === 'MAÑANA') manana = true;
      if (solicitud.tipoMedioDia === 'TARDE') tarde = true;
    });

    return { manana, tarde };
  }, [esMedioDia, duracionSeleccionada, fechasSeleccionadas, solicitudesExistentes]);

  useEffect(() => {
    if (!esMedioDia || duracionSeleccionada !== 'MEDIO_DIA') return;

    const mananaOcupada = permisoMedioDiaOcupado.manana;
    const tardeOcupada = permisoMedioDiaOcupado.tarde;

    // Si la opción seleccionada ya está ocupada, cambiar automáticamente a la otra si está libre
    if (tipoMedioDia === 'MAÑANA' && mananaOcupada && !tardeOcupada) {
      setTipoMedioDia('TARDE');
    }
    if (tipoMedioDia === 'TARDE' && tardeOcupada && !mananaOcupada) {
      setTipoMedioDia('MAÑANA');
    }
  }, [esMedioDia, duracionSeleccionada, permisoMedioDiaOcupado.manana, permisoMedioDiaOcupado.tarde, tipoMedioDia]);

  const justificacionExcepcion = Form.useWatch('justificacionExcepcion', form);

  const resetearFormulario = () => {
    form.resetFields();
    setTipoSeleccionado(null);
    setFechasSeleccionadas(null);
    setDiasIndividuales([]);
    setModoSeleccion('rango');
    setPaso('TIPO');
    setDuracionSeleccionada(null);
    setEsMedioDia(false);
    setTipoMedioDia('MAÑANA');
    setTieneHorarioEspecifico(false);
    setHoraInicio('');
    setHoraFin('');
    setValidacion(null);
    setVistaCalendario(false);
    setDocumentacionFileList([]);
    setExcepcionAnticipacion(false);
    form.setFieldsValue({ justificacionExcepcion: undefined });
  };

  const targetEmpleadoId = empleadoId || auth.currentUser?.uid || '';
  const targetEmpleadoNombre = empleadoNombre || usuarioNombre;
  const creadorId = auth.currentUser?.uid || '';

  const fechaMinimaSeleccionable = tipoSeleccionado === 'VACACIONES'
    ? dayjs().startOf('day').add(7, 'day')
    : null;

  const isFechaNoLaborableVacaciones = (fecha: dayjs.Dayjs) => {
    if (tipoSeleccionado !== 'VACACIONES') return false;
    // Primero: feriados oficiales
    try {
      return isMexicoOfficialHoliday(fecha.toDate());
    } catch {
      // continue
    }

    // Luego: validar contra horario real si existe
    const diasTrabajo = new Set((horarioUsuario || []).map((h) => (h as any).diaSemana));
    if (diasTrabajo.size > 0) {
      const dow = fecha.day();
      const nombreDia = getDayName(dow);
      return !diasTrabajo.has(nombreDia);
    }

    // Fallback: sábados y domingos
    const dow = fecha.day();
    return dow === 0 || dow === 6;
  };

  const disabledDateAnticipacion = (current: any) => {
    if (!current) return false;
    const d = dayjs(current);

    if (tipoSeleccionado === 'VACACIONES' && isFechaNoLaborableVacaciones(d)) return true;

    // RRHH/Admin con excepción activada: permitir sin anticipación
    if (tipoSeleccionado === 'VACACIONES' && esRRHHOAdmin && excepcionAnticipacion) {
      return false;
    }

    if (!fechaMinimaSeleccionable) return false;
    return d.isBefore(fechaMinimaSeleccionable, 'day');
  };

  // Cargar detalle de vacaciones y horario al abrir el modal
  useEffect(() => {
    const cargarDatos = async () => {
      if (!visible || !targetEmpleadoId) return;

      setLoadingDetalle(true);
      setLoadingHorario(true);
      try {
        // Cargar detalle de vacaciones
        const detalle = await solicitudVacacionesPermisosService.getDetalleVacacionesUsuario(targetEmpleadoId);
        setDetalleVacaciones(detalle);

        // Cargar horario del usuario
        const horarios = await solicitudVacacionesPermisosService.getHorarioUsuario(targetEmpleadoId);
        setHorarioUsuario(horarios);

        // Cargar solicitudes existentes del usuario
        const solicitudes = await solicitudVacacionesPermisosService.getSolicitudesUsuario(targetEmpleadoId);
        setSolicitudesExistentes(solicitudes);

        // Determinar si puede usar excepción (RRHH/Admin)
        if (modoRRHH) {
          const canBypass = await (solicitudVacacionesPermisosService as any).esUsuarioRRHHOAdmin?.(creadorId);
          setEsRRHHOAdmin(!!canBypass);
        } else {
          setEsRRHHOAdmin(false);
        }
      } catch (error) {
        console.error('Error al cargar datos:', error);
        message.error('Error al cargar información');
      } finally {
        setLoadingDetalle(false);
        setLoadingHorario(false);
      }
    };

    cargarDatos();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    setExcepcionAnticipacion(false);
    form.setFieldsValue({ justificacionExcepcion: undefined });
  }, [visible, form]);

  // Validar solicitud cuando cambien las fechas o tipo
  useEffect(() => {
    const validarSolicitud = async () => {
      if (!tipoSeleccionado || !targetEmpleadoId) {
        setValidacion(null);
        return;
      }

      // Verificar si tenemos fechas válidas (ya sea rango o días individuales)
      const tieneFechasRango = fechasSeleccionadas && fechasSeleccionadas[0] && fechasSeleccionadas[1];
      const tieneDiasIndividuales = diasIndividuales && diasIndividuales.length > 0;

      if (!tieneFechasRango && !tieneDiasIndividuales) {
        setValidacion(null);
        return;
      }

      try {
        let fechaInicio: Date;
        let fechaFin: Date;
        let diasParaValidacion: Date[] | undefined;

        if (modoSeleccion === 'individual' && diasIndividuales.length > 0) {
          // Para días individuales, usar el primer y último día seleccionado para el rango de validación
          // pero el cálculo real se hará con los días individuales
          const diasOrdenados = [...diasIndividuales].sort((a, b) => a.getTime() - b.getTime());
          fechaInicio = diasOrdenados[0];
          fechaFin = diasOrdenados[diasOrdenados.length - 1];
          diasParaValidacion = diasIndividuales;
        } else if (fechasSeleccionadas) {
          fechaInicio = fechasSeleccionadas[0];
          fechaFin = fechasSeleccionadas[1];

          if (tipoSeleccionado === 'VACACIONES' && duracionSeleccionada === 'VARIOS_DIAS' && modoSeleccion === 'rango') {
            diasParaValidacion = calcularDiasLaborablesEnRango(fechaInicio, fechaFin);
          }
        } else {
          return;
        }

        const resultado = await solicitudVacacionesPermisosService.validarSolicitud(
          targetEmpleadoId,
          tipoSeleccionado,
          fechaInicio,
          fechaFin,
          diasParaValidacion,
          esMedioDia,
          esMedioDia ? tipoMedioDia : undefined,
          modoRRHH && esRRHHOAdmin ? excepcionAnticipacion : undefined,
          modoRRHH && esRRHHOAdmin ? (typeof justificacionExcepcion === 'string' ? justificacionExcepcion.trim() : undefined) : undefined,
          creadorId
        );
        setValidacion(resultado);
      } catch (error) {
        console.error('Error al validar solicitud:', error);
      }
    };

    validarSolicitud();
  }, [tipoSeleccionado, fechasSeleccionadas, diasIndividuales, modoSeleccion, duracionSeleccionada, horarioUsuario, esRRHHOAdmin, excepcionAnticipacion, esMedioDia, tipoMedioDia, justificacionExcepcion]);

  const handleSubmit = async (values: any) => {
    if (!targetEmpleadoId || !creadorId || !tipoSeleccionado) return;

    if (validacion && !validacion.esValida) {
      message.error(validacion.errores?.[0] || 'La solicitud no es válida.');
      return;
    }

    // Verificar que tenemos fechas válidas (rango o días individuales)
    const tieneFechasRango = fechasSeleccionadas && fechasSeleccionadas[0] && fechasSeleccionadas[1];
    const tieneDiasIndividuales = diasIndividuales && diasIndividuales.length > 0;

    if (!tieneFechasRango && !tieneDiasIndividuales) return;

    setLoading(true);
    setCreandoSolicitud(true);
    
    // Mostrar mensaje de inicio
    const hideLoading = message.loading('Creando solicitud...', 0);
    
    try {
      const currentUid = auth.currentUser?.uid;
      if (!currentUid) {
        message.error('No hay sesión activa. Vuelve a iniciar sesión e intenta nuevamente.');
        return;
      }

      let fechaInicio: Date;
      let fechaFin: Date;
      let diasIndividualesSolicitud: Date[] | undefined;

      if (modoSeleccion === 'individual' && diasIndividuales.length > 0) {
        // Para días individuales, usar el primer y último día seleccionado
        const diasOrdenados = [...diasIndividuales].sort((a, b) => a.getTime() - b.getTime());
        fechaInicio = diasOrdenados[0];
        fechaFin = diasOrdenados[diasOrdenados.length - 1];
        diasIndividualesSolicitud = diasIndividuales;
      } else if (fechasSeleccionadas) {
        fechaInicio = fechasSeleccionadas[0];
        fechaFin = fechasSeleccionadas[1];

        if (tipoSeleccionado === 'VACACIONES' && duracionSeleccionada === 'VARIOS_DIAS' && modoSeleccion === 'rango') {
          diasIndividualesSolicitud = calcularDiasLaborablesEnRango(fechaInicio, fechaFin);
        }
      } else {
        return;
      }

      console.log('📝 [FORM] Enviando solicitud con datos:', {
        empleadoId: targetEmpleadoId,
        empleadoNombre: targetEmpleadoNombre,
        tipo: tipoSeleccionado,
        fechaInicio,
        fechaFin,
        modoSeleccion,
        diasIndividuales: modoSeleccion === 'individual' ? diasIndividuales : undefined,
        esMedioDia,
        tipoMedioDia: esMedioDia ? tipoMedioDia : undefined
      });

      // Subir documentos si existen
      let documentacionUrls: string[] = [];
      if (documentacionFileList.length > 0) {
        setUploadingDocs(true);
        try {
          const files = documentacionFileList
            .map((file: any) => file.originFileObj)
            .filter(Boolean);
          // Generar ID temporal para la solicitud
          const tempSolicitudId = `temp_${Date.now()}_${currentUid}`;
          documentacionUrls = await uploadSolicitudDocuments(tempSolicitudId, files);
          console.log('Documentos subidos exitosamente:', documentacionUrls);
        } catch (error) {
          console.error('Error al subir documentos:', error);
          message.error('Error al subir documentos. Intenta nuevamente.');
          setUploadingDocs(false);
          return;
        }
        setUploadingDocs(false);
      }

      const solicitudData: any = {
        empleadoId: targetEmpleadoId,
        empleadoNombre: targetEmpleadoNombre,
        tipo: tipoSeleccionado,
        fechaInicio,
        fechaFin,
        motivo: values.motivo,
        documentacion: documentacionUrls,
        esMedioDia,
        creadoPorId: creadorId || currentUid
      };

      if (modoRRHH && tipoSeleccionado === 'VACACIONES' && esRRHHOAdmin && excepcionAnticipacion) {
        solicitudData.excepcionAnticipacion = true;
        solicitudData.justificacionExcepcion = typeof values.justificacionExcepcion === 'string' ? values.justificacionExcepcion.trim() : values.justificacionExcepcion;
      }

      // Solo agregar campos opcionales si tienen valor
      if (esMedioDia && tipoMedioDia) {
        solicitudData.tipoMedioDia = tipoMedioDia;
      }

      if (tipoSeleccionado === 'COMISION' && tieneHorarioEspecifico) {
        solicitudData.tieneHorarioEspecifico = tieneHorarioEspecifico;
        
        // Priorizar values del formulario, luego estado local
        let horaInicioValue = null;
        let horaFinValue = null;
        
        if (values.horaInicio && values.horaInicio.isValid()) {
          horaInicioValue = values.horaInicio;
        } else if (horaInicio) {
          horaInicioValue = dayjs(horaInicio, 'h:mm A');
        }
        
        if (values.horaFin && values.horaFin.isValid()) {
          horaFinValue = values.horaFin;
        } else if (horaFin) {
          horaFinValue = dayjs(horaFin, 'h:mm A');
        }
        
        // Validación: asegurar que ambas horas estén presentes si se requiere horario específico
        if (tieneHorarioEspecifico && (!horaInicioValue || !horaInicioValue.isValid() || !horaFinValue || !horaFinValue.isValid())) {
          throw new Error('Debe especificar tanto la hora de inicio como la hora de fin para comisiones con horario específico');
        }
        
        // Solo agregar si tenemos valores válidos (después de la validación)
        if (horaInicioValue && horaInicioValue.isValid()) {
          solicitudData.horaInicio = horaInicioValue.format('HH:mm');
        }
        if (horaFinValue && horaFinValue.isValid()) {
          solicitudData.horaFin = horaFinValue.format('HH:mm');
        }
      }

      if (diasIndividualesSolicitud && diasIndividualesSolicitud.length > 0) {
        solicitudData.diasIndividuales = diasIndividualesSolicitud;
      }

      await solicitudVacacionesPermisosService.crearSolicitud(solicitudData);

      // Ocultar loading y mostrar éxito
      hideLoading();
      
      // Mensaje de éxito más detallado
      message.success({
        content: (
          <div className="flex items-center space-x-2">
            <CheckCircleOutlined className="text-green-500" />
            <span>¡Solicitud creada exitosamente! Se ha enviado para aprobación.</span>
          </div>
        ),
        duration: 4
      });
      
      resetearFormulario();
      onClose();
      onSuccess?.();
    } catch (error) {
      console.error('Error al crear solicitud:', error);
      hideLoading();
      message.error({
        content: 'Error al crear la solicitud. Por favor, intenta nuevamente.',
        duration: 4
      });
    } finally {
      setLoading(false);
      setCreandoSolicitud(false);
    }
  };

  const calcularDiasHabiles = (fechaInicio: Date, fechaFin: Date): number => {
    let diasHabiles = 0;
    const fecha = new Date(fechaInicio);

    // Si tenemos horarios del usuario, usar esos para calcular días hábiles
    if (horarioUsuario && horarioUsuario.length > 0) {
      const diasTrabajo = horarioUsuario.map(h => h.diaSemana);

      while (fecha <= fechaFin) {
        if (isMexicoOfficialHoliday(fecha)) {
          fecha.setDate(fecha.getDate() + 1);
          continue;
        }
        const diaSemana = fecha.getDay();
        const nombreDia = getDayName(diaSemana);

        if (diasTrabajo.includes(nombreDia)) {
          diasHabiles++;
        }
        fecha.setDate(fecha.getDate() + 1);
      }
    } else {
      // Cálculo estándar si no hay horarios
      while (fecha <= fechaFin) {
        if (isMexicoOfficialHoliday(fecha)) {
          fecha.setDate(fecha.getDate() + 1);
          continue;
        }
        const diaSemana = fecha.getDay();
        if (diaSemana !== 0 && diaSemana !== 6) {
          diasHabiles++;
        }
        fecha.setDate(fecha.getDate() + 1);
      }
    }

    return diasHabiles;
  };

  const calcularDiasLaborablesEnRango = (inicio: Date, fin: Date): Date[] => {
    const inicioSinHoras = new Date(inicio);
    inicioSinHoras.setHours(0, 0, 0, 0);
    const finSinHoras = new Date(fin);
    finSinHoras.setHours(0, 0, 0, 0);

    const tieneHorario = horarioUsuario && horarioUsuario.length > 0;
    const diasTrabajo = tieneHorario ? new Set(horarioUsuario.map(h => h.diaSemana)) : null;

    const fechas: Date[] = [];
    const cursor = new Date(inicioSinHoras);
    while (cursor <= finSinHoras) {
      if (isMexicoOfficialHoliday(cursor)) {
        cursor.setDate(cursor.getDate() + 1);
        continue;
      }
      const diaSemana = cursor.getDay();
      if (tieneHorario) {
        const nombreDia = getDayName(diaSemana);
        if (diasTrabajo!.has(nombreDia)) {
          fechas.push(new Date(cursor));
        }
      } else {
        if (diaSemana !== 0 && diaSemana !== 6) {
          fechas.push(new Date(cursor));
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    return fechas;
  };

  const calcularFechaFinDiasHabiles = (fechaInicio: Date, diasHabilesNecesarios: number): Date => {
    const fecha = new Date(fechaInicio);
    let contados = 0;

    const tieneHorario = horarioUsuario && horarioUsuario.length > 0;
    const diasTrabajo = tieneHorario ? horarioUsuario.map(h => h.diaSemana) : null;

    while (contados < diasHabilesNecesarios) {
      if (isMexicoOfficialHoliday(fecha)) {
        fecha.setDate(fecha.getDate() + 1);
        continue;
      }
      const diaSemana = fecha.getDay();
      const nombreDia = getDayName(diaSemana);

      if (tieneHorario) {
        if (diasTrabajo!.includes(nombreDia)) {
          contados++;
        }
      } else {
        // Fallback estándar: lunes a viernes
        if (diaSemana !== 0 && diaSemana !== 6) {
          contados++;
        }
      }

      if (contados < diasHabilesNecesarios) {
        fecha.setDate(fecha.getDate() + 1);
      }
    }

    return fecha;
  };

  const obtenerHorarioDelDia = (fecha: Date): HorarioUsuario | null => {
    const diasSemana = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const diaSemana = diasSemana[fecha.getDay()];
    return horarioUsuario.find(h => h.diaSemana === diaSemana) || null;
  };

  const calcularHorasMedioDia = (fecha: Date, tipo: 'MAÑANA' | 'TARDE'): { inicio: string; fin: string } | null => {
    const horario = obtenerHorarioDelDia(fecha);
    if (!horario) return null;

    const entrada = horario.horaEntrada;
    const salida = horario.horaSalida;

    // Calcular horas totales de trabajo (excluyendo comida)
    const horasTotales = calcularHorasTrabajo(entrada, salida, horario.tieneComida);
    const horasMitad = horasTotales / 2;

    if (tipo === 'MAÑANA') {
      // Mañana: desde entrada hasta la mitad del tiempo de trabajo
      const finMañana = sumarHoras(entrada, horasMitad);
      return { inicio: entrada, fin: finMañana };
    } else {
      // Tarde: desde la mitad hasta salida (considerando comida)
      const inicioTarde = horario.tieneComida
        ? sumarHoras(entrada, horasMitad + 1) // +1 hora de comida
        : sumarHoras(entrada, horasMitad);
      return { inicio: inicioTarde, fin: salida };
    }
  };

  const calcularHorasTrabajo = (entrada: string, salida: string, tieneComida: boolean): number => {
    const [horaEntrada, minEntrada] = entrada.split(':').map(Number);
    const [horaSalida, minSalida] = salida.split(':').map(Number);

    const minutosEntrada = horaEntrada * 60 + minEntrada;
    const minutosSalida = horaSalida * 60 + minSalida;

    let minutosTotal = minutosSalida - minutosEntrada;

    // Si tiene comida, restar 1 hora (60 minutos)
    if (tieneComida) {
      minutosTotal -= 60;
    }

    return minutosTotal / 60; // Convertir a horas
  };

  const sumarHoras = (horaInicial: string, horasASumar: number): string => {
    const [hora, min] = horaInicial.split(':').map(Number);
    const minutosIniciales = hora * 60 + min;
    const minutosFinales = minutosIniciales + (horasASumar * 60);

    const horaFinal = Math.floor(minutosFinales / 60);
    const minutosFinal = minutosFinales % 60;

    return `${horaFinal.toString().padStart(2, '0')}:${minutosFinal.toString().padStart(2, '0')}`;
  };

  // Obtener información del permiso en una fecha específica
  const getPermisoEnFecha = (fecha: dayjs.Dayjs): SolicitudVacacionPermiso | null => {
    return solicitudesExistentes.find(solicitud => {
      if (solicitud.estado === 'CANCELADA' || solicitud.estado === 'RECHAZADA') return false;

      // Si la solicitud tiene días individuales, verificar si la fecha coincide con alguno
      if (solicitud.diasIndividuales && solicitud.diasIndividuales.length > 0) {
        return solicitud.diasIndividuales.some(dia => {
          // Convertir a dayjs si es necesario (puede ser Timestamp de Firestore)
          const diaPermiso = dayjs(dia instanceof Date ? dia : (dia as any).toDate());
          return fecha.isSame(diaPermiso, 'day');
        });
      } else {
        // Solicitud de rango continuo - usar lógica original
        const fechaInicio = dayjs(solicitud.fechaInicio);
        const fechaFin = dayjs(solicitud.fechaFin);
        return fecha.isBetween(fechaInicio, fechaFin, 'day', '[]');
      }
    }) || null;
  };

  const handleDuracionSelect = (duracion: 'UN_DIA' | 'VARIOS_DIAS' | 'MEDIO_DIA') => {
    setDuracionSeleccionada(duracion);
    setEsMedioDia(duracion === 'MEDIO_DIA');

    if (duracion === 'UN_DIA' || duracion === 'MEDIO_DIA') {
      setFechasSeleccionadas(null);
      form.setFieldsValue({ fechas: null });
    } else {
      setFechasSeleccionadas(null);
      form.setFieldsValue({ fechas: null });
    }

    setPaso('FORMULARIO');
  };

  const handleTipoSelect = (tipo: TipoSolicitud) => {
    setTipoSeleccionado(tipo);
    setDuracionSeleccionada(null);
    setEsMedioDia(false);
    setFechasSeleccionadas(null);
    form.setFieldsValue({ tipo, fechas: null });

    if (tipo === 'MATERNIDAD' || tipo === 'PATERNIDAD') {
      setPaso('FORMULARIO');
    } else {
      setPaso('DURACION');
    }
  };

  const diasSolicitados = (() => {
    if (tipoSeleccionado === 'MATERNIDAD' && fechasSeleccionadas) {
      const inicio = fechasSeleccionadas[0];
      const fin = fechasSeleccionadas[1];
      const diffMs = fin.getTime() - inicio.getTime();
      return Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1; // días naturales
    }

    if (modoSeleccion === 'individual' && diasIndividuales.length > 0) {
      // Para días individuales, contar solo los días seleccionados que son hábiles
      return diasIndividuales.filter(dia => {
        const diaSemana = dia.getDay();
        if (horarioUsuario && horarioUsuario.length > 0) {
          const nombreDia = getDayName(diaSemana);
          return horarioUsuario.some(h => h.diaSemana === nombreDia);
        } else {
          return diaSemana !== 0 && diaSemana !== 6; // Excluir sábados y domingos
        }
      }).length;
    }

    return fechasSeleccionadas ? calcularDiasHabiles(fechasSeleccionadas[0], fechasSeleccionadas[1]) : 0;
  })();

  const diasSolicitadosFechas = (() => {
    if (tipoSeleccionado !== 'VACACIONES') return [] as Date[];

    if (duracionSeleccionada === 'UN_DIA' || duracionSeleccionada === 'MEDIO_DIA') {
      return fechasSeleccionadas ? [new Date(fechasSeleccionadas[0])] : [];
    }

    if (modoSeleccion === 'individual' && diasIndividuales.length > 0) {
      return diasIndividuales
        .filter(dia => {
          if (isMexicoOfficialHoliday(dia)) return false;
          const diaSemana = dia.getDay();
          if (horarioUsuario && horarioUsuario.length > 0) {
            const nombreDia = getDayName(diaSemana);
            return horarioUsuario.some(h => h.diaSemana === nombreDia);
          }
          return diaSemana !== 0 && diaSemana !== 6;
        })
        .sort((a, b) => a.getTime() - b.getTime());
    }

    if (fechasSeleccionadas) {
      return calcularDiasLaborablesEnRango(fechasSeleccionadas[0], fechasSeleccionadas[1]);
    }

    return [] as Date[];
  })();

  const resumenDiasTrabajoSemana = (() => {
    if (!horarioUsuario || horarioUsuario.length === 0) return null;

    const diasUnicos = Array.from(
      new Set(horarioUsuario.map(h => h.diaSemana))
    ) as string[];

    if (diasUnicos.length === 0) return null;

    const orden = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    diasUnicos.sort((a, b) => orden.indexOf(a) - orden.indexOf(b));

    const primero = diasUnicos[0];
    const ultimo = diasUnicos[diasUnicos.length - 1];
    const rango = primero === ultimo ? primero : `${primero} a ${ultimo}`;

    return {
      dias: diasUnicos,
      descripcion: `${rango} (${diasUnicos.length} días a la semana)`
    };
  })();

  const detalleDiasPaternidad = (() => {
    if (tipoSeleccionado !== 'PATERNIDAD' || !fechasSeleccionadas) return null;

    const inicio = fechasSeleccionadas[0];
    const fin = fechasSeleccionadas[1];

    const dias: Date[] = [];
    const fecha = new Date(inicio);

    const tieneHorario = horarioUsuario && horarioUsuario.length > 0;
    const diasTrabajo = tieneHorario ? horarioUsuario.map(h => h.diaSemana) : null;

    while (fecha <= fin) {
      const diaSemana = fecha.getDay();
      const nombreDia = getDayName(diaSemana);

      if (tieneHorario) {
        if (diasTrabajo!.includes(nombreDia)) {
          dias.push(new Date(fecha));
        }
      } else {
        if (diaSemana !== 0 && diaSemana !== 6) {
          dias.push(new Date(fecha));
        }
      }

      fecha.setDate(fecha.getDate() + 1);
    }

    return dias;
  })();

  const configuracionTipo = tipoSeleccionado
    ? (CONFIGURACION_TIPOS_SOLICITUD as any)?.[tipoSeleccionado]
    : null;

  const renderTipoIcon = (iconKey: string) => {
    // Iconos estilo flat / minimalistas usando emojis
    switch (iconKey) {
      case 'CalendarOutlined':
        return <>📅</>;
      case 'UserOutlined':
        return <>👶</>;
      case 'HeartOutlined':
        return <>🤰</>;
      case 'CarOutlined':
        return <>🚗</>;
      case 'MedicineBoxOutlined':
        return <>🩺</>;
      case 'HeartTwoTone':
        return <>🖤</>;
      case 'DollarCircleOutlined':
        return <>💸</>;
      case 'QuestionCircleOutlined':
        return <>❓</>;
      default:
        return <>📅</>;
    }
  };

  return (
    <Modal
      title={
        <div>
          <div className="flex items-center mb-3" style={{ marginTop: '-4px' }}>
            {paso !== 'TIPO' && (
              <Button
                type="text"
                icon={<LeftOutlined />}
                onClick={() => {
                  if (paso === 'FORMULARIO') {
                    if (tipoSeleccionado === 'MATERNIDAD' || tipoSeleccionado === 'PATERNIDAD') {
                      setPaso('TIPO');
                    } else {
                      setPaso('DURACION');
                    }
                  } else {
                    setPaso('TIPO');
                  }
                }}
                className="flex items-center text-gray-600 hover:text-gray-800 -ml-2"
                size="small"
                style={{ height: '24px', padding: '0 8px' }}
              >
                Volver
              </Button>
            )}
          </div>
          <div className="flex items-center space-x-2 sm:space-x-3">
            <div className="flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-lg">
              <CalendarOutlined className="text-white text-sm sm:text-base" />
            </div>
            <div>
              <Title level={window.innerWidth < 768 ? 5 : 4} className="m-0">Nueva Solicitud</Title>
              <Text type="secondary" className="text-xs sm:text-sm hidden sm:block">Completa los datos de tu solicitud</Text>
            </div>
          </div>
        </div>
      }
      open={visible}
      onCancel={() => {
        setDocumentacionFileList([]);
        onClose();
      }}
      footer={null}
      width={window.innerWidth < 768 ? '100%' : window.innerWidth < 1024 ? 800 : 1200}
      style={window.innerWidth < 768 ? { margin: 0, maxWidth: 'none' } : {}}
      centered
      destroyOnClose
      className="vacation-form-modal"
    >
      <div className="space-y-6">
        {paso === 'TIPO' ? (
          // Paso 1: Selección de tipo de permiso
          <Card>
            <div className="text-center space-y-6">
              <div>
                <Title level={4}>¿Qué tipo de permiso necesitas?</Title>
                <Text type="secondary">Selecciona el tipo de solicitud que deseas realizar</Text>
              </div>

              <Row gutter={[16, 16]} justify="center">
                {Object.entries(CONFIGURACION_TIPOS_SOLICITUD).map(([key, config]) => {
                  const seleccionado = tipoSeleccionado === key;
                  return (
                    <Col key={key} xs={24} sm={12} md={8}>
                      <Card
                        hoverable
                        className={`cursor-pointer transition-all ${seleccionado ? 'border-blue-500 shadow-lg' : ''}`}
                        onClick={() => handleTipoSelect(key as TipoSolicitud)}
                        style={{ height: 150, borderRadius: 16 }}
                      >
                        <div className="text-center space-y-3">
                          <div className="flex justify-center items-center">
                            <span className="text-3xl">
                              {renderTipoIcon(config.icon)}
                            </span>
                          </div>
                          <Title level={5} className="mb-0">{config.nombre}</Title>
                          <Text type="secondary" className="text-sm">
                            {config.descripcion}
                          </Text>
                        </div>
                      </Card>
                    </Col>
                  );
                })}
              </Row>
            </div>
          </Card>
        ) : paso === 'DURACION' ? (
          // Paso 2: Selección de duración
          <Card>
            <div className="text-center space-y-6">
              <div>
                <Title level={4}>¿Cuánto tiempo necesitas?</Title>
                <Text type="secondary">Selecciona la duración de tu solicitud para continuar</Text>
              </div>

              <Row gutter={[16, 16]} justify="center">
                <Col xs={24} sm={8}>
                  <Card
                    hoverable
                    className={`cursor-pointer transition-all ${duracionSeleccionada === 'UN_DIA' ? 'border-blue-500 shadow-lg' : ''
                      }`}
                    onClick={() => handleDuracionSelect('UN_DIA')}
                    style={{ height: 160 }}
                  >
                    <div className="text-center space-y-3">
                      <div className="text-3xl">📅</div>
                      <Title level={5} className="mb-0">Un día</Title>
                      <Text type="secondary" className="text-sm">
                        Solicitar un día completo de vacaciones o permiso
                      </Text>
                    </div>
                  </Card>
                </Col>

                <Col xs={24} sm={8}>
                  <Card
                    hoverable
                    className={`cursor-pointer transition-all ${duracionSeleccionada === 'VARIOS_DIAS' ? 'border-blue-500 shadow-lg' : ''
                      }`}
                    onClick={() => handleDuracionSelect('VARIOS_DIAS')}
                    style={{ height: 160 }}
                  >
                    <div className="text-center space-y-3">
                      <div className="text-3xl">🗓️</div>
                      <Title level={5} className="mb-0">Varios días</Title>
                      <Text type="secondary" className="text-sm">
                        Solicitar múltiples días consecutivos
                      </Text>
                    </div>
                  </Card>
                </Col>

                <Col xs={24} sm={8}>
                  <Card
                    hoverable
                    className={`cursor-pointer transition-all ${duracionSeleccionada === 'MEDIO_DIA' ? 'border-blue-500 shadow-lg' : ''
                      }`}
                    onClick={() => handleDuracionSelect('MEDIO_DIA')}
                    style={{ height: 160 }}
                  >
                    <div className="text-center space-y-3">
                      <div className="text-3xl">🕐</div>
                      <Title level={5} className="mb-0">Medio día</Title>
                      <Text type="secondary" className="text-sm">
                        Solicitar solo mañana o tarde
                        {loadingHorario && ' (cargando horario...)'}
                      </Text>
                    </div>
                  </Card>
                </Col>
              </Row>

              <div className="flex justify-center">
                <Button onClick={onClose} size="large">
                  Cancelar
                </Button>
              </div>
            </div>
          </Card>
        ) : (
          <Row gutter={[16, 16]}>
            {/* Formulario - Responsive */}
            <Col xs={24} lg={12}>
              <Card
                title={<span className="text-sm sm:text-base">Información de la Solicitud</span>}
                className="h-full"
                size={window.innerWidth < 768 ? 'small' : 'default'}
              >
                <Form form={form} onFinish={handleSubmit} layout="vertical">
                  {resumenDiasTrabajoSemana && (
                    <div className="mb-3 text-xs sm:text-sm text-gray-600">
                      Horario habitual: {resumenDiasTrabajoSemana.descripcion}
                    </div>
                  )}
                  {/* Guardar tipo de forma oculta, ya fue elegido en el paso anterior */}
                  <Form.Item name="tipo" initialValue={tipoSeleccionado} hidden>
                    <Input type="hidden" />
                  </Form.Item>

                  {configuracionTipo && (
                    <div className="mb-4">
                      <label className="text-sm font-medium text-gray-700 block mb-1">Tipo de Solicitud</label>
                      <div className="inline-flex items-center px-3 py-2 rounded-lg border border-blue-200 bg-blue-50">
                        <span className="text-blue-600 font-medium">{configuracionTipo.nombre}</span>
                      </div>
                    </div>
                  )}
                  {configuracionTipo && (
                    <Alert
                      message={configuracionTipo.nombre}
                      description={
                        <div className="space-y-1">
                          <div>{configuracionTipo.descripcion}</div>
                          <div className="flex flex-wrap gap-1 sm:gap-2 mt-2">
                            {configuracionTipo.requiereAprobacion && (
                              <Tag color="orange" className={window.innerWidth < 768 ? 'text-xs' : ''}>Requiere aprobación</Tag>
                            )}
                            {configuracionTipo.descontarVacaciones && (
                              <Tag color="red" className={window.innerWidth < 768 ? 'text-xs' : ''}>Descuenta vacaciones</Tag>
                            )}
                            {configuracionTipo.diasMaximos && (
                              <Tag color="blue" className={window.innerWidth < 768 ? 'text-xs' : ''}>Máx {configuracionTipo.diasMaximos} días</Tag>
                            )}
                            {configuracionTipo.requiereDocumentacion && (
                              <Tag color="purple" className={window.innerWidth < 768 ? 'text-xs' : ''}>Req. docs</Tag>
                            )}
                          </div>
                          {tipoSeleccionado === 'PATERNIDAD' && detalleDiasPaternidad && detalleDiasPaternidad.length > 0 && (
                            <div className="mt-2 text-xs sm:text-sm text-gray-700">
                              <div>
                                Se te han asignado automáticamente <strong>{detalleDiasPaternidad.length}</strong> días hábiles de permiso de paternidad.
                              </div>
                              <div className="mt-1">
                                Días que se tomarán:
                                <ul className="list-disc list-inside mt-1">
                                  {detalleDiasPaternidad.map((d, idx) => (
                                    <li key={idx}>{dayjs(d).format('dddd DD/MM/YYYY')}</li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          )}
                        </div>
                      }
                      type="info"
                      showIcon
                      className="mb-4"
                    />
                  )}

                  {tipoSeleccionado === 'VACACIONES' && !(modoRRHH && esRRHHOAdmin && excepcionAnticipacion) && (
                    <Alert
                      message="Anticipación requerida"
                      description={`Las vacaciones deben solicitarse con al menos 7 días de anticipación. Fecha mínima: ${fechaMinimaSeleccionable ? fechaMinimaSeleccionable.format('DD/MM/YYYY') : ''}.`}
                      type="info"
                      showIcon
                      className="mb-4"
                    />
                  )}

                  <div className="mb-4">
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-sm font-medium text-gray-700">
                        {duracionSeleccionada === 'VARIOS_DIAS' ? 'Fechas de la Solicitud' : 'Fecha de la Solicitud'}
                      </label>
                      <Button
                        type="text"
                        icon={vistaCalendario ? <CalendarOutlined /> : <CalendarOutlined />}
                        onClick={() => {
                          // Sincronizar valores del formulario antes de cambiar vista
                          const valoresFormulario = form.getFieldValue('fechas');
                          if (valoresFormulario && !vistaCalendario) {
                            // Cambiando de vista compacta a calendario: convertir dayjs a Date
                            if (Array.isArray(valoresFormulario)) {
                              // RangePicker
                              setFechasSeleccionadas([valoresFormulario[0].toDate(), valoresFormulario[1].toDate()]);
                            } else {
                              // DatePicker
                              setFechasSeleccionadas([valoresFormulario.toDate(), valoresFormulario.toDate()]);
                            }
                          }
                          setVistaCalendario(!vistaCalendario);
                        }}
                        className="text-blue-600"
                      >
                        {vistaCalendario ? 'Vista Compacta' : 'Vista Calendario'}
                      </Button>
                    </div>

                    {duracionSeleccionada === 'VARIOS_DIAS' && !vistaCalendario && (
                      <div className="mb-3">
                        <Radio.Group
                          value={modoSeleccion}
                          onChange={(e) => setModoSeleccion(e.target.value)}
                          size="small"
                        >
                          <Radio.Button value="rango">Días Consecutivos</Radio.Button>
                          <Radio.Button value="individual">Días Salteados</Radio.Button>
                        </Radio.Group>
                      </div>
                    )}
                  </div>

                  <Form.Item
                    name="fechas"
                    rules={[{ required: true, message: duracionSeleccionada === 'VARIOS_DIAS' ? 'Selecciona el rango de fechas' : 'Selecciona la fecha' }]}
                  >
                    {vistaCalendario ? (
                      <CalendarioGrande
                        solicitudesExistentes={solicitudesExistentes}
                        duracionSeleccionada={duracionSeleccionada}
                        esMedioDia={esMedioDia}
                        tipoMedioDia={tipoMedioDia}
                        fechaMinima={tipoSeleccionado === 'VACACIONES' && esRRHHOAdmin && excepcionAnticipacion ? null : fechaMinimaSeleccionable}
                        isFechaDeshabilitada={isFechaNoLaborableVacaciones}
                        onFechaSeleccionada={(fechas) => {
                          setFechasSeleccionadas(fechas);
                          // Convertir Date a dayjs para compatibilidad con Ant Design
                          if (fechas) {
                            const dayjsFechas = duracionSeleccionada === 'VARIOS_DIAS'
                              ? [dayjs(fechas[0]), dayjs(fechas[1])]
                              : dayjs(fechas[0]);
                            form.setFieldsValue({ fechas: dayjsFechas });
                          } else {
                            form.setFieldsValue({ fechas: null });
                          }
                        }}
                        fechasSeleccionadas={fechasSeleccionadas}
                      />
                    ) : duracionSeleccionada === 'VARIOS_DIAS' ? (
                      modoSeleccion === 'rango' ? (
                        <RangePicker
                          style={{ width: '100%' }}
                          size="large"
                          format="DD/MM/YYYY"
                          placeholder={['Fecha inicio', 'Fecha fin']}
                          disabledDate={disabledDateAnticipacion}
                          popupClassName={window.innerWidth < 768 ? "mobile-range-picker" : "desktop-range-picker"}
                          getPopupContainer={(trigger) => trigger.parentElement || document.body}
                          cellRender={(current) => {
                            if (typeof current === 'string' || typeof current === 'number') return current;
                            const currentDayjs = dayjs(current);
                            const permiso = getPermisoEnFecha(currentDayjs);
                            if (permiso) {
                              return (
                                <div className="ant-picker-cell-inner" style={{
                                  backgroundColor: '#fff2e8',
                                  border: '1px solid #ffbb96',
                                  borderRadius: '4px'
                                }}>
                                  {currentDayjs.date()}
                                </div>
                              );
                            }
                            return <div className="ant-picker-cell-inner">{currentDayjs.date()}</div>;
                          }}
                          onChange={(dates) => {
                            if (dates && dates[0] && dates[1]) {
                              setFechasSeleccionadas([dates[0].toDate(), dates[1].toDate()]);
                              setDiasIndividuales([]);
                            } else {
                              setFechasSeleccionadas(null);
                            }
                          }}
                        />
                      ) : (
                        <div className="border rounded-lg p-4">
                          <div className="mb-3">
                            <Text type="secondary" className="text-sm">
                              Selecciona días individuales. Haz clic en "Agregar Día" para cada fecha que desees solicitar.
                            </Text>
                          </div>
                          <div className="flex gap-2 mb-3">
                            <DatePicker
                              style={{ flex: 1 }}
                              size="large"
                              format="DD/MM/YYYY"
                              placeholder="Selecciona un día"
                              disabledDate={disabledDateAnticipacion}
                              onChange={(date) => {
                                if (date) {
                                  const fechaSeleccionada = date.toDate();
                                  const yaSeleccionada = diasIndividuales.some(d => dayjs(d).isSame(date, 'day'));

                                  if (!yaSeleccionada) {
                                    const nuevasFechas = [...diasIndividuales, fechaSeleccionada].sort((a, b) => a.getTime() - b.getTime());
                                    setDiasIndividuales(nuevasFechas);
                                    form.setFieldsValue({ fechas: nuevasFechas.map(d => dayjs(d)) });
                                  } else {
                                    message.warning('Este día ya está seleccionado');
                                  }
                                }
                              }}
                              cellRender={(current) => {
                                if (typeof current === 'string' || typeof current === 'number') return current;
                                const currentDayjs = dayjs(current);
                                const permiso = getPermisoEnFecha(currentDayjs);
                                const isSelected = diasIndividuales.some(d => dayjs(d).isSame(currentDayjs, 'day'));

                                return (
                                  <div
                                    className="ant-picker-cell-inner"
                                    style={{
                                      backgroundColor: isSelected ? '#1890ff' : (permiso ? '#fff2e8' : 'transparent'),
                                      color: isSelected ? 'white' : 'inherit',
                                      border: permiso ? '1px solid #ffbb96' : 'none',
                                      borderRadius: '4px'
                                    }}
                                  >
                                    {currentDayjs.date()}
                                  </div>
                                );
                              }}
                            />
                          </div>

                          {diasIndividuales.length > 0 && (
                            <div className="mt-3">
                              <Text strong className="text-sm">Días seleccionados ({diasIndividuales.length}):</Text>
                              <div className="flex flex-wrap gap-1 mt-2">
                                {diasIndividuales.map((dia, index) => (
                                  <Tag
                                    key={`${dia.getTime()}-${index}`}
                                    closable
                                    color="blue"
                                    onClose={() => {
                                      const nuevasFechas = diasIndividuales.filter(d => d.getTime() !== dia.getTime());
                                      setDiasIndividuales(nuevasFechas);
                                      form.setFieldsValue({ fechas: nuevasFechas.length > 0 ? nuevasFechas.map(d => dayjs(d)) : null });
                                    }}
                                  >
                                    {dayjs(dia).format('DD/MM/YYYY')}
                                  </Tag>
                                ))}
                              </div>
                            </div>
                          )}

                          {diasIndividuales.length === 0 && (
                            <Alert
                              message="Selecciona al menos un día"
                              description="Usa el calendario para seleccionar los días que deseas solicitar como vacaciones."
                              type="info"
                              showIcon
                              className="mt-2"
                            />
                          )}
                        </div>
                      )
                    ) : (
                      <DatePicker
                        style={{ width: '100%' }}
                        size="large"
                        format="DD/MM/YYYY"
                        placeholder="Selecciona la fecha"
                        disabledDate={disabledDateAnticipacion}
                        cellRender={(current) => {
                          if (typeof current === 'string' || typeof current === 'number') return current;
                          const currentDayjs = dayjs(current);
                          const permiso = getPermisoEnFecha(currentDayjs);
                          if (permiso) {
                            return (
                              <div className="ant-picker-cell-inner" style={{
                                backgroundColor: '#fff2e8',
                                border: '1px solid #ffbb96',
                                borderRadius: '4px'
                              }}>
                                {currentDayjs.date()}
                              </div>
                            );
                          }
                          return <div className="ant-picker-cell-inner">{currentDayjs.date()}</div>;
                        }}
                        onChange={(date) => {
                          if (date) {
                            const inicio = date.toDate();

                            if (tipoSeleccionado === 'MATERNIDAD') {
                              const fin = new Date(inicio);
                              fin.setDate(fin.getDate() + 83); // 84 días naturales
                              setFechasSeleccionadas([inicio, fin]);
                            } else if (tipoSeleccionado === 'PATERNIDAD') {
                              const configPaternidad = CONFIGURACION_TIPOS_SOLICITUD.PATERNIDAD;
                              const dias = configPaternidad.diasMaximos || 5;
                              const fin = calcularFechaFinDiasHabiles(inicio, dias);
                              setFechasSeleccionadas([inicio, fin]);
                            } else {
                              setFechasSeleccionadas([inicio, inicio]);
                            }

                            form.setFieldsValue({ fechas: date });
                          } else {
                            setFechasSeleccionadas(null);
                            form.setFieldsValue({ fechas: null });
                          }
                        }}
                      />
                    )}
                  </Form.Item>

                  {modoRRHH && tipoSeleccionado === 'VACACIONES' && esRRHHOAdmin && (
                    <div className="mt-4">
                      <Divider />
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <Text strong>Excepción por urgencia</Text>
                          <div className="text-xs text-gray-600">
                            Permite crear la solicitud sin cumplir los 7 días de anticipación (solo RRHH/Admin).
                          </div>
                        </div>
                        <Switch
                          checked={excepcionAnticipacion}
                          onChange={(checked) => {
                            setExcepcionAnticipacion(checked);
                            if (!checked) {
                              form.setFieldsValue({ justificacionExcepcion: undefined });
                            }
                          }}
                        />
                      </div>

                      {excepcionAnticipacion && (
                        <div className="mt-3">
                          <Alert
                            message="Requiere justificación"
                            description="Al usar la excepción por urgencia, debes dejar evidencia del motivo."
                            type="warning"
                            showIcon
                            className="mb-3"
                          />
                          <Form.Item
                            name="justificacionExcepcion"
                            rules={[{ required: true, message: 'La justificación es obligatoria' }]}
                          >
                            <TextArea
                              rows={3}
                              placeholder="Justificación de la urgencia (obligatorio)"
                              maxLength={500}
                              showCount
                            />
                          </Form.Item>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Opción de medio día */}
                  {esMedioDia && fechasSeleccionadas && (
                    <Form.Item label="Horario de Medio Día">
                      <div className="space-y-3">
                        <Radio.Group
                          value={tipoMedioDia}
                          onChange={(e) => setTipoMedioDia(e.target.value)}
                        >
                          <Radio value="MAÑANA" disabled={permisoMedioDiaOcupado.manana}>
                            <div>
                              <div className="font-medium">Mañana</div>
                              <div className="text-xs text-gray-500">
                                {(() => {
                                  const horarios = calcularHorasMedioDia(fechasSeleccionadas[0], 'MAÑANA');
                                  return horarios ? `${horarios.inicio} - ${horarios.fin}` : 'Horario no disponible';
                                })()}
                              </div>
                            </div>
                          </Radio>
                          <Radio value="TARDE" disabled={permisoMedioDiaOcupado.tarde}>
                            <div>
                              <div className="font-medium">Tarde</div>
                              <div className="text-xs text-gray-500">
                                {(() => {
                                  const horarios = calcularHorasMedioDia(fechasSeleccionadas[0], 'TARDE');
                                  return horarios ? `${horarios.inicio} - ${horarios.fin}` : 'Horario no disponible';
                                })()}
                              </div>
                            </div>
                          </Radio>
                        </Radio.Group>
                      </div>
                    </Form.Item>
                  )}

                  {/* Horario específico para comisiones de un día */}
                  {tipoSeleccionado === 'COMISION' && duracionSeleccionada === 'UN_DIA' && fechasSeleccionadas && (
                    <Form.Item label="Horario de Comisión">
                      <div className="space-y-3">
                        <div className="flex items-center space-x-4 mb-4">
                          <Checkbox
                            checked={tieneHorarioEspecifico}
                            onChange={(e: any) => {
                              const checked = e.target.checked;
                              setTieneHorarioEspecifico(checked);
                              // Limpiar los campos de hora cuando se desmarca
                              if (!checked) {
                                form.setFieldsValue({ horaInicio: null, horaFin: null });
                                setHoraInicio('');
                                setHoraFin('');
                              }
                            }}
                          >
                            <span className="font-medium">Especificar horario</span>
                          </Checkbox>
                          {!tieneHorarioEspecifico && (
                            <div className="text-sm text-gray-600 bg-gray-50 px-3 py-1 rounded">
                              Día completo de trabajo
                            </div>
                          )}
                        </div>

                        {tieneHorarioEspecifico && (
                          <div className="grid grid-cols-2 gap-4 ml-6">
                            <Form.Item
                              name="horaInicio"
                              label="Hora de inicio"
                              rules={[{ required: tieneHorarioEspecifico, message: 'Selecciona la hora de inicio' }]}
                            >
                              <TimePicker
                                format="h:mm A"
                                use12Hours
                                placeholder="Seleccionar hora"
                                style={{ width: '100%' }}
                                onChange={(time: any) => {
                                  setHoraInicio(time ? time.format('h:mm A') : '');
                                }}
                              />
                            </Form.Item>
                            <Form.Item
                              name="horaFin"
                              label="Hora de fin"
                              rules={[{ required: tieneHorarioEspecifico, message: 'Selecciona la hora de fin' }]}
                            >
                              <TimePicker
                                format="h:mm A"
                                use12Hours
                                placeholder="Seleccionar hora"
                                style={{ width: '100%' }}
                                onChange={(time: any) => {
                                  setHoraFin(time ? time.format('h:mm A') : '');
                                }}
                              />
                            </Form.Item>
                          </div>
                        )}
                      </div>
                    </Form.Item>
                  )}

                  {diasSolicitados > 0 && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
                      <div className="flex items-center space-x-2">
                        <ClockCircleOutlined className="text-blue-600" />
                        <Text strong>
                          {duracionSeleccionada === 'MEDIO_DIA'
                            ? `Medio día solicitado (${tipoMedioDia.toLowerCase()})`
                            : duracionSeleccionada === 'UN_DIA'
                              ? '1 día hábil solicitado'
                              : `${diasSolicitados} días hábiles solicitados`
                          }
                        </Text>
                      </div>

                      {tipoSeleccionado === 'VACACIONES' && duracionSeleccionada === 'VARIOS_DIAS' && diasSolicitadosFechas.length > 0 && (
                        <div className="mt-2">
                          <div className="text-xs text-gray-600 mb-1">Días que se tomarán:</div>
                          <div className="flex flex-wrap gap-1">
                            {diasSolicitadosFechas.map((d, idx) => (
                              <Tag key={`${d.getTime()}-${idx}`} color="blue">
                                {dayjs(d).format('ddd DD/MM/YYYY')}
                              </Tag>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <Form.Item
                    name="motivo"
                    label="Motivo/Descripción"
                    rules={[{ required: true, message: 'Describe el motivo de la solicitud' }]}
                  >
                    <TextArea
                      rows={4}
                      placeholder="Describe el motivo de tu solicitud..."
                      maxLength={500}
                      showCount
                    />
                  </Form.Item>

                  {configuracionTipo?.requiereDocumentacion && (
                    <Form.Item
                      name="documentacion"
                      label="Documentación de Soporte"
                      extra="Sube los documentos que respalden tu solicitud"
                      rules={[
                        {
                          required: true,
                          message: 'La documentación es obligatoria para este tipo de solicitud'
                        },
                        {
                          validator: () => {
                            if (documentacionFileList.length === 0) {
                              return Promise.reject(new Error('Debes subir al menos un documento'));
                            }
                            return Promise.resolve();
                          }
                        }
                      ]}
                    >
                      <Upload
                        multiple
                        beforeUpload={() => false}
                        fileList={documentacionFileList}
                        onChange={({ fileList }) => setDocumentacionFileList(fileList)}
                        onRemove={() => {
                          return true;
                        }}
                        itemRender={(_originNode: any, file: any, _fileList: any, actions: any) => {
                          return (
                            <div className="flex items-center justify-between">
                              <div className="truncate" style={{ maxWidth: 340 }}>
                                {file.name}
                              </div>
                              <Button
                                danger
                                size="small"
                                type="link"
                                onClick={() => actions.remove()}
                              >
                                Quitar
                              </Button>
                            </div>
                          );
                        }}
                        listType="text"
                        accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                        maxCount={5}
                      >
                        <Button icon={<UploadOutlined />} loading={uploadingDocs}>
                          {uploadingDocs ? 'Subiendo...' : 'Subir Archivos'}
                        </Button>
                      </Upload>
                    </Form.Item>
                  )}

                  {/* Validaciones */}
                  {validacion && (
                    <div className="space-y-2">
                      {validacion.errores.length > 0 && (
                        <Alert
                          message={validacion.errores.some(error => 
                            error.includes('configuración') || 
                            error.includes('Firestore') ||
                            error.includes('Error al verificar')
                          ) ? "Problema de Configuración" : "Errores de Validación"}
                          description={
                            <div className="space-y-2">
                              <ul className="list-disc list-inside">
                                {validacion.errores.map((error, index) => (
                                  <li key={index}>{error}</li>
                                ))}
                              </ul>
                              {validacion.errores.some(error => 
                                error.includes('configuración') || 
                                error.includes('Firestore')
                              ) && (
                                <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded">
                                  <Text strong className="text-red-800 text-sm">
                                    📞 Contacta al administrador del sistema
                                  </Text>
                                  <div className="text-xs text-red-600 mt-1">
                                    Tu cuenta necesita configuración de vacaciones para poder solicitar días libres.
                                    El administrador debe configurar tu fecha de ingreso y datos de vacaciones.
                                  </div>
                                </div>
                              )}
                            </div>
                          }
                          type="error"
                          showIcon
                        />
                      )}

                      {validacion.advertencias.length > 0 && (
                        <Alert
                          message="Información Importante"
                          description={
                            <ul className="list-disc list-inside">
                              {validacion.advertencias.map((advertencia, index) => (
                                <li key={index}>{advertencia}</li>
                              ))}
                            </ul>
                          }
                          type="warning"
                          showIcon
                        />
                      )}
                    </div>
                  )}

                  <Divider />

                  <div className="flex flex-col sm:flex-row justify-end gap-3 sm:gap-0">
                    <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                      <Button onClick={onClose} size={window.innerWidth < 768 ? 'middle' : 'large'} className="w-full sm:w-auto">
                        Cancelar
                      </Button>
                      <Button
                        type="primary"
                        htmlType="submit"
                        size="large"
                        loading={loading || uploadingDocs}
                        disabled={!validacion?.esValida || uploadingDocs}
                        block
                        icon={creandoSolicitud ? <LoadingOutlined /> : undefined}
                      >
                        {creandoSolicitud ? 'Creando solicitud...' : 
                         uploadingDocs ? 'Subiendo documentos...' : 
                         'Enviar Solicitud'}
                      </Button>
                    </div>
                  </div>
                </Form>
              </Card>
            </Col>

            {/* Detalle de Vacaciones - Derecha */}
            <Col xs={24} lg={12}>
              <Card
                title={
                  <div className="flex items-center space-x-2">
                    <InfoCircleOutlined className="text-blue-600" />
                    <span>Tu Estado de Vacaciones</span>
                  </div>
                }
                loading={loadingDetalle}
                className="h-full"
              >
                {detalleVacaciones && (
                  <div className="space-y-4">
                    {/* Estadísticas principales */}
                    <Row gutter={16}>
                      <Col span={8}>
                        <div className="text-center p-3 bg-green-50 rounded-lg">
                          <Statistic
                            title="Disponibles"
                            value={detalleVacaciones.diasDisponibles}
                            suffix="días"
                            valueStyle={{ color: '#52c41a', fontSize: '18px' }}
                          />
                        </div>
                      </Col>
                      <Col span={8}>
                        <div className="text-center p-3 bg-red-50 rounded-lg">
                          <Statistic
                            title="Vencidos"
                            value={detalleVacaciones.diasVencidos}
                            suffix="días"
                            valueStyle={{ color: '#ff4d4f', fontSize: '18px' }}
                          />
                        </div>
                      </Col>
                      <Col span={8}>
                        <div className="text-center p-3 bg-blue-50 rounded-lg">
                          <Statistic
                            title="Tomados"
                            value={detalleVacaciones.diasTomados}
                            suffix="días"
                            valueStyle={{ color: '#1890ff', fontSize: '18px' }}
                          />
                        </div>
                      </Col>
                    </Row>

                    {/* Próximo vencimiento */}
                    {detalleVacaciones.proximoVencimiento && (
                      <Alert
                        message="Próximo Vencimiento"
                        description={`Tienes días que vencerán el ${dayjs(detalleVacaciones.proximoVencimiento).format('DD/MM/YYYY')}`}
                        type="warning"
                        showIcon
                        icon={<WarningOutlined />}
                      />
                    )}

                    {/* Períodos de vacaciones */}
                    {detalleVacaciones.periodos.length > 0 && (
                      <div>
                        <Text strong className="text-sm">Períodos de Vacaciones</Text>
                        <div className="mt-2 space-y-2 max-h-32 overflow-y-auto">
                          {detalleVacaciones.periodos.map((periodo, index) => (
                            <div key={index} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                              <div>
                                <Text className="text-sm font-medium">Año {periodo.año}</Text>
                                <div className="text-xs text-gray-500">
                                  Vence: {dayjs(periodo.fechaVencimiento).format('DD/MM/YYYY')}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="text-sm">
                                  <span className="text-green-600">{periodo.diasDisponibles}</span> /
                                  <span className="text-gray-500"> {periodo.diasCorresponden}</span>
                                </div>
                                <div className="text-xs text-gray-500">disponibles/total</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <Divider />

                    {/* Solicitudes pendientes */}
                    {detalleVacaciones.solicitudesPendientes.length > 0 && (
                      <div>
                        <Text strong className="text-sm">Solicitudes Pendientes</Text>
                        <div className="mt-2 space-y-2">
                          {detalleVacaciones.solicitudesPendientes.map((solicitud, index) => (
                            <div key={index} className="flex justify-between items-center p-2 bg-yellow-50 rounded border border-yellow-200">
                              <div>
                                <Text className="text-sm font-medium">
                                  {(CONFIGURACION_TIPOS_SOLICITUD as any)?.[solicitud.tipo]?.nombre ?? (solicitud.tipo ? `Tipo: ${solicitud.tipo}` : 'Tipo desconocido')}
                                </Text>
                                <div className="text-xs text-gray-500">
                                  {dayjs(solicitud.fechaInicio).format('DD/MM')} - {dayjs(solicitud.fechaFin).format('DD/MM/YYYY')}
                                </div>
                              </div>
                              <Tag color="orange">PENDIENTE</Tag>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Solicitudes recientes */}
                    {detalleVacaciones.solicitudesRecientes.length > 0 && (
                      <div>
                        <Text strong className="text-sm">Solicitudes Recientes</Text>
                        <div className="mt-2 space-y-2 max-h-32 overflow-y-auto">
                          {detalleVacaciones.solicitudesRecientes.slice(0, 3).map((solicitud, index) => (
                            <div key={index} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                              <div>
                                <Text className="text-sm">
                                  {(CONFIGURACION_TIPOS_SOLICITUD as any)?.[solicitud.tipo]?.nombre ?? (solicitud.tipo ? `Tipo: ${solicitud.tipo}` : 'Tipo desconocido')}
                                </Text>
                                <div className="text-xs text-gray-500">
                                  {dayjs(solicitud.fechaInicio).format('DD/MM')} - {dayjs(solicitud.fechaFin).format('DD/MM/YYYY')}
                                </div>
                              </div>
                              <Tag color={
                                solicitud.estado === 'APROBADA' ? 'green' :
                                  solicitud.estado === 'RECHAZADA' ? 'red' :
                                    solicitud.estado === 'CANCELADA' ? 'gray' : 'orange'
                              }>
                                {solicitud.estado}
                              </Tag>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            </Col>
          </Row>
        )}

        {tipoSeleccionado && (
          <Card size="small">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div
                  className="w-4 h-4 rounded-full"
                  style={{ backgroundColor: configuracionTipo?.color }}
                />
                <Text strong>{configuracionTipo?.nombre}</Text>
              </div>

              {diasSolicitados > 0 && (
                <div className="text-right">
                  <Text strong className="text-lg">{diasSolicitados}</Text>
                  <div className="text-xs text-gray-500">días hábiles</div>
                </div>
              )}
            </div>

            {/* Desglose para vacaciones */}
            {tipoSeleccionado === 'VACACIONES' && validacion?.esValida && fechasSeleccionadas && (
              <div className="mt-3 p-3 bg-blue-50 rounded-lg">
                <Text strong className="text-sm text-blue-800">Desglose de Días de Vacaciones:</Text>
                <div className="mt-2 grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <Text className="text-gray-600">Días vencidos a utilizar:</Text>
                    <Text strong className="text-red-600 ml-2">
                      {Math.min(diasSolicitados, detalleVacaciones?.diasVencidos || 0)}
                    </Text>
                  </div>
                  <div>
                    <Text className="text-gray-600">Días disponibles a utilizar:</Text>
                    <Text strong className="text-green-600 ml-2">
                      {Math.max(0, diasSolicitados - Math.min(diasSolicitados, detalleVacaciones?.diasVencidos || 0))}
                    </Text>
                  </div>
                </div>
              </div>
            )}
          </Card>
        )}
      </div>
    </Modal>
  );
};

export default SolicitudVacacionesPermisosForm;
