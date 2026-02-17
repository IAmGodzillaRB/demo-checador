import React, { useEffect } from 'react';

const PWAUpdateDisabled: React.FC = () => {
  useEffect(() => {
    // Desregistrar TODOS los service workers activos
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then(registrations => {
        console.log(`🔄 Encontrados ${registrations.length} service workers, desregistrando...`);
        
        registrations.forEach(registration => {
          registration.unregister().then(success => {
            if (success) {
              console.log('✅ Service worker desregistrado exitosamente');
            } else {
              console.log('❌ Error al desregistrar service worker');
            }
          });
        });
        
        // Limpiar cache también
        if ('caches' in window) {
          caches.keys().then(cacheNames => {
            console.log(`🧹 Limpiando ${cacheNames.length} caches...`);
            cacheNames.forEach(cacheName => {
              caches.delete(cacheName);
            });
          });
        }
      });
    }
    
    console.log('🔄 PWA Updates deshabilitadas y service workers limpiados');
  }, []);

  return null;
};

export default PWAUpdateDisabled;
