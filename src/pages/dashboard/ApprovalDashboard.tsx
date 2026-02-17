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
  Divider,
  Statistic,
  Row,
  Col,
  Alert,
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
  FileDoneOutlined,
  SmileOutlined,
  FrownOutlined,
} from '@ant-design/icons';
import { Timestamp } from 'firebase/firestore';
import { auth } from '../../services/firebaseConfig';
import { PermisosService } from '../../services/PermisosService';
import { JerarquiaService } from '../../services/JerarquiaService';
import { NotificacionesService } from '../../services/NotificacionesService';
import { SolicitudPermiso, FlujoAprobacion, ComentarioSolicitud } from '../../types/solicitudPermiso';
import { useUsersManagement } from '../../hooks/useUsers';
import { useSolicitudesPendientes } from '../../hooks/useSolicitudesPendientes';
import { useHistorialAprobaciones } from '../../hooks/useHistorialAprobaciones';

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
        <div className="mb-3">
          <Text type="secondary">Progreso del flujo</Text>
          <div className="flex justify-between text-xs text-gray-500 mt-1">
            <span>{aprobados} de {total} aprobado{total !== 1 ? 's' : ''}</span>
            <span>{Math.round((aprobados / total) * 100)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${(aprobados / total) * 100}%` }}
            ></div>
          </div>
        </div>
        <Timeline mode="left" >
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
                <div className="ml-2">
                  <Text strong={esActual}>
                    {paso.tipoAprobador.replace('_', ' ')} - {obtenerNombreUsuario(paso.aprobadorId)}
                  </Text>
                  <br />
                  <Tag color={obtenerColorEstado(paso.estado)} className="mr-2">
                    {paso.estado}
                  </Tag>
                  {paso.estado === 'PENDIENTE' && diasRestantes > 0 && (
                    <Tag color={esUrgente ? 'red' : 'orange'} >
                      {diasRestantes} día{diasRestantes !== 1 ? 's' : ''} restante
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
                  <Space className="mt-2">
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
              </Timeline.Item>
            );
          })}
        </Timeline>
      </div>
    );
  };

  // 🆕 Función para renderizar información detallada de vacaciones
  const renderVacationDetails = (solicitud: SolicitudPermiso) => {
    if (solicitud.tipo !== 'VACACIONES' || !solicitud.metadata?.usoVacaciones) {
      return null;
    }

    const uso = solicitud.metadata.usoVacaciones;
    const diasSolicitados = solicitud.metadata.diasSolicitados || 0;

    return (
      <Card size="small" className="mb-4 bg-blue-50 border border-blue-200">
        <Title level={5} className="text-blue-800">
          <CalendarOutlined /> Detalles de Vacaciones
        </Title>
        
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-3">
          <div className="text-center">
            <div className="text-lg font-bold text-green-600">{diasSolicitados}</div>
            <div className="text-xs text-gray-600">Días Solicitados</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-bold text-blue-600">{uso.disponiblesUsados}</div>
            <div className="text-xs text-gray-600">Disponibles Usados</div>
          </div>
          {uso.vencidosUsados > 0 && (
            <div className="text-center">
              <div className="text-lg font-bold text-orange-600">{uso.vencidosUsados}</div>
              <div className="text-xs text-gray-600">Vencidos Usados</div>
            </div>
          )}
          {uso.adelantoSolicitado > 0 && (
            <div className="text-center">
              <div className="text-lg font-bold text-red-600">{uso.adelantoSolicitado}</div>
              <div className="text-xs text-gray-600">Adelanto Solicitado</div>
            </div>
          )}
        </div>

        <div className="space-y-2">
          {solicitud.metadata?.usarDiasVencidos && (
            <Alert
              message="El empleado ha aceptado usar días vencidos"
              type="warning"
              icon={<ExclamationCircleOutlined />}
              showIcon
              className="text-sm"
            />
          )}
          
          {solicitud.metadata?.solicitarAdelanto && (
            <Alert
              message={`Solicita adelanto de ${uso.adelantoSolicitado} días del próximo período`}
              type="error"
              icon={<ExclamationCircleOutlined />}
              showIcon
              className="text-sm"
            />
          )}
        </div>
      </Card>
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
          <Card key={index} size="small" className="mb-2 bg-gray-50 border-l-2 border-blue-200">
            <div className="flex items-start space-x-3">
              <Avatar size="small" icon={<UserOutlined />} />
              <div className="flex-1">
                <div className="flex justify-between">
                  <Text strong>{obtenerNombreUsuario(comentario.usuarioId)}</Text>
                  <Text type="secondary" className="text-xs">
                    {formatearFecha(comentario.fecha)}
                  </Text>
                </div>
                <Text>{comentario.comentario}</Text>
                {comentario.esInterno && (
                  <Tag color="orange"  className="mt-1">
                    Interno
                  </Tag>
                )}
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
          className={esUrgente
            ? 'border-l-4 border-red-500 shadow-md hover:shadow-lg transition-shadow duration-200'
            : 'shadow-md hover:shadow-lg transition-shadow duration-200'
          }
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
          {/* 🆕 Información detallada de vacaciones */}
          {renderVacationDetails(solicitud)}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <Text type="secondary">
                <CalendarOutlined /> Fechas del Permiso
              </Text>
              <br />
              <Text strong>
                {formatearFecha(solicitud.fechaInicio)} - {formatearFecha(solicitud.fechaFin)}
              </Text>
              <br />
              <Tag color="blue" className="mt-1">
                {diasPermiso} día{diasPermiso !== 1 ? 's' : ''}
              </Tag>
            </div>
            <div>
              <Text type="secondary">
                <FileTextOutlined /> Motivo
              </Text>
              <br />
              <Text>{solicitud.motivo}</Text>
            </div>
            <div>
              <Text type="secondary">Solicitado el</Text>
              <br />
              <Text>{formatearFecha(solicitud.fechaCreacion)}</Text>
            </div>
          </div>

          {solicitud.documentos && solicitud.documentos.length > 0 && (
            <div className="mb-4">
              <Text type="secondary">Documentos adjuntos:</Text>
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
                    Documento {index + 1}
                  </Button>
                ))}
              </Space>
            </div>
          )}

          <Divider dashed />

          <Collapse ghost>
            <Panel
              header={
                <span className="font-medium">
                  <ClockCircleOutlined className="mr-2" />
                  Flujo de Aprobación
                </span>
              }
              key="flujo"
              extra={
                <Tag color="blue" className="font-medium">
                  {solicitud.flujoAprobacion.filter(f => f.estado === 'APROBADO').length} / {solicitud.flujoAprobacion.length}
                </Tag>
              }
            >
              {renderFlujoAprobacion(solicitud.flujoAprobacion, solicitud)}
            </Panel>

            {solicitud.comentarios && solicitud.comentarios.length > 0 && (
              <Panel
                header={
                  <span className="font-medium">
                    <CommentOutlined className="mr-2" />
                    Comentarios
                  </span>
                }
                key="comentarios"
              >
                {renderComentarios(solicitud.comentarios)}
              </Panel>
            )}
          </Collapse>
        </Card>
      </List.Item>
    );
  };

  // Estadísticas
  const stats = {
    pendientes: solicitudesPendientes.length,
    aprobadas: solicitudesHistorial.filter(s => s.estado === 'APROBADO').length,
    rechazadas: solicitudesHistorial.filter(s => s.estado === 'RECHAZADO').length,
  };

  return (
    <div className="approval-dashboard p-6 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="flex items-center justify-center w-14 h-14 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-xl shadow-lg">
              <InboxOutlined className="text-white text-2xl" />
            </div>
            <div>
              <Title level={2} className="mb-0">Panel de Aprobaciones</Title>
              <Text type="secondary">Gestiona y revisa solicitudes de permisos pendientes</Text>
            </div>
          </div>

          {/* Estadísticas */}
          <Row gutter={[16, 16]} className="mb-6">
            <Col xs={24} sm={12} md={6}>
              <Card bordered={false} className="shadow-sm">
                <Statistic
                  title="Pendientes"
                  value={stats.pendientes}
                  prefix={<ClockCircleOutlined />}
                  valueStyle={{ color: '#faad14' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card bordered={false} className="shadow-sm">
                <Statistic
                  title="Aprobadas"
                  value={stats.aprobadas}
                  prefix={<SmileOutlined />}
                  valueStyle={{ color: '#52c41a' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card bordered={false} className="shadow-sm">
                <Statistic
                  title="Rechazadas"
                  value={stats.rechazadas}
                  prefix={<FrownOutlined />}
                  valueStyle={{ color: '#ff4d4f' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card bordered={false} className="shadow-sm">
                <Statistic
                  title="Total Procesadas"
                  value={stats.aprobadas + stats.rechazadas}
                  prefix={<FileDoneOutlined />}
                  valueStyle={{ color: '#1890ff' }}
                />
              </Card>
            </Col>
          </Row>
        </div>

        {/* Tabs */}
        <Card className="shadow-md rounded-lg overflow-hidden">
          <Tabs
            defaultActiveKey="pendientes"
            size="large"
            tabBarStyle={{ paddingLeft: 16, paddingRight: 16 }}
          >
            {/* PENDIENTES */}
            <TabPane
              tab={
                <span>
                  <ClockCircleOutlined /> Pendientes
                  {stats.pendientes > 0 && <Badge count={stats.pendientes} className="ml-2" />}
                </span>
              }
              key="pendientes"
            >
              {stats.pendientes === 0 ? (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="No tienes solicitudes pendientes de aprobación"
                  className="py-10"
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
                  {(stats.aprobadas + stats.rechazadas) > 0 && (
                    <Badge count={stats.aprobadas + stats.rechazadas} className="ml-2" />
                  )}
                </span>
              }
              key="historial"
            >
              {solicitudesHistorial.length === 0 ? (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="No has procesado solicitudes aún"
                  className="py-10"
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
        </Card>

        {/* MODAL DE COMENTARIO */}
        <Modal
          title={
            <span>
              {comentarioModal.accion === 'APROBADO' ? '✅ Aprobar' : '❌ Rechazar'} Solicitud
            </span>
          }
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
          width={600}
        >
          <div className="py-4">
            <Text>
              {comentarioModal.accion === 'APROBADO'
                ? 'Puedes agregar un comentario opcional:'
                : 'Por favor, explica el motivo del rechazo:'}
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
    </div>
  );
};

export default ApprovalDashboard;