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
  SendOutlined,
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

  // Función para cargar solicitudes
  useEffect(() => {
    const loadSolicitudes = async () => {
      if (!userId) return;

      try {
        setLoading(true);
        let solicitudesData = await permisosService.obtenerSolicitudesPorUsuario(userId);

        // Filtrar por búsqueda
        if (searchTerm.trim()) {
          solicitudesData = solicitudesData.filter(
            (s) =>
              s.tipo.toLowerCase().includes(searchTerm.toLowerCase()) ||
              s.motivo.toLowerCase().includes(searchTerm.toLowerCase()) ||
              s.estado.toLowerCase().includes(searchTerm.toLowerCase())
          );
        }

        setSolicitudes(solicitudesData);
      } catch (error) {
        console.error('Error al cargar solicitudes:', error);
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
    } catch (error) {
      console.error('Error al cancelar solicitud:', error);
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

  const renderFlujoAprobacion = (solicitud: SolicitudPermiso) => {
    if (!solicitud.flujoAprobacion || solicitud.flujoAprobacion.length === 0) {
      return <Text type="secondary">Sin flujo de aprobación definido.</Text>;
    }

    return (
      <Timeline size="small">
        {solicitud.flujoAprobacion.map((paso, index) => {
          const nombreAprobador = obtenerNombreUsuario(paso.aprobadorId);
          const isCompleted = paso.estado !== 'PENDIENTE';

          return (
            <Timeline.Item
              key={index}
              color={
                paso.estado === 'APROBADO' ? 'green' :
                paso.estado === 'RECHAZADO' ? 'red' :
                'blue'
              }
              dot={
                paso.estado === 'APROBADO' ? <CheckCircleOutlined /> :
                paso.estado === 'RECHAZADO' ? <CloseCircleOutlined /> :
                <ClockCircleOutlined />
              }
            >
              <div>
                <Text strong={!isCompleted}>
                  {paso.tipoAprobador.replace('_', ' ')} - {nombreAprobador}
                </Text>
                <br />
                <Tag color={obtenerColorEstado(paso.estado as EstadoSolicitud)} size="small">
                  {paso.estado}
                </Tag>
                {paso.comentario && (
                  <div className="mt-1">
                    <Text type="secondary" className="text-xs">
                      <CommentOutlined /> {paso.comentario}
                    </Text>
                  </div>
                )}
                {paso.fechaAccion && (
                  <div>
                    <Text type="secondary" className="text-xs">
                      {formatearFecha(paso.fechaAccion)}
                    </Text>
                  </div>
                )}
              </div>
            </Timeline.Item>
          );
        })}
      </Timeline>
    );
  };

  const renderModalDetalle = () => (
    <Modal
      title="Detalle de Solicitud"
      open={modalDetalle.visible}
      onCancel={() => setModalDetalle({ visible: false })}
      footer={[
        <Button key="close" onClick={() => setModalDetalle({ visible: false })}>
          Cerrar
        </Button>,
      ]}
      width={800}
    >
      {modalDetalle.solicitud && (
        <div>
          <Descriptions bordered column={2} size="small">
            <Descriptions.Item label="Tipo" span={1}>
              {modalDetalle.solicitud.tipo.replace('_', ' ')}
            </Descriptions.Item>
            <Descriptions.Item label="Estado" span={1}>
              <Tag color={obtenerColorEstado(modalDetalle.solicitud.estado)}>
                {modalDetalle.solicitud.estado}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Fecha de Inicio" span={1}>
              {formatearFecha(modalDetalle.solicitud.fechaInicio)}
            </Descriptions.Item>
            <Descriptions.Item label="Fecha de Fin" span={1}>
              {formatearFecha(modalDetalle.solicitud.fechaFin)}
            </Descriptions.Item>
            <Descriptions.Item label="Duración" span={1}>
              {calcularDiasPermiso(modalDetalle.solicitud.fechaInicio, modalDetalle.solicitud.fechaFin)} días
            </Descriptions.Item>
            <Descriptions.Item label="Fecha de Creación" span={1}>
              {formatearFecha(modalDetalle.solicitud.fechaCreacion)}
            </Descriptions.Item>
            <Descriptions.Item label="Motivo" span={2}>
              {modalDetalle.solicitud.motivo}
            </Descriptions.Item>
          </Descriptions>

          {modalDetalle.solicitud.documentos && modalDetalle.solicitud.documentos.length > 0 && (
            <div className="mt-4">
              <Title level={5}>Documentos Adjuntos</Title>
              <Space wrap>
                {modalDetalle.solicitud.documentos.map((doc, index) => (
                  <Button
                    key={index}
                    type="link"
                    icon={<FileTextOutlined />}
                    onClick={() => window.open(doc, '_blank')}
                  >
                    Documento {index + 1}
                  </Button>
                ))}
              </Space>
            </div>
          )}

          {modalDetalle.solicitud.flujoAprobacion && modalDetalle.solicitud.flujoAprobacion.length > 0 && (
            <div className="mt-4">
              <Title level={5}>Flujo de Aprobación</Title>
              {renderFlujoAprobacion(modalDetalle.solicitud)}
            </div>
          )}

          {modalDetalle.solicitud.comentarios && modalDetalle.solicitud.comentarios.length > 0 && (
            <div className="mt-4">
              <Title level={5}>Comentarios</Title>
              {modalDetalle.solicitud.comentarios.map((comentario, index) => (
                <Card key={index} size="small" className="mb-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <Text strong>{obtenerNombreUsuario(comentario.usuarioId)}</Text>
                      <br />
                      <Text>{comentario.comentario}</Text>
                    </div>
                    <Text type="secondary" className="text-xs">
                      {formatearFecha(comentario.fecha)}
                    </Text>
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

  const contarPorEstado = (estado: EstadoSolicitud) => {
    return solicitudes.filter((s) => s.estado === estado).length;
  };

  const totalPendientes = contarPorEstado('ENVIADO') + contarPorEstado('EN_REVISION');
  const totalCompletadas =
    contarPorEstado('APROBADO') +
    contarPorEstado('RECHAZADO') +
    contarPorEstado('CANCELADO');

  return (
    <div>
      {/* Cabecera con botón de nueva solicitud */}
      <div className="mb-6 flex justify-between items-center">
        <div>
          <Title level={4}>Mis Solicitudes de Permisos</Title>
          <Text type="secondary">
            Gestiona todas tus solicitudes de permisos
          </Text>
        </div>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setModalCrear(true)}
          className="bg-gradient-to-r from-indigo-500 to-blue-600 border-0"
        >
          Nueva Solicitud
        </Button>
      </div>

      {/* Pestañas */}
      <Tabs activeKey={activeTab} onChange={setActiveTab} className="mb-4">
        <TabPane tab={`Todas (${solicitudes.length})`} key="todas" />
        <TabPane tab={`Borradores (${contarPorEstado('BORRADOR')})`} key="borradores" />
        <TabPane tab={`Pendientes (${totalPendientes})`} key="pendientes" />
        <TabPane tab={`Completadas (${totalCompletadas})`} key="completadas" />
      </Tabs>

      {/* Lista de solicitudes */}
      {solicitudesFiltradas.length === 0 ? (
        <Card>
          <div className="text-center py-8">
            <FileTextOutlined className="text-4xl text-gray-400 mb-4" />
            <Title level={4}>No hay solicitudes</Title>
            <Text type="secondary">
              {activeTab === 'borradores'
                ? 'No tienes borradores guardados'
                : activeTab === 'pendientes'
                ? 'No tienes solicitudes pendientes'
                : activeTab === 'completadas'
                ? 'No tienes solicitudes completadas'
                : 'Aún no has creado ninguna solicitud'}
            </Text>
          </div>
        </Card>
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
                      <Tag color={obtenerColorEstado(solicitud.estado)} className="text-sm">
                        {solicitud.estado.replace('_', ' ')}
                      </Tag>
                    </div>
                  }
                  extra={
                    <Space>
                      <Button
                        size="small"
                        icon={<EyeOutlined />}
                        onClick={() => setModalDetalle({ visible: true, solicitud })}
                      >
                        Ver Detalle
                      </Button>
                      {puedeEditar && (
                        <Button
                          size="small"
                          type="primary"
                          icon={<EditOutlined />}
                          onClick={() => setModalEditar({ visible: true, solicitud })}
                        >
                          Editar
                        </Button>
                      )}
                      {puedeCancelar && (
                        <Popconfirm
                          title="¿Estás seguro de cancelar esta solicitud?"
                          onConfirm={() => handleCancelarSolicitud(solicitud.id)}
                          okText="Sí, cancelar"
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
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                      <Tag color="blue">{dias} día{dias !== 1 ? 's' : ''}</Tag>
                    </div>
                    <div className="md:col-span-2">
                      <Text type="secondary">Motivo</Text>
                      <br />
                      <Text>{solicitud.motivo}</Text>
                    </div>
                  </div>

                  {solicitud.estado === 'BORRADOR' && (
                    <Alert
                      message="Esta solicitud es un borrador"
                      description="Puedes continuar editándola o enviarla para iniciar el proceso de aprobación"
                      type="info"
                      showIcon
                      className="mt-4"
                    />
                  )}

                  {solicitud.estado === 'RECHAZADO' && (
                    <Alert
                      message="Solicitud rechazada"
                      description={
                        solicitud.flujoAprobacion
                          .find((f) => f.estado === 'RECHAZADO' && f.comentario)
                          ?.comentario || 'Esta solicitud fue rechazada.'
                      }
                      type="error"
                      showIcon
                      className="mt-4"
                    />
                  )}
                </Card>
              </List.Item>
            );
          }}
        />
      )}

      {/* Modal: Crear nueva solicitud */}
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
      >
        <PermissionRequestForm
          onSuccess={() => {
            setModalCrear(false);
            // Vuelve a cargar las solicitudes
            const loadSolicitudes = async () => {
              if (!userId) return;
              try {
                setLoading(true);
                const data = await permisosService.obtenerSolicitudesPorUsuario(userId);
                setSolicitudes(data);
              } catch (error) {
                console.error('Error al recargar:', error);
              } finally {
                setLoading(false);
              }
            };
            loadSolicitudes();
          }}
        />
      </Modal>

      {/* Modal: Editar borrador */}
      <Modal
        title="Editar Solicitud"
        open={modalEditar.visible}
        onCancel={() => setModalEditar({ visible: false })}
        footer={null}
        width={800}
        destroyOnClose
      >
        {modalEditar.solicitud && (
          <PermissionRequestForm
            solicitudEditar={modalEditar.solicitud}
            onSuccess={() => {
              setModalEditar({ visible: false });
              // Recargar lista
              const loadSolicitudes = async () => {
                if (!userId) return;
                try {
                  setLoading(true);
                  const data = await permisosService.obtenerSolicitudesPorUsuario(userId);
                  setSolicitudes(data);
                } catch (error) {
                  console.error('Error al recargar:', error);
                } finally {
                  setLoading(false);
                }
              };
              loadSolicitudes();
            }}
          />
        )}
      </Modal>

      {/* Modal: Detalle */}
      {renderModalDetalle()}
    </div>
  );
};

export default UserSolicitudesDashboard;