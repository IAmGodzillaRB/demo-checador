import React, { useEffect, useState } from 'react';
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
} from '@ant-design/icons';
import { Timestamp } from 'firebase/firestore';
import { auth } from '../services/firebaseConfig';
import { PermisosService } from '../services/PermisosService';
import { JerarquiaService } from '../services/JerarquiaService';
import { NotificacionesService } from '../services/NotificacionesService';
import { SolicitudPermiso, FlujoAprobacion, ComentarioSolicitud } from '../types/solicitudPermiso';
import { useUsersManagement } from '../hooks/useUsers';

const { TextArea } = Input;
const { Text, Title } = Typography;
const { Panel } = Collapse;

interface ApprovalDashboardProps {
  searchTerm?: string;
}

const ApprovalDashboard: React.FC<ApprovalDashboardProps> = ({ searchTerm = '' }) => {
  const [solicitudes, setSolicitudes] = useState<SolicitudPermiso[]>([]);
  const [loading, setLoading] = useState(false);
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

  useEffect(() => {
    if (!userId) {
      notification.error({
        message: 'Error',
        description: 'No hay usuario autenticado',
      });
      return;
    }

    loadSolicitudesPendientes();
  }, [searchTerm, userId]);

  const loadSolicitudesPendientes = async () => {
    if (!userId) return;

    try {
      setLoading(true);
      let solicitudesData = await permisosService.obtenerSolicitudesPendientesAprobacion(userId);

      // Filtrar por búsqueda
      if (searchTerm.trim()) {
        solicitudesData = solicitudesData.filter(
          (s) =>
            s.tipo.toLowerCase().includes(searchTerm.toLowerCase()) ||
            s.motivo.toLowerCase().includes(searchTerm.toLowerCase())
        );
      }

      setSolicitudes(solicitudesData);
    } catch (error) {
      console.error('Error al cargar solicitudes pendientes:', error);
      notification.error({
        message: 'Error al cargar solicitudes',
        description: 'No se pudieron cargar las solicitudes pendientes.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (
    solicitudId: string,
    accion: 'APROBADO' | 'RECHAZADO',
    comentario?: string
  ) => {
    try {
      setLoading(true);
      // Aquí se procesa la aprobación y se guarda el comentario
      await permisosService.procesarAprobacion(solicitudId, userId, accion, comentario);

      notification.success({
        message: `Solicitud ${accion.toLowerCase()} con éxito`,
        description:
          accion === 'APROBADO'
            ? 'La solicitud ha sido aprobada y pasa al siguiente nivel.'
            : 'La solicitud ha sido rechazada.',
      });

      // Recargar para ver cambios
      await loadSolicitudesPendientes();
    } catch (error) {
      notification.error({
        message: 'Error al procesar solicitud',
        description: String(error),
      });
    } finally {
      setLoading(false);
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
    return (
      <Timeline size="small" className="mt-4">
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
                    <Tag color={esUrgente ? 'red' : 'orange'} size="small">
                      {diasRestantes} día{diasRestantes !== 1 ? 's' : ''} restante{diasRestantes !== 1 ? 's' : ''}
                    </Tag>
                  )}
                  {paso.estado === 'PENDIENTE' && diasRestantes <= 0 && (
                    <Tag color="red" size="small">
                      VENCIDO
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
                    <div>
                      <Text type="secondary" className="text-xs">
                        {formatearFecha(paso.fechaAccion)}
                      </Text>
                    </div>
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
          <Card key={index} size="small" className="mb-2">
            <div className="flex items-start space-x-2">
              <Avatar size="small" icon={<UserOutlined />} />
              <div className="flex-1">
                <div className="flex justify-between items-start">
                  <Text strong>{obtenerNombreUsuario(comentario.usuarioId)}</Text>
                  <Text type="secondary" className="text-xs">
                    {formatearFecha(comentario.fecha)}
                  </Text>
                </div>
                <Text>{comentario.comentario}</Text>
                {comentario.esInterno && (
                  <Tag color="orange" size="small" className="mt-1">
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

  return (
    <div>
      {/* Cabecera */}
      <div className="mb-4 flex justify-between items-center">
        <div>
          <Title level={4}>Solicitudes Pendientes de Aprobación</Title>
          <Text type="secondary">
            {solicitudes.length} solicitud{solicitudes.length !== 1 ? 'es' : ''} pendiente{solicitudes.length !== 1 ? 's' : ''}
          </Text>
        </div>
        <Button
          icon={<ClockCircleOutlined />}
          onClick={loadSolicitudesPendientes}
          loading={loading}
        >
          Actualizar
        </Button>
      </div>

      {/* Lista o mensaje vacío */}
      {solicitudes.length === 0 ? (
        <Card>
          <div className="text-center py-8">
            <CheckOutlined className="text-4xl text-green-500 mb-4" />
            <Title level={4}>¡Todo al día!</Title>
            <Text type="secondary">No tienes solicitudes pendientes de aprobación.</Text>
          </div>
        </Card>
      ) : (
        <List
          dataSource={solicitudes}
          loading={loading}
          renderItem={(solicitud) => {
            const miNivelAprobacion = solicitud.flujoAprobacion.find(
              (f) => f.aprobadorId === userId && f.estado === 'PENDIENTE'
            );
            const diasPermiso = calcularDiasPermiso(solicitud.fechaInicio, solicitud.fechaFin);
            const esUrgente = miNivelAprobacion && obtenerDiasRestantes(miNivelAprobacion.plazoMaximo) <= 1;

            return (
              <List.Item className="p-0 mb-4" key={solicitud.id}>
                <Card
                  className={esUrgente ? 'border-2 border-red-200 shadow-sm' : ''}
                  title={
                    <div className="flex justify-between items-start">
                      <div>
                        <Space>
                          <Badge
                            status={esUrgente ? 'error' : 'processing'}
                            text={
                              <Text strong className="text-lg">
                                {solicitud.tipo.replace('_', ' ')} - {obtenerNombreUsuario(solicitud.usuarioSolicitanteId)}
                              </Text>
                            }
                          />
                        </Space>
                        {esUrgente && (
                          <Tag color="red" className="ml-2">
                            URGENTE
                          </Tag>
                        )}
                      </div>
                      <Tag color={obtenerColorEstado(solicitud.estado)}>
                        {solicitud.estado.replace('_', ' ')}
                      </Tag>
                    </div>
                  }
                  extra={
                    miNivelAprobacion && (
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
                    )
                  }
                >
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

                  <Collapse ghost>
                    <Panel
                      header="Ver Flujo de Aprobación"
                      key="flujo"
                      extra={
                        <Tag color="blue">
                          Nivel {miNivelAprobacion?.nivel || '—'} de {solicitud.flujoAprobacion.length}
                        </Tag>
                      }
                    >
                      {renderFlujoAprobacion(solicitud.flujoAprobacion, solicitud)}
                    </Panel>

                    {/* Mostrar comentarios */}
                    {solicitud.comentarios && solicitud.comentarios.length > 0 && (
                      <Panel header="Comentarios" key="comentarios">
                        {renderComentarios(solicitud.comentarios)}
                      </Panel>
                    )}
                  </Collapse>
                </Card>
              </List.Item>
            );
          }}
        />
      )}

      {/* Modal de comentario */}
      <Modal
        title={`${comentarioModal.accion === 'APROBADO' ? 'Aprobar' : 'Rechazar'} Solicitud`}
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
        confirmLoading={loading}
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
                ? 'Comentario opcional...'
                : 'Motivo del rechazo...'
            }
            className="mt-3"
          />
          {comentarioModal.accion === 'RECHAZADO' && !comentarioModal.comentario && (
            <Text type="secondary" className="text-xs mt-1">
              * Es recomendable proporcionar una explicación para ayudar al solicitante.
            </Text>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default ApprovalDashboard;