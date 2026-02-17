import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getAuth, confirmPasswordReset } from 'firebase/auth';
import { Input, Button, notification } from 'antd';

const SetPasswordPage: React.FC = () => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const oobCode = queryParams.get('oobCode'); // Código del enlace de restablecimiento

  const handleSubmit = async () => {
    if (!oobCode) {
      notification.error({ message: 'Error', description: 'Enlace inválido.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      notification.error({ message: 'Error', description: 'Las contraseñas no coinciden.' });
      return;
    }
    if (newPassword.length < 6) {
      notification.error({ message: 'Error', description: 'La contraseña debe tener al menos 6 caracteres.' });
      return;
    }

    setLoading(true);
    try {
      const auth = getAuth();
      await confirmPasswordReset(auth, oobCode, newPassword);
      notification.success({ message: 'Éxito', description: 'Contraseña configurada correctamente. Ahora puedes iniciar sesión.' });
      // Redirigir al login
      window.location.href = '/usuarios/login';
    } catch (error: any) {
      notification.error({ message: 'Error', description: error.message || 'Error al configurar la contraseña.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 400, margin: '50px auto', textAlign: 'center' }}>
      <h2>Configurar Contraseña</h2>
      <Input.Password
        placeholder="Nueva contraseña"
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        style={{ marginBottom: 16 }}
      />
      <Input.Password
        placeholder="Confirmar contraseña"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        style={{ marginBottom: 16 }}
      />
      <Button type="primary" onClick={handleSubmit} loading={loading} disabled={loading}>
        Guardar Contraseña
      </Button>
    </div>
  );
};

export default SetPasswordPage;