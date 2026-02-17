import React, { useState } from 'react';
import {
  List,
  Button,
  Input,
  notification,
  Modal,
  Tag,
  Typography,
  Card,
  Space,
  Collapse,
  Avatar,
  Timeline,
  Badge,
  Tabs,
  Empty,
} from 'antd';
import {
  CheckOutlined,
  CloseOutlined,
  ClockCircleOutlined,
  CommentOutlined,
  UserOutlined,
  CalendarOutlined,
  FileTextOutlined,
  ExclamationCircleOutlined,
  InboxOutlined,
  HistoryOutlined,
} from '@ant-design/icons';
import { Timestamp } from 'firebase/firestore';
import { auth } from '../../services/firebaseConfig';
import { PermisosService } from '../../services/PermisosService';
import { JerarquiaService } from '../../services/JerarquiaService';
import { NotificacionesService } from '../../services/NotificacionesService';
import { SolicitudPermiso, FlujoAprobacion, ComentarioSolicitud } from '../../types/solicitudPermiso';
import { useUsersManagement } from '../../hooks/useUsers';
import { useSolicitudesPendientes } from '../../hooks/useSolicitudesPendientes';
import { useHistorialAprobaciones } from '../../hooks/useHistorialAprobaciones'; // Nuevo hook

const { TextArea } = Input;
const { Text, Title } = Typography;
const { Panel } = Collapse;
const { TabPane } = Tabs;

interface ApprovalDashboardProps {
  searchTerm?: string;
}

