import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { Button, Form, Input, Spin } from 'antd';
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
    <div className="min-h-screen bg-white text-gray-900">
      <div className="max-w-7xl mx-auto p-8">
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
          <div className="w-full max-w-md card bg-white">
            {/* Logo */}
            <img
              src={logo}
              alt="Logo de la aplicación"
              className="w-20 h-20 mx-auto mb-6"
            />
            <h1 className="text-center mb-2">Bienvenido</h1>
            <p className="text-center text-sm text-gray-500 mb-8">Accede a tu cuenta para continuar</p>

            {/* Mensajes de error mejorados */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 mb-6 text-sm">
                <span className="font-semibold">¡Error!</span> {error}
              </div>
            )}
            
            <Form onFinish={handleSubmit} layout="vertical" className="w-full" requiredMark={false}>
              <Form.Item
                label={<span className="text-xs font-medium tracking-wider uppercase text-gray-500">Correo electrónico</span>}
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
                  className="input"
                  placeholder="tu@correo.com"
                  autoFocus
                  disabled={loading}
                />
              </Form.Item>
              
              <Form.Item
                label={<span className="text-xs font-medium tracking-wider uppercase text-gray-500">Contraseña</span>}
                name="password"
                rules={[{ required: true, message: 'Por favor ingresa tu contraseña' }]}
              >
                <Input.Password
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input"
                  placeholder="••••••••"
                  disabled={loading}
                />
              </Form.Item>
              
              <Form.Item>
                <Button
                  type="primary"
                  htmlType="submit"
                  disabled={loading}
                  className="w-full btn-primary"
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
              <div> {new Date().getFullYear()} Contagramm. Todos los derechos reservados.</div>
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
      </div>
    </div>
  );
};

export default Login;