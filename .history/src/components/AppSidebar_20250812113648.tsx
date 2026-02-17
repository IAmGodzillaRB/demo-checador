import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu } from 'antd';
import {
  DashboardOutlined,
  BankOutlined,
  UserOutlined,
  LogoutOutlined,
  CheckCircleOutlined,
  HistoryOutlined,
  EnvironmentOutlined,
  ScheduleOutlined,
  NotificationOutlined,
} from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';


// Extiende el tipo de usuario para incluir roles
type UserWithRoles = {
  roles?: string[];
  [key: string]: any;
};

const AppSidebar: React.FC<{
  collapsed: boolean;
  isMobile: boolean;
  onItemClick: () => void; 
}> = ({ collapsed, isMobile, onItemClick }) => {
  const { logout, user } = useAuth(); // Obtener el usuario del contexto
  const typedUser = user as UserWithRoles | undefined;
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/usuarios/login');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };

  // Definir los elementos del menú con iconos apropiados
  const menuItems = [
    {
      key: 'dashboard',
      icon: <DashboardOutlined className="text-lg" />,
      label: <Link to="/dashboard" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Dashboard</Link>,
    },
    
    {
      key: 'puestos',
      icon: <BankOutlined className="text-lg" />,
      label: <Link to="/dashboard/puestos" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Puestos</Link>,
    },
    {
      key: 'users',
      icon: <UserOutlined className="text-lg" />,
      label: <Link to="/dashboard/users" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Usuarios</Link>,
    },
    {
      key: 'attendance',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/attendance" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Verificar Asistencia</Link>,
    },
    {
      key: 'locations',
      icon: <EnvironmentOutlined className="text-lg" />,
      label: <Link to="/dashboard/locations" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Ubicaciones</Link>,
    },
    {
      key: 'asistencias',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/asistencias" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Control de Asistencias</Link>,
    },
    {
      key: 'asistenciasInventarios',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/asistencias-inventarios" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Control de Asistencias Inventarios</Link>,
    },
    {
      key: 'predefinedSchedules',
      icon: <ScheduleOutlined className="text-lg" />,
      label: <Link to="/dashboard/horarios" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Horarios</Link>,
    },
    {
      key: 'attendanceHistory',
      icon: <HistoryOutlined className="text-lg" />,
      label: <Link to="/dashboard/attendanceHistory" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Asistencias Marcadas</Link>,
    },
    {
      key: 'asistenciaCampo',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/asistencia-campo" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Asistencia de campo</Link>,
    },
    {
      key: 'solicitudesPapeleria',
      icon: <NotificationOutlined className="text-lg" />,
      label: <Link to="/dashboard/solicitudes-papeleria" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Solicitudes</Link>,
    },
    {
      key: 'jerarquia',
      icon: <NotificationOutlined className="text-lg" />,
      label: <Link to="/dashboard/jerarquia" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Control de Colaboradores</Link>,
    },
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
  Badge
} from 'antd';
import { 
  CheckOutlined, 
  CloseOutlined, 
  ClockCircleOutlined, 
  CommentOutlined,
  UserOutlined,
  CalendarOutlined,
  FileTextOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons';
import { Timestamp } from 'firebase/firestore';
import { auth } from '../services/firebaseConfig';
import { PermisosService } from '../services/PermisosService';
import { JerarquiaService } from '../services/JerarquiaService';
import { NotificacionesService } from '../services/NotificacionesService';
import { SolicitudPermiso, FlujoAprobacion } from '../types/solicitudPermiso';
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
    comentario: ''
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
    try {
      setLoading(true);
      let solicitudesData = await permisosService.obtenerSolicitudesPendientesAprobacion(userId);
      
      if (searchTerm) {
        solicitudesData = solicitudesData.filter(
          (s) =>
            s.tipo.toLowerCase().includes(searchTerm.toLowerCase()) ||
            s.motivo.toLowerCase().includes(searchTerm.toLowerCase())
        );
      }
      
      setSolicitudes(solicitudesData);
    } catch (error) {
      notification.error({
        message: 'Error al cargar solicitudes',
        description: String(error),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (solicitudId: string, accion: 'APROBADO' | 'RECHAZADO', comentario?: string) => {
    try {
      setLoading(true);
      await permisosService.procesarAprobacion(solicitudId, userId, accion, comentario);
      notification.success({ 
        message: `Solicitud ${accion.toLowerCase()} con éxito`,
        description: accion === 'APROBADO' ? 'La solicitud ha sido aprobada' : 'La solicitud ha sido rechazada'
      });
      await loadSolicitudesPendientes(); // Recargar lista
    } catch (error) {
      notification.error({ 
        message: 'Error al procesar solicitud', 
        description: String(error) 
      });
    } finally {
      setLoading(false);
      setComentarioModal({ visible: false, solicitudId: '', accion: 'APROBADO', comentario: '' });
    }
  };

  const mostrarModalComentario = (solicitudId: string, accion: 'APROBADO' | 'RECHAZADO') => {
    setComentarioModal({
      visible: true,
      solicitudId,
      accion,
      comentario: ''
    });
  };

  const obtenerNombreUsuario = (usuarioId: string): string => {
    const usuario = sortedActiveUsers.find(u => u.id === usuarioId);
    return usuario?.nombre || 'Usuario desconocido';
  };

  const formatearFecha = (fecha: string | Timestamp): string => {
    const date = fecha instanceof Timestamp ? fecha.toDate() : new Date(fecha);
    return date.toLocaleDateString('es-MX', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const obtenerColorEstado = (estado: string): string => {
    const colores = {
      'PENDIENTE': 'orange',
      'APROBADO': 'green',
      'RECHAZADO': 'red',
      'EN_REVISION': 'blue'
    };
    return colores[estado as keyof typeof colores] || 'default';
  };

  const obtenerDiasRestantes = (plazoMaximo?: string | Timestamp): number => {
    if (!plazoMaximo) return 0;
    const fechaLimite = plazoMaximo instanceof Timestamp ? plazoMaximo.toDate() : new Date(plazoMaximo);
    const ahora = new Date();
    const diferencia = Math.ceil((fechaLimite.getTime() - ahora.getTime()) / (1000 * 60 * 60 * 24));
    return diferencia;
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
                paso.estado === 'APROBADO' ? 'green' :
                paso.estado === 'RECHAZADO' ? 'red' :
                esActual ? 'blue' : 'gray'
              }
              dot={
                paso.estado === 'APROBADO' ? <CheckOutlined /> :
                paso.estado === 'RECHAZADO' ? <CloseOutlined /> :
                esUrgente ? <ExclamationCircleOutlined style={{ color: 'red' }} /> :
                <ClockCircleOutlined />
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

  const renderComentarios = (comentarios?: any[]) => {
    if (!comentarios || comentarios.length === 0) return null;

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
                  <Tag color="orange" size="small">Interno</Tag>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
    );
  };

  const calcularDiasPermiso = (fechaInicio: string | Timestamp, fechaFin: string | Timestamp): number => {
    const inicio = fechaInicio instanceof Timestamp ? fechaInicio.toDate() : new Date(fechaInicio);
    const fin = fechaFin instanceof Timestamp ? fechaFin.toDate() : new Date(fechaFin);
    return Math.ceil((fin.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  };

  return (
    <div>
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
              f => f.aprobadorId === userId && f.estado === 'PENDIENTE'
            );
            const diasPermiso = calcularDiasPermiso(solicitud.fechaInicio, solicitud.fechaFin);
            const esUrgente = miNivelAprobacion && obtenerDiasRestantes(miNivelAprobacion.plazoMaximo) <= 1;

            return (
              <List.Item className="p-0 mb-4">
                <Card
                  className={`w-full ${esUrgente ? 'border-red-300 shadow-red-100' : ''}`}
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
                      <Text type="secondary">Documentos:</Text>
                      <br />
                      <Space wrap>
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
                          Nivel {miNivelAprobacion?.nivel} de {solicitud.flujoAprobacion.length}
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
          }}
        />
      )}

      {/* Modal para comentarios */}
      <Modal
        title={`${comentarioModal.accion === 'APROBADO' ? 'Aprobar' : 'Rechazar'} Solicitud`}
        open={comentarioModal.visible}
        onOk={() => handleAction(
          comentarioModal.solicitudId,
          comentarioModal.accion,
          comentarioModal.comentario
        )}
        onCancel={() => setComentarioModal({ 
          visible: false, 
          solicitudId: '', 
          accion: 'APROBADO', 
          comentario: '' 
        })}
        confirmLoading={loading}
        okText={comentarioModal.accion === 'APROBADO' ? 'Aprobar' : 'Rechazar'}
        okButtonProps={{ 
          danger: comentarioModal.accion === 'RECHAZADO',
          className: comentarioModal.accion === 'APROBADO' ? 'bg-green-500 hover:bg-green-600 border-0' : ''
        }}
        cancelText="Cancelar"
      >
        <div className="py-4">
          <Text>
            {comentarioModal.accion === 'APROBADO' 
              ? 'Puedes agregar un comentario opcional:'
              : 'Por favor, explica el motivo del rechazo:'
            }
          </Text>
          <TextArea
            rows={4}
            value={comentarioModal.comentario}
            onChange={(e) => setComentarioModal(prev => ({
              ...prev,
              comentario: e.target.value
            }))}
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
    
  ];

  // Usar solo user.roles (array) para la lógica de menú
  const roles = Array.isArray(typedUser?.roles) ? typedUser.roles : [];

  const filteredMenuItems = menuItems.filter((item) => {
    if (roles.includes('admin')) return true;
    let show = false;
    if (roles.includes('editor')) {
      show = show || (item.key !== 'attendance' && item.key !== 'attendanceHistory' && item.key !== 'asistenciaCampo' && item.key !== 'solicitudesPapeleria'
      );
    }
    if (roles.includes('usuario')) {
      show = show || (item.key === 'attendance' || item.key === 'attendanceHistory' || item.key === 'solicitudesPapeleria');
    }
    if (roles.includes('usuario_campo')) {
      show = show || (item.key === 'asistenciaCampo' || item.key === 'solicitudesPapeleria');
    }
    return show;
  });

  return (
    <div
      className={`flex flex-col h-screen border-r border-blue-900 shadow-lg ${collapsed && !isMobile ? 'w-20' : 'w-64'
        }`}
      style={{
        position: isMobile ? 'fixed' : 'static',
        height: '100vh',
        zIndex: isMobile ? 50 : 1,
        transition: isMobile ? 'transform 0.3s ease-in-out' : 'width 0.3s ease-in-out',
        transform: isMobile && collapsed ? 'translateX(-100%)' : 'translateX(0)',
        backgroundColor: isMobile ? 'rgba(23, 37, 84, 0.98)' : 'rgb(23, 37, 84)',
      }}
    >
      {/* Logo con diseño profesional */}
      <div className="flex items-center justify-center p-6 border-b border-blue-900" style={{ backgroundColor: 'rgb(23, 37, 84)' }}>
        <div className="relative group">
          <div className="relative rounded-lg p-3 border border-blue-800" style={{ backgroundColor: 'rgb(30, 58, 138)' }}>
            <img
              src={collapsed && !isMobile ? "/Isotipo-blanco.png" : "/logo-blanco.png"}
              alt="Logo"
              className={`${collapsed && !isMobile ? "w-8 h-8" : "w-28"} transition-all duration-300 hover:scale-105 filter drop-shadow-sm`}
            />
          </div>
        </div>
        

      </div>

      {/* Menú con efectos modernos */}
      <Menu
        theme="dark"
        mode="inline"
        className="bg-transparent flex-1 border-none"
        inlineCollapsed={collapsed && !isMobile}
        items={filteredMenuItems}
        style={{
          background: 'transparent',
          border: 'none',
        }}
      />

      {/* Botón de cerrar sesión con diseño profesional */}
      <div className="p-4 border-t border-blue-900" style={{ backgroundColor: 'rgb(23, 37, 84)' }}>
        <button
          onClick={handleLogout}
          className="w-full bg-red-600 text-white font-semibold py-3 px-4 rounded-lg flex items-center justify-center hover:bg-red-700 transition-all duration-300 shadow-md hover:shadow-lg"
        >
          <LogoutOutlined className="text-lg" />
          {!collapsed && <span className="ml-2">Cerrar Sesión</span>}
        </button>
      </div>
    </div>
  );
};

export default AppSidebar;