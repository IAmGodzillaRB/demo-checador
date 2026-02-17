import React, { useEffect, useRef } from 'react';
import { message } from 'antd';
import { usePWAUpdate } from '../hooks/usePWAUpdate';

const PWAAutoUpdate: React.FC = () => {
  const { needRefresh, offlineReady, updateSW } = usePWAUpdate();
  const hasShownMessages = useRef({
    needRefresh: false,
    offlineReady: false
  });

  // Manejar cuando se necesita actualizar
  useEffect(() => {
    if (needRefresh && !hasShownMessages.current.needRefresh) {
      console.log('🔄 Nueva versión detectada, actualizando automáticamente...');
      
      // Solo mostrar mensaje en producción y una sola vez
      if (process.env.NODE_ENV === 'production') {
        message.info('Nueva versión disponible, actualizando...', 2);
        hasShownMessages.current.needRefresh = true;
        
        // Actualizar después de un pequeño delay
        setTimeout(() => {
          updateSW();
        }, 2000);
      } else {
        // En desarrollo, actualizar silenciosamente
        setTimeout(() => {
          updateSW();
        }, 1000);
      }
    }
  }, [needRefresh, updateSW]);

  // Manejar cuando está listo offline
  useEffect(() => {
    if (offlineReady && !hasShownMessages.current.offlineReady) {
      console.log('✅ Aplicación lista para funcionar offline');
      
      // Solo mostrar una vez el mensaje offline en producción
      if (process.env.NODE_ENV === 'production') {
        message.success('Aplicación disponible offline', 2);
        hasShownMessages.current.offlineReady = true;
      }
    }
  }, [offlineReady]);

  return null;
};

export default PWAAutoUpdate;
