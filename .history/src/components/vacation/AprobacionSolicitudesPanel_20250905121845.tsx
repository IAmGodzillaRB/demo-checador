import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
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
  Avatar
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
}

const AprobacionSolicitudesPanel: React.FC<AprobacionSolicitudesPanelProps> = ({
  esRRHH = false,
  esDireccion = false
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
  const [tipoFiltro, setTipoFiltro] = useState<string>('TODOS');
  const [form] = Form.useForm();

  const getTabColor = () => (
    activeTab === 'pendientes' ? '#faad14' : activeTab === 'aprobadas' ? '#52c41a' : activeTab === 'rechazadas' ? '#ff4d4f' : '#1890ff'
  );

  const tiposOpciones = [
    { value: 'TODOS', label: 'Todos los tipos' },
    ...Object.keys(CONFIGURACION_TIPOS_SOLICITUD).map(k => ({
      value: k,
      label: CONFIGURACION_TIPOS_SOLICITUD[k as keyof typeof CONFIGURACION_TIPOS_SOLICITUD].nombre
    }))
  ];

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

  const generarFechasHabiles = (fechaInicio: Date, fechaFin: Date): Date[] => {
    const fechas: Date[] = [];
    const fecha = new Date(fechaInicio);
    
    // Para solicitudes de un solo día (incluyendo medio día), siempre incluir la fecha
    // ya que el usuario ya solicitó ese día específico
    if (fechaInicio.toDateString() === fechaFin.toDateString()) {
      fechas.push(new Date(fecha));
      return fechas;
    }
    
    // Para rangos de fechas múltiples, excluir fines de semana
    while (fecha <= fechaFin) {
      const diaSemana = fecha.getDay();
      if (diaSemana !== 0 && diaSemana !== 6) { // No incluir sábados y domingos
        fechas.push(new Date(fecha));
      }
      fecha.setDate(fecha.getDate() + 1);
    }
    
    return fechas;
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

  const columns = [
    {
      title: 'Empleado',
      key: 'empleado',
      width: 200,
      render: (record: SolicitudVacacionPermiso) => (
        <div>
          <Text strong>{record.empleadoNombre}</Text>
          <div className="text-xs text-gray-500">ID: {record.empleadoId.slice(-8)}</div>
        </div>
      )
    },
    {
      title: 'Tipo',
      key: 'tipo',
      width: 120,
      render: (record: SolicitudVacacionPermiso) => {
        const config = CONFIGURACION_TIPOS_SOLICITUD[record.tipo];
        return (
          <div className="flex items-center space-x-2">
            <div 
              className="w-3 h-3 rounded-full" 
              style={{ backgroundColor: config.color }}
            />
            <Text className="text-sm">{config.nombre}</Text>
          </div>
        );
      }
    },
    {
      title: 'Fechas',
      key: 'fechas',
      width: 150,
      render: (record: SolicitudVacacionPermiso) => {
        const urgencia = getUrgenciaColor(record);
        return (
          <div>
            <div className="text-sm font-medium">
              {dayjs(record.fechaInicio).format('DD/MM/YYYY')}
            </div>
            <div className="text-sm text-gray-500">
              {dayjs(record.fechaFin).format('DD/MM/YYYY')}
            </div>
            <div className="flex items-center space-x-2 mt-1">
              <Tag color="blue">{record.diasSolicitados} días</Tag>
              <Tag color={urgencia}>
                {dayjs(record.fechaInicio).diff(dayjs(), 'days')} días restantes
              </Tag>
            </div>
          </div>
        );
      }
    },
    {
      title: 'Solicitud',
      key: 'fechaSolicitud',
      width: 100,
      render: (record: SolicitudVacacionPermiso) => (
        <Text className="text-sm text-gray-500">
          {dayjs(record.fechaSolicitud).format('DD/MM/YYYY')}
        </Text>
      )
    },
    {
      title: 'Mi Nivel',
      key: 'miNivel',
      width: 120,
      render: (record: SolicitudVacacionPermiso) => {
        const miItem = record.flujoAprobacion.find(item => item.aprobadorId === auth.currentUser?.uid);
        return miItem ? (
          <div>
            <Tag color="blue">Nivel {miItem.nivel}</Tag>
            <div className="text-xs text-gray-500">{miItem.tipoAprobador}</div>
          </div>
        ) : null;
      }
    },
    // Columna visible para RRHH: estado de Jefe Directo
    esRRHH ? {
      title: 'Jefe Directo',
      key: 'jefeDirecto',
      width: 150,
      render: (record: SolicitudVacacionPermiso) => {
        const itemJefe = record.flujoAprobacion.find(item =>
          (item.tipoAprobador || '').toString().toUpperCase().includes('JEFE')
        );
        if (!itemJefe) return <Tag>Sin Jefe</Tag>;
        const color = itemJefe.estado === 'APROBADO' ? 'green' : itemJefe.estado === 'RECHAZADO' ? 'red' : 'gold';
        const texto = itemJefe.estado === 'APROBADO' ? 'Aprobado' : itemJefe.estado === 'RECHAZADO' ? 'Rechazado' : 'Pendiente';
        return (
          <div>
            <Tag color={color}>{texto}</Tag>
            {itemJefe.fechaRespuesta && (
              <div className="text-xs text-gray-500">{dayjs(itemJefe.fechaRespuesta).format('DD/MM/YYYY')}</div>
            )}
          </div>
        );
      }
    } : null,
    {
      title: 'Acciones',
      key: 'acciones',
      width: 200,
      render: (record: SolicitudVacacionPermiso) => (
        <Space size="small">
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => {
              setSolicitudSeleccionada(record);
              setModalVisible(true);
            }}
          >
            Ver
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<CheckOutlined />}
            disabled={activeTab !== 'pendientes'}
            onClick={() => {
              setSolicitudSeleccionada(record);
              setAccionAprobacion('APROBADA');
              // Inicializar con todos los días seleccionados
              const todasLasFechas = generarFechasHabiles(record.fechaInicio, record.fechaFin);
              console.log('Fechas generadas:', todasLasFechas, 'para solicitud:', record);
              setDiasAprobados(todasLasFechas);
              setModalAprobacion(true);
            }}
          >
            Aprobar
          </Button>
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
          >
            Rechazar
          </Button>
        </Space>
      )
    }
  ];

  // Evitar columnas null cuando no aplica RRHH
  const columnsFiltered = (columns as any[]).filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-orange-500 to-red-600 rounded-xl shadow-lg">
            <CheckCircleOutlined className="text-white text-xl" />
          </div>
          <div>
            <Title level={4} className="m-0">Solicitudes de Permisos</Title>
            <Text type="secondary">
              {esRRHH && 'Panel de RRHH'}
              {esDireccion && 'Panel de Dirección'}
              {!esRRHH && !esDireccion && 'Panel de Jefe Directo'}
            </Text>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <Select
            style={{ minWidth: 220 }}
            options={tiposOpciones}
            value={tipoFiltro}
            onChange={setTipoFiltro}
          />
          <Badge count={solicitudes.length} showZero>
            <Button onClick={cargarSolicitudes} loading={loading}>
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

      {/* Estadísticas rápidas */}
      <Row gutter={16}>
        <Col xs={24} sm={6}>
          <Card size="small">
            <Statistic
              title={activeTab === 'pendientes' ? 'Total Pendientes' : activeTab === 'aprobadas' ? 'Total Aprobadas' : activeTab === 'rechazadas' ? 'Total Rechazadas' : 'Total Vistas'}
              value={filtrarPorTipo(solicitudes).length}
              valueStyle={{ color: getTabColor() }}
              prefix={<ClockCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={6}>
          <Card size="small">
            <Statistic
              title="Vacaciones"
              value={filtrarPorTipo(solicitudes).filter(s => s.tipo === 'VACACIONES').length}
              valueStyle={{ color: '#1890ff' }}
              prefix={<CalendarOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={6}>
          <Card size="small">
            <Statistic
              title="Urgentes"
              value={filtrarPorTipo(solicitudes).filter(s => dayjs(s.fechaInicio).diff(dayjs(), 'days') <= 3).length}
              valueStyle={{ color: '#ff4d4f' }}
              prefix={<WarningOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={6}>
          <Card size="small">
            <Statistic
              title="Esta Semana"
              value={filtrarPorTipo(solicitudes).filter(s => dayjs(s.fechaInicio).diff(dayjs(), 'days') <= 7).length}
              valueStyle={{ color: '#722ed1' }}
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
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filtrarPorTipo(solPendientes).map((record: SolicitudVacacionPermiso) => {
                  const config = CONFIGURACION_TIPOS_SOLICITUD[record.tipo];
                  const urgencia = getUrgenciaColor(record);
                  const miItem = record.flujoAprobacion.find(item => item.aprobadorId === auth.currentUser?.uid);
                  const itemJefe = record.flujoAprobacion.find(item =>
                    (item.tipoAprobador || '').toString().toUpperCase().includes('JEFE')
                  );
                  
                  return (
                    <Card
                      key={record.id}
                      hoverable
                      className="transition-all duration-200 hover:shadow-lg"
                      style={{ borderRadius: 16, border: `2px solid ${config.color}20` }}
                      styles={{ body: { padding: '20px' } }}
                    >
                      {/* Header de la tarjeta */}
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex items-center space-x-3">
                          <Avatar 
                            size={48} 
                            style={{ backgroundColor: config.color, fontSize: '18px', fontWeight: 'bold' }}
                          >
                            {(record.empleadoNombre || '?').charAt(0)}
                          </Avatar>
                          <div>
                            <div className="font-semibold text-lg text-gray-800">{record.empleadoNombre}</div>
                            <div className="text-xs text-gray-500">
                              Solicitada: {dayjs(record.fechaSolicitud).format('dddd, D [de] MMMM [del] YYYY')}
                            </div>
                          </div>
                        </div>
                        {miItem && (
                          <div className="text-right">
                            <Tag color="blue">Nivel {miItem.nivel}</Tag>
                            <div className="text-xs text-gray-500">{miItem.tipoAprobador}</div>
                          </div>
                        )}
                      </div>

                      {/* Tipo y fechas */}
                      <div className="mb-4">
                        <div className="flex items-center space-x-2 mb-2">
                          <div 
                            className="w-3 h-3 rounded-full" 
                            style={{ backgroundColor: config.color }}
                          />
                          <span className="font-medium text-gray-700">{config.nombre}</span>
                        </div>
                        <div className="text-sm text-gray-600">
                          {dayjs(record.fechaInicio).format('D [de] MMMM [del] YYYY')} - {dayjs(record.fechaFin).format('D [de] MMMM [del] YYYY')}
                          {record.esMedioDia && record.tipoMedioDia && (
                            <span className="ml-2 px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs">
                              {dayjs(record.fechaInicio).format('dddd').toLowerCase()} de {record.tipoMedioDia === 'MAÑANA' ? '9:00 AM-1:00 PM' : '2:00 PM-6:00 PM'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center space-x-2 mt-2">
                          <div className="text-xs text-blue-600 font-medium">
                            {record.diasSolicitados % 1 === 0 ? record.diasSolicitados : record.diasSolicitados.toFixed(1)} días solicitados
                          </div>
                          <Tag color={urgencia}>
                            {dayjs(record.fechaInicio).diff(dayjs(), 'days')} días restantes
                          </Tag>
                        </div>
                      </div>

                      {/* Motivo */}
                      {record.motivo && (
                        <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                          <div className="text-xs text-gray-500 mb-1">Motivo:</div>
                          <div className="text-sm text-gray-700">{record.motivo}</div>
                        </div>
                      )}

                      {/* Estado del jefe (solo para RRHH) */}
                      {esRRHH && itemJefe && (
                        <div className="mb-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-gray-500">Jefe Directo:</span>
                            <div className="text-right">
                              <Tag color={itemJefe.estado === 'APROBADO' ? 'green' : itemJefe.estado === 'RECHAZADO' ? 'red' : 'gold'}>
                                {itemJefe.estado === 'APROBADO' ? 'Aprobado' : itemJefe.estado === 'RECHAZADO' ? 'Rechazado' : 'Pendiente'}
                              </Tag>
                              {itemJefe.fechaRespuesta && (
                                <div className="text-xs text-gray-500">{dayjs(itemJefe.fechaRespuesta).format('D [de] MMMM [del] YYYY')}</div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Acciones */}
                      <div className="flex gap-2">
                        <Button 
                          size="small" 
                          icon={<EyeOutlined />} 
                          onClick={() => { setSolicitudSeleccionada(record); setModalVisible(true); }}
                          className="flex-1"
                        >
                          Ver
                        </Button>
                        <Button 
                          size="small" 
                          type="primary" 
                          icon={<CheckOutlined />}
                          disabled={activeTab !== 'pendientes'}
                          onClick={() => {
                            setSolicitudSeleccionada(record);
                            setAccionAprobacion('APROBADA');
                            const todasLasFechas = generarFechasHabiles(record.fechaInicio, record.fechaFin);
                            console.log('Fechas generadas:', todasLasFechas, 'para solicitud:', record);
                            setDiasAprobados(todasLasFechas);
                            setModalAprobacion(true);
                          }}
                          className="flex-1"
                        >
                          Aprobar
                        </Button>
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
                          className="flex-1"
                        >
                          Rechazar
                        </Button>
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
              <Table
                columns={columnsFiltered}
                dataSource={filtrarPorTipo(solAprobadas)}
                rowKey="id"
                loading={loading && activeTab === 'aprobadas'}
                pagination={{
                  pageSize: 10,
                  showSizeChanger: true,
                  showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} solicitudes`
                }}
                locale={{
                  emptyText: (
                    <Empty description="No hay solicitudes aprobadas" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                  )
                }}
              />
            )},
            { key: 'rechazadas', label: (
              <TabLabel text="Rechazadas" count={counts.rechazadas} color="#ff4d4f" />
            ), children: (
              <Table
                columns={columnsFiltered}
                dataSource={filtrarPorTipo(solRechazadas)}
                rowKey="id"
                loading={loading && activeTab === 'rechazadas'}
                pagination={{
                  pageSize: 10,
                  showSizeChanger: true,
                  showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} solicitudes`
                }}
                locale={{
                  emptyText: (
                    <Empty description="No hay solicitudes rechazadas" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                  )
                }}
              />
            )},
            { key: 'vistas', label: (
              <TabLabel text="Vistas" count={counts.vistas} color="#1890ff" />
            ), children: (
              <Table
                columns={columnsFiltered}
                dataSource={filtrarPorTipo(solVistas)}
                rowKey="id"
                loading={loading && activeTab === 'vistas'}
                pagination={{
                  pageSize: 10,
                  showSizeChanger: true,
                  showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} solicitudes`
                }}
                locale={{
                  emptyText: (
                    <Empty description="No hay solicitudes vistas" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                  )
                }}
              />
            )}
          ]}
        />
      </Card>

      {/* Modal de detalle */}
      <Modal
        title="Detalle de Solicitud"
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        footer={null}
        width={800}
      >
        {solicitudSeleccionada && (
          <div className="space-y-4">
            {/* Información del empleado y solicitud */}
            <Card size="small">
              <Row gutter={16}>
                <Col span={12}>
                  <div className="space-y-2">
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
                          style={{ backgroundColor: CONFIGURACION_TIPOS_SOLICITUD[solicitudSeleccionada.tipo].color }}
                        />
                        <Text strong>{CONFIGURACION_TIPOS_SOLICITUD[solicitudSeleccionada.tipo].nombre}</Text>
                      </div>
                    </div>
                  </div>
                </Col>
                <Col span={12}>
                  <div className="space-y-2">
                    <div>
                      <Text type="secondary">Fechas solicitadas:</Text>
                      <div className="mt-1">
                        <Text strong>
                          {dayjs(solicitudSeleccionada.fechaInicio).format('DD/MM/YYYY')} - {dayjs(solicitudSeleccionada.fechaFin).format('DD/MM/YYYY')}
                        </Text>
                        <Tag color="blue" className="ml-2">{solicitudSeleccionada.diasSolicitados} días</Tag>
                      </div>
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
                  <Col span={12}>
                    <Statistic
                      title="Días Vencidos a Utilizar"
                      value={solicitudSeleccionada.diasVencidosUtilizados || 0}
                      valueStyle={{ color: '#ff4d4f' }}
                    />
                  </Col>
                  <Col span={12}>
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

            {/* Acciones rápidas */}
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
                onClick={() => {
                  setAccionAprobacion('APROBADA');
                  setModalAprobacion(true);
                }}
              >
                Aprobar
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal de aprobación/rechazo */}
      <Modal
        title={`${accionAprobacion === 'APROBADA' ? 'Aprobar' : 'Rechazar'} Solicitud`}
        open={modalAprobacion}
        onCancel={() => setModalAprobacion(false)}
        footer={null}
        width={500}
      >
        <Form form={form} onFinish={handleProcesarSolicitud} layout="vertical">
          {solicitudSeleccionada && (
            <Alert
              message={`${accionAprobacion === 'APROBADA' ? 'Aprobar' : 'Rechazar'} solicitud de ${solicitudSeleccionada.empleadoNombre}`}
              description={`${CONFIGURACION_TIPOS_SOLICITUD[solicitudSeleccionada.tipo].nombre} del ${dayjs(solicitudSeleccionada.fechaInicio).format('D [de] MMMM [del] YYYY')} al ${dayjs(solicitudSeleccionada.fechaFin).format('D [de] MMMM [del] YYYY')} (${solicitudSeleccionada.diasSolicitados % 1 === 0 ? solicitudSeleccionada.diasSolicitados : solicitudSeleccionada.diasSolicitados.toFixed(1)} días)${getHorarioMedioDiaTexto(solicitudSeleccionada)}`}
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
              
              <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                {generarFechasHabiles(solicitudSeleccionada.fechaInicio, solicitudSeleccionada.fechaFin).map((fecha, index) => (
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
              
              <Divider />
              
              <div className="flex justify-between items-center">
                <div>
                  <Text strong>
                    Días aprobados: {solicitudSeleccionada.diasSolicitados % 1 === 0 ? diasAprobados.length : (diasAprobados.length > 0 ? solicitudSeleccionada.diasSolicitados : 0)} de {solicitudSeleccionada.diasSolicitados}
                  </Text>
                </div>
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
                      const fechas = generarFechasHabiles(solicitudSeleccionada.fechaInicio, solicitudSeleccionada.fechaFin);
                      console.log('Seleccionar todos - fechas:', fechas);
                      setDiasAprobados(fechas);
                    }}
                  >
                    Seleccionar Todos
                  </Button>
                </Space>
              </div>
              
              {accionAprobacion === 'APROBADA' && diasAprobados.length === 0 && (
                <Alert
                  message="Debes seleccionar al menos un día para aprobar"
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
              disabled={accionAprobacion === 'APROBADA' && diasAprobados.length === 0 && !solicitudSeleccionada?.diasSolicitados}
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
