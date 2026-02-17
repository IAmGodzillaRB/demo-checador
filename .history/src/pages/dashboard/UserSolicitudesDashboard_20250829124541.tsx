import React, { useState, useEffect } from 'react';
import {
  List,
  Card,
  Button,
  Tag,
  Typography,
  Space,
  Modal,
  Descriptions,
  Timeline,
  Alert,
  Popconfirm,
  Tabs,
  Row,
  Col,
  Statistic,
  Empty,
  Badge,
  notification,
  Progress,
  Divider,
} from 'antd';
import {
  EditOutlined,
  EyeOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  FileTextOutlined,
  CommentOutlined,
  StopOutlined,
  PlusOutlined,
  InboxOutlined,
  FileDoneOutlined,
  CheckOutlined,
  CloseOutlined,
  UserOutlined,
  InfoCircleOutlined,
  ExclamationCircleOutlined,
} from '@ant-design/icons';
import { Timestamp } from 'firebase/firestore';
import { auth } from '../../services/firebaseConfig';
import { PermisosService } from '../../services/PermisosService';
import { JerarquiaService } from '../../services/JerarquiaService';
import { NotificacionesService } from '../../services/NotificacionesService';
import { SolicitudPermiso, EstadoSolicitud } from '../../types/solicitudPermiso';
import { useUsersManagement } from '../../hooks/useUsers';
import PermissionRequestForm from '../../components/modals/forms/PermissionRequestForm';

const { Text, Title } = Typography;
const { TabPane } = Tabs;

interface UserSolicitudesDashboardProps {
  searchTerm?: string;
}

