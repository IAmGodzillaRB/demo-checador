import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { Button, Form, Input, Spin } from 'antd';
import 'antd/dist/reset.css';
import logo from '../../public/logo.svg';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types/User';

const Login = () => {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const auth = getAuth();
  const { user } = useAuth();

  // Función para determinar la ruta inicial según el rol del usuario
  const getInitialRoute = (userRoles: UserRole[]): string => {
    // Prioridad de roles para redirección
    if (userRoles.includes('administrador') || userRoles.includes('admin')) {
      return '/dashboard'; // Dashboard principal para admins
    }
    
    if (userRoles.includes('recursos_humanos')) {
      return '/dashboard'; // Dashboard para RH
    }
    
    if (userRoles.includes('jefe')) {
      return '/dashboard/attendance'; // Verificar asistencia para jefes
    }
    
    if (userRoles.includes('usuario_campo')) {
      return '/dashboard/asistencia-campo'; // Asistencia de campo
    }
    
    if (userRoles.includes('usuario')) {
      return '/dashboard/attendance'; // Verificar asistencia normal
    }
    
    // Fallback por defecto
    return '/dashboard/attendance';
  };

  useEffect(() => {
    if (user && user.roles) {
      const initialRoute = getInitialRoute(user.roles as UserRole[]);
      navigate(initialRoute);
    }
  }, [user, navigate]);

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);

    try {
      await signInWithEmailAndPassword(auth, email, password);
      // El useEffect se encargará de la redirección
    } catch (error: any) {
      setLoading(false);
      
      // Manejo mejorado de errores
      let errorMessage = 'Error al iniciar sesión. Por favor verifica tus datos e inténtalo de nuevo.';
      
      switch (error.code) {
        case 'auth/user-not-found':
          errorMessage = 'No existe una cuenta con este correo electrónico';
          break;
        case 'auth/wrong-password':
          errorMessage = 'La contraseña es incorrecta';
          break;
        case 'auth/invalid-email':
          errorMessage = 'El formato del correo electrónico no es válido';
          break;
        case 'auth/user-disabled':
          errorMessage = 'Esta cuenta ha sido deshabilitada. Contacta al administrador';
          break;
        case 'auth/too-many-requests':
          errorMessage = 'Demasiados intentos fallidos. Intenta de nuevo más tarde';
          break;
        case 'auth/network-request-failed':
          errorMessage = 'Error de conexión. Verifica tu conexión a internet';
          break;
        default:
          console.error('Error de autenticación:', error);
      }
      
      setError(errorMessage);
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
            rules={[
              { required: true, message: 'Por favor ingresa tu correo electrónico' },
              { type: 'email', message: 'Ingresa un correo electrónico válido' }
            ]}
          >
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border-gray-200 focus:border-blue-400 focus:ring-1 focus:ring-blue-200"
              placeholder="tu@correo.com"
              autoFocus
              disabled={loading}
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
              placeholder="••••••••"
              disabled={loading}
            />
          </Form.Item>
          
          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              disabled={loading}
              className="w-full bg-blue-500 hover:bg-blue-600 rounded-lg font-semibold text-base py-2 transition-all duration-200 shadow-md"
            >
              {loading ? (
                <>
                  <Spin size="small" className="mr-2" /> 
                  Iniciando sesión...
                </>
              ) : (
                'Iniciar sesión'
              )}
            </Button>
          </Form.Item>
        </Form>
        
        {/* Footer minimalista dentro de la card */}
        <footer className="mt-6 w-full flex flex-col items-center text-xs text-gray-400 select-none">
          <div>© {new Date().getFullYear()} Contagramm. Todos los derechos reservados.</div>
          <div className="mt-1">
            ¿Problemas? {' '}
            <a 
              href="mailto:soporte@contagramm.com" 
              className="underline hover:text-blue-500 transition-colors"
            >
              Contacta soporte
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default Login;