const ApprovalDashboard: React.FC<ApprovalDashboardProps> = ({ searchTerm = '' }) => {
  const { solicitudes: solicitudesPendientes, loading: loadingPendientes, refresh: refreshPendientes } =
    useSolicitudesPendientes({ searchTerm });

  const { solicitudes: solicitudesHistorial, loading: loadingHistorial, refresh: refreshHistorial } =
    useHistorialAprobaciones();

  const [comentarioModal, setComentarioModal] = useState<{
    visible: boolean;
    solicitudId: string;
    accion: 'APROBADO' | 'RECHAZADO';
    comentario: string;
  }>({
    visible: false,
    solicitudId: '',
    accion: 'APROBADO',
    comentario: '',
  });

  const { sortedActiveUsers } = useUsersManagement();
  const permisosService = new PermisosService(new JerarquiaService(), new NotificacionesService());
  const userId = auth.currentUser?.uid || '';

  const handleAction = async (
    solicitudId: string,
    accion: 'APROBADO' | 'RECHAZADO',
    comentario?: string
  ) => {
    try {
      await permisosService.procesarAprobacion(solicitudId, userId, accion, comentario);
      notification.success({
        message: `Solicitud ${accion.toLowerCase()} con éxito`,
        description:
          accion === 'APROBADO'
            ? 'La solicitud ha sido aprobada y pasa al siguiente nivel.'
            : 'La solicitud ha sido rechazada.',
      });
      refreshPendientes();
      refreshHistorial();
    } catch (error) {
      notification.error({
        message: 'Error al procesar solicitud',
        description: String(error),
      });
    } finally {
      setComentarioModal({
        visible: false,
        solicitudId: '',
        accion: 'APROBADO',
        comentario: '',
      });
    }
  };

  const mostrarModalComentario = (
    solicitudId: string,
    accion: 'APROBADO' | 'RECHAZADO'
  ) => {
    setComentarioModal({
      visible: true,
      solicitudId,
      accion,
      comentario: '',
    });
  };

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

  const obtenerColorEstado = (estado: string): string => {
    const colores: Record<string, string> = {
      PENDIENTE: 'orange',
      APROBADO: 'green',
      RECHAZADO: 'red',
      EN_REVISION: 'blue',
    };
    return colores[estado] || 'default';
  };

  const obtenerDiasRestantes = (plazoMaximo?: Timestamp): number => {
    if (!plazoMaximo) return 0;
    const fechaLimite = plazoMaximo.toDate();
    const ahora = new Date();
    const diferencia = fechaLimite.getTime() - ahora.getTime();
    return Math.ceil(diferencia / (1000 * 60 * 60 * 24));
  };

  const calcularDiasPermiso = (fechaInicio: string | Timestamp, fechaFin: string | Timestamp): number => {
    const inicio = fechaInicio instanceof Timestamp ? fechaInicio.toDate() : new Date(fechaInicio);
    const fin = fechaFin instanceof Timestamp ? fechaFin.toDate() : new Date(fechaFin);
    const diffTime = Math.abs(fin.getTime() - inicio.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays + 1;
  };

  const renderFlujoAprobacion = (flujo: FlujoAprobacion[], solicitud: SolicitudPermiso) => {
    const aprobados = flujo.filter(f => f.estado === 'APROBADO').length;
    const total = flujo.length;

    return (
      <div>
        <div className="mb-2">
          <Text type="secondary">
            Progreso: {aprobados} de {total} aprobado{total !== 1 ? 's' : ''}
          </Text>
          <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all"
              style={{ width: `${(aprobados / total) * 100}%` }}
            ></div>
          </div>
        </div>
        <Timeline size="small">
          {flujo.map((paso, index) => {
            const esActual = paso.aprobadorId === userId && paso.estado === 'PENDIENTE';
            const diasRestantes = obtenerDiasRestantes(paso.plazoMaximo);
            const esUrgente = diasRestantes <= 1 && paso.estado === 'PENDIENTE';

            return (
              <Timeline.Item
                key={index}
                color={
                  paso.estado === 'APROBADO'
                    ? 'green'
                    : paso.estado === 'RECHAZADO'
                    ? 'red'
                    : esActual
                    ? 'blue'
                    : 'gray'
                }
                dot={
                  paso.estado === 'APROBADO' ? (
                    <CheckOutlined />
                  ) : paso.estado === 'RECHAZADO' ? (
                    <CloseOutlined />
                  ) : esUrgente ? (
                    <ExclamationCircleOutlined style={{ color: 'red' }} />
                  ) : (
                    <ClockCircleOutlined />
                  )
                }
              >
                <div className="flex justify-between items-start">
                  <div>
                    <Text strong={esActual}>
                      {paso.tipoAprobador.replace('_', ' ')} - {obtenerNombreUsuario(paso.aprobadorId)}
                    </Text>
                    <br />
                    <Tag color={obtenerColorEstado(paso.estado)} size="small">
                      {paso.estado}
                    </Tag>
                    {paso.estado === 'PENDIENTE' && diasRestantes > 0 && (
                      <Tag color={esUrgente ? 'red' : 'orange'} size="small" className="ml-1">
                        {diasRestantes} día{s !== 1 ? 's' : ''} restante
                      </Tag>
                    )}
                    {paso.comentario && (
                      <div className="mt-1">
                        <Text type="secondary" className="text-xs">
                          <CommentOutlined /> {paso.comentario}
                        </Text>
                      </div>
                    )}
                    {paso.fechaAccion && (
                      <Text type="secondary" className="text-xs">
                        {formatearFecha(paso.fechaAccion)}
                      </Text>
                    )}
                  </div>
                  {esActual && (
                    <Space>
                      <Button
                        type="primary"
                        size="small"
                        icon={<CheckOutlined />}
                        onClick={() => mostrarModalComentario(solicitud.id, 'APROBADO')}
                        className="bg-green-500 hover:bg-green-600 border-0"
                      >
                        Aprobar
                      </Button>
                      <Button
                        danger
                        size="small"
                        icon={<CloseOutlined />}
                        onClick={() => mostrarModalComentario(solicitud.id, 'RECHAZADO')}
                      >
                        Rechazar
                      </Button>
                    </Space>
                  )}
                </div>
              </Timeline.Item>
            );
          })}
        </Timeline>
      </div>
    );
  };

  const renderComentarios = (comentarios: ComentarioSolicitud[] = []) => {
    if (comentarios.length === 0) return null;

    return (
      <div className="mt-4">
        <Title level={5}>
          <CommentOutlined /> Comentarios
        </Title>
        {comentarios.map((comentario, index) => (
          <Card key={index} size="small" className="mb-2 bg-gray-50">
            <div className="flex items-start space-x-2">
              <Avatar size="small" icon={<UserOutlined />} />
              <div className="flex-1">
                <div className="flex justify-between">
                  <Text strong>{obtenerNombreUsuario(comentario.usuarioId)}</Text>
                  <Text type="secondary" className="text-xs">
                    {formatearFecha(comentario.fecha)}
                  </Text>
                </div>
                <Text>{comentario.comentario}</Text>
                {comentario.esInterno && <Tag color="orange" size="small">Interno</Tag>}
              </div>
            </div>
          </Card>
        ))}
      </div>
    );
  };

  const renderItem = (solicitud: SolicitudPermiso, isHistorial = false) => {
    const miNivelAprobacion = solicitud.flujoAprobacion.find(
      (f) => f.aprobadorId === userId && f.estado === 'PENDIENTE'
    );
    const diasPermiso = calcularDiasPermiso(solicitud.fechaInicio, solicitud.fechaFin);
    const esUrgente = miNivelAprobacion && obtenerDiasRestantes(miNivelAprobacion.plazoMaximo) <= 1;

    return (
      <List.Item className="p-0 mb-4" key={solicitud.id}>
        <Card
          className={esUrgente ? 'border-l-4 border-red-500 shadow-sm hover:shadow-md transition-shadow' : 'shadow-sm hover:shadow-md transition-shadow'}
          title={
            <div className="flex justify-between items-start">
              <div>
                <Text strong className="text-lg">
                  {solicitud.tipo.replace('_', ' ')} - {obtenerNombreUsuario(solicitud.usuarioSolicitanteId)}
                </Text>
                {esUrgente && <Tag color="red" className="ml-2">URGENTE</Tag>}
              </div>
              <Tag color={obtenerColorEstado(solicitud.estado)}>
                {solicitud.estado}
              </Tag>
            </div>
          }
          extra={!isHistorial && miNivelAprobacion && (
            <Space>
              <Button
                type="primary"
                icon={<CheckOutlined />}
                onClick={() => mostrarModalComentario(solicitud.id, 'APROBADO')}
                className="bg-green-500 hover:bg-green-600 border-0"
              >
                Aprobar
              </Button>
              <Button
                danger
                icon={<CloseOutlined />}
                onClick={() => mostrarModalComentario(solicitud.id, 'RECHAZADO')}
              >
                Rechazar
              </Button>
            </Space>
          )}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <Text type="secondary">
                <CalendarOutlined /> Fechas
              </Text>
              <br />
              <Text strong>
                {formatearFecha(solicitud.fechaInicio)} - {formatearFecha(solicitud.fechaFin)}
              </Text>
              <br />
              <Tag color="blue">{diasPermiso} día{diasPermiso !== 1 ? 's' : ''}</Tag>
            </div>
            <div>
              <Text type="secondary">
                <FileTextOutlined /> Motivo
              </Text>
              <br />
              <Text>{solicitud.motivo}</Text>
            </div>
            <div>
              <Text type="secondary">Solicitado</Text>
              <br />
              <Text>{formatearFecha(solicitud.fechaCreacion)}</Text>
            </div>
          </div>

          {solicitud.documentos && solicitud.documentos.length > 0 && (
            <div className="mb-4">
              <Text type="secondary">Documentos:</Text>
              <br />
              <Space wrap className="mt-1">
                {solicitud.documentos.map((doc, index) => (
                  <Button
                    key={index}
                    type="link"
                    size="small"
                    icon={<FileTextOutlined />}
                    onClick={() => window.open(doc, '_blank')}
                  >
                    Ver documento {index + 1}
                  </Button>
                ))}
              </Space>
            </div>
          )}

          <Collapse ghost>
            <Panel
              header="Flujo de Aprobación"
              key="flujo"
              extra={
                <Tag color="blue">
                  {solicitud.flujoAprobacion.filter(f => f.estado === 'APROBADO').length} / {solicitud.flujoAprobacion.length}
                </Tag>
              }
            >
              {renderFlujoAprobacion(solicitud.flujoAprobacion, solicitud)}
            </Panel>
            {solicitud.comentarios && solicitud.comentarios.length > 0 && (
              <Panel header="Comentarios" key="comentarios">
                {renderComentarios(solicitud.comentarios)}
              </Panel>
            )}
          </Collapse>
        </Card>
      </List.Item>
    );
  };

  return (
    <div className="approval-dashboard p-4">
      <Title level={3} className="flex items-center gap-2">
        <InboxOutlined />
        Panel de Aprobaciones
      </Title>

      <Tabs defaultActiveKey="pendientes" onChange={(key) => {}} className="mt-4">
        {/* PENDIENTES */}
        <TabPane
          tab={
            <span>
              <ClockCircleOutlined /> Pendientes
              {solicitudesPendientes.length > 0 && (
                <Badge count={solicitudesPendientes.length} className="ml-2" />
              )}
            </span>
          }
          key="pendientes"
        >
          {solicitudesPendientes.length === 0 ? (
            <Empty
              description="No tienes solicitudes pendientes"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : (
            <List
              dataSource={solicitudesPendientes}
              loading={loadingPendientes}
              renderItem={(solicitud) => renderItem(solicitud, false)}
              locale={{ emptyText: '' }}
            />
          )}
        </TabPane>

        {/* HISTORIAL */}
        <TabPane
          tab={
            <span>
              <HistoryOutlined /> Historial
              {solicitudesHistorial.length > 0 && (
                <Badge count={solicitudesHistorial.length} className="ml-2" />
              )}
            </span>
          }
          key="historial"
        >
          {solicitudesHistorial.length === 0 ? (
            <Empty
              description="No has aprobado ni rechazado solicitudes aún"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : (
            <List
              dataSource={solicitudesHistorial}
              loading={loadingHistorial}
              renderItem={(solicitud) => renderItem(solicitud, true)}
              locale={{ emptyText: '' }}
            />
          )}
        </TabPane>
      </Tabs>

      {/* MODAL DE COMENTARIO */}
      <Modal
        title={`${comentarioModal.accion === 'APROBADO' ? '✅ Aprobar' : '❌ Rechazar'} Solicitud`}
        open={comentarioModal.visible}
        onOk={() =>
          handleAction(comentarioModal.solicitudId, comentarioModal.accion, comentarioModal.comentario)
        }
        onCancel={() =>
          setComentarioModal({
            visible: false,
            solicitudId: '',
            accion: 'APROBADO',
            comentario: '',
          })
        }
        confirmLoading={loadingPendientes}
        okText={comentarioModal.accion === 'APROBADO' ? 'Aprobar' : 'Rechazar'}
        okButtonProps={{
          danger: comentarioModal.accion === 'RECHAZADO',
          className:
            comentarioModal.accion === 'APROBADO'
              ? 'bg-green-500 hover:bg-green-600 border-0'
              : '',
        }}
        cancelText="Cancelar"
      >
        <div className="py-4">
          <Text>
            {comentarioModal.accion === 'APROBADO'
              ? 'Agrega un comentario opcional:'
              : 'Motivo del rechazo (recomendado):'}
          </Text>
          <TextArea
            rows={4}
            value={comentarioModal.comentario}
            onChange={(e) =>
              setComentarioModal((prev) => ({
                ...prev,
                comentario: e.target.value,
              }))
            }
            placeholder={
              comentarioModal.accion === 'APROBADO'
                ? 'Ej: Todo en orden, aprobado.'
                : 'Ej: Falta documentación requerida.'
            }
            className="mt-3"
          />
          {comentarioModal.accion === 'RECHAZADO' && !comentarioModal.comentario && (
            <Text type="warning" className="text-xs mt-1 block">
              <ExclamationCircleOutlined /> Se recomienda agregar una explicación clara.
            </Text>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default ApprovalDashboard;