const UserSolicitudesDashboard: React.FC<UserSolicitudesDashboardProps> = ({ searchTerm = '' }) => {
  const [solicitudes, setSolicitudes] = useState<SolicitudPermiso[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalDetalle, setModalDetalle] = useState<{
    visible: boolean;
    solicitud?: SolicitudPermiso;
  }>({
    visible: false,
  });
  const [modalEditar, setModalEditar] = useState<{
    visible: boolean;
    solicitud?: SolicitudPermiso;
  }>({
    visible: false,
  });
  const [modalCrear, setModalCrear] = useState(false);
  const [activeTab, setActiveTab] = useState('todas');

  const { sortedActiveUsers } = useUsersManagement();
  const { 
    calcularDiasVacaciones,
    calcularVacacionesTomadas,
    getDiasVencidos,
    calcularAntiguedad,
    loading: vacationLoading 
  } = useVacationManagement();
  
  const permisosService = new PermisosService(new JerarquiaService(), new NotificacionesService());
  const userId = auth.currentUser?.uid || '';

  // Función auxiliar para calcular días por antigüedad
  const calcularDiasPorAntiguedad = (años: number): number => {
    if (años < 1) return 0;
    if (años === 1) return 12;
    if (años === 2) return 14;
    if (años === 3) return 16;
    if (años === 4) return 18;
    if (años >= 5 && años <= 9) return 20;
    if (años >= 10 && años <= 14) return 22;
    if (años >= 15 && años <= 19) return 24;
    if (años >= 20 && años <= 24) return 26;
    if (años >= 25 && años <= 29) return 28;
    return 28 + Math.floor((años - 25) / 5) * 2;
  };

  // 🆕 Calcular datos de vacaciones del usuario actual
  const user = sortedActiveUsers.find(u => u.id === userId);
  const diasDisponibles = user ? calcularDiasVacaciones(user.fechaIngreso) - calcularVacacionesTomadas(userId) : 0;
  const diasVencidos = user ? getDiasVencidos(user.fechaIngreso, userId) : 0;
  const { años } = user ? calcularAntiguedad(user.fechaIngreso) : { años: 0 };
  const diasProximoPeriodo = calcularDiasPorAntiguedad(años + 1);
  const maxAdelantoPosible = Math.min(15, Math.floor(diasProximoPeriodo * 0.5));

  // Cargar solicitudes
  useEffect(() => {
    const loadSolicitudes = async () => {
      if (!userId) return;

      try {
        setLoading(true);
        let data = await permisosService.obtenerSolicitudesPorUsuario(userId);

        if (searchTerm.trim()) {
          data = data.filter(
            (s) =>
              s.tipo.toLowerCase().includes(searchTerm.toLowerCase()) ||
              s.motivo.toLowerCase().includes(searchTerm.toLowerCase()) ||
              s.estado.toLowerCase().includes(searchTerm.toLowerCase())
          );
        }

        setSolicitudes(data);
      } catch (error) {
        console.error('Error al cargar solicitudes:', error);
        notification.error({
          message: 'Error',
          description: 'No se pudieron cargar tus solicitudes.',
        });
      } finally {
        setLoading(false);
      }
    };

    loadSolicitudes();
  }, [userId, searchTerm]);

  const obtenerNombreUsuario = (usuarioId: string): string => {
    const usuario = sortedActiveUsers.find((u) => u.id === usuarioId);
    return usuario?.nombre || 'Usuario desconocido';
  };

  const formatearFecha = (fecha: string | Timestamp): string => {
    const date = fecha instanceof Timestamp ? fecha.toDate() : new Date(fecha);
    return date.toLocaleDateString('es-MX', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const obtenerColorEstado = (estado: EstadoSolicitud): string => {
    const colores: Record<EstadoSolicitud, string> = {
      BORRADOR: 'default',
      ENVIADO: 'blue',
      EN_REVISION: 'orange',
      APROBADO: 'green',
      RECHAZADO: 'red',
      CANCELADO: 'gray',
    };
    return colores[estado] || 'default';
  };

  const obtenerIconoEstado = (estado: EstadoSolicitud) => {
    const iconos: Record<EstadoSolicitud, React.ReactNode> = {
      BORRADOR: <EditOutlined />,
      ENVIADO: <ClockCircleOutlined />,
      EN_REVISION: <ClockCircleOutlined />,
      APROBADO: <CheckCircleOutlined />,
      RECHAZADO: <CloseCircleOutlined />,
      CANCELADO: <StopOutlined />,
    };
    return iconos[estado] || <ClockCircleOutlined />;
  };

  const calcularDiasPermiso = (fechaInicio: string | Timestamp, fechaFin: string | Timestamp): number => {
    const inicio = fechaInicio instanceof Timestamp ? fechaInicio.toDate() : new Date(fechaInicio);
    const fin = fechaFin instanceof Timestamp ? fechaFin.toDate() : new Date(fechaFin);
    const diffTime = Math.abs(fin.getTime() - inicio.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays + 1;
  };

  const handleCancelarSolicitud = async (solicitudId: string) => {
    try {
      await permisosService.cancelarSolicitud(solicitudId, userId);
      setSolicitudes((prev) => prev.filter((s) => s.id !== solicitudId));
      notification.success({
        message: 'Solicitud cancelada',
        description: 'La solicitud ha sido cancelada correctamente.',
      });
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo cancelar la solicitud.',
      });
    }
  };

  const filtrarSolicitudesPorTab = (solicitudes: SolicitudPermiso[]) => {
    switch (activeTab) {
      case 'borradores':
        return solicitudes.filter((s) => s.estado === 'BORRADOR');
      case 'pendientes':
        return solicitudes.filter((s) => ['ENVIADO', 'EN_REVISION'].includes(s.estado));
      case 'completadas':
        return solicitudes.filter((s) => ['APROBADO', 'RECHAZADO', 'CANCELADO'].includes(s.estado));
      default:
        return solicitudes;
    }
  };

  const contarPorEstado = (estado: EstadoSolicitud) => {
    return solicitudes.filter((s) => s.estado === estado).length;
  };

  const totalPendientes = contarPorEstado('ENVIADO') + contarPorEstado('EN_REVISION');
  const totalCompletadas =
    contarPorEstado('APROBADO') +
    contarPorEstado('RECHAZADO') +
    contarPorEstado('CANCELADO');

  const stats = {
    total: solicitudes.length,
    borradores: contarPorEstado('BORRADOR'),
    pendientes: totalPendientes,
    completadas: totalCompletadas,
  };

  // ✅ FLUJO DE APROBACIÓN MEJORADO (tipo seguimiento de paquetería)
  const renderFlujoAprobacion = (solicitud: SolicitudPermiso) => {
    if (!solicitud.flujoAprobacion || solicitud.flujoAprobacion.length === 0) {
      return <Text type="secondary">No hay flujo de aprobación definido.</Text>;
    }

    const flujoOrdenado = [...solicitud.flujoAprobacion].sort((a, b) => a.nivel - b.nivel);

    return (
      <div className="approval-tracking mt-4">
        <Title level={5}>
          <ClockCircleOutlined /> Seguimiento del Flujo de Aprobación
        </Title>

        <Timeline mode="left" className="mt-3">
          {flujoOrdenado.map((paso, index) => {
            const esAprobado = paso.estado === 'APROBADO';
            const esRechazado = paso.estado === 'RECHAZADO';
            const esPendiente = paso.estado === 'PENDIENTE';
            const nombreAprobador = obtenerNombreUsuario(paso.aprobadorId);
            const esMiTurno = esPendiente && paso.aprobadorId === userId;

            return (
              <Timeline.Item
                key={index}
                color={
                  esAprobado ? 'green' :
                  esRechazado ? 'red' :
                  esMiTurno ? 'blue' : 'gray'
                }
                dot={
                  esAprobado ? (
                    <CheckOutlined style={{ color: '#52c41a' }} />
                  ) : esRechazado ? (
                    <CloseOutlined style={{ color: '#ff4d4f' }} />
                  ) : esMiTurno ? (
                    <ClockCircleOutlined style={{ color: '#1890ff' }} />
                  ) : (
                    <div className="w-2 h-2 bg-gray-400 rounded-full"></div>
                  )
                }
              >
                <div className="ml-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <Text strong={esMiTurno}>
                        {paso.tipoAprobador.replace('_', ' ')} - {nombreAprobador}
                      </Text>
                      <br />
                      <Tag
                        color={
                          esAprobado ? 'success' :
                          esRechazado ? 'error' :
                          esPendiente ? 'processing' : 'default'
                        }
                       
                        className="mt-1"
                      >
                        {esAprobado && '✅ Aprobado'}
                        {esRechazado && '❌ Rechazado'}
                        {esPendiente && '⏳ Pendiente'}
                      </Tag>
                      {esMiTurno && (
                        <Tag color="blue" icon={<ClockCircleOutlined />} className="ml-2 animate-pulse">
                          Es tu turno
                        </Tag>
                      )}
                    </div>
                    {paso.fechaAccion && (
                      <Text type="secondary" className="text-xs">
                        {formatearFecha(paso.fechaAccion)}
                      </Text>
                    )}
                  </div>

                  {paso.comentario && (
                    <div className="mt-2 p-3 bg-gray-50 rounded border-l-4 border-blue-200">
                      <Text type="secondary" className="text-sm">
                        <CommentOutlined className="mr-1" />
                        {paso.comentario}
                      </Text>
                    </div>
                  )}

                  {esRechazado && index < flujoOrdenado.length - 1 && (
                    <Alert
                      message="Flujo detenido"
                      description="Esta solicitud fue rechazada y no continuará."
                      type="error"
                      showIcon
                      className="mt-2"
                      banner
                    />
                  )}
                </div>
              </Timeline.Item>
            );
          })}
        </Timeline>

        <div className="mt-4 p-3 bg-gradient-to-r from-gray-50 to-blue-50 rounded-lg border border-gray-200">
          <Text strong>Estado general: </Text>
          <Tag
            color={
              solicitud.estado === 'APROBADO' ? 'green' :
              solicitud.estado === 'RECHAZADO' ? 'red' :
              ['ENVIADO', 'EN_REVISION'].includes(solicitud.estado) ? 'blue' : 'orange'
            }
            className="text-lg px-3 py-1"
          >
            {solicitud.estado === 'APROBADO' && '✅ Aprobado'}
            {solicitud.estado === 'RECHAZADO' && '❌ Rechazado'}
            {['ENVIADO', 'EN_REVISION'].includes(solicitud.estado) && '🔄 En revisión'}
            {solicitud.estado === 'CANCELADO' && '⏹ Cancelado'}
          </Tag>
        </div>
      </div>
    );
  };

  const renderModalDetalle = () => (
    <Modal
      title="Detalles de la Solicitud"
      open={modalDetalle.visible}
      onCancel={() => setModalDetalle({ visible: false })}
      footer={[
        <Button key="close" onClick={() => setModalDetalle({ visible: false })}>
          Cerrar
        </Button>,
      ]}
      width={800}
      className="rounded-lg"
    >
      {modalDetalle.solicitud && (
        <div>
          <Descriptions bordered column={2} size="small" className="mb-4">
            <Descriptions.Item label="Tipo" span={1}>
              {modalDetalle.solicitud.tipo.replace('_', ' ')}
            </Descriptions.Item>
            <Descriptions.Item label="Estado" span={1}>
              <Tag color={obtenerColorEstado(modalDetalle.solicitud.estado)}>
                {modalDetalle.solicitud.estado}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Fechas" span={2}>
              <Text strong>
                {formatearFecha(modalDetalle.solicitud.fechaInicio)} -{' '}
                {formatearFecha(modalDetalle.solicitud.fechaFin)}
              </Text>
              <br />
              <Tag color="blue" className="mt-1">
                {calcularDiasPermiso(
                  modalDetalle.solicitud.fechaInicio,
                  modalDetalle.solicitud.fechaFin
                )}{' '}
                día(s)
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Motivo" span={2}>
              {modalDetalle.solicitud.motivo}
            </Descriptions.Item>
            <Descriptions.Item label="Creado el" span={1}>
              {formatearFecha(modalDetalle.solicitud.fechaCreacion)}
            </Descriptions.Item>
          </Descriptions>

          {modalDetalle.solicitud.documentos && modalDetalle.solicitud.documentos.length > 0 && (
            <div className="mb-4">
              <Title level={5}>
                <FileTextOutlined /> Documentos Adjuntos
              </Title>
              <Space wrap className="mt-2">
                {modalDetalle.solicitud.documentos.map((doc, index) => (
                  <Button
                    key={index}
                    type="link"
                    icon={<FileTextOutlined />}
                    onClick={() => window.open(doc, '_blank')}
                  >
                    Ver documento {index + 1}
                  </Button>
                ))}
              </Space>
            </div>
          )}

          {modalDetalle.solicitud.flujoAprobacion && modalDetalle.solicitud.flujoAprobacion.length > 0 && (
            <div className="mb-4">
              {renderFlujoAprobacion(modalDetalle.solicitud)}
            </div>
          )}

          {modalDetalle.solicitud.comentarios && modalDetalle.solicitud.comentarios.length > 0 && (
            <div className="mb-4">
              <Title level={5}>
                <CommentOutlined /> Comentarios
              </Title>
              {modalDetalle.solicitud.comentarios.map((comentario, index) => (
                <Card key={index} size="small" className="mb-2 bg-gray-50 border-l-2 border-blue-200">
                  <div className="flex items-start space-x-3">
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center">
                        <UserOutlined />
                      </div>
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between">
                        <Text strong>{obtenerNombreUsuario(comentario.usuarioId)}</Text>
                        <Text type="secondary" className="text-xs">
                          {formatearFecha(comentario.fecha)}
                        </Text>
                      </div>
                      <Text>{comentario.comentario}</Text>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );

  const solicitudesFiltradas = filtrarSolicitudesPorTab(solicitudes);

  // 🆕 Función para renderizar el resumen unificado de permisos
  const renderUnifiedPermissionSummary = () => {
    if (vacationLoading) {
      return (
        <Card className="mb-6 shadow-sm">
          <div className="text-center py-4">
            <ClockCircleOutlined className="text-2xl text-blue-500 mb-2" />
            <Text>Cargando información de permisos...</Text>
          </div>
        </Card>
      );
    }

    // Calcular estadísticas por tipo de permiso
    const solicitudesPorTipo = solicitudes.reduce((acc, s) => {
      acc[s.tipo] = (acc[s.tipo] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const solicitudesPendientesPorTipo = solicitudes
      .filter(s => ['ENVIADO', 'EN_REVISION'].includes(s.estado))
      .reduce((acc, s) => {
        acc[s.tipo] = (acc[s.tipo] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

    // Calcular solicitudes de vacaciones pendientes
    const solicitudesVacacionesPendientes = solicitudes.filter(s => 
      s.tipo === 'VACACIONES' && 
      ['ENVIADO', 'EN_REVISION'].includes(s.estado)
    );
    
    const diasSolicitadosPendientes = solicitudesVacacionesPendientes.reduce((total, s) => {
      const dias = calcularDiasPermiso(s.fechaInicio, s.fechaFin);
      return total + dias;
    }, 0);

    const totalDisponible = diasDisponibles + diasVencidos;
    const diasDisponiblesDespuesPendientes = Math.max(0, totalDisponible - diasSolicitadosPendientes);

    // Configuración de tipos de permisos con iconos y colores
    const tiposPermisos = [
      { tipo: 'VACACIONES', icon: '🏖️', color: 'blue', bgColor: 'bg-blue-50', borderColor: 'border-blue-200' },
      { tipo: 'ENFERMEDAD', icon: '🏥', color: 'red', bgColor: 'bg-red-50', borderColor: 'border-red-200' },
      { tipo: 'PERSONAL', icon: '👤', color: 'green', bgColor: 'bg-green-50', borderColor: 'border-green-200' },
      { tipo: 'MATERNIDAD', icon: '🤱', color: 'pink', bgColor: 'bg-pink-50', borderColor: 'border-pink-200' },
      { tipo: 'PATERNIDAD', icon: '👨‍👧‍👦', color: 'cyan', bgColor: 'bg-cyan-50', borderColor: 'border-cyan-200' },
      { tipo: 'COMPENSATORIO', icon: '⏰', color: 'orange', bgColor: 'bg-orange-50', borderColor: 'border-orange-200' },
      { tipo: 'SIN_GOCE', icon: '📋', color: 'purple', bgColor: 'bg-purple-50', borderColor: 'border-purple-200' },
      { tipo: 'DUELO_FAMILIAR', icon: '🕊️', color: 'gray', bgColor: 'bg-gray-50', borderColor: 'border-gray-200' },
      { tipo: 'COMISION', icon: '✈️', color: 'geekblue', bgColor: 'bg-indigo-50', borderColor: 'border-indigo-200' }
    ];

    return (
      <div className="space-y-6 mb-6">
        {/* 🏖️ SECCIÓN VACACIONES */}
        <Card className="shadow-sm border-l-4 border-blue-500">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-xl">
                <span className="text-2xl">🏖️</span>
              </div>
              <div>
                <Title level={4} className="mb-0">Vacaciones</Title>
                <Text type="secondary">Estado de tus días de descanso</Text>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Tag color="blue" className="text-lg px-3 py-1">
                {totalDisponible} días disponibles
              </Tag>
              {diasVencidos > 0 && (
                <Tag color="orange" className="text-sm px-2 py-1">
                  {diasVencidos} vencidos
                </Tag>
              )}
            </div>
          </div>

          <Row gutter={[16, 16]}>
            <Col xs={24} sm={8}>
              <Card size="small" className="text-center border-green-200 bg-green-50">
                <div className="text-3xl font-bold text-green-600 mb-2">{diasDisponibles}</div>
                <div className="text-sm text-green-700 mb-2">Días Disponibles</div>
                <Progress 
                  percent={((diasDisponibles / Math.max(diasProximoPeriodo, 1)) * 100)} 
                  strokeColor="#52c41a" 
                  size="small"
                />
                <Text type="secondary" className="text-xs block mt-1">
                  Del período actual
                </Text>
              </Card>
            </Col>

            <Col xs={24} sm={8}>
              <Card size="small" className="text-center border-orange-200 bg-orange-50">
                <div className="text-3xl font-bold text-orange-600 mb-2">{diasVencidos}</div>
                <div className="text-sm text-orange-700 mb-2">Días Vencidos</div>
                <Progress 
                  percent={((diasVencidos / Math.max(diasProximoPeriodo, 1)) * 100)} 
                  strokeColor="#faad14" 
                  size="small"
                />
                <Text type="secondary" className="text-xs block mt-1">
                  Próximos a vencer
                </Text>
              </Card>
            </Col>

            <Col xs={24} sm={8}>
              <Card size="small" className="text-center border-blue-200 bg-blue-50">
                <div className="text-3xl font-bold text-blue-600 mb-2">{diasProximoPeriodo}</div>
                <div className="text-sm text-blue-700 mb-2">Próximo Período</div>
                <div className="text-xs text-blue-600 mb-2">
                  Max. adelanto: {maxAdelantoPosible} días
                </div>
                <Text type="secondary" className="text-xs block">
                  Disponibles el próximo año
                </Text>
              </Card>
            </Col>
          </Row>

          {/* Alertas de vacaciones */}
          <div className="mt-4 space-y-2">
            {diasVencidos > 0 && (
              <Alert
                message={`Tienes ${diasVencidos} días vencidos`}
                description="Considera usar estos días en tu próxima solicitud de vacaciones para no perderlos."
                type="warning"
                icon={<ExclamationCircleOutlined />}
                showIcon
                className="text-sm"
              />
            )}
            
            {diasDisponibles <= 5 && diasDisponibles > 0 && (
              <Alert
                message="Pocos días disponibles"
                description={`Te quedan solo ${diasDisponibles} días disponibles. Planifica bien tus próximas vacaciones.`}
                type="info"
                icon={<InfoCircleOutlined />}
                showIcon
                className="text-sm"
              />
            )}
            
            {diasDisponibles === 0 && diasVencidos === 0 && (
              <Alert
                message="Sin días disponibles"
                description="No tienes días disponibles. Puedes solicitar un adelanto del próximo período si es necesario."
                type="error"
                icon={<ExclamationCircleOutlined />}
                showIcon
                className="text-sm"
              />
            )}
          </div>

          {/* Solicitudes pendientes de vacaciones */}
          {solicitudesVacacionesPendientes.length > 0 && (
            <div className="mt-4">
              <Divider dashed />
              <div className="bg-yellow-50 p-4 rounded-lg border border-yellow-200">
                <div className="flex items-center gap-2 mb-3">
                  <ClockCircleOutlined className="text-yellow-600 text-lg" />
                  <Text strong className="text-yellow-800 text-lg">Solicitudes Pendientes</Text>
                </div>
                <Text type="secondary" className="text-sm mb-3">
                  Tienes {solicitudesVacacionesPendientes.length} solicitud(es) de vacaciones pendientes 
                  que suman {diasSolicitadosPendientes} días. 
                  Después de estas solicitudes te quedarían {diasDisponiblesDespuesPendientes} días disponibles.
                </Text>
                
                <div className="space-y-2">
                  {solicitudesVacacionesPendientes.slice(0, 3).map((solicitud) => {
                    const dias = calcularDiasPermiso(solicitud.fechaInicio, solicitud.fechaFin);
                    return (
                      <div key={solicitud.id} className="flex justify-between items-center p-2 bg-white rounded border">
                        <Text className="text-sm">
                          {formatearFecha(solicitud.fechaInicio).split(',')[0]} - {formatearFecha(solicitud.fechaFin).split(',')[0]}
                        </Text>
                        <Tag color="orange">{dias} días</Tag>
                      </div>
                    );
                  })}
                  {solicitudesVacacionesPendientes.length > 3 && (
                    <Text type="secondary" className="text-xs text-center block mt-2">
                      ... y {solicitudesVacacionesPendientes.length - 3} más
                    </Text>
                  )}
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* 📊 SECCIÓN ESTADÍSTICAS POR TIPO */}
        <Card className="shadow-sm border-l-4 border-purple-500">
          <div className="flex items-center gap-3 mb-6">
            <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-600 rounded-xl">
              <span className="text-2xl">📊</span>
            </div>
            <div>
              <Title level={4} className="mb-0">Estadísticas por Tipo de Permiso</Title>
              <Text type="secondary">Resumen de todas tus solicitudes</Text>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {tiposPermisos.map(({ tipo, icon, color, bgColor, borderColor }) => {
              const cantidad = solicitudesPorTipo[tipo] || 0;
              const pendientes = solicitudesPendientesPorTipo[tipo] || 0;
              
              return (
                <Card 
                  key={tipo} 
                  size="small" 
                  className={`${bgColor} ${borderColor} border-2 hover:shadow-md transition-shadow`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">{icon}</span>
                      <Text strong className="text-gray-800">
                        {tipo.replace('_', ' ')}
                      </Text>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-blue-600">{cantidad}</div>
                      <Text type="secondary" className="text-xs">total</Text>
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <Tag color={color} className="text-xs">
                        {pendientes} pendiente{pendientes !== 1 ? 's' : ''}
                      </Tag>
                    </div>
                    <div className="text-xs text-gray-500">
                      {cantidad > 0 ? `${Math.round((pendientes / cantidad) * 100)}% pendientes` : 'Sin solicitudes'}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Resumen general */}
          <div className="mt-6 p-4 bg-gradient-to-r from-gray-50 to-blue-50 rounded-lg border border-gray-200">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
              <div>
                <div className="text-2xl font-bold text-blue-600">{solicitudes.length}</div>
                <div className="text-xs text-gray-600">Total Solicitudes</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-orange-600">
                  {solicitudes.filter(s => ['ENVIADO', 'EN_REVISION'].includes(s.estado)).length}
                </div>
                <div className="text-xs text-gray-600">Pendientes</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-green-600">
                  {solicitudes.filter(s => s.estado === 'APROBADO').length}
                </div>
                <div className="text-xs text-gray-600">Aprobadas</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-red-600">
                  {solicitudes.filter(s => s.estado === 'RECHAZADO').length}
                </div>
                <div className="text-xs text-gray-600">Rechazadas</div>
              </div>
            </div>
          </div>
        </Card>
      </div>
    );
  };

  return (
    <div className="user-solicitudes-dashboard p-6 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="flex items-center justify-center w-14 h-14 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-xl shadow-lg">
              <InboxOutlined className="text-white text-2xl" />
            </div>
            <div>
              <Title level={2} className="mb-0">Mis Solicitudes de Permiso</Title>
              <Text type="secondary">Gestiona, edita y envía tus solicitudes</Text>
            </div>
          </div>

          {/* 🆕 Resumen Unificado de Permisos */}
          {renderUnifiedPermissionSummary()}

          {/* Estadísticas */}
          <Row gutter={[16, 16]} className="mb-6">
            <Col xs={24} sm={12} md={6}>
              <Card bordered={false} className="shadow-sm">
                <Statistic
                  title="Total Solicitudes"
                  value={stats.total}
                  prefix={<FileTextOutlined />}
                  valueStyle={{ color: '#1890ff' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card bordered={false} className="shadow-sm">
                <Statistic
                  title="Borradores"
                  value={stats.borradores}
                  prefix={<EditOutlined />}
                  valueStyle={{ color: '#faad14' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card bordered={false} className="shadow-sm">
                <Statistic
                  title="Pendientes"
                  value={stats.pendientes}
                  prefix={<ClockCircleOutlined />}
                  valueStyle={{ color: '#13c2c2' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card bordered={false} className="shadow-sm">
                <Statistic
                  title="Completadas"
                  value={stats.completadas}
                  prefix={<CheckCircleOutlined />}
                  valueStyle={{ color: '#52c41a' }}
                />
              </Card>
            </Col>
          </Row>
        </div>

        {/* Acción principal */}
        <div className="flex justify-between items-center mb-6">
          <Text strong className="text-lg">Tus Solicitudes</Text>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setModalCrear(true)}
            className="bg-gradient-to-r from-indigo-500 to-blue-600 border-0 shadow-sm"
          >
            Nueva Solicitud
          </Button>
        </div>

        {/* Pestañas */}
        <Card className="shadow-md rounded-lg overflow-hidden">
          <Tabs activeKey={activeTab} onChange={setActiveTab} size="large">
            <TabPane
              tab={
                <span>
                  <InboxOutlined /> Todas <Badge count={stats.total} className="ml-1" />
                </span>
              }
              key="todas"
            />
            <TabPane
              tab={
                <span>
                  <EditOutlined /> Borradores <Badge count={stats.borradores} className="ml-1" />
                </span>
              }
              key="borradores"
            />
            <TabPane
              tab={
                <span>
                  <ClockCircleOutlined /> Pendientes <Badge count={stats.pendientes} className="ml-1" />
                </span>
              }
              key="pendientes"
            />
            <TabPane
              tab={
                <span>
                  <FileDoneOutlined /> Completadas <Badge count={stats.completadas} className="ml-1" />
                </span>
              }
              key="completadas"
            />
          </Tabs>

          {/* Lista */}
          {solicitudesFiltradas.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                activeTab === 'borradores'
                  ? 'No tienes borradores guardados'
                  : activeTab === 'pendientes'
                  ? 'No tienes solicitudes pendientes'
                  : activeTab === 'completadas'
                  ? 'No tienes solicitudes completadas'
                  : 'Aún no has creado ninguna solicitud'
              }
              className="py-10"
            />
          ) : (
            <List
              dataSource={solicitudesFiltradas}
              loading={loading}
              renderItem={(solicitud) => {
                const dias = calcularDiasPermiso(solicitud.fechaInicio, solicitud.fechaFin);
                const puedeEditar = solicitud.estado === 'BORRADOR';
                const puedeCancelar = ['ENVIADO', 'EN_REVISION'].includes(solicitud.estado);

                return (
                  <List.Item className="p-0 mb-4" key={solicitud.id}>
                    <Card
                      className="shadow-md hover:shadow-lg transition-shadow duration-200"
                      title={
                        <div className="flex justify-between items-start">
                          <div>
                            <Space>
                              {obtenerIconoEstado(solicitud.estado)}
                              <Text strong className="text-lg">
                                {solicitud.tipo.replace('_', ' ')}
                              </Text>
                            </Space>
                            <br />
                            <Text type="secondary" className="text-sm">
                              Creado el {formatearFecha(solicitud.fechaCreacion)}
                            </Text>
                          </div>
                          <Tag color={obtenerColorEstado(solicitud.estado)} className="text-sm px-3">
                            {solicitud.estado}
                          </Tag>
                        </div>
                      }
                      extra={
                        <Space>
                          <Button
                            size="small"
                            icon={<EyeOutlined />}
                            onClick={() => setModalDetalle({ visible: true, solicitud })}
                            className="text-blue-600"
                          >
                            Ver
                          </Button>
                          {puedeEditar && (
                            <Button
                              size="small"
                              type="primary"
                              icon={<EditOutlined />}
                              onClick={() => setModalEditar({ visible: true, solicitud })}
                              className="bg-indigo-500 hover:bg-indigo-600 border-0"
                            >
                              Editar
                            </Button>
                          )}
                          {puedeCancelar && (
                            <Popconfirm
                              title="¿Cancelar esta solicitud?"
                              onConfirm={() => handleCancelarSolicitud(solicitud.id)}
                              okText="Sí"
                              cancelText="No"
                            >
                              <Button size="small" danger icon={<StopOutlined />}>
                                Cancelar
                              </Button>
                            </Popconfirm>
                          )}
                        </Space>
                      }
                    >
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                        <div>
                          <Text type="secondary">
                            <CalendarOutlined /> Fechas
                          </Text>
                          <br />
                          <Text strong>
                            {formatearFecha(solicitud.fechaInicio).split(',')[0]} -{' '}
                            {formatearFecha(solicitud.fechaFin).split(',')[0]}
                          </Text>
                          <br />
                          <Tag color="blue" className="mt-1">{dias} día{dias !== 1 ? 's' : ''}</Tag>
                        </div>
                        <div className="md:col-span-2">
                          <Text type="secondary">Motivo</Text>
                          <br />
                          <Text>{solicitud.motivo}</Text>
                        </div>
                      </div>

                      {solicitud.estado === 'BORRADOR' && (
                        <Alert
                          message="Borrador"
                          description="Puedes editarlo o enviarlo para aprobación."
                          type="info"
                          showIcon
                          className="mt-4 rounded-lg"
                        />
                      )}

                      {solicitud.estado === 'RECHAZADO' && (
                        <Alert
                          message="Rechazado"
                          description={
                            solicitud.flujoAprobacion
                              .find((f) => f.estado === 'RECHAZADO' && f.comentario)
                              ?.comentario || 'Esta solicitud fue rechazada.'
                          }
                          type="error"
                          showIcon
                          className="mt-4 rounded-lg"
                        />
                      )}
                    </Card>
                  </List.Item>
                );
              }}
            />
          )}
        </Card>

                 {/* Modal: Nueva Solicitud */}
         <Modal
           title={
             <div className="flex items-center justify-between">
               <div className="flex items-center gap-3">
                 <div className="flex items-center justify-center w-10 h-10 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-lg">
                   <PlusOutlined className="text-white text-lg" />
                 </div>
                 <div>
                   <Text strong className="text-lg">Nueva Solicitud de Permiso</Text>
                   <br />
                   <Text type="secondary" className="text-sm">Crea una nueva solicitud de permiso</Text>
                 </div>
               </div>
               {!vacationLoading && (
                 <div className="flex items-center gap-2">
                   <Tag color="blue" className="text-sm">
                     <span className="text-lg">🏖️</span> {diasDisponibles + diasVencidos} días disponibles
                   </Tag>
                   {diasVencidos > 0 && (
                     <Tag color="orange" className="text-sm">
                       <ExclamationCircleOutlined /> {diasVencidos} vencidos
                     </Tag>
                   )}
                 </div>
               )}
             </div>
           }
           open={modalCrear}
           onCancel={() => setModalCrear(false)}
           footer={null}
           width={900}
           destroyOnClose
           className="rounded-lg"
         >
           {/* 🆕 Información rápida de permisos mejorada */}
           {!vacationLoading && (
             <Card size="small" className="mb-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200">
               <div className="flex items-center justify-between">
                 <div className="flex items-center gap-3">
                   <div className="flex items-center justify-center w-10 h-10 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-lg">
                     <span className="text-xl">🏖️</span>
                   </div>
                   <div>
                     <Text strong className="text-blue-800 text-lg">Resumen de Vacaciones</Text>
                     <br />
                     <Text type="secondary" className="text-sm">
                       Disponibles: {diasDisponibles} | Vencidos: {diasVencidos} | Total solicitudes: {solicitudes.length}
                     </Text>
                   </div>
                 </div>
                 <div className="text-right">
                   <div className="text-2xl font-bold text-blue-600">{diasDisponibles + diasVencidos}</div>
                   <div className="text-xs text-blue-600">días totales</div>
                 </div>
               </div>
             </Card>
           )}
          
          <PermissionRequestForm
            onSuccess={async () => {
              setModalCrear(false);
              setLoading(true);
              try {
                const data = await permisosService.obtenerSolicitudesPorUsuario(userId);
                setSolicitudes(data);
              } catch (error) {
                console.error('Error al recargar solicitudes:', error);
              } finally {
                setLoading(false);
              }
            }}
          />
        </Modal>

        {/* Modal: Editar */}
        <Modal
          title={
            <span>
              <EditOutlined /> Editar Solicitud
            </span>
          }
          open={modalEditar.visible}
          onCancel={() => setModalEditar({ visible: false })}
          footer={null}
          width={800}
          destroyOnClose
          className="rounded-lg"
        >
          {modalEditar.solicitud && (
            <PermissionRequestForm
              solicitudEditar={modalEditar.solicitud}
              onSuccess={async () => {
                setModalEditar({ visible: false });
                setLoading(true);
                try {
                  const data = await permisosService.obtenerSolicitudesPorUsuario(userId);
                  setSolicitudes(data);
                } catch (error) {
                  console.error('Error al recargar:', error);
                } finally {
                  setLoading(false);
                }
              }}
            />
          )}
        </Modal>

        {/* Modal: Detalle */}
        {renderModalDetalle()}
      </div>
    </div>
  );
};

export default UserSolicitudesDashboard;