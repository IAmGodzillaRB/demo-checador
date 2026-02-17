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
  Divider,
  Tabs,
  Form,
  Row,
  Col,
  Statistic,
  Empty,
  Badge,
  notification,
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
  WarningOutlined,
  CheckOutlined,
  CloseOutlined,
  UserOutlined,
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
  const permisosService = new PermisosService(new JerarquiaService(), new NotificacionesService());
  const userId = auth.currentUser?.uid || '';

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
                        size="small"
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
            <span>
              <PlusOutlined /> Nueva Solicitud de Permiso
            </span>
          }
          open={modalCrear}
          onCancel={() => setModalCrear(false)}
          footer={null}
          width={800}
          destroyOnClose
          className="rounded-lg"
        >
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