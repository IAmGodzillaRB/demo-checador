import React, { useEffect } from 'react';
import { notification, Button, Space } from 'antd';
import { ReloadOutlined, CloseOutlined, DownloadOutlined } from '@ant-design/icons';

const PWAUpdateMinimal: React.FC = () => {
  useEffect(() => {
    // Solo en producción
    if (process.env.NODE_ENV !== 'production') {
      return;
    }

    let hasShownUpdate = false;
    let isProcessingUpdate = false;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(registration => {
        // Solo verificar UNA VEZ al cargar la página
        if (registration.waiting && !hasShownUpdate) {
          console.log('🔄 Actualización disponible al cargar');
          showUpdateNotification();
        }

        // Escuchar solo por nuevas instalaciones
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker && !hasShownUpdate) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && 
                  navigator.serviceWorker.controller && 
                  !hasShownUpdate) {
                console.log('🔄 Nueva versión instalada');
                showUpdateNotification();
              }
            });
          }
        });
      });
    }

    function showUpdateNotification() {
      if (hasShownUpdate || isProcessingUpdate) {
        return;
      }
      
      hasShownUpdate = true;
      const key = 'pwa-update-minimal';
      
      notification.open({
        key,
        message: '🎉 Nueva versión disponible',
        description: 'Hay una actualización disponible para la aplicación.',
        duration: 0,
        placement: 'topRight',
        icon: <DownloadOutlined style={{ color: '#1890ff' }} />,
        btn: (
          <Space>
            <Button 
              type="primary" 
              size="small"
              icon={<ReloadOutlined />}
              onClick={() => {
                if (isProcessingUpdate) return;
                isProcessingUpdate = true;
                
                notification.destroy(key);
                
                // Simple reload - let the browser handle SW updates
                window.location.reload();
              }}
            >
              Actualizar
            </Button>
            <Button 
              size="small"
              icon={<CloseOutlined />}
              onClick={() => {
                notification.destroy(key);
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
      });
    }
  }, []);

  return null;
};

export default PWAUpdateMinimal;
