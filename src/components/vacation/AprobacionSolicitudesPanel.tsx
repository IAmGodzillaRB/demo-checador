import React, { useState, useEffect } from 'react';
import {
  Card,
  Button,
  Tag,
  Space,
  Typography,
  Modal,
  Form,
  Input,
  Alert,
  Timeline,
  Row,
  Col,
  Statistic,
  Badge,
  Empty,
  Checkbox,
  Divider,
  Tabs,
  Select,
} from 'antd';
import {
  CheckOutlined,
  CloseOutlined,
  EyeOutlined,
  ClockCircleOutlined,
  UserOutlined,
  CalendarOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { auth } from '../../services/firebaseConfig';
import { solicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';
import {
  SolicitudVacacionPermiso,
  CONFIGURACION_TIPOS_SOLICITUD
} from '../../types/SolicitudVacacionesPermisos';

const { Title, Text } = Typography;
const { TextArea } = Input;

interface AprobacionSolicitudesPanelProps {
  esRRHH?: boolean;
  esDireccion?: boolean;
  solicitudSeleccionadaId?: string | null;
}

const AprobacionSolicitudesPanel: React.FC<AprobacionSolicitudesPanelProps> = ({
  esRRHH = false,
  esDireccion = false,
  solicitudSeleccionadaId = null
}) => {
  const [solicitudes, setSolicitudes] = useState<SolicitudVacacionPermiso[]>([]);
  const [solPendientes, setSolPendientes] = useState<SolicitudVacacionPermiso[]>([]);
  const [solAprobadas, setSolAprobadas] = useState<SolicitudVacacionPermiso[]>([]);
  const [solRechazadas, setSolRechazadas] = useState<SolicitudVacacionPermiso[]>([]);
  const [solVistas, setSolVistas] = useState<SolicitudVacacionPermiso[]>([]);
  const [activeTab, setActiveTab] = useState<'pendientes' | 'aprobadas' | 'rechazadas' | 'vistas'>('pendientes');
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalAprobacion, setModalAprobacion] = useState(false);
  const [solicitudSeleccionada, setSolicitudSeleccionada] = useState<SolicitudVacacionPermiso | null>(null);
  const [accionAprobacion, setAccionAprobacion] = useState<'APROBADA' | 'RECHAZADA'>('APROBADA');
  const [diasAprobados, setDiasAprobados] = useState<Date[]>([]);
  const [fechasAprobables, setFechasAprobables] = useState<Date[]>([]);
  const [loadingFechasAprobables, setLoadingFechasAprobables] = useState(false);
  const [tipoFiltro, setTipoFiltro] = useState<string>('TODOS');
  const [form] = Form.useForm();
  const [diasPaternidadDetalle, setDiasPaternidadDetalle] = useState<Date[] | null>(null);

  const getTipoConfigSafe = (tipo: any) => {
    const safeTipo = (tipo || 'OTRO').toString();
    return (CONFIGURACION_TIPOS_SOLICITUD as any)[safeTipo] || { nombre: safeTipo, color: '#8c8c8c' };
  };

  const getTabColor = () => (
    activeTab === 'pendientes' ? '#faad14' : activeTab === 'aprobadas' ? '#52c41a' : activeTab === 'rechazadas' ? '#ff4d4f' : '#1890ff'
  );

  // Opciones para el filtro de tipos
  const tiposOpciones = [
    { value: 'TODOS', label: 'Todos los tipos' },
    ...Object.keys(CONFIGURACION_TIPOS_SOLICITUD).map(k => ({
      value: k,
      label: getTipoConfigSafe(k).nombre
    }))
  ];

  // Función para filtrar por tipo
  const filtrarPorTipo = (lista: SolicitudVacacionPermiso[]) => {
    if (tipoFiltro === 'TODOS') return lista;
    return lista.filter(s => s.tipo === (tipoFiltro as any));
  };

  const counts = {
    pendientes: filtrarPorTipo(solPendientes).length,
    aprobadas: filtrarPorTipo(solAprobadas).length,
    rechazadas: filtrarPorTipo(solRechazadas).length,
    vistas: filtrarPorTipo(solVistas).length
  };

  const TabLabel: React.FC<{ text: string; count: number; color: string }> = ({ text, count, color }) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      {text}
      <Tag color={color}>{count}</Tag>
    </span>
  );

  useEffect(() => {
    cargarSolicitudes();
  }, [activeTab]);

  const toDateSafe = (value: any): Date | null => {
    if (!value) return null;
    if (value instanceof Date) return value;
    if (value && typeof value === 'object') {
      if (typeof (value as any).toDate === 'function') return (value as any).toDate();

      const seconds = (value as any).seconds ?? (value as any)._seconds;
      const nanoseconds = (value as any).nanoseconds ?? (value as any)._nanoseconds;
      if (typeof seconds === 'number') {
        const ms = seconds * 1000 + Math.floor((typeof nanoseconds === 'number' ? nanoseconds : 0) / 1e6);
        return new Date(ms);
      }
    }
    const d = new Date(value);
    if (d instanceof Date && !Number.isNaN(d.getTime())) return d;

    try {
      const dj = dayjs(value);
      if (dj.isValid()) return dj.toDate();
    } catch {
      // ignore
    }

    return null;
  };

  const enumerarDiasNaturalesSolicitud = (solicitud: SolicitudVacacionPermiso): Date[] => {
    try {
      if (solicitud?.diasIndividuales && solicitud.diasIndividuales.length > 0) {
        return solicitud.diasIndividuales
          .map((dia: any) => toDateSafe(dia))
          .filter((d: Date | null): d is Date => d instanceof Date && !Number.isNaN(d.getTime()));
      }

      const inicio = toDateSafe((solicitud as any).fechaInicio) || new Date((solicitud as any).fechaInicio);
      const fin = toDateSafe((solicitud as any).fechaFin) || new Date((solicitud as any).fechaFin);
      if (!(inicio instanceof Date) || Number.isNaN(inicio.getTime())) return [];
      if (!(fin instanceof Date) || Number.isNaN(fin.getTime())) return [];

      const fechas: Date[] = [];
      const cursor = new Date(inicio);
      cursor.setHours(0, 0, 0, 0);
      const finNorm = new Date(fin);
      finNorm.setHours(0, 0, 0, 0);

      while (cursor <= finNorm) {
        fechas.push(new Date(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }

      return fechas;
    } catch {
      return [];
    }
  };

  const cargarFechasAprobables = async (solicitud: SolicitudVacacionPermiso): Promise<Date[]> => {
    // Si la solicitud tiene días individuales, usar esos días específicos (ya seleccionados por el usuario)
    if (solicitud?.diasIndividuales && solicitud.diasIndividuales.length > 0) {
      try {
        const fechas = solicitud.diasIndividuales
          .map((dia: any) => toDateSafe(dia))
          .filter((d: Date | null): d is Date => d instanceof Date && !Number.isNaN(d.getTime()));

        if (fechas.length > 0) return fechas;
      } catch (error) {
        console.warn('Error al procesar días individuales, usando rango con servicio:', error);
      }
    }

    // Para rangos, obtener días laborables reales según el horario del empleado (incluye sábado si trabaja)
    return solicitudVacacionesPermisosService.obtenerDiasHabilesEntreFechas(
      solicitud.empleadoId,
      toDateSafe(solicitud.fechaInicio) || new Date(solicitud.fechaInicio),
      toDateSafe(solicitud.fechaFin) || new Date(solicitud.fechaFin)
    );
  };

  useEffect(() => {
    const prepararDiasAprobacion = async () => {
      if (!modalAprobacion || accionAprobacion !== 'APROBADA' || !solicitudSeleccionada) return;

      try {
        setLoadingFechasAprobables(true);
        const fechas = await cargarFechasAprobables(solicitudSeleccionada);
        setFechasAprobables(fechas);
        setDiasAprobados(fechas);
      } catch (error) {
        console.error('Error al cargar fechas aprobables:', error);
        setFechasAprobables([]);
        setDiasAprobados([]);
      } finally {
        setLoadingFechasAprobables(false);
      }
    };

    prepararDiasAprobacion();
  }, [modalAprobacion, accionAprobacion, solicitudSeleccionada]);

  // Efecto para manejar solicitud seleccionada desde notificación
  useEffect(() => {
    if (solicitudSeleccionadaId && solicitudes.length > 0) {
      const solicitudEncontrada = solicitudes.find(s => s.id === solicitudSeleccionadaId);
      if (solicitudEncontrada) {
        setSolicitudSeleccionada(solicitudEncontrada);
        setModalVisible(true);
        
        // Remover el resaltado después de 3 segundos
        setTimeout(() => {
          // Limpiar el parámetro de la URL sin recargar la página
          const url = new URL(window.location.href);
          url.searchParams.delete('solicitud');
          window.history.replaceState({}, '', url.toString());
        }, 3000);
      }
    }
  }, [solicitudSeleccionadaId, solicitudes]);

  // Cargar detalle de días hábiles para solicitudes de paternidad en el modal de usuario
  useEffect(() => {
    const cargarDiasPaternidad = async () => {
      if (!solicitudSeleccionada) {
        setDiasPaternidadDetalle(null);
        return;
      }

      if (solicitudSeleccionada.tipo === 'MATERNIDAD') {
        setDiasPaternidadDetalle(null);
        return;
      }

      try {
        const dias = await solicitudVacacionesPermisosService.obtenerDiasHabilesEntreFechas(
          solicitudSeleccionada.empleadoId,
          toDateSafe(solicitudSeleccionada.fechaInicio) || new Date(solicitudSeleccionada.fechaInicio),
          toDateSafe(solicitudSeleccionada.fechaFin) || new Date(solicitudSeleccionada.fechaFin)
        );
        setDiasPaternidadDetalle(dias);
      } catch (error) {
        console.error('Error al obtener días de paternidad en modal de usuario:', error);
        setDiasPaternidadDetalle(null);
      }
    };

    cargarDiasPaternidad();
  }, [solicitudSeleccionada]);

  const cargarSolicitudes = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const uid = auth.currentUser.uid;
      const [pendientes, aprobadas, rechazadas, vistas] = await Promise.all([
        solicitudVacacionesPermisosService.getSolicitudesPendientesAprobacion(uid),
        solicitudVacacionesPermisosService.getSolicitudesPorAprobador(uid, { estadoItem: 'APROBADO', limite: 200 }),
        solicitudVacacionesPermisosService.getSolicitudesPorAprobador(uid, { estadoItem: 'RECHAZADO', limite: 200 }),
        solicitudVacacionesPermisosService.getSolicitudesPorAprobador(uid, { soloVistas: true, limite: 200 })
      ]);

      setSolPendientes(pendientes);
      setSolAprobadas(aprobadas);
      setSolRechazadas(rechazadas);
      setSolVistas(vistas);

      // Establecer la lista visible según la pestaña activa
      if (activeTab === 'pendientes') setSolicitudes(pendientes);
      if (activeTab === 'aprobadas') setSolicitudes(aprobadas);
      if (activeTab === 'rechazadas') setSolicitudes(rechazadas);
      if (activeTab === 'vistas') setSolicitudes(vistas);

      // Marcar como visto automáticamente cuando se cargan las solicitudes pendientes
      if (activeTab === 'pendientes') {
        for (const solicitud of pendientes) {
          const itemPendiente = solicitud.flujoAprobacion.find(
            item => item.aprobadorId === uid && item.estado === 'PENDIENTE' && !item.fechaVisto
          );
          if (itemPendiente) {
            await solicitudVacacionesPermisosService.marcarComoVisto(solicitud.id, uid);
          }
        }
      }
    } catch (error) {
      console.error('Error al cargar solicitudes:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleProcesarSolicitud = async (values: any) => {
    if (!solicitudSeleccionada) return;

    setLoading(true);
    try {
      await solicitudVacacionesPermisosService.procesarSolicitud(
        solicitudSeleccionada.id,
        accionAprobacion,
        auth.currentUser?.uid || '',
        values.comentarios || '',
        accionAprobacion === 'APROBADA' ? diasAprobados : undefined
      );
      
      setModalAprobacion(false);
      setModalVisible(false);
      form.resetFields();
      await cargarSolicitudes();
      
    } catch (error) {
      console.error('Error al procesar solicitud:', error);
    } finally {
      setLoading(false);
    }
  };

  const getUrgenciaColor = (solicitud: SolicitudVacacionPermiso): string => {
    const diasRestantes = dayjs(solicitud.fechaInicio).diff(dayjs(), 'days');
    if (diasRestantes <= 1) return 'red';
    if (diasRestantes <= 3) return 'orange';
    return 'green';
  };

  const getHorarioMedioDiaTexto = (solicitud: SolicitudVacacionPermiso, soloHorario: boolean = false): string => {
    if (!solicitud.esMedioDia || !solicitud.tipoMedioDia) return '';
    
    // Por ahora usar horarios estándar, luego se puede mejorar para obtener horarios reales del empleado
    const horarios = {
      'MAÑANA': '9:00 AM-1:00 PM',
      'TARDE': '2:00 PM-6:00 PM'
    };
    
    const horario = horarios[solicitud.tipoMedioDia];
    const diaSemana = dayjs(solicitud.fechaInicio).format('dddd').toLowerCase();
    
    if (soloHorario) {
      return horario;
    }
    
    return ` - ${diaSemana} de ${horario}`;
  };

  const formatearFechasSolicitud = (solicitud: SolicitudVacacionPermiso): string => {
    // Si tiene días individuales, mostrar esos días específicos
    if (solicitud.diasIndividuales && solicitud.diasIndividuales.length > 0) {
      try {
        const diasOrdenados = solicitud.diasIndividuales
          .filter((dia: any) => {
            if (!dia) return false;
            const raw = (dia && typeof dia === 'object' && typeof (dia as any).toDate === 'function') ? (dia as any).toDate() : dia;
            const fecha = dayjs(raw);
            return fecha.isValid();
          })
          .map((dia: any) => {
            const raw = (dia && typeof dia === 'object' && typeof (dia as any).toDate === 'function') ? (dia as any).toDate() : dia;
            return dayjs(raw);
          })
          .sort((a: dayjs.Dayjs, b: dayjs.Dayjs) => a.valueOf() - b.valueOf());
        
        if (diasOrdenados.length > 0) {
          if (diasOrdenados.length <= 5) {
            // Si son pocos días, mostrar todos
            return diasOrdenados.map((dia: dayjs.Dayjs) => dia.format('DD/MM')).join(', ');
          } else {
            // Si son muchos días, mostrar los primeros y últimos con "..."
            const primeros = diasOrdenados.slice(0, 2).map((dia: dayjs.Dayjs) => dia.format('DD/MM'));
            const ultimos = diasOrdenados.slice(-2).map((dia: dayjs.Dayjs) => dia.format('DD/MM'));
            return `${primeros.join(', ')} ... ${ultimos.join(', ')} (${diasOrdenados.length} días)`;
          }
        }
      } catch (error) {
        console.warn('Error al formatear días individuales, usando rango:', error);
      }
    }
    
    // Si no tiene días individuales o hubo error, mostrar el rango normal
    try {
      const fechaInicio = dayjs(solicitud.fechaInicio);
      const fechaFin = dayjs(solicitud.fechaFin);
      
      if (fechaInicio.isValid() && fechaFin.isValid()) {
        return `${fechaInicio.format('DD/MM')} - ${fechaFin.format('DD/MM/YYYY')}`;
      }
    } catch (error) {
      console.warn('Error al formatear fechas:', error);
    }
    
    // Último recurso: mostrar texto genérico
    return 'Ver detalles';
  };

  const toggleDiaAprobado = (fecha: Date) => {
    const fechaStr = fecha.toDateString();
    const yaSeleccionado = diasAprobados.some(d => d.toDateString() === fechaStr);
    
    if (yaSeleccionado) {
      setDiasAprobados(diasAprobados.filter(d => d.toDateString() !== fechaStr));
    } else {
      setDiasAprobados([...diasAprobados, fecha]);
    }
  };


  return (
    <div className="space-y-6">
      {/* Header - Responsive */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3 sm:space-x-4">
          <div className="flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-r from-orange-500 to-red-600 rounded-xl shadow-lg">
            <CheckCircleOutlined className="text-white text-lg sm:text-xl" />
          </div>
          <div>
            <Title level={window.innerWidth < 768 ? 5 : 4} className="m-0">Solicitudes de Permisos</Title>
            <Text type="secondary" className="text-xs sm:text-sm">
              {esRRHH && 'Panel de RRHH'}
              {esDireccion && 'Panel de Dirección'}
              {!esRRHH && !esDireccion && 'Panel de Jefe Directo'}
            </Text>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
          <Select
            style={{ minWidth: window.innerWidth < 768 ? '100%' : 220 }}
            options={tiposOpciones}
            value={tipoFiltro}
            onChange={setTipoFiltro}
            size={window.innerWidth < 768 ? 'middle' : 'large'}
          />
          <Badge count={solicitudes.length} showZero>
            <Button 
              onClick={cargarSolicitudes} 
              loading={loading}
              size={window.innerWidth < 768 ? 'middle' : 'large'}
              className="w-full sm:w-auto"
            >
              Actualizar
            </Button>
          </Badge>
        </div>
      </div>

      {/* Banner descriptivo por pestaña */}
      <Alert
        type="info"
        showIcon
        message={
          activeTab === 'pendientes' ? 'Solicitudes que requieren tu acción ahora.' :
          activeTab === 'aprobadas' ? 'Solicitudes que ya has aprobado.' :
          activeTab === 'rechazadas' ? 'Solicitudes que has rechazado.' :
          'Solicitudes que ya has revisado (vistas) pero siguen pendientes.'
        }
        style={{ borderLeft: `4px solid ${getTabColor()}` }}
      />

      {/* Estadísticas rápidas - Responsive */}
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic
              title={activeTab === 'pendientes' ? 'Total Pendientes' : activeTab === 'aprobadas' ? 'Total Aprobadas' : activeTab === 'rechazadas' ? 'Total Rechazadas' : 'Total Vistas'}
              value={filtrarPorTipo(solicitudes).length}
              valueStyle={{ color: getTabColor(), fontSize: window.innerWidth < 768 ? '18px' : '24px' }}
              prefix={<ClockCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic
              title="Vacaciones"
              value={filtrarPorTipo(solicitudes).filter(s => s.tipo === 'VACACIONES').length}
              valueStyle={{ color: '#1890ff', fontSize: window.innerWidth < 768 ? '18px' : '24px' }}
              prefix={<CalendarOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic
              title="Urgentes"
              value={filtrarPorTipo(solicitudes).filter(s => dayjs(s.fechaInicio).diff(dayjs(), 'days') <= 3).length}
              valueStyle={{ color: '#ff4d4f', fontSize: window.innerWidth < 768 ? '18px' : '24px' }}
              prefix={<WarningOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic
              title="Esta Semana"
              value={filtrarPorTipo(solicitudes).filter(s => dayjs(s.fechaInicio).diff(dayjs(), 'days') <= 7).length}
              valueStyle={{ color: '#722ed1', fontSize: window.innerWidth < 768 ? '18px' : '24px' }}
              prefix={<CalendarOutlined />}
            />
          </Card>
        </Col>
      </Row>

      {/* Tabs + Tabla de solicitudes */}
      <Card>
        <Tabs
          activeKey={activeTab}
          onChange={(k) => setActiveTab(k as any)}
          items={[
            { key: 'pendientes', label: (
              <TabLabel text="Pendientes" count={counts.pendientes} color="#faad14" />
            ), children: (
              <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                {filtrarPorTipo(solPendientes).map((record: SolicitudVacacionPermiso) => {
                  const config = getTipoConfigSafe(record?.tipo);
                  const urgencia = getUrgenciaColor(record);
                  const miItem = record.flujoAprobacion.find(item => item.aprobadorId === auth.currentUser?.uid);
                  const itemJefe = record.flujoAprobacion.find(item =>
                    (item.tipoAprobador || '').toString().toUpperCase().includes('JEFE')
                  );
                  
                  return (
                    <Card
                      key={record.id}
                      hoverable
                      size="small"
                      className={`transition-all duration-200 hover:shadow-md ${
                        solicitudSeleccionadaId === record.id ? 'shadow-lg' : ''
                      }`}
                      style={{ borderRadius: 8, border: `1px solid ${config.color}40` }}
                      styles={{ body: { padding: '12px' } }}
                    >
                      {/* Header compacto */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center space-x-2">
                          <div 
                            className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold"
                            style={{ backgroundColor: config.color }}
                          >
                            {(record.empleadoNombre || '?').charAt(0)}
                          </div>
                          <div>
                            <div className="font-medium text-sm text-gray-800">{record.empleadoNombre}</div>
                            <div className="text-xs text-gray-500">
                              Folio: {record.folio || record.id.slice(-8)} • {dayjs(record.fechaSolicitud).format('DD/MM/YYYY')}
                            </div>
                          </div>
                        </div>
                        {miItem && (
                          <Tag color="blue" >Nivel {miItem.nivel}</Tag>
                        )}
                      </div>

                      {/* Tipo y fechas compacto */}
                      <div className="mb-3">
                        <div className="flex items-center space-x-2 mb-1">
                          <div 
                            className="w-2 h-2 rounded-full" 
                            style={{ backgroundColor: config.color }}
                          />
                          <span className="text-xs font-medium text-gray-700">{config.nombre}</span>
                        </div>
                        <div className="text-xs text-gray-600">
                          {formatearFechasSolicitud(record)}
                          {record.esMedioDia && record.tipoMedioDia && (
                            <span className="ml-1 px-1 py-0.5 bg-blue-100 text-blue-800 rounded text-xs">
                              {record.tipoMedioDia === 'MAÑANA' ? 'AM' : 'PM'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-xs text-blue-600 font-medium">
                            {record.diasSolicitados % 1 === 0 ? record.diasSolicitados : record.diasSolicitados.toFixed(1)} días
                          </span>
                          <Tag color={urgencia}>
                            {dayjs(record.fechaInicio).diff(dayjs(), 'days')}d
                          </Tag>
                        </div>
                      </div>

                      {/* Motivo compacto */}
                      {record.motivo && (
                        <div className="mb-3 p-2 bg-gray-50 rounded text-xs text-gray-700 line-clamp-2">
                          {record.motivo.length > 60 ? `${record.motivo.substring(0, 60)}...` : record.motivo}
                        </div>
                      )}

                      {/* Estado del jefe compacto (solo para RRHH) */}
                      {esRRHH && itemJefe && (
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs text-gray-500">Jefe:</span>
                          <Tag color={itemJefe.estado === 'APROBADO' ? 'green' : itemJefe.estado === 'RECHAZADO' ? 'red' : 'gold'}>
                            {itemJefe.estado === 'APROBADO' ? 'OK' : itemJefe.estado === 'RECHAZADO' ? 'NO' : 'Pend'}
                          </Tag>
                        </div>
                      )}

                      {/* Acciones compactas */}
                      <div className="flex gap-1">
                        <Button 
                          size="small" 
                          icon={<EyeOutlined />} 
                          onClick={() => { setSolicitudSeleccionada(record); setModalVisible(true); }}
                          className="flex-1 text-xs"
                        />
                        <Button 
                          size="small" 
                          type="primary" 
                          icon={<CheckOutlined />}
                          disabled={activeTab !== 'pendientes'}
                          onClick={async () => {
                            setSolicitudSeleccionada(record);
                            setAccionAprobacion('APROBADA');
                            try {
                              setLoadingFechasAprobables(true);
                              const todasLasFechas = await cargarFechasAprobables(record);
                              setFechasAprobables(todasLasFechas);
                              setDiasAprobados(todasLasFechas);
                            } catch (error) {
                              console.error('Error al cargar días aprobables:', error);
                              setFechasAprobables([]);
                              setDiasAprobados([]);
                            } finally {
                              setLoadingFechasAprobables(false);
                            }
                            setModalAprobacion(true);
                          }}
                          className="flex-1 text-xs"
                        />
                        <Button 
                          size="small" 
                          danger 
                          icon={<CloseOutlined />}
                          disabled={activeTab !== 'pendientes'}
                          onClick={() => {
                            setSolicitudSeleccionada(record);
                            setAccionAprobacion('RECHAZADA');
                            setModalAprobacion(true);
                          }}
                          className="flex-1 text-xs"
                        />
                      </div>
                    </Card>
                  );
                })}
                {filtrarPorTipo(solPendientes).length === 0 && (
                  <div className="col-span-full">
                    <Empty description="No hay solicitudes pendientes" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                  </div>
                )}
              </div>
            )},
            { key: 'aprobadas', label: (
              <TabLabel text="Aprobadas" count={counts.aprobadas} color="#52c41a" />
            ), children: (
              <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                {filtrarPorTipo(solAprobadas).map((record: SolicitudVacacionPermiso) => {
                  const config = getTipoConfigSafe(record?.tipo);
                  const urgencia = getUrgenciaColor(record);
                  const miItem = record.flujoAprobacion.find(item => item.aprobadorId === auth.currentUser?.uid);
                  const itemJefe = record.flujoAprobacion.find(item =>
                    (item.tipoAprobador || '').toString().toUpperCase().includes('JEFE')
                  );
                  
                  return (
                    <Card
                      key={record.id}
                      hoverable
                      size="small"
                      className="transition-all duration-200 hover:shadow-md"
                      style={{ borderRadius: 8, border: `1px solid ${config.color}40` }}
                      styles={{ body: { padding: '12px' } }}
                    >
                      {/* Header compacto */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center space-x-2">
                          <div 
                            className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold"
                            style={{ backgroundColor: config.color }}
                          >
                            {(record.empleadoNombre || '?').charAt(0)}
                          </div>
                          <div>
                            <div className="font-medium text-sm text-gray-800">{record.empleadoNombre}</div>
                            <div className="text-xs text-gray-500">
                              Folio: {record.folio || record.id.slice(-8)} • {dayjs(record.fechaSolicitud).format('DD/MM/YYYY')}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col items-end space-y-1">
                          {miItem && (
                            <Tag color="blue">Nivel {miItem.nivel}</Tag>
                          )}
                          <Tag color="green">Aprobada</Tag>
                        </div>
                      </div>

                      {/* Tipo y fechas compacto */}
                      <div className="mb-3">
                        <div className="flex items-center space-x-2 mb-1">
                          <div 
                            className="w-2 h-2 rounded-full" 
                            style={{ backgroundColor: config.color }}
                          />
                          <span className="text-xs font-medium text-gray-700">{config.nombre}</span>
                        </div>
                        <div className="text-xs text-gray-600">
                          {formatearFechasSolicitud(record)}
                          {record.esMedioDia && record.tipoMedioDia && (
                            <span className="ml-1 px-1 py-0.5 bg-blue-100 text-blue-800 rounded text-xs">
                              {record.tipoMedioDia === 'MAÑANA' ? 'AM' : 'PM'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-xs text-blue-600 font-medium">
                            {record.diasSolicitados % 1 === 0 ? record.diasSolicitados : record.diasSolicitados.toFixed(1)} días
                          </span>
                          <Tag color={urgencia}>
                            {dayjs(record.fechaInicio).diff(dayjs(), 'days')}d
                          </Tag>
                        </div>
                      </div>

                      {/* Motivo compacto */}
                      {record.motivo && (
                        <div className="mb-3 p-2 bg-gray-50 rounded text-xs text-gray-700 line-clamp-2">
                          {record.motivo.length > 60 ? `${record.motivo.substring(0, 60)}...` : record.motivo}
                        </div>
                      )}

                      {/* Estado del jefe compacto (solo para RRHH) */}
                      {esRRHH && itemJefe && (
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs text-gray-500">Jefe:</span>
                          <Tag color={itemJefe.estado === 'APROBADO' ? 'green' : itemJefe.estado === 'RECHAZADO' ? 'red' : 'gold'}>
                            {itemJefe.estado === 'APROBADO' ? 'OK' : itemJefe.estado === 'RECHAZADO' ? 'NO' : 'Pend'}
                          </Tag>
                        </div>
                      )}

                      {/* Fecha de aprobación */}
                      {miItem && miItem.fechaRespuesta && (
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs text-gray-500">Aprobada:</span>
                          <span className="text-xs text-green-600 font-medium">
                            {dayjs(miItem.fechaRespuesta).format('DD/MM/YYYY')}
                          </span>
                        </div>
                      )}

                      {/* Acciones compactas */}
                      <div className="flex gap-1">
                        <Button 
                          size="small" 
                          icon={<EyeOutlined />} 
                          onClick={() => { setSolicitudSeleccionada(record); setModalVisible(true); }}
                          className="flex-1 text-xs"
                        >
                          Ver Detalle
                        </Button>
                      </div>
                    </Card>
                  );
                })}
                {filtrarPorTipo(solAprobadas).length === 0 && (
                  <div className="col-span-full">
                    <Empty description="No hay solicitudes aprobadas" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                  </div>
                )}
              </div>
            )},
            { key: 'rechazadas', label: (
              <TabLabel text="Rechazadas" count={counts.rechazadas} color="#ff4d4f" />
            ), children: (
              <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                {filtrarPorTipo(solRechazadas).map((record: SolicitudVacacionPermiso) => {
                  const config = getTipoConfigSafe(record?.tipo);
                  const urgencia = getUrgenciaColor(record);
                  const miItem = record.flujoAprobacion.find(item => item.aprobadorId === auth.currentUser?.uid);
                  const itemJefe = record.flujoAprobacion.find(item =>
                    (item.tipoAprobador || '').toString().toUpperCase().includes('JEFE')
                  );
                  
                  return (
                    <Card
                      key={record.id}
                      hoverable
                      size="small"
                      className="transition-all duration-200 hover:shadow-md"
                      style={{ borderRadius: 8, border: `1px solid ${config.color}40` }}
                      styles={{ body: { padding: '12px' } }}
                    >
                      {/* Header compacto */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center space-x-2">
                          <div 
                            className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold"
                            style={{ backgroundColor: config.color }}
                          >
                            {(record.empleadoNombre || '?').charAt(0)}
                          </div>
                          <div>
                            <div className="font-medium text-sm text-gray-800">{record.empleadoNombre}</div>
                            <div className="text-xs text-gray-500">
                              Folio: {record.folio || record.id.slice(-8)} • {dayjs(record.fechaSolicitud).format('DD/MM/YYYY')}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col items-end space-y-1">
                          {miItem && (
                            <Tag color="blue">Nivel {miItem.nivel}</Tag>
                          )}
                          <Tag color="red">Rechazada</Tag>
                        </div>
                      </div>

                      {/* Tipo y fechas compacto */}
                      <div className="mb-3">
                        <div className="flex items-center space-x-2 mb-1">
                          <div 
                            className="w-2 h-2 rounded-full" 
                            style={{ backgroundColor: config.color }}
                          />
                          <span className="text-xs font-medium text-gray-700">{config.nombre}</span>
                        </div>
                        <div className="text-xs text-gray-600">
                          {formatearFechasSolicitud(record)}
                          {record.esMedioDia && record.tipoMedioDia && (
                            <span className="ml-1 px-1 py-0.5 bg-blue-100 text-blue-800 rounded text-xs">
                              {record.tipoMedioDia === 'MAÑANA' ? 'AM' : 'PM'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-xs text-blue-600 font-medium">
                            {record.diasSolicitados % 1 === 0 ? record.diasSolicitados : record.diasSolicitados.toFixed(1)} días
                          </span>
                          <Tag color={urgencia}>
                            {dayjs(record.fechaInicio).diff(dayjs(), 'days')}d
                          </Tag>
                        </div>
                      </div>

                      {/* Motivo compacto */}
                      {record.motivo && (
                        <div className="mb-3 p-2 bg-gray-50 rounded text-xs text-gray-700 line-clamp-2">
                          {record.motivo.length > 60 ? `${record.motivo.substring(0, 60)}...` : record.motivo}
                        </div>
                      )}

                      {/* Estado del jefe compacto (solo para RRHH) */}
                      {esRRHH && itemJefe && (
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs text-gray-500">Jefe:</span>
                          <Tag color={itemJefe.estado === 'APROBADO' ? 'green' : itemJefe.estado === 'RECHAZADO' ? 'red' : 'gold'}>
                            {itemJefe.estado === 'APROBADO' ? 'OK' : itemJefe.estado === 'RECHAZADO' ? 'NO' : 'Pend'}
                          </Tag>
                        </div>
                      )}

                      {/* Fecha de rechazo */}
                      {miItem && miItem.fechaRespuesta && (
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs text-gray-500">Rechazada:</span>
                          <span className="text-xs text-red-600 font-medium">
                            {dayjs(miItem.fechaRespuesta).format('DD/MM/YYYY')}
                          </span>
                        </div>
                      )}

                      {/* Comentarios de rechazo */}
                      {miItem && miItem.comentarios && (
                        <div className="mb-3 p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700">
                          <div className="font-medium mb-1">Motivo del rechazo:</div>
                          {miItem.comentarios.length > 80 ? `${miItem.comentarios.substring(0, 80)}...` : miItem.comentarios}
                        </div>
                      )}

                      {/* Acciones compactas */}
                      <div className="flex gap-1">
                        <Button 
                          size="small" 
                          icon={<EyeOutlined />} 
                          onClick={() => { setSolicitudSeleccionada(record); setModalVisible(true); }}
                          className="flex-1 text-xs"
                        >
                          Ver Detalle
                        </Button>
                      </div>
                    </Card>
                  );
                })}
                {filtrarPorTipo(solRechazadas).length === 0 && (
                  <div className="col-span-full">
                    <Empty description="No hay solicitudes rechazadas" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                  </div>
                )}
              </div>
            )},
            { key: 'vistas', label: (
              <TabLabel text="Vistas" count={counts.vistas} color="#1890ff" />
            ), children: (
              <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                {filtrarPorTipo(solVistas).map((record: SolicitudVacacionPermiso) => {
                  const config = getTipoConfigSafe(record?.tipo);
                  const urgencia = getUrgenciaColor(record);
                  const miItem = record.flujoAprobacion.find(item => item.aprobadorId === auth.currentUser?.uid);
                  const itemJefe = record.flujoAprobacion.find(item =>
                    (item.tipoAprobador || '').toString().toUpperCase().includes('JEFE')
                  );
                  
                  return (
                    <Card
                      key={record.id}
                      hoverable
                      size="small"
                      className="transition-all duration-200 hover:shadow-md"
                      style={{ borderRadius: 8, border: `1px solid ${config.color}40` }}
                      styles={{ body: { padding: '12px' } }}
                    >
                      {/* Header compacto */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center space-x-2">
                          <div 
                            className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold"
                            style={{ backgroundColor: config.color }}
                          >
                            {(record.empleadoNombre || '?').charAt(0)}
                          </div>
                          <div>
                            <div className="font-medium text-sm text-gray-800">{record.empleadoNombre}</div>
                            <div className="text-xs text-gray-500">
                              Folio: {record.folio || record.id.slice(-8)} • {dayjs(record.fechaSolicitud).format('DD/MM/YYYY')}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col items-end space-y-1">
                          {miItem && (
                            <Tag color="blue">Nivel {miItem.nivel}</Tag>
                          )}
                          <Tag color="cyan">Vista</Tag>
                        </div>
                      </div>

                      {/* Tipo y fechas compacto */}
                      <div className="mb-3">
                        <div className="flex items-center space-x-2 mb-1">
                          <div 
                            className="w-2 h-2 rounded-full" 
                            style={{ backgroundColor: config.color }}
                          />
                          <span className="text-xs font-medium text-gray-700">{config.nombre}</span>
                        </div>
                        <div className="text-xs text-gray-600">
                          {formatearFechasSolicitud(record)}
                          {record.esMedioDia && record.tipoMedioDia && (
                            <span className="ml-1 px-1 py-0.5 bg-blue-100 text-blue-800 rounded text-xs">
                              {record.tipoMedioDia === 'MAÑANA' ? 'AM' : 'PM'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-xs text-blue-600 font-medium">
                            {record.diasSolicitados % 1 === 0 ? record.diasSolicitados : record.diasSolicitados.toFixed(1)} días
                          </span>
                          <Tag color={urgencia}>
                            {dayjs(record.fechaInicio).diff(dayjs(), 'days')}d
                          </Tag>
                        </div>
                      </div>

                      {/* Motivo compacto */}
                      {record.motivo && (
                        <div className="mb-3 p-2 bg-gray-50 rounded text-xs text-gray-700 line-clamp-2">
                          {record.motivo.length > 60 ? `${record.motivo.substring(0, 60)}...` : record.motivo}
                        </div>
                      )}

                      {/* Estado del jefe compacto (solo para RRHH) */}
                      {esRRHH && itemJefe && (
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs text-gray-500">Jefe:</span>
                          <Tag color={itemJefe.estado === 'APROBADO' ? 'green' : itemJefe.estado === 'RECHAZADO' ? 'red' : 'gold'}>
                            {itemJefe.estado === 'APROBADO' ? 'OK' : itemJefe.estado === 'RECHAZADO' ? 'NO' : 'Pend'}
                          </Tag>
                        </div>
                      )}

                      {/* Fecha de vista */}
                      {miItem && miItem.fechaVisto && (
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs text-gray-500">Vista:</span>
                          <span className="text-xs text-blue-600 font-medium">
                            {dayjs(miItem.fechaVisto).format('DD/MM/YYYY')}
                          </span>
                        </div>
                      )}

                      {/* Estado actual */}
                      <div className="mb-3 p-2 bg-blue-50 border border-blue-200 rounded text-xs text-blue-700">
                        <div className="font-medium mb-1">Estado:</div>
                        Solicitud vista pero aún pendiente de acción
                      </div>

                      {/* Acciones compactas */}
                      <div className="flex gap-1">
                        <Button 
                          size="small" 
                          icon={<EyeOutlined />} 
                          onClick={() => { setSolicitudSeleccionada(record); setModalVisible(true); }}
                          className="flex-1 text-xs"
                        >
                          Ver Detalle
                        </Button>
                      </div>
                    </Card>
                  );
                })}
                {filtrarPorTipo(solVistas).length === 0 && (
                  <div className="col-span-full">
                    <Empty description="No hay solicitudes vistas" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                  </div>
                )}
              </div>
            )}
          ]}
        />
      </Card>

      {/* Modal de detalle - Responsive */}
      <Modal
        title="Detalle de Solicitud"
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        footer={null}
        width={window.innerWidth < 768 ? '100%' : 800}
        style={window.innerWidth < 768 ? { margin: 0, maxWidth: 'none' } : {}}
        centered
      >
        {solicitudSeleccionada && (
          <div className="space-y-4">
            {/* Información del empleado y solicitud */}
            <Card size="small">
              <Row gutter={16}>
                <Col xs={24} sm={12}>
                  <div className="space-y-2">
                    <div>
                      <Text type="secondary">Folio:</Text>
                      <div className="mt-1">
                        <Text strong className="text-base" copyable>{solicitudSeleccionada.folio}</Text>
                      </div>
                    </div>
                    <div>
                      <Text type="secondary">Empleado:</Text>
                      <div className="mt-1">
                        <Text strong className="text-lg">{solicitudSeleccionada.empleadoNombre}</Text>
                      </div>
                    </div>
                    <div>
                      <Text type="secondary">Tipo de solicitud:</Text>
                      <div className="flex items-center space-x-2 mt-1">
                        <div 
                          className="w-3 h-3 rounded-full" 
                          style={{ backgroundColor: getTipoConfigSafe(solicitudSeleccionada.tipo).color }}
                        />
                        <Text strong>{getTipoConfigSafe(solicitudSeleccionada.tipo).nombre}</Text>
                      </div>
                    </div>
                  </div>
                </Col>
                <Col xs={24} sm={12}>
                  <div className="space-y-2">
                    <div>
                      <Text type="secondary">Fechas solicitadas:</Text>
                      <div className="mt-1">
                        <Text strong>
                          {dayjs(solicitudSeleccionada.fechaInicio).format('DD/MM/YYYY')} - {dayjs(solicitudSeleccionada.fechaFin).format('DD/MM/YYYY')}
                        </Text>
                        <Tag color="blue" className="ml-2">{solicitudSeleccionada.diasSolicitados} días</Tag>
                      </div>
                      {solicitudSeleccionada.tipo !== 'MATERNIDAD' &&
                        (() => {
                          const diasExplicitos: Date[] = [];

                          const fa = (solicitudSeleccionada as any).fechasAprobadas;
                          if (Array.isArray(fa) && fa.length > 0) {
                            fa.forEach((x: any) => {
                              const d = toDateSafe(x);
                              if (d) diasExplicitos.push(d);
                            });
                          } else if (Array.isArray(solicitudSeleccionada.diasIndividuales) && solicitudSeleccionada.diasIndividuales.length > 0) {
                            solicitudSeleccionada.diasIndividuales.forEach((x: any) => {
                              const d = toDateSafe(x);
                              if (d) diasExplicitos.push(d);
                            });
                          }

                          const diasQueSeTomaran = diasExplicitos.length > 0
                            ? diasExplicitos.sort((a, b) => a.getTime() - b.getTime())
                            : (diasPaternidadDetalle || []);

                          if (diasQueSeTomaran.length === 0) return null;

                          return (
                          <div className="mt-1 text-xs text-gray-700">
                            <div>Días que se tomarán:</div>
                            <ul className="list-disc list-inside mt-1">
                              {diasQueSeTomaran.map((d: Date, idx: number) => (
                                <li key={idx}>{dayjs(d).format('dddd DD/MM/YYYY')}</li>
                              ))}
                            </ul>
                          </div>
                          );
                        })()}
                    </div>
                    <div>
                      <Text type="secondary">Fecha de solicitud:</Text>
                      <div className="mt-1">
                        <Text>{dayjs(solicitudSeleccionada.fechaSolicitud).format('DD/MM/YYYY HH:mm')}</Text>
                      </div>
                    </div>
                  </div>
                </Col>
              </Row>
            </Card>

            {/* Motivo */}
            <Card size="small" title="Motivo de la Solicitud">
              <Text>{solicitudSeleccionada.motivo}</Text>
            </Card>

            {/* Desglose de vacaciones si aplica */}
            {solicitudSeleccionada.tipo === 'VACACIONES' && (
              <Card size="small" title="Desglose de Días de Vacaciones">
                <Row gutter={16}>
                  <Col xs={24} sm={12}>
                    <Statistic
                      title="Días Vencidos a Utilizar"
                      value={solicitudSeleccionada.diasVencidosUtilizados || 0}
                      valueStyle={{ color: '#ff4d4f' }}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Statistic
                      title="Días Disponibles a Utilizar"
                      value={solicitudSeleccionada.diasDisponiblesUtilizados || 0}
                      valueStyle={{ color: '#52c41a' }}
                    />
                  </Col>
                </Row>
                {(solicitudSeleccionada.diasVencidosUtilizados || 0) > 0 && (
                  <Alert
                    message="Esta solicitud utilizará días vencidos"
                    description="El empleado tiene días de vacaciones vencidos que se utilizarán primero"
                    type="info"
                    showIcon
                    className="mt-3"
                  />
                )}
              </Card>
            )}

            {/* Flujo de aprobación */}
            <Card size="small" title="Flujo de Aprobación">
              <Timeline>
                {solicitudSeleccionada.flujoAprobacion.map((item, index) => (
                  <Timeline.Item
                    key={index}
                    color={
                      item.estado === 'APROBADO' ? 'green' :
                      item.estado === 'RECHAZADO' ? 'red' : 
                      item.aprobadorId === auth.currentUser?.uid ? 'blue' : 'gray'
                    }
                    dot={
                      item.estado === 'APROBADO' ? <CheckCircleOutlined /> :
                      item.estado === 'RECHAZADO' ? <CloseCircleOutlined /> :
                      item.aprobadorId === auth.currentUser?.uid ? <UserOutlined /> :
                      <ClockCircleOutlined />
                    }
                  >
                    <div>
                      <Text strong>{item.aprobadorNombre}</Text>
                      <Text className="ml-2 text-gray-500">({item.tipoAprobador})</Text>
                      {item.aprobadorId === auth.currentUser?.uid && (
                        <Tag color="blue" className="ml-2">TU TURNO</Tag>
                      )}
                    </div>
                    <div className="text-sm text-gray-600">
                      {item.estado === 'PENDIENTE' ? (
                        <span>Plazo máximo: {dayjs(item.plazoMaximo).format('DD/MM/YYYY')}</span>
                      ) : (
                        <span>
                          {item.estado === 'APROBADO' ? 'Aprobado' : 'Rechazado'} el {dayjs(item.fechaRespuesta).format('DD/MM/YYYY')}
                        </span>
                      )}
                    </div>
                    {item.comentarios && (
                      <div className="text-sm text-gray-700 mt-1">
                        "{item.comentarios}"
                      </div>
                    )}
                  </Timeline.Item>
                ))}
              </Timeline>
            </Card>

            {/* Acciones rápidas - Solo mostrar si el usuario puede aprobar */}
            {(() => {
              if (!solicitudSeleccionada || !auth.currentUser) return null;
              
              // Encontrar el item del flujo para el usuario actual
              const miItem = solicitudSeleccionada.flujoAprobacion.find(
                item => item.aprobadorId === auth.currentUser?.uid
              );
              
              // Solo mostrar botones si:
              // 1. El usuario está en el flujo de aprobación
              // 2. Su item está pendiente
              // 3. Es su turno (no hay niveles anteriores pendientes)
              if (!miItem || miItem.estado !== 'PENDIENTE') return null;
              
              // Verificar que sea su turno
              const nivelesAnteriores = solicitudSeleccionada.flujoAprobacion.filter(
                item => item.nivel < miItem.nivel
              );
              const todosAnterioresAprobados = nivelesAnteriores.every(
                item => item.estado === 'APROBADO'
              );
              
              if (!todosAnterioresAprobados) return null;
              
              return (
                <div className="flex justify-end space-x-3">
                  <Button
                    size="large"
                    danger
                    icon={<CloseOutlined />}
                    onClick={() => {
                      setAccionAprobacion('RECHAZADA');
                      setModalAprobacion(true);
                    }}
                  >
                    Rechazar
                  </Button>
                  <Button
                    type="primary"
                    size="large"
                    icon={<CheckOutlined />}
                    onClick={async () => {
                      setAccionAprobacion('APROBADA');
                      if (solicitudSeleccionada) {
                        try {
                          setLoadingFechasAprobables(true);
                          const todasLasFechas = await cargarFechasAprobables(solicitudSeleccionada);
                          setFechasAprobables(todasLasFechas);
                          setDiasAprobados(todasLasFechas);
                        } catch (error) {
                          console.error('Error al cargar días aprobables:', error);
                          setFechasAprobables([]);
                          setDiasAprobados([]);
                        } finally {
                          setLoadingFechasAprobables(false);
                        }
                      }
                      setModalAprobacion(true);
                    }}
                  >
                    Aprobar
                  </Button>
                </div>
              );
            })()}
          </div>
        )}
      </Modal>

      {/* Modal de aprobación/rechazo - Responsive */}
      <Modal
        title={`${accionAprobacion === 'APROBADA' ? 'Aprobar' : 'Rechazar'} Solicitud`}
        open={modalAprobacion}
        onCancel={() => setModalAprobacion(false)}
        footer={null}
        width={window.innerWidth < 768 ? '100%' : 500}
        style={window.innerWidth < 768 ? { margin: 0, maxWidth: 'none' } : {}}
        centered
      >
        <Form form={form} onFinish={handleProcesarSolicitud} layout="vertical">
          {solicitudSeleccionada && (
            <Alert
              message={`${accionAprobacion === 'APROBADA' ? 'Aprobar' : 'Rechazar'} solicitud de ${solicitudSeleccionada.empleadoNombre}`}
              description={`${getTipoConfigSafe(solicitudSeleccionada.tipo).nombre} del ${dayjs(solicitudSeleccionada.fechaInicio).format('D [de] MMMM [del] YYYY')} al ${dayjs(solicitudSeleccionada.fechaFin).format('D [de] MMMM [del] YYYY')} (${solicitudSeleccionada.diasSolicitados % 1 === 0 ? solicitudSeleccionada.diasSolicitados : solicitudSeleccionada.diasSolicitados.toFixed(1)} días)${getHorarioMedioDiaTexto(solicitudSeleccionada)}`}
              type={accionAprobacion === 'APROBADA' ? 'success' : 'error'}
              showIcon
              className="mb-4"
            />
          )}

          {/* Selector de días para aprobación parcial */}
          {accionAprobacion === 'APROBADA' && solicitudSeleccionada && !esRRHH && (
            <Card size="small" title="Seleccionar Días a Aprobar" className="mb-4">
              <div className="mb-3">
                <Text type="secondary">
                  Puedes aprobar todos los días o seleccionar días específicos. Por defecto están todos seleccionados.
                </Text>
              </div>

              {!loadingFechasAprobables && fechasAprobables.length === 0 && (
                <Alert
                  message="Esta solicitud cae en día festivo/inhábil"
                  description="Se puede aprobar como justificante. No descontará días disponibles de vacaciones."
                  type="info"
                  showIcon
                  className="mb-3"
                />
              )}
              
              {fechasAprobables.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                  {fechasAprobables.map((fecha, index) => (
                    <Checkbox
                      key={index}
                      checked={diasAprobados.some(d => d.toDateString() === fecha.toDateString())}
                      onChange={() => toggleDiaAprobado(fecha)}
                      className="flex items-center"
                    >
                      <div className="ml-2">
                        <div className="font-medium">{dayjs(fecha).format('D [de] MMMM [del] YYYY')}</div>
                        <div className="text-xs text-gray-500">
                          {dayjs(fecha).format('dddd')}
                          {solicitudSeleccionada.esMedioDia && solicitudSeleccionada.tipoMedioDia && (
                            <span className="ml-2 px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs">
                              {getHorarioMedioDiaTexto(solicitudSeleccionada, true)}
                            </span>
                          )}
                        </div>
                      </div>
                    </Checkbox>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                  {enumerarDiasNaturalesSolicitud(solicitudSeleccionada).map((fecha, index) => (
                    <div key={index} className="p-2 border border-gray-200 rounded bg-gray-50">
                      <div className="font-medium">{dayjs(fecha).format('D [de] MMMM [del] YYYY')}</div>
                      <div className="text-xs text-gray-500">{dayjs(fecha).format('dddd')}</div>
                    </div>
                  ))}
                </div>
              )}
              
              <Divider />
              
              <div className="flex justify-between items-center">
                <div>
                  <Text strong>
                    {fechasAprobables.length > 0
                      ? `Días aprobados: ${solicitudSeleccionada.diasSolicitados % 1 === 0 ? diasAprobados.length : (diasAprobados.length > 0 ? solicitudSeleccionada.diasSolicitados : 0)} de ${solicitudSeleccionada.diasSolicitados}`
                      : `Días solicitados: ${enumerarDiasNaturalesSolicitud(solicitudSeleccionada).length}`}
                  </Text>
                </div>
                {fechasAprobables.length > 0 && (
                  <Space>
                    <Button 
                      size="small" 
                      onClick={() => setDiasAprobados([])}
                    >
                      Desmarcar Todos
                    </Button>
                    <Button 
                      size="small" 
                      type="primary"
                      onClick={() => {
                        console.log('Seleccionar todos - fechas:', fechasAprobables);
                        setDiasAprobados(fechasAprobables);
                      }}
                    >
                      Seleccionar Todos
                    </Button>
                  </Space>
                )}
              </div>
              
              {accionAprobacion === 'APROBADA' && !loadingFechasAprobables && diasAprobados.length === 0 && (
                <Alert
                  message={fechasAprobables.length === 0 ? 'La solicitud cae en día inhábil/festivo: no se descontarán días hábiles' : 'Debes seleccionar al menos un día para aprobar'}
                  type="warning"
                  className="mt-2"
                />
              )}
            </Card>
          )}

          <Form.Item
            name="comentarios"
            label="Comentarios"
            rules={accionAprobacion === 'RECHAZADA' ? [{ required: true, message: 'Los comentarios son obligatorios para rechazar' }] : []}
          >
            <TextArea
              rows={4}
              placeholder={
                accionAprobacion === 'APROBADA' 
                  ? 'Comentarios adicionales (opcional)...'
                  : 'Explica el motivo del rechazo...'
              }
              maxLength={500}
              showCount
            />
          </Form.Item>

          <div className="flex justify-end space-x-3">
            <Button onClick={() => setModalAprobacion(false)}>
              Cancelar
            </Button>
            <Button
              type={accionAprobacion === 'APROBADA' ? 'primary' : 'default'}
              danger={accionAprobacion === 'RECHAZADA'}
              htmlType="submit"
              loading={loading}
              disabled={accionAprobacion === 'APROBADA' && diasAprobados.length === 0 && fechasAprobables.length > 0}
            >
              {accionAprobacion === 'APROBADA' ? 'Aprobar' : 'Rechazar'} Solicitud
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default AprobacionSolicitudesPanel;
