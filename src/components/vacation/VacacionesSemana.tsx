import React, { useState, useEffect } from 'react';
import {
  Card,
  Typography,
  Avatar,
  Tag,
  Spin,
  Empty,
  Button,
  Badge,
  Tooltip,
  Divider
} from 'antd';
import {
  CalendarOutlined, 
  UserOutlined,
  ReloadOutlined,
  LeftOutlined,
  RightOutlined
} from '@ant-design/icons';
import { solicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';
import { SolicitudVacacionPermiso } from '../../types/SolicitudVacacionesPermisos';
import { CONFIGURACION_TIPOS_SOLICITUD } from '../../types/SolicitudVacacionesPermisos';
import dayjs from 'dayjs';
import 'dayjs/locale/es';

dayjs.locale('es');

const { Title, Text } = Typography;

interface EmpleadoVacaciones {
  usuario: any;
  solicitud: SolicitudVacacionPermiso;
  diasEnSemana: Date[];
}

interface VacacionesSemanales {
  empleados: EmpleadoVacaciones[];
  fechaInicio: Date;
  fechaFin: Date;
}

const VacacionesSemana: React.FC = () => {
  const [vacaciones, setVacaciones] = useState<VacacionesSemanales | null>(null);
  const [loading, setLoading] = useState(false);
  const [fechaSeleccionada, setFechaSeleccionada] = useState<Date>(new Date());
  const [diaSeleccionado, setDiaSeleccionado] = useState<Date | null>(null);
  const [empleadosDelDia, setEmpleadosDelDia] = useState<EmpleadoVacaciones[]>([]);

  // Cargar vacaciones de la semana
  const cargarVacaciones = async (fecha?: Date) => {
    setLoading(true);
    try {
      const fechaBase = fecha || fechaSeleccionada;
      const inicioSemana = getInicioSemana(fechaBase);
      const finSemana = getFinSemana(inicioSemana);
      
      console.log(`📅 [COMPONENTE] Cargando vacaciones para:`, {
        fechaBase: fechaBase.toDateString(),
        inicioSemana: inicioSemana.toDateString(),
        finSemana: finSemana.toDateString()
      });
      
      const resultado = await solicitudVacacionesPermisosService.getVacacionesPorRango(
        inicioSemana,
        finSemana
      );
      
      console.log(`🏖️ [COMPONENTE] Resultado obtenido:`, {
        empleados: resultado.empleados.length,
        fechaInicio: resultado.fechaInicio.toDateString(),
        fechaFin: resultado.fechaFin.toDateString()
      });
      
      setVacaciones(resultado);
    } catch (error) {
      console.error('Error al cargar vacaciones:', error);
    } finally {
      setLoading(false);
    }
  };

  // Función de debug separada (opcional)
  const ejecutarDebug = async () => {
    try {
      await solicitudVacacionesPermisosService.debugTodasLasSolicitudes();
    } catch (error) {
      console.error('Error en debug:', error);
    }
  };

  // Funciones auxiliares para manejo de fechas
  const getInicioSemana = (fecha: Date): Date => {
    const nuevaFecha = new Date(fecha); // Crear copia para no mutar la original
    const dia = nuevaFecha.getDay();
    const diff = nuevaFecha.getDate() - dia + (dia === 0 ? -6 : 1); // Ajustar para que lunes sea el primer día
    const inicioSemana = new Date(nuevaFecha.getFullYear(), nuevaFecha.getMonth(), diff);
    inicioSemana.setHours(0, 0, 0, 0);
    return inicioSemana;
  };

  const getFinSemana = (inicioSemana: Date): Date => {
    const finSemana = new Date(inicioSemana);
    finSemana.setDate(inicioSemana.getDate() + 6);
    finSemana.setHours(23, 59, 59, 999);
    return finSemana;
  };

  // Función para convertir fechas de Firestore a Date
  const convertirFecha = (fecha: any): Date => {
    if (!fecha) return new Date();
    if (fecha.toDate && typeof fecha.toDate === 'function') {
      return fecha.toDate();
    }
    if (fecha instanceof Date) {
      return fecha;
    }
    if (typeof fecha === 'string' || typeof fecha === 'number') {
      const fechaConvertida = new Date(fecha);
      return isNaN(fechaConvertida.getTime()) ? new Date() : fechaConvertida;
    }
    return new Date();
  };

  // Navegar entre semanas
  const navegarSemana = (direccion: 'anterior' | 'siguiente') => {
    const nuevaFecha = new Date(fechaSeleccionada);
    if (direccion === 'anterior') {
      nuevaFecha.setDate(nuevaFecha.getDate() - 7);
    } else {
      nuevaFecha.setDate(nuevaFecha.getDate() + 7);
    }
    setFechaSeleccionada(nuevaFecha);
    cargarVacaciones(nuevaFecha);
  };


  // Generar días de la semana
  const generarDiasSemana = () => {
    if (!vacaciones) return [];
    
    const dias = [];
    const fechaActual = new Date(vacaciones.fechaInicio);
    
    for (let i = 0; i < 7; i++) {
      dias.push(new Date(fechaActual));
      fechaActual.setDate(fechaActual.getDate() + 1);
    }
    
    return dias;
  };

  // Obtener empleados que están de vacaciones en un día específico
  const getEmpleadosEnDia = (dia: Date): EmpleadoVacaciones[] => {
    if (!vacaciones) return [];
    
    return vacaciones.empleados.filter(empleado => {
      return empleado.diasEnSemana.some(diaVacacion => {
        const fechaDia = new Date(dia);
        fechaDia.setHours(0, 0, 0, 0);
        const fechaVacacion = new Date(diaVacacion);
        fechaVacacion.setHours(0, 0, 0, 0);
        return fechaDia.getTime() === fechaVacacion.getTime();
      });
    });
  };

  // Manejar selección de día (móvil) y hover (desktop)
  const manejarSeleccionDia = (dia: Date, empleados: EmpleadoVacaciones[]) => {
    setDiaSeleccionado(dia);
    setEmpleadosDelDia(empleados);
  };

  const limpiarSeleccionDia = () => {
    setDiaSeleccionado(null);
    setEmpleadosDelDia([]);
  };

  // Función para obtener horarios reales del empleado
  const obtenerHorarioEmpleado = async (empleadoId: string, fecha: Date) => {
    try {
      const horarios = await solicitudVacacionesPermisosService.getHorarioUsuario(empleadoId);
      const diaSemana = getDayName(fecha.getDay());
      
      const horarioDia = horarios.find(horario => horario.diaSemana === diaSemana);
      
      if (horarioDia) {
        return {
          horaEntrada: horarioDia.horaEntrada,
          horaSalida: horarioDia.horaSalida,
          tieneComida: horarioDia.tieneComida
        };
      }
      
      // Fallback a horario estándar
      return {
        horaEntrada: '08:00',
        horaSalida: '17:00',
        tieneComida: true
      };
    } catch (error) {
      console.error('Error al obtener horario del empleado:', error);
      return {
        horaEntrada: '08:00',
        horaSalida: '17:00',
        tieneComida: true
      };
    }
  };


  // Función auxiliar para obtener nombre del día
  const getDayName = (dayNumber: number): string => {
    const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    return days[dayNumber];
  };

  // Componente para mostrar horarios inteligentes (optimizado)
  const HorarioInteligente: React.FC<{ empleado: EmpleadoVacaciones; className?: string }> = ({ empleado, className = "" }) => {
    const [horarioCalculado, setHorarioCalculado] = useState<string>('Calculando...');
    const [esHorarioEspecifico, setEsHorarioEspecifico] = useState(false);
    const [esMedioDia, setEsMedioDia] = useState(false);

    useEffect(() => {
      const calcularHorario = async () => {
        try {
          const esMedio = empleado.solicitud.diasSolicitados === 0.5;
          setEsMedioDia(esMedio);
          
          // Si tiene horario específico en la solicitud, usarlo
          if (empleado.solicitud.tieneHorarioEspecifico && empleado.solicitud.horaInicio && empleado.solicitud.horaFin) {
            const inicio = convertirFecha(empleado.solicitud.horaInicio).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
            const fin = convertirFecha(empleado.solicitud.horaFin).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
            setHorarioCalculado(`${inicio} - ${fin}`);
            setEsHorarioEspecifico(true);
            return;
          }

          // Si tiene esMedioDia y tipoMedioDia definidos, usar horarios predefinidos
          if (empleado.solicitud.esMedioDia && empleado.solicitud.tipoMedioDia) {
            const horarios = {
              'MAÑANA': '09:00 - 13:00',
              'TARDE': '14:00 - 18:00'
            };
            const horario = horarios[empleado.solicitud.tipoMedioDia] || '09:00 - 13:00';
            setHorarioCalculado(horario);
            setEsHorarioEspecifico(false);
            return;
          }

          // Si es medio día pero no tiene horario específico ni tipoMedioDia, calcular de jornada
          if (esMedio) {
            const fechaPrimerDia = empleado.diasEnSemana[0] ? convertirFecha(empleado.diasEnSemana[0]) : new Date();
            const horarioReal = await obtenerHorarioEmpleado(empleado.solicitud.empleadoId, fechaPrimerDia);
            
            // Calcular medio día (primera mitad por defecto)
            const [entradaHours, entradaMinutes] = horarioReal.horaEntrada.split(':').map(Number);
            const [salidaHours, salidaMinutes] = horarioReal.horaSalida.split(':').map(Number);
            const entradaTotal = entradaHours * 60 + entradaMinutes;
            const salidaTotal = salidaHours * 60 + salidaMinutes;
            const puntoMedio = entradaTotal + ((salidaTotal - entradaTotal) / 2);
            const horasMedio = Math.floor(puntoMedio / 60);
            const minutosMedio = Math.floor(puntoMedio % 60);
            const horaMedio = `${horasMedio.toString().padStart(2, '0')}:${minutosMedio.toString().padStart(2, '0')}`;
            
            setHorarioCalculado(`${horarioReal.horaEntrada} - ${horaMedio}`);
            setEsHorarioEspecifico(false);
            return;
          }

          // Si es día completo, obtener su jornada laboral real
          const fechaPrimerDia = empleado.diasEnSemana[0] ? convertirFecha(empleado.diasEnSemana[0]) : new Date();
          const horarioReal = await obtenerHorarioEmpleado(empleado.solicitud.empleadoId, fechaPrimerDia);
          
          setHorarioCalculado(`${horarioReal.horaEntrada} - ${horarioReal.horaSalida}`);
          setEsHorarioEspecifico(false);
        } catch (error) {
          console.error('Error al calcular horario:', error);
          const esMedio = empleado.solicitud.diasSolicitados === 0.5;
          if (empleado.solicitud.esMedioDia && empleado.solicitud.tipoMedioDia) {
            const horarios = {
              'MAÑANA': '09:00 - 13:00',
              'TARDE': '14:00 - 18:00'
            };
            setHorarioCalculado(horarios[empleado.solicitud.tipoMedioDia] || '09:00 - 13:00');
          } else {
            setHorarioCalculado(esMedio ? '09:00 - 13:00' : '08:00 - 17:00');
          }
          setEsHorarioEspecifico(false);
        }
      };

      calcularHorario();
    }, [empleado]);

    const tipoTexto = esHorarioEspecifico ? '' : esMedioDia ? '(Medio día)' : '(Jornada completa)';

    return (
      <Text type="secondary" className={`text-xs block mt-1 ${className}`}>
        🕰️ {horarioCalculado} {tipoTexto}
      </Text>
    );
  };

  // Componente para la sección de horarios detallada (optimizado)
  const SeccionHorarioDetallada: React.FC<{ empleado: EmpleadoVacaciones }> = ({ empleado }) => {
    const [horarioInfo, setHorarioInfo] = useState<{
      horario: string;
      esEspecifico: boolean;
      tipo: string;
      tipoMedioDia?: string;
    }>({ horario: 'Calculando...', esEspecifico: false, tipo: 'completo' });

    useEffect(() => {
      const calcularHorarioDetallado = async () => {
        try {
          const esMedio = empleado.solicitud.diasSolicitados === 0.5;
          
          // Si tiene horario específico en la solicitud
          if (empleado.solicitud.tieneHorarioEspecifico && empleado.solicitud.horaInicio && empleado.solicitud.horaFin) {
            const inicio = convertirFecha(empleado.solicitud.horaInicio).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
            const fin = convertirFecha(empleado.solicitud.horaFin).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
            setHorarioInfo({
              horario: `${inicio} - ${fin}`,
              esEspecifico: true,
              tipo: 'medio'
            });
            return;
          }

          // Si tiene esMedioDia y tipoMedioDia definidos, usar horarios predefinidos
          if (empleado.solicitud.esMedioDia && empleado.solicitud.tipoMedioDia) {
            const horarios = {
              'MAÑANA': '09:00 - 13:00',
              'TARDE': '14:00 - 18:00'
            };
            const horario = horarios[empleado.solicitud.tipoMedioDia] || '09:00 - 13:00';
            setHorarioInfo({
              horario,
              esEspecifico: false,
              tipo: 'medio',
              tipoMedioDia: empleado.solicitud.tipoMedioDia
            });
            return;
          }

          // Obtener jornada laboral real
          const fechaPrimerDia = empleado.diasEnSemana[0] ? convertirFecha(empleado.diasEnSemana[0]) : new Date();
          const horarioReal = await obtenerHorarioEmpleado(empleado.solicitud.empleadoId, fechaPrimerDia);
          
          // Si es medio día, calcular la mitad de su jornada
          if (esMedio) {
            const [entradaHours, entradaMinutes] = horarioReal.horaEntrada.split(':').map(Number);
            const [salidaHours, salidaMinutes] = horarioReal.horaSalida.split(':').map(Number);
            const entradaTotal = entradaHours * 60 + entradaMinutes;
            const salidaTotal = salidaHours * 60 + salidaMinutes;
            const puntoMedio = entradaTotal + ((salidaTotal - entradaTotal) / 2);
            const horasMedio = Math.floor(puntoMedio / 60);
            const minutosMedio = Math.floor(puntoMedio % 60);
            const horaMedio = `${horasMedio.toString().padStart(2, '0')}:${minutosMedio.toString().padStart(2, '0')}`;
            
            setHorarioInfo({
              horario: `${horarioReal.horaEntrada} - ${horaMedio}`,
              esEspecifico: false,
              tipo: 'medio'
            });
          } else {
            setHorarioInfo({
              horario: `${horarioReal.horaEntrada} - ${horarioReal.horaSalida}`,
              esEspecifico: false,
              tipo: 'completo'
            });
          }
        } catch (error) {
          console.error('Error al calcular horario detallado:', error);
          const esMedio = empleado.solicitud.diasSolicitados === 0.5;
          
          // Usar horarios predefinidos si hay esMedioDia
          if (empleado.solicitud.esMedioDia && empleado.solicitud.tipoMedioDia) {
            const horarios = {
              'MAÑANA': '09:00 - 13:00',
              'TARDE': '14:00 - 18:00'
            };
            setHorarioInfo({
              horario: horarios[empleado.solicitud.tipoMedioDia] || '09:00 - 13:00',
              esEspecifico: false,
              tipo: 'medio',
              tipoMedioDia: empleado.solicitud.tipoMedioDia
            });
          } else {
            setHorarioInfo({
              horario: esMedio ? '09:00 - 13:00' : '08:00 - 17:00',
              esEspecifico: false,
              tipo: esMedio ? 'medio' : 'completo'
            });
          }
        }
      };

      calcularHorarioDetallado();
    }, [empleado]);

    const esHorarioEspecifico = horarioInfo.esEspecifico;
    const esMedioDia = horarioInfo.tipo === 'medio';
    const tipoMedioDiaTexto = horarioInfo.tipoMedioDia === 'TARDE' ? 'Tarde' : 'Mañana';
    
    if (esHorarioEspecifico) {
      return (
        <div className="bg-orange-50 p-3 rounded-lg border border-orange-200">
          <Text className="text-xs text-orange-700 uppercase tracking-wide block mb-1">Horario específico:</Text>
          <div className="text-sm font-medium text-orange-800">
            🕰️ {horarioInfo.horario}
          </div>
          <Text type="secondary" className="text-xs text-orange-600">
            Medio día
          </Text>
        </div>
      );
    } else if (esMedioDia) {
      return (
        <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-200">
          <Text className="text-xs text-yellow-700 uppercase tracking-wide block mb-1">
            Medio día {horarioInfo.tipoMedioDia ? `(${tipoMedioDiaTexto})` : ''}:
          </Text>
          <div className="text-sm font-medium text-yellow-800">
            🕰️ {horarioInfo.horario}
          </div>
          <Text type="secondary" className="text-xs text-yellow-600">
            {horarioInfo.tipoMedioDia === 'TARDE' ? 'Segunda mitad del día' : 'Primera mitad del día'}
          </Text>
        </div>
      );
    } else {
      return (
        <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
          <Text className="text-xs text-blue-700 uppercase tracking-wide block mb-1">Jornada laboral completa:</Text>
          <div className="text-sm font-medium text-blue-800">
            🕰️ {horarioInfo.horario}
          </div>
          <Text type="secondary" className="text-xs text-blue-600">
            Día completo
          </Text>
        </div>
      );
    }
  };

  // Cargar vacaciones al montar el componente
  useEffect(() => {
    cargarVacaciones();
  }, []);

  const diasSemana = generarDiasSemana();
  const nombresDias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <Title level={2} className="mb-2">
          <CalendarOutlined className="mr-2" />
          Ausencias Semanales
        </Title>
        <Text type="secondary">
          Vista semanal de empleados con ausencias (vacaciones, comisiones, permisos)
        </Text>
      </div>

      {/* Header con navegación - Responsive */}
      <Card className="mb-4 sm:mb-6">
        {/* Vista móvil */}
        <div className="block sm:hidden">
          <div className="text-center mb-4">
            <Text strong className="block text-base">
              {vacaciones ? (
                `${dayjs(convertirFecha(vacaciones.fechaInicio)).format('DD/MM')} - ${dayjs(convertirFecha(vacaciones.fechaFin)).format('DD/MM/YY')}`
              ) : (
                'Cargando...'
              )}
            </Text>
            <Text type="secondary" className="text-xs">
              Semana seleccionada
            </Text>
          </div>
          
          <div className="flex justify-between items-center space-x-2">
            <Button
              icon={<LeftOutlined />}
              onClick={() => navegarSemana('anterior')}
              size="small"
              className="flex-1"
            >
              Ant.
            </Button>
            
            <Button
              icon={<CalendarOutlined />}
              onClick={() => {
                setFechaSeleccionada(new Date());
                cargarVacaciones(new Date());
              }}
              type="primary"
              size="small"
              className="flex-1"
            >
              Actual
            </Button>
            
            <Button
              icon={<RightOutlined />}
              onClick={() => navegarSemana('siguiente')}
              size="small"
              className="flex-1"
            >
              Sig.
            </Button>
            
            <Button
              icon={<ReloadOutlined />}
              onClick={() => cargarVacaciones()}
              loading={loading}
              size="small"
            />
          </div>
        </div>
        
        {/* Vista tablet y desktop */}
        <div className="hidden sm:block">
          <div className="flex flex-col lg:flex-row justify-between items-center space-y-4 lg:space-y-0">
            <div className="flex items-center space-x-2 lg:space-x-4">
              <Button
                icon={<LeftOutlined />}
                onClick={() => navegarSemana('anterior')}
                type="default"
                className="hidden md:flex"
              >
                Anterior
              </Button>
              <Button
                icon={<LeftOutlined />}
                onClick={() => navegarSemana('anterior')}
                type="default"
                size="small"
                className="md:hidden"
              />
              
              <Button
                icon={<CalendarOutlined />}
                onClick={() => {
                  setFechaSeleccionada(new Date());
                  cargarVacaciones(new Date());
                }}
                type="primary"
              >
                <span className="hidden md:inline">Semana Actual</span>
                <span className="md:hidden">Actual</span>
              </Button>
              
              <Button
                icon={<RightOutlined />}
                onClick={() => navegarSemana('siguiente')}
                type="default"
                className="hidden md:flex"
              >
                Siguiente
              </Button>
              <Button
                icon={<RightOutlined />}
                onClick={() => navegarSemana('siguiente')}
                type="default"
                size="small"
                className="md:hidden"
              />
            </div>
            
            <div className="flex items-center space-x-4">
              <div className="text-center">
                <Text strong className="block text-base lg:text-lg">
                  {vacaciones ? (
                    `${dayjs(convertirFecha(vacaciones.fechaInicio)).format('DD/MM')} - ${dayjs(convertirFecha(vacaciones.fechaFin)).format('DD/MM/YYYY')}`
                  ) : (
                    'Cargando...'
                  )}
                </Text>
                <Text type="secondary" className="text-xs lg:text-sm">
                  Semana del {dayjs(fechaSeleccionada).startOf('week').add(1, 'day').format('DD/MM')} al {dayjs(fechaSeleccionada).endOf('week').add(1, 'day').format('DD/MM/YYYY')}
                </Text>
              </div>
              
              <div className="flex items-center space-x-2">
                <Button
                  icon={<ReloadOutlined />}
                  onClick={() => cargarVacaciones()}
                  type="default"
                  loading={loading}
                >
                  <span className="hidden lg:inline">Actualizar</span>
                </Button>
                
                {/* Botón de debug (solo en desarrollo) */}
                {process.env.NODE_ENV === 'development' && (
                  <Button
                    size="small"
                    onClick={ejecutarDebug}
                    type="dashed"
                    className="hidden xl:inline-flex"
                  >
                    Debug
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {loading ? (
        <Card>
          <div className="text-center py-8">
            <Spin size="large" />
            <div className="mt-2">Cargando ausencias...</div>
          </div>
        </Card>
      ) : (
        <>
          {/* Calendario semanal - Totalmente Responsive */}
          <div className="mb-4 sm:mb-6">
            {/* Vista móvil pequeña (< 640px) - Lista compacta */}
            <div className="block sm:hidden">
              <div className="space-y-2">
                {diasSemana.map((dia, index) => {
                  const empleadosEnDia = getEmpleadosEnDia(dia);
                  const esHoy = dia.toDateString() === new Date().toDateString();
                  const esFinDeSemana = dia.getDay() === 0 || dia.getDay() === 6;
                  
                  const esDiaSeleccionado = diaSeleccionado?.toDateString() === dia.toDateString();
                  
                  return (
                    <div key={index}>
                      <Card
                        size="small"
                        className={`cursor-pointer ${
                          esHoy ? 'border-blue-500 bg-blue-50 shadow-md' : ''
                        } ${
                          esFinDeSemana ? 'bg-gray-50' : ''
                        } ${
                          esDiaSeleccionado ? 'transform translate-y-1 shadow-lg bg-blue-100 border-blue-400' : ''
                        } transition-all duration-300 active:transform active:translate-y-2 active:shadow-sm`}
                        onClick={() => {
                          if (esDiaSeleccionado) {
                            limpiarSeleccionDia();
                          } else {
                            manejarSeleccionDia(dia, empleadosEnDia);
                          }
                        }}
                      >
                      <div className="flex items-center justify-between p-1">
                        <div className="flex items-center space-x-3">
                          <div className="text-center min-w-[50px]">
                            <Text strong className={`block text-xs ${esHoy ? 'text-blue-600' : ''}`}>
                              {nombresDias[index].substring(0, 3)}
                            </Text>
                            <div className={`text-lg font-bold ${esHoy ? 'text-blue-600' : ''}`}>
                              {dia.getDate()}
                            </div>
                          </div>
                          
                          {empleadosEnDia.length > 0 && (
                            <div className="flex items-center space-x-2 flex-1">
                              <Avatar.Group maxCount={2} size="small">
                                {empleadosEnDia.map((empleado, idx) => (
                                  <Tooltip
                                    key={idx}
                                    title={`${empleado.usuario.nombre} ${empleado.usuario.apellido || ''}`}
                                  >
                                    <Avatar
                                      size="small"
                                      src={empleado.usuario.photoURL || empleado.usuario.photoUrl}
                                      icon={<UserOutlined />}
                                      className="border border-white shadow-sm"
                                    />
                                  </Tooltip>
                                ))}
                              </Avatar.Group>
                              <Text className="text-xs font-medium truncate">
                                {empleadosEnDia.length} empleado{empleadosEnDia.length > 1 ? 's' : ''}
                              </Text>
                            </div>
                          )}
                        </div>
                        
                        {empleadosEnDia.length === 0 && (
                          <Text type="secondary" className="text-xs">
                            Sin ausencias
                          </Text>
                        )}
                      </div>
                      
                      {/* Panel expandible dentro de la misma card en móvil */}
                      {esDiaSeleccionado && empleadosEnDia.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-blue-200 animate-in slide-in-from-top duration-300">
                          <Text strong className="block text-xs mb-2 text-blue-800">
                            Empleados con ausencias:
                          </Text>
                          <div className="space-y-2">
                            {empleadosEnDia.map((empleado, empIdx) => (
                              <div key={empIdx} className="flex items-center space-x-2 bg-blue-50 p-2 rounded">
                                <Avatar
                                  size="small"
                                  src={empleado.usuario.photoURL || empleado.usuario.photoUrl}
                                  icon={<UserOutlined />}
                                />
                                <div className="flex-1 min-w-0">
                                  <Text className="text-xs font-medium truncate block">
                                    {empleado.usuario.nombre} {empleado.usuario.apellido || ''}
                                  </Text>
                                  <div className="flex items-center space-x-2 mt-1">
                                    <Tag 
                                      color={CONFIGURACION_TIPOS_SOLICITUD[empleado.solicitud.tipo]?.color || 'blue'}
                                      className="text-xs"
                                    >
                                      {CONFIGURACION_TIPOS_SOLICITUD[empleado.solicitud.tipo]?.nombre || empleado.solicitud.tipo}
                                    </Tag>
                                    <Text type="secondary" className="text-xs">
                                      {empleado.solicitud.diasSolicitados} día{empleado.solicitud.diasSolicitados > 1 ? 's' : ''}
                                    </Text>
                                  </div>
                                  <HorarioInteligente empleado={empleado} />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </Card>
                  </div>
                  );
                })}
              </div>
            </div>
            
            {/* Vista tablet (640px - 1024px) - Grid 2x4 */}
            <div className="hidden sm:block lg:hidden">
              <div className="grid grid-cols-2 gap-3">
                {diasSemana.map((dia, index) => {
                  const empleadosEnDia = getEmpleadosEnDia(dia);
                  const esHoy = dia.toDateString() === new Date().toDateString();
                  const esFinDeSemana = dia.getDay() === 0 || dia.getDay() === 6;
                  
                  return (
                    <Card
                      key={index}
                      size="small"
                      className={`text-center min-h-[120px] ${
                        esHoy ? 'border-blue-500 bg-blue-50 shadow-md' : ''
                      } ${
                        esFinDeSemana ? 'bg-gray-50' : ''
                      } transition-all duration-200 hover:shadow-lg`}
                    >
                      <div className="mb-2">
                        <Text strong className={`block text-sm ${esHoy ? 'text-blue-600' : ''}`}>
                          {nombresDias[index]}
                        </Text>
                        <div className={`text-xl font-bold ${esHoy ? 'text-blue-600' : ''}`}>
                          {dia.getDate()}
                        </div>
                      </div>
                      
                      {empleadosEnDia.length > 0 ? (
                        <div className="space-y-2">
                          <Badge count={empleadosEnDia.length} color="#f50">
                            <Avatar.Group maxCount={2} size="default">
                              {empleadosEnDia.map((empleado, idx) => (
                                <Tooltip
                                  key={idx}
                                  title={`${empleado.usuario.nombre} ${empleado.usuario.apellido || ''}`}
                                >
                                  <Avatar
                                    size="default"
                                    src={empleado.usuario.photoURL || empleado.usuario.photoUrl}
                                    icon={<UserOutlined />}
                                    className="border-2 border-white shadow-md hover:scale-105 transition-transform"
                                  />
                                </Tooltip>
                              ))}
                            </Avatar.Group>
                          </Badge>
                          {empleadosEnDia.length > 2 && (
                            <Text className="text-xs text-gray-500">
                              +{empleadosEnDia.length - 2} más
                            </Text>
                          )}
                        </div>
                      ) : (
                        <Text type="secondary" className="text-xs">
                          Sin ausencias
                        </Text>
                      )}
                    </Card>
                  );
                })}
              </div>
            </div>
            
            {/* Vista desktop (> 1024px) - Grid horizontal completo */}
            <div className="hidden lg:block">
              <div className="grid grid-cols-7 gap-2 xl:gap-3">
                {diasSemana.map((dia, index) => {
                  const empleadosEnDia = getEmpleadosEnDia(dia);
                  const esHoy = dia.toDateString() === new Date().toDateString();
                  const esFinDeSemana = dia.getDay() === 0 || dia.getDay() === 6;
                  
                  const esDiaSeleccionado = diaSeleccionado?.toDateString() === dia.toDateString();
                  
                  return (
                    <Card
                      key={index}
                      size="small"
                      className={`text-center min-h-[140px] xl:min-h-[160px] cursor-pointer ${
                        esHoy ? 'border-blue-500 bg-blue-50 shadow-lg' : ''
                      } ${
                        esFinDeSemana ? 'bg-gray-50' : ''
                      } ${
                        esDiaSeleccionado ? 'border-blue-400 bg-blue-100 shadow-xl' : ''
                      } transition-all duration-300 hover:shadow-lg hover:-translate-y-1 hover:border-blue-300`}
                      onClick={() => {
                        if (esDiaSeleccionado) {
                          limpiarSeleccionDia();
                        } else {
                          manejarSeleccionDia(dia, empleadosEnDia);
                        }
                      }}
                    >
                      <div className="mb-3">
                        <Text strong className={`block text-sm xl:text-base ${esHoy ? 'text-blue-600' : ''}`}>
                          {nombresDias[index]}
                        </Text>
                        <div className={`text-xl xl:text-2xl font-bold ${esHoy ? 'text-blue-600' : ''}`}>
                          {dia.getDate()}
                        </div>
                      </div>
                      
                      {empleadosEnDia.length > 0 ? (
                        <div className="space-y-2">
                          <Badge count={empleadosEnDia.length} color="#f50">
                            <Avatar.Group maxCount={2} size="default">
                              {empleadosEnDia.map((empleado, idx) => (
                                <Tooltip
                                  key={idx}
                                  title={`${empleado.usuario.nombre} ${empleado.usuario.apellido || ''}`}
                                >
                                  <Avatar
                                    size="default"
                                    src={empleado.usuario.photoURL || empleado.usuario.photoUrl}
                                    icon={<UserOutlined />}
                                    className="border-2 border-white shadow-md hover:scale-110 transition-transform duration-200"
                                  />
                                </Tooltip>
                              ))}
                            </Avatar.Group>
                          </Badge>
                          {empleadosEnDia.length > 2 && (
                            <Text className="text-xs text-gray-500">
                              +{empleadosEnDia.length - 2} más
                            </Text>
                          )}
                        </div>
                      ) : (
                        <Text type="secondary" className="text-xs">
                          Sin ausencias
                        </Text>
                      )}
                    </Card>
                  );
                })}
              </div>
            </div>
          </div>


          {/* Lista detallada de empleados - Solo Desktop */}
          <Card 
            className="hidden sm:block" 
            title={
              <div className="flex items-center justify-between">
                <span>
                  {diaSeleccionado ? (
                    `Empleados con Ausencias - ${nombresDias[diasSemana.findIndex(d => d.toDateString() === diaSeleccionado.toDateString())]} ${diaSeleccionado.getDate()}`
                  ) : (
                    'Empleados con Ausencias Esta Semana'
                  )}
                </span>
                <div className="flex items-center space-x-2">
                  {diaSeleccionado && (
                    <Button 
                      size="small" 
                      onClick={limpiarSeleccionDia}
                      icon={<CalendarOutlined />}
                    >
                      Ver toda la semana
                    </Button>
                  )}
                  {((diaSeleccionado ? empleadosDelDia : vacaciones?.empleados) || []).length > 0 && (
                    <Badge 
                      count={(diaSeleccionado ? empleadosDelDia : vacaciones?.empleados)?.length || 0} 
                      color="#1890ff" 
                    />
                  )}
                </div>
              </div>
            }
          >
            {(() => {
              const empleadosAMostrar = diaSeleccionado ? empleadosDelDia : vacaciones?.empleados || [];
              
              if (empleadosAMostrar.length === 0) {
                return (
                  <Empty
                    description={
                      diaSeleccionado 
                        ? "No hay empleados con ausencias en este día" 
                        : "No hay empleados con ausencias esta semana"
                    }
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                );
              }
              
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 sm:gap-6">
                  {empleadosAMostrar.map((empleado, index) => (
                  <div key={index} className="w-full">
                    <Card 
                      size="small" 
                      hoverable
                      className="h-full transition-all duration-300 hover:shadow-lg"
                      bodyStyle={{ padding: '16px' }}
                    >
                      {/* Header con foto y nombre */}
                      <div className="flex items-center mb-4">
                        <div className="relative">
                          <Avatar
                            size={48}
                            src={empleado.usuario.photoURL || empleado.usuario.photoUrl}
                            icon={<UserOutlined />}
                            className="border-2 border-blue-100 shadow-md"
                          />
                          <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-white"></div>
                        </div>
                        <div className="ml-3 flex-1 min-w-0">
                          <Text strong className="block text-base truncate">
                            {empleado.usuario.nombre} {empleado.usuario.apellido || ''}
                          </Text>
                          <div className="flex items-center space-x-2 mt-1">
                            <Text type="secondary" className="text-sm">
                              {empleado.solicitud.diasSolicitados} día{empleado.solicitud.diasSolicitados > 1 ? 's' : ''} total
                            </Text>
                            {empleado.solicitud.tieneHorarioEspecifico ? (
                              <Tag color="orange" className="text-xs">
                                Horario específico
                              </Tag>
                            ) : empleado.solicitud.esMedioDia && empleado.solicitud.tipoMedioDia ? (
                              <Tag color="gold" className="text-xs">
                                Medio día ({empleado.solicitud.tipoMedioDia === 'TARDE' ? 'Tarde' : 'Mañana'})
                              </Tag>
                            ) : empleado.solicitud.diasSolicitados === 0.5 ? (
                              <Tag color="gold" className="text-xs">
                                Medio día
                              </Tag>
                            ) : (
                              <Tag color="blue" className="text-xs">
                                Jornada completa
                              </Tag>
                            )}
                          </div>
                        </div>
                      </div>
                      
                      <Divider className="my-3" />
                      
                      {/* Información de ausencia */}
                      <div className="space-y-3">
                        <div>
                          <Text className="text-xs text-gray-500 uppercase tracking-wide">Tipo de ausencia:</Text>
                          <div className="flex items-center space-x-2 mt-1">
                            <Tag 
                              color={CONFIGURACION_TIPOS_SOLICITUD[empleado.solicitud.tipo]?.color || 'blue'}
                              className="text-sm font-medium"
                            >
                              {CONFIGURACION_TIPOS_SOLICITUD[empleado.solicitud.tipo]?.nombre || empleado.solicitud.tipo}
                            </Tag>
                          </div>
                        </div>
                        
                        <div>
                          <Text className="text-xs text-gray-500 uppercase tracking-wide">Período completo:</Text>
                          <div className="text-sm font-medium mt-1">
                            {dayjs(convertirFecha(empleado.solicitud.fechaInicio)).format('dddd D [de] MMMM [de] YYYY')} - {' '}
                            {dayjs(convertirFecha(empleado.solicitud.fechaFin)).format('dddd D [de] MMMM [de] YYYY')}
                          </div>
                        </div>
                        
                        <div>
                          <Text className="text-xs text-gray-500 uppercase tracking-wide">Días en esta semana:</Text>
                          <div className="mt-2">
                            <Text type="secondary" className="text-xs block">
                              Días en esta semana: {empleado.diasEnSemana.length}
                            </Text>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {empleado.diasEnSemana.map((dia, diaIdx) => (
                                <Tag 
                                  key={diaIdx} 
                                  color={CONFIGURACION_TIPOS_SOLICITUD[empleado.solicitud.tipo]?.color || 'green'} 
                                  className="text-xs"
                                >
                                  {dayjs(convertirFecha(dia)).format('ddd D [de] MMM')}
                                </Tag>
                              ))}
                            </div>
                          </div>
                        </div>
                        
                        <div className="flex justify-between items-center pt-2 border-t border-gray-100">
                          <div>
                            <Text className="text-xs text-gray-500 uppercase tracking-wide">Total días:</Text>
                            <div className="text-lg font-bold text-blue-600">
                              {empleado.solicitud.diasSolicitados}
                            </div>
                          </div>
                          <div className="text-right">
                            <Text className="text-xs text-gray-500 uppercase tracking-wide">Esta semana:</Text>
                            <div className="text-lg font-bold text-green-600">
                              {empleado.diasEnSemana.length}
                            </div>
                          </div>
                        </div>
                        
                        {/* Información de horarios */}
                        <SeccionHorarioDetallada empleado={empleado} />
                        
                        {/* Folio y motivo si existen */}
                        <div className="mt-2 space-y-1">
                          {empleado.solicitud.folio && (
                            <Tag color="purple" className="text-xs">
                              Folio: {empleado.solicitud.folio}
                            </Tag>
                          )}
                          {empleado.solicitud.motivo && (
                            <div>
                              <Text type="secondary" className="text-xs block">
                                <strong>Motivo:</strong> {empleado.solicitud.motivo}
                              </Text>
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  </div>
                  ))}
                </div>
              );
            })()}
          </Card>
        </>
      )}
    </div>
  );
};

export default VacacionesSemana;
