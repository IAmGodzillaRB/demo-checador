import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../services/firebaseConfig';
import { useAuth } from '../context/AuthContext';

export const useNotifications = () => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Solicitar permisos de notificación
  const requestNotificationPermission = async () => {
    if ('Notification' in window) {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    }
    return false;
  };

  // Mostrar notificación push
  const showNotification = (title, options = {}) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      const notification = new Notification(title, {
        icon: '/logo192.png', // Icono de tu app
        badge: '/logo192.png',
        tag: 'solicitud-nueva',
        requireInteraction: true,
        ...options
      });

      // Manejar clic en la notificación
      notification.onclick = () => {
        window.focus();
        notification.close();
        // Aquí podrías navegar a la página de solicitudes
        window.location.href = '/dashboard/solicitudes-papeleria';
      };

      return notification;
    }
  };

  // Listener para nuevas solicitudes
  useEffect(() => {
    if (!user) return;

    console.log('🔔 Iniciando listener de notificaciones para:', user.nombre);
    
    const q = query(
      collection(db, "solicitudes"),
      where("destinatarioNombre", "==", user.nombre),
      where("estado", "==", "pendiente")
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const solicitud = change.doc.data();
          console.log('🔔 Nueva solicitud recibida:', solicitud);
          
          // Mostrar notificación push
          showNotification(
            '📋 Nueva Solicitud Recibida',
            {
              body: `${solicitud.articuloNombre} (x${solicitud.cantidad}) - Solicitado por: ${solicitud.solicitanteNombre}`,
              data: { solicitudId: change.doc.id }
            }
          );

          // Actualizar contador
          setUnreadCount(prev => prev + 1);
        }
      });
    });

    return () => {
      console.log('🔔 Limpiando listener de notificaciones');
      unsubscribe();
    };
  }, [user]);

  return {
    notifications,
    unreadCount,
    requestNotificationPermission,
    showNotification
  };
}; 