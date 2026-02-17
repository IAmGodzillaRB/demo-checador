import React, { useState, useEffect } from 'react';
import { Badge, Dropdown, List, Typography, Button, Empty, Spin } from 'antd';
import { BellOutlined, CheckOutlined } from '@ant-design/icons';
import { useAuth } from '../../context/AuthContext';
import { notificationService, Notification } from '../../services/NotificationService';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/es';

dayjs.extend(relativeTime);
dayjs.locale('es');

const { Text } = Typography;

export const NotificationBell: React.FC = () => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [dropdownVisible, setDropdownVisible] = useState(false);

  // Cargar notificaciones
  const cargarNotificaciones = async () => {
    if (!user?.uid) return;
    
    setLoading(true);
    try {
      const [todasNotificaciones, contador] = await Promise.all([
        notificationService.obtenerNotificacionesUsuario(user.uid),
        notificationService.obtenerContadorNoLeidas(user.uid)
      ]);
      
      setNotifications(todasNotificaciones);
      setUnreadCount(contador);
    } catch (error) {
      console.error('Error al cargar notificaciones:', error);
    } finally {
      setLoading(false);
    }
  };

  // Marcar notificación como leída
  const marcarComoLeida = async (notificationId: string) => {
    try {
      await notificationService.marcarComoLeida(notificationId);
      await cargarNotificaciones(); // Recargar para actualizar contador
    } catch (error) {
      console.error('Error al marcar notificación como leída:', error);
    }
  };

  // Marcar todas como leídas
  const marcarTodasComoLeidas = async () => {
    if (!user?.uid) return;
    
    try {
      await notificationService.marcarTodasComoLeidas(user.uid);
      await cargarNotificaciones();
    } catch (error) {
      console.error('Error al marcar todas como leídas:', error);
    }
  };

  // Cargar notificaciones al montar el componente
  useEffect(() => {
    cargarNotificaciones();
    
    // Recargar cada 30 segundos
    const interval = setInterval(cargarNotificaciones, 30000);
    return () => clearInterval(interval);
  }, [user?.uid]);

  // Obtener icono según tipo de notificación
  const getNotificationIcon = (tipo: Notification['tipo']) => {
    const iconMap = {
      'SOLICITUD_CREADA': '📝',
      'SOLICITUD_APROBADA_JEFE': '✅',
      'SOLICITUD_RECHAZADA_JEFE': '❌',
      'SOLICITUD_PENDIENTE_RRHH': '⏳',
      'SOLICITUD_APROBADA_RRHH': '✅',
      'SOLICITUD_RECHAZADA_RRHH': '❌',
      'SOLICITUD_APROBADA_FINAL': '🎉',
      'SOLICITUD_RECHAZADA_FINAL': '❌'
    };
    return iconMap[tipo] || '📢';
  };

  // Obtener color según tipo
  const getNotificationColor = (tipo: Notification['tipo']) => {
    if (tipo.includes('APROBADA')) return '#52c41a';
    if (tipo.includes('RECHAZADA')) return '#ff4d4f';
    if (tipo.includes('PENDIENTE')) return '#faad14';
    return '#1890ff';
  };

  const dropdownContent = (
    <div className="w-80 max-h-96 overflow-hidden">
      {/* Header */}
      <div className="p-3 border-b border-gray-200 flex justify-between items-center">
        <Text strong>Notificaciones</Text>
        {unreadCount > 0 && (
          <Button 
            type="link" 
            size="small" 
            onClick={marcarTodasComoLeidas}
            icon={<CheckOutlined />}
          >
            Marcar todas como leídas
          </Button>
        )}
      </div>

      {/* Content */}
      <div className="max-h-80 overflow-y-auto">
        {loading ? (
          <div className="p-4 text-center">
            <Spin />
          </div>
        ) : notifications.length === 0 ? (
          <Empty 
            description="No hay notificaciones" 
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            className="py-8"
          />
        ) : (
          <List
            dataSource={notifications}
            renderItem={(notification) => (
              <List.Item
                className={`cursor-pointer hover:bg-gray-50 transition-colors ${
                  !notification.leida ? 'bg-blue-50 border-l-4 border-l-blue-500' : ''
                }`}
                onClick={() => !notification.leida && marcarComoLeida(notification.id!)}
              >
                <div className="w-full px-2">
                  <div className="flex items-start space-x-3">
                    <div 
                      className="text-lg flex-shrink-0 mt-1"
                      style={{ color: getNotificationColor(notification.tipo) }}
                    >
                      {getNotificationIcon(notification.tipo)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start">
                        <Text 
                          strong={!notification.leida}
                          className="text-sm"
                        >
                          {notification.titulo}
                        </Text>
                        {!notification.leida && (
                          <div className="w-2 h-2 bg-blue-500 rounded-full flex-shrink-0 ml-2 mt-1" />
                        )}
                      </div>
                      <Text 
                        className="text-xs text-gray-600 block mt-1"
                        style={{ 
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden'
                        }}
                      >
                        {notification.mensaje}
                      </Text>
                      <Text className="text-xs text-gray-400 block mt-1">
                        {notification.fechaCreacion ? 
                          dayjs(notification.fechaCreacion).fromNow() : 
                          'Hace un momento'
                        }
                      </Text>
                    </div>
                  </div>
                </div>
              </List.Item>
            )}
          />
        )}
      </div>

      {/* Footer */}
      {notifications.length > 0 && (
        <div className="p-3 border-t border-gray-200 text-center">
          <Button type="link" size="small">
            Ver todas las notificaciones
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <Dropdown
      overlay={dropdownContent}
      trigger={['click']}
      placement="bottomRight"
      visible={dropdownVisible}
      onVisibleChange={setDropdownVisible}
    >
      <div className="cursor-pointer p-2 hover:bg-gray-100 rounded-lg transition-colors">
        <Badge count={unreadCount} size="small" offset={[-2, 2]}>
          <BellOutlined 
            className="text-lg text-gray-600 hover:text-gray-800 transition-colors" 
          />
        </Badge>
      </div>
    </Dropdown>
  );
};
