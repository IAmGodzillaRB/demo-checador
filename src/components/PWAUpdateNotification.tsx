import React, { useState, useRef } from 'react';
import { notification, Button, Space } from 'antd';
import { ReloadOutlined, CloseOutlined, DownloadOutlined } from '@ant-design/icons';
import { usePWAUpdate } from '../hooks/usePWAUpdate';

const PWAUpdateNotification: React.FC = () => {
  const { needRefresh, offlineReady, updateSW } = usePWAUpdate();
  const [isUpdating, setIsUpdating] = useState(false);
  const [hasShownNotification, setHasShownNotification] = useState(false);
  const lastUpdateTime = useRef<number>(0);

  React.useEffect(() => {
    if (needRefresh && !hasShownNotification) {
      // Evitar mostrar notificaciones muy frecuentes (menos de 5 minutos)
      const now = Date.now();
      if (now - lastUpdateTime.current < 5 * 60 * 1000) {
        console.log('🔄 Actualización detectada pero ignorada (muy reciente)');
        return;
      }
      
      lastUpdateTime.current = now;
      setHasShownNotification(true);
      
      const key = 'pwa-update';
      
      notification.open({
        key,
        message: '🎉 Nueva versión disponible',
        description: 'Hay una nueva versión de la aplicación disponible. ¿Deseas actualizar ahora?',
        duration: 0, // No se cierra automáticamente
        placement: 'topRight',
        icon: <DownloadOutlined style={{ color: '#1890ff' }} />,
        btn: (
          <Space>
            <Button 
              type="primary" 
              size="small"
              loading={isUpdating}
              icon={<ReloadOutlined />}
              onClick={async () => {
                setIsUpdating(true);
                try {
                  await updateSW();
                  notification.destroy(key);
                  // Recargar la página después de actualizar
                  window.location.reload();
                } catch (error) {
                  console.error('Error al actualizar:', error);
                  setIsUpdating(false);
                }
              }}
            >
              Actualizar
            </Button>
            <Button 
              size="small"
              icon={<CloseOutlined />}
              onClick={() => {
                notification.destroy(key);
                setHasShownNotification(false); // Permitir mostrar la próxima actualización real
              }}
            >
              Más tarde
            </Button>
          </Space>
        ),
        style: {
          backgroundColor: '#f6ffed',
          border: '1px solid #b7eb8f',
        },
        onClose: () => {
          setHasShownNotification(false); // Reset cuando se cierra automáticamente
        }
      });
    }
  }, [needRefresh, updateSW, isUpdating, hasShownNotification]);

  React.useEffect(() => {
    if (offlineReady) {
      notification.success({
        message: '✅ Aplicación lista',
        description: 'La aplicación está lista para funcionar sin conexión.',
        duration: 3,
        placement: 'bottomRight',
      });
    }
  }, [offlineReady]);

  return null; // Este componente no renderiza nada visible
};

export default PWAUpdateNotification;
