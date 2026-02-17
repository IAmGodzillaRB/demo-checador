import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { Button, Form, Input, Spin } from 'antd';
import 'antd/dist/reset.css';
import logo from '../../public/logo.svg';
import { useAuth } from '../context/AuthContext'; // Importa useAuth

const Login = () => {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const auth = getAuth();
  const { user } = useAuth(); // Obtén el estado del usuario desde AuthContext

  useEffect(() => {
    if (user) {
      if (user.roles?.includes('usuario_campo')) {
        navigate('/dashboard/asistencia-campo');
      } else {
        navigate('/dashboard/attendance');
      }
    }
  }, [user, navigate]);

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);

    try {
      await signInWithEmailAndPassword(auth, email, password);
      // No necesitas redirigir aquí, el useEffect se encargará de eso
    } catch (error: any) {
      setLoading(false);
      if (error.code === 'auth/user-not-found') {
        setError('Correo electrónico no encontrado');
      } else if (error.code === 'auth/wrong-password') {
        setError('Contraseña incorrecta');
      } else {
        setError('Error al iniciar sesión. Por favor verifica tus datos e inténtalo de nuevo.');
      }
    }
  };

  return (
    <div className="flex justify-center items-center min-h-screen bg-gray-50">
      <div className="bg-white p-8 rounded-lg shadow-sm w-96 text-center border border-gray-100">
        {/* Logo */}
        <img
          src={logo}
          alt="Logo de la aplicación"
          className="w-24 h-24 mx-auto mb-6"
        />
        <h2 className="text-2xl font-bold text-gray-800 mb-2 tracking-tight">Bienvenido</h2>
        <p className="text-gray-500 text-sm mb-6">Accede a tu cuenta para continuar</p>
        {/* Mensajes de error mejorados */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-2 mb-4 text-sm animate-pulse">
            <span className="font-semibold">¡Error!</span> {error}
          </div>
        )}
        <Form onFinish={handleSubmit} layout="vertical" className="w-full">
          <Form.Item
            label={<span className="text-gray-700 font-medium">Correo electrónico</span>}
            name="email"
            rules={[{ required: true, message: 'Por favor ingresa tu correo electrónico' }]}
          >
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border-gray-200 focus:border-blue-400 focus:ring-1 focus:ring-blue-200"
              autoFocus
            />
          </Form.Item>
          <Form.Item
            label={<span className="text-gray-700 font-medium">Contraseña</span>}
            name="password"
            rules={[{ required: true, message: 'Por favor ingresa tu contraseña' }]}
          >
            <Input.Password
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border-gray-200 focus:border-blue-400 focus:ring-1 focus:ring-blue-200"
            />
          </Form.Item>
          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              disabled={loading}
              className="w-full bg-blue-500 hover:bg-blue-600 rounded-lg font-semibold text-base py-2 transition-all duration-200 shadow-md"
            >
              {loading ? <Spin size="small" /> : 'Iniciar sesión'}
            </Button>
          </Form.Item>
        </Form>
        {/* Footer minimalista dentro de la card */}
        <footer className="mt-6 w-full flex flex-col items-center text-xs text-gray-400 select-none">
          <div>© {new Date().getFullYear()} Contagramm. Todos los derechos reservados.</div>
          <div className="mt-1">¿Problemas? <a href="mailto:soporte@contagramm.com" className="underline hover:text-blue-500">Contacta soporte</a></div>
        </footer>
      </div>
    </div>
  );
};

export default Login;