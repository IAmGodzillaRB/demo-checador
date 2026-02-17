import { useState, useEffect } from 'react';

interface PWAUpdateState {
  needRefresh: boolean;
  offlineReady: boolean;
  updateSW: () => Promise<void>;
}

export const usePWAUpdate = (): PWAUpdateState => {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [updateSW, setUpdateSW] = useState<() => Promise<void>>(() => async () => {});

  useEffect(() => {
    // Verificar si el módulo virtual está disponible
    const loadPWARegister = async () => {
      try {
        // Importación dinámica para evitar errores de TypeScript
        const pwaModule = await import('virtual:pwa-register');
        const { registerSW } = pwaModule;
        
        const updateServiceWorker = registerSW({
          onNeedRefresh() {
            console.log('🔄 Nueva versión disponible');
            setNeedRefresh(true);
          },
          onOfflineReady() {
            console.log('✅ Aplicación lista para funcionar offline');
            setOfflineReady(true);
          },
          onRegistered(registration: ServiceWorkerRegistration | undefined) {
            console.log('✅ Service Worker registrado:', registration);
            
            // Solo verificar actualizaciones en producción y con menos frecuencia
            if (registration && process.env.NODE_ENV === 'production') {
              setInterval(() => {
                console.log('🔍 Verificando actualizaciones...');
                registration.update();
              }, 300000); // 5 minutos en producción
            } else if (registration && process.env.NODE_ENV === 'development') {
              // En desarrollo, verificar cada 2 minutos
              setInterval(() => {
                registration.update();
              }, 120000);
            }
          },
          onRegisterError(error: any) {
            console.error('❌ Error al registrar Service Worker:', error);
          },
        });

        setUpdateSW(() => updateServiceWorker);
      } catch (error) {
        console.warn('PWA register no disponible:', error);
        
        // Fallback simple: solo recargar cuando se solicite
        setUpdateSW(() => async () => {
          window.location.reload();
        });
      }
    };

    loadPWARegister();
  }, []);

  return {
    needRefresh,
    offlineReady,
    updateSW,
  };
};
