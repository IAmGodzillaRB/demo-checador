import React, { useState, useEffect } from 'react';
import {
  Button,
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  Upload,
  message,
  Card,
  Typography,
  Alert,
  Radio,
  Row,
  Col,
  Tag,
  Divider,
  Statistic
} from 'antd';
import {
  CalendarOutlined,
  ClockCircleOutlined,
  UploadOutlined,
  InfoCircleOutlined,
  WarningOutlined,
  LeftOutlined,
  RightOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { auth } from '../../services/firebaseConfig';
import { solicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';
import {
  TipoSolicitud,
  DetalleVacacionesUsuario,
  CONFIGURACION_TIPOS_SOLICITUD,
  SolicitudVacacionPermiso
} from '../../types/SolicitudVacacionesPermisos';

const { Title, Text } = Typography;
const { TextArea } = Input;
const { RangePicker } = DatePicker;

// Componente de calendario grande
interface CalendarioGrandeProps {
  solicitudesExistentes: SolicitudVacacionPermiso[];
  duracionSeleccionada: 'UN_DIA' | 'VARIOS_DIAS' | 'MEDIO_DIA' | null;
  onFechaSeleccionada: (fechas: [Date, Date] | null) => void;
  fechasSeleccionadas: [Date, Date] | null;
}

const CalendarioGrande: React.FC<CalendarioGrandeProps> = ({
  solicitudesExistentes,
  duracionSeleccionada,
  onFechaSeleccionada,
  fechasSeleccionadas
}) => {
  const [mesActual, setMesActual] = useState(dayjs());
  const [fechaInicio, setFechaInicio] = useState<dayjs.Dayjs | null>(null);

  const diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const primerDiaMes = mesActual.startOf('month');
  const ultimoDiaMes = mesActual.endOf('month');
  const primerDiaCalendario = primerDiaMes.startOf('week');
  const ultimoDiaCalendario = ultimoDiaMes.endOf('week');

  const dias = [];
  let diaActual = primerDiaCalendario;
  while (diaActual.isBefore(ultimoDiaCalendario) || diaActual.isSame(ultimoDiaCalendario, 'day')) {
    dias.push(diaActual);
    diaActual = diaActual.add(1, 'day');
  }

  const tienePermiso = (fecha: dayjs.Dayjs): SolicitudVacacionPermiso | null => {
    return solicitudesExistentes.find(solicitud => {
      if (solicitud.estado === 'CANCELADA' || solicitud.estado === 'RECHAZADA') return false;
      const fechaInicio = dayjs(solicitud.fechaInicio);
      const fechaFin = dayjs(solicitud.fechaFin);
      return fecha.isBetween(fechaInicio, fechaFin, 'day', '[]');
    }) || null;
  };

  const estaSeleccionado = (fecha: dayjs.Dayjs): boolean => {
    if (!fechasSeleccionadas) return false;
    const inicio = dayjs(fechasSeleccionadas[0]);
    const fin = dayjs(fechasSeleccionadas[1]);
    return fecha.isBetween(inicio, fin, 'day', '[]');
  };

  const manejarClickFecha = (fecha: dayjs.Dayjs) => {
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
          const seleccionado = estaSeleccionado(dia);
          const esMesActual = dia.isSame(mesActual, 'month');
          const esHoy = dia.isSame(dayjs(), 'day');

          return (
            <div
              key={index}
              onClick={() => manejarClickFecha(dia)}
              className={`
                relative h-10 flex items-center justify-center text-sm cursor-pointer rounded
                ${!esMesActual ? 'text-gray-300' : 'text-gray-700'}
                ${esHoy ? 'bg-blue-100 font-bold' : ''}
                ${seleccionado ? 'bg-blue-500 text-white' : ''}
                ${permiso ? 'bg-orange-100 border border-orange-300' : ''}
                hover:bg-gray-100
              `}
            >
              {dia.date()}
              {permiso && (
                <div className="absolute top-0 right-0 w-2 h-2 bg-orange-500 rounded-full"></div>
              )}
            </div>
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
              <span>{dayjs(fechasSeleccionadas[0]).format('DD/MM/YYYY')} - {dayjs(fechasSeleccionadas[1]).format('DD/MM/YYYY')}</span>
            ) : (
              <span>{dayjs(fechasSeleccionadas[0]).format('DD/MM/YYYY')}</span>
            )}
          </div>

          {/* Mostrar conflictos si los hay */}
          {fechasSeleccionadas.some(fecha => {
            const dia = dayjs(fecha);
            return solicitudesExistentes.some(solicitud => {
              if (solicitud.estado === 'CANCELADA' || solicitud.estado === 'RECHAZADA') return false;
              const fechaInicio = dayjs(solicitud.fechaInicio);
              const fechaFin = dayjs(solicitud.fechaFin);
              return dia.isBetween(fechaInicio, fechaFin, 'day', '[]');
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
}

const SolicitudVacacionesPermisosForm: React.FC<SolicitudVacacionesPermisosFormProps> = ({
  visible,
  onClose,
  onSuccess,
  usuarioNombre
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [tipoSeleccionado, setTipoSeleccionado] = useState<TipoSolicitud | null>(null);
  const [detalleVacaciones, setDetalleVacaciones] = useState<DetalleVacacionesUsuario | null>(null);
  const [loadingDetalle, setLoadingDetalle] = useState(false);
  const [validacion, setValidacion] = useState<{
    esValida: boolean;
    errores: string[];
    advertencias: string[];
  } | null>(null);
  const [fechasSeleccionadas, setFechasSeleccionadas] = useState<[Date, Date] | null>(null);
  const [esMedioDia, setEsMedioDia] = useState(false);
  const [tipoMedioDia, setTipoMedioDia] = useState<'MAÑANA' | 'TARDE'>('MAÑANA');
  const [paso, setPaso] = useState<'DURACION' | 'FORMULARIO'>('DURACION');
  const [duracionSeleccionada, setDuracionSeleccionada] = useState<'UN_DIA' | 'VARIOS_DIAS' | 'MEDIO_DIA' | null>(null);
  const [horarioUsuario, setHorarioUsuario] = useState<HorarioUsuario[]>([]);
  const [loadingHorario, setLoadingHorario] = useState(false);
  const [solicitudesExistentes, setSolicitudesExistentes] = useState<SolicitudVacacionPermiso[]>([]);
  const [vistaCalendario, setVistaCalendario] = useState(false);

  // Cargar detalle de vacaciones y horario al abrir el modal
  useEffect(() => {
    const cargarDatos = async () => {
      if (!visible || !auth.currentUser?.uid) return;

      setLoadingDetalle(true);
      setLoadingHorario(true);
      try {
        // Cargar detalle de vacaciones
        const detalle = await solicitudVacacionesPermisosService.getDetalleVacacionesUsuario(auth.currentUser.uid);
        setDetalleVacaciones(detalle);

        // Cargar horario del usuario
        const horarios = await solicitudVacacionesPermisosService.getHorarioUsuario(auth.currentUser.uid);
        setHorarioUsuario(horarios);

        // Cargar solicitudes existentes del usuario
        const solicitudes = await solicitudVacacionesPermisosService.getSolicitudesUsuario(auth.currentUser.uid);
        setSolicitudesExistentes(solicitudes);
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

  // Validar solicitud cuando cambien las fechas o tipo
  useEffect(() => {
    const validarSolicitud = async () => {
      if (!tipoSeleccionado || !fechasSeleccionadas || !auth.currentUser?.uid) {
        setValidacion(null);
        return;
      }

      try {
        const resultado = await solicitudVacacionesPermisosService.validarSolicitud(
          auth.currentUser.uid,
          tipoSeleccionado,
          fechasSeleccionadas[0],
          fechasSeleccionadas[1]
        );
        setValidacion(resultado);
      } catch (error) {
        console.error('Error al validar solicitud:', error);
      }
    };

    validarSolicitud();
  }, [tipoSeleccionado, fechasSeleccionadas]);

  const handleSubmit = async (values: any) => {
    if (!auth.currentUser?.uid || !tipoSeleccionado || !fechasSeleccionadas) return;

    setLoading(true);
    try {
      console.log('📝 [FORM] Enviando solicitud con datos:', {
        empleadoId: auth.currentUser.uid,
        empleadoNombre: usuarioNombre,
        tipo: tipoSeleccionado,
        fechaInicio: fechasSeleccionadas[0],
        fechaFin: fechasSeleccionadas[1],
        esMedioDia,
        tipoMedioDia: esMedioDia ? tipoMedioDia : undefined
      });

      await solicitudVacacionesPermisosService.crearSolicitud({
        empleadoId: auth.currentUser.uid,
        empleadoNombre: usuarioNombre,
        tipo: tipoSeleccionado,
        fechaInicio: fechasSeleccionadas[0],
        fechaFin: fechasSeleccionadas[1],
        motivo: values.motivo,
        documentacion: values.documentacion?.fileList?.map((file: any) => file.name) || [],
        esMedioDia,
        tipoMedioDia: esMedioDia ? tipoMedioDia : undefined
      });

      message.success('Solicitud enviada correctamente');
      resetearFormulario();
      onClose();
      onSuccess?.();
    } catch (error) {
      console.error('Error al crear solicitud:', error);
      message.error('Error al enviar la solicitud');
    } finally {
      setLoading(false);
    }
  };

  const calcularDiasHabiles = (fechaInicio: Date, fechaFin: Date): number => {
    let diasHabiles = 0;
    const fecha = new Date(fechaInicio);

    // Si tenemos horarios del usuario, usar esos para calcular días hábiles
    if (horarioUsuario && horarioUsuario.length > 0) {
      const diasTrabajo = horarioUsuario.map(h => h.diaSemana);

      while (fecha <= fechaFin) {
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
        const diaSemana = fecha.getDay();
        if (diaSemana !== 0 && diaSemana !== 6) {
          diasHabiles++;
        }
        fecha.setDate(fecha.getDate() + 1);
      }
    }

    return diasHabiles;
  };

  const getDayName = (dayNumber: number): string => {
    const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    return days[dayNumber];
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

      const fechaInicio = dayjs(solicitud.fechaInicio);
      const fechaFin = dayjs(solicitud.fechaFin);

      return fecha.isBetween(fechaInicio, fechaFin, 'day', '[]');
    }) || null;
  };

  const handleDuracionSelect = (duracion: 'UN_DIA' | 'VARIOS_DIAS' | 'MEDIO_DIA') => {
    setDuracionSeleccionada(duracion);
    setEsMedioDia(duracion === 'MEDIO_DIA');

    if (duracion === 'UN_DIA' || duracion === 'MEDIO_DIA') {
      // Pre-configurar para un solo día o medio día
      const mañana = dayjs().add(1, 'day');
      setFechasSeleccionadas([mañana.toDate(), mañana.toDate()]);
      form.setFieldsValue({ fechas: mañana });
    } else {
      // Para varios días, limpiar la selección
      setFechasSeleccionadas(null);
      form.setFieldsValue({ fechas: null });
    }

    // Cambiar al paso del formulario
    setPaso('FORMULARIO');
  };

  const resetearFormulario = () => {
    form.resetFields();
    setTipoSeleccionado(null);
    setFechasSeleccionadas(null);
    setValidacion(null);
    setDuracionSeleccionada(null);
    setEsMedioDia(false);
    setTipoMedioDia('MAÑANA');
    setPaso('DURACION');
  };

  const configuracionTipo = tipoSeleccionado ? CONFIGURACION_TIPOS_SOLICITUD[tipoSeleccionado] : null;
  const diasSolicitados = fechasSeleccionadas ? calcularDiasHabiles(fechasSeleccionadas[0], fechasSeleccionadas[1]) : 0;

  return (
    <Modal
      title={
        <div className="flex items-center space-x-2 sm:space-x-3">
          <div className="flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-lg">
            <CalendarOutlined className="text-white text-sm sm:text-base" />
          </div>
          <div>
            <Title level={window.innerWidth < 768 ? 5 : 4} className="m-0">Nueva Solicitud</Title>
            <Text type="secondary" className="text-xs sm:text-sm hidden sm:block">Completa los datos de tu solicitud</Text>
          </div>
        </div>
      }
      open={visible}
      onCancel={onClose}
      footer={null}
      width={window.innerWidth < 768 ? '100%' : window.innerWidth < 1024 ? 800 : 1200}
      style={window.innerWidth < 768 ? { margin: 0, maxWidth: 'none' } : {}}
      centered
      destroyOnClose
      className="vacation-form-modal"
    >
      <div className="space-y-6">
        {paso === 'DURACION' ? (
          // Paso 1: Selección de duración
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
                  <Form.Item
                    name="tipo"
                    label="Tipo de Solicitud"
                    rules={[{ required: true, message: 'Selecciona el tipo de solicitud' }]}
                  >
                    <Select
                      placeholder="Selecciona el tipo"
                      size={window.innerWidth < 768 ? 'middle' : 'large'}
                      onChange={(valor) => setTipoSeleccionado(valor)}
                    >
                      {Object.entries(CONFIGURACION_TIPOS_SOLICITUD).map(([key, config]) => (
                        <Select.Option key={key} value={key}>
                          <div className="flex items-center space-x-2">
                            <div
                              className="w-3 h-3 rounded-full flex-shrink-0"
                              style={{ backgroundColor: config.color }}
                            />
                            <div className="flex-1 min-w-0">
                              <span className="block truncate">{config.nombre}</span>
                              {window.innerWidth >= 768 && (
                                <Text type="secondary" className="text-xs block truncate">- {config.descripcion}</Text>
                              )}
                            </div>
                          </div>
                        </Select.Option>
                      ))}
                    </Select>
                  </Form.Item>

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
                        </div>
                      }
                      type="info"
                      showIcon
                      className="mb-4"
                    />
                  )}

                  <div className="mb-4 flex justify-between items-center">
                    <label className="text-sm font-medium text-gray-700">
                      {duracionSeleccionada === 'VARIOS_DIAS' ? 'Rango de Fechas' : 'Fecha de la Solicitud'}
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

                  <Form.Item
                    name="fechas"
                    rules={[{ required: true, message: duracionSeleccionada === 'VARIOS_DIAS' ? 'Selecciona el rango de fechas' : 'Selecciona la fecha' }]}
                  >
                    {vistaCalendario ? (
                      <CalendarioGrande
                        solicitudesExistentes={solicitudesExistentes}
                        duracionSeleccionada={duracionSeleccionada}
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
                      <RangePicker
                        style={{ width: '100%' }}
                        size="large"
                        format="DD/MM/YYYY"
                        placeholder={['Fecha inicio', 'Fecha fin']}
                        disabledDate={() => false}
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
                          } else {
                            setFechasSeleccionadas(null);
                          }
                        }}
                      />
                    ) : (
                      <DatePicker
                        style={{ width: '100%' }}
                        size="large"
                        format="DD/MM/YYYY"
                        placeholder="Selecciona la fecha"
                        disabledDate={() => false}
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
                            setFechasSeleccionadas([date.toDate(), date.toDate()]);
                          } else {
                            setFechasSeleccionadas(null);
                          }
                        }}
                      />
                    )}
                  </Form.Item>

                  {/* Opción de medio día */}
                  {esMedioDia && fechasSeleccionadas && (
                    <Form.Item label="Horario de Medio Día">
                      <div className="space-y-3">
                        <Radio.Group
                          value={tipoMedioDia}
                          onChange={(e) => setTipoMedioDia(e.target.value)}
                        >
                          <Radio value="MAÑANA">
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
                          <Radio value="TARDE">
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
                    >
                      <Upload
                        multiple
                        beforeUpload={() => false}
                        listType="text"
                      >
                        <Button icon={<UploadOutlined />}>Subir Archivos</Button>
                      </Upload>
                    </Form.Item>
                  )}

                  {/* Validaciones */}
                  {validacion && (
                    <div className="space-y-2">
                      {validacion.errores.length > 0 && (
                        <Alert
                          message="Errores de Validación"
                          description={
                            <ul className="list-disc list-inside">
                              {validacion.errores.map((error, index) => (
                                <li key={index}>{error}</li>
                              ))}
                            </ul>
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

                  <div className="flex flex-col sm:flex-row justify-between gap-3 sm:gap-0">
                    <Button onClick={() => setPaso('DURACION')} size={window.innerWidth < 768 ? 'middle' : 'large'} className="order-2 sm:order-1">
                      <LeftOutlined /> Volver
                    </Button>
                    <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 order-1 sm:order-2">
                      <Button onClick={onClose} size={window.innerWidth < 768 ? 'middle' : 'large'} className="w-full sm:w-auto">
                        Cancelar
                      </Button>
                      <Button
                        type="primary"
                        htmlType="submit"
                        size="large"
                        loading={loading}
                        disabled={!validacion?.esValida}
                      >
                        Enviar Solicitud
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
                                  {CONFIGURACION_TIPOS_SOLICITUD[solicitud.tipo].nombre}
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
                                  {CONFIGURACION_TIPOS_SOLICITUD[solicitud.tipo].nombre}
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
