import React, { useEffect, useState, useRef } from 'react';
import { notification, Button, Space } from 'antd';
import { ReloadOutlined, CloseOutlined, DownloadOutlined } from '@ant-design/icons';

const PWAUpdateSimple: React.FC = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const hasShownNotification = useRef(false);
  const lastNotificationTime = useRef(0);
  const updateProcessed = useRef(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(reg => {
        
        // Solo verificar si hay un service worker esperando AL INICIO
        if (reg.waiting && !updateProcessed.current) {
          console.log('🔄 Service worker esperando activación (inicial)');
          showUpdateNotification();
        }

        // Escuchar por NUEVOS service workers (no los existentes)
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (newWorker && !updateProcessed.current) {
            console.log('🔄 Nuevo service worker encontrado');
            
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && 
                  navigator.serviceWorker.controller && 
                  !updateProcessed.current) {
                console.log('🔄 Nueva versión instalada y lista');
                showUpdateNotification();
              }
            });
          }
        });
      });

      // Limpiar el flag cuando cambia el controller (después de actualizar)
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        console.log('🔄 Service worker controller cambió');
        updateProcessed.current = false;
        hasShownNotification.current = false;
      });
    }
  }, []);

  const showUpdateNotification = () => {
    const now = Date.now();
    
    // Evitar mostrar múltiples notificaciones muy seguidas
    if (hasShownNotification.current || 
        (now - lastNotificationTime.current < 10000) || // 10 segundos mínimo
        updateProcessed.current) {
      console.log('🔄 Notificación ignorada (ya mostrada o muy reciente)');
      return;
    }

    hasShownNotification.current = true;
    lastNotificationTime.current = now;
    setUpdateAvailable(true);
  };

  useEffect(() => {
    if (updateAvailable && !updateProcessed.current) {
      const key = 'pwa-update-simple';
      
      notification.open({
        key,
        message: '🎉 Nueva versión disponible',
        description: 'Se ha detectado una nueva versión de la aplicación.',
        duration: 0,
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
                if (updateProcessed.current) return;
                
                setIsUpdating(true);
                updateProcessed.current = true;
                
                console.log('🔄 Procesando actualización...');
                
                // Activar el service worker esperando
                if ('serviceWorker' in navigator) {
                  try {
                    const registration = await navigator.serviceWorker.ready;
                    if (registration.waiting) {
                      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
                    }
                  } catch (error) {
                    console.error('Error al activar SW:', error);
                  }
                }
                
                // Cerrar notificación y recargar
                notification.destroy(key);
                
                setTimeout(() => {
                  window.location.reload();
                }, 300);
              }}
            >
              Actualizar
            </Button>
            <Button 
              size="small"
              icon={<CloseOutlined />}
              onClick={() => {
                notification.destroy(key);
                setUpdateAvailable(false);
                hasShownNotification.current = false;
                // NO marcar como procesado para permitir futuras actualizaciones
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
  }, [updateAvailable, isUpdating]);

  return null;
};

export default PWAUpdateSimple;
