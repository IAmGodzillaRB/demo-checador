import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu } from 'antd';
import {
  DashboardOutlined,
  BankOutlined,
  UserOutlined,
  LogoutOutlined,
  CheckCircleOutlined,
  HistoryOutlined,
  EnvironmentOutlined,
  ScheduleOutlined,
  NotificationOutlined,
  CrownOutlined,
  TeamOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';

// Tipos de roles compatibles con tu estructura actual
type UserRole = 
  | 'administrador'
  | 'jefe'
  | 'recursos_humanos' 
  | 'editor'
  | 'usuario'
  | 'usuario_campo'
  | 'admin'; // Compatibilidad

// Extiende el tipo de usuario para incluir roles
type UserWithRoles = {
  roles?: UserRole[];
  rol?: string; // Campo legacy
  [key: string]: any;
};

const AppSidebar: React.FC<{
  collapsed: boolean;
  isMobile: boolean;
  onItemClick: () => void; 
}> = ({ collapsed, isMobile, onItemClick }) => {
  const { logout, user } = useAuth();
  const typedUser = user as UserWithRoles | undefined;
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/usuarios/login');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };

  // Definir los elementos del menú con iconos apropiados y control de acceso por roles
  const menuItems = [
    {
      key: 'dashboard',
      icon: <DashboardOutlined className="text-lg" />,
      label: <Link to="/dashboard" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Dashboard</Link>,
      roles: ['administrador', 'jefe', 'recursos_humanos', 'editor', 'usuario', 'usuario_campo'], // Todos pueden ver dashboard
    },
    
    // Gestión administrativa - Solo administrador y editor
    {
      key: 'puestos',
      icon: <BankOutlined className="text-lg" />,
      label: <Link to="/dashboard/puestos" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Puestos</Link>,
      roles: ['administrador', 'editor', 'admin'] as UserRole[],
    },
    {
      key: 'users',
      icon: <UserOutlined className="text-lg" />,
      label: <Link to="/dashboard/users" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Usuarios</Link>,
      roles: ['administrador', 'editor', 'admin'] as UserRole[],
    },
    {
      key: 'locations',
      icon: <EnvironmentOutlined className="text-lg" />,
      label: <Link to="/dashboard/locations" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Ubicaciones</Link>,
      roles: ['administrador', 'editor', 'admin'] as UserRole[],
    },
    {
      key: 'predefinedSchedules',
      icon: <ScheduleOutlined className="text-lg" />,
      label: <Link to="/dashboard/horarios" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Horarios</Link>,
      roles: ['administrador', 'editor', 'admin'] as UserRole[],
    },

    // Control de asistencias - Administrador, editor y jefe
    {
      key: 'asistencias',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/asistencias" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Control de Asistencias</Link>,
      roles: ['administrador', 'editor', 'jefe', 'admin'] as UserRole[],
    },
    {
      key: 'asistenciasInventarios',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/asistencias-inventarios" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Control de Asistencias Inventarios</Link>,
      roles: ['administrador', 'editor', 'jefe', 'admin'] as UserRole[],
    },

    // Registro de asistencias - Usuarios finales
    {
      key: 'attendance',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/attendance" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Verificar Asistencia</Link>,
      roles: ['usuario'] as UserRole[],
    },
    {
      key: 'attendanceHistory',
      icon: <HistoryOutlined className="text-lg" />,
      label: <Link to="/dashboard/attendanceHistory" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Asistencias Marcadas</Link>,
      roles: ['usuario', 'administrador', 'editor', 'jefe', 'admin'] as UserRole[], // Los supervisores también pueden ver históricos
    },
    {
      key: 'asistenciaCampo',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/asistencia-campo" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Asistencia de Campo</Link>,
      roles: ['usuario_campo'] as UserRole[],
    },

    // Gestión de colaboradores - Jefe y superiores
    {
      key: 'jerarquia',
      icon: <TeamOutlined className="text-lg" />,
      label: <Link to="/dashboard/jerarquia" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Control de Colaboradores</Link>,
      roles: ['administrador', 'jefe', 'admin'] as UserRole[],
    },

    // Sistema de permisos - Flujo completo
    {
      key: 'permisos',
      icon: <NotificationOutlined className="text-lg" />,
      label: <Link to="/dashboard/permisos" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Mis Permisos</Link>,
      roles: ['usuario', 'usuario_campo'] as UserRole[], // Solo empleados regulares pueden solicitar
    },
    {
      key: 'solicitudesPermisos',
      icon: <CrownOutlined className="text-lg" />,
      label: <Link to="/dashboard/solicitudes-permisos" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Aprobar Permisos</Link>,
      roles: ['jefe', 'administrador', 'admin'] as UserRole[], // Jefes aprueban, administradores supervisan
    },
    {
      key: 'permisosAprobados',
      icon: <SettingOutlined className="text-lg" />,
      label: <Link to="/dashboard/permisos-aprobados" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Permisos Aprobados</Link>,
      roles: ['recursos_humanos', 'administrador', 'admin'] as UserRole[], // RH maneja permisos aprobados
    },

    // Solicitudes de papelería - Todos los empleados pueden solicitar
    {
      key: 'solicitudesPapeleria',
      icon: <NotificationOutlined className="text-lg" />,
      label: <Link to="/dashboard/solicitudes-papeleria" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Solicitudes de Papelería</Link>,
      roles: ['usuario', 'usuario_campo', 'jefe'] as UserRole[], // Empleados y jefes pueden solicitar
    },
    {
      key: 'gestionPapeleria',
      icon: <SettingOutlined className="text-lg" />,
      label: <Link to="/dashboard/gestion-papeleria" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Gestión de Papelería</Link>,
      roles: ['recursos_humanos', 'administrador', 'admin'] as UserRole[], // RH gestiona las solicitudes
    },
  ];

  // Filtrar elementos del menú según los roles del usuario
  const roles = Array.isArray(typedUser?.roles) ? typedUser.roles : [];
  
  const filteredMenuItems = menuItems.filter((item) => {
    // Si el usuario es administrador, puede ver todo
    if (roles.includes('administrador') || roles.includes('admin')) return true;
    
    // Verificar si el usuario tiene alguno de los roles requeridos para este elemento
    return item.roles.some(requiredRole => roles.includes(requiredRole));
  });

  return (
    <div
      className={`flex flex-col h-screen border-r border-blue-900 shadow-lg ${collapsed && !isMobile ? 'w-20' : 'w-64'
        }`}
      style={{
        position: isMobile ? 'fixed' : 'static',
        height: '100vh',
        zIndex: isMobile ? 50 : 1,
        transition: isMobile ? 'transform 0.3s ease-in-out' : 'width 0.3s ease-in-out',
        transform: isMobile && collapsed ? 'translateX(-100%)' : 'translateX(0)',
        backgroundColor: isMobile ? 'rgba(23, 37, 84, 0.98)' : 'rgb(23, 37, 84)',
      }}
    >
      {/* Logo con diseño profesional */}
      <div className="flex items-center justify-center p-6 border-b border-blue-900" style={{ backgroundColor: 'rgb(23, 37, 84)' }}>
        <div className="relative group">
          <div className="relative rounded-lg p-3 border border-blue-800" style={{ backgroundColor: 'rgb(30, 58, 138)' }}>
            <img
              src={collapsed && !isMobile ? "/Isotipo-blanco.png" : "/logo-blanco.png"}
              alt="Logo"
              className={`${collapsed && !isMobile ? "w-8 h-8" : "w-28"} transition-all duration-300 hover:scale-105 filter drop-shadow-sm`}
            />
          </div>
        </div>
      </div>

      {/* Menú con efectos modernos */}
      <Menu
        theme="dark"
        mode="inline"
        className="bg-transparent flex-1 border-none"
        inlineCollapsed={collapsed && !isMobile}
        items={filteredMenuItems.map(item => ({
          key: item.key,
          icon: item.icon,
          label: item.label,
        }))}
        style={{
          background: 'transparent',
          border: 'none',
        }}
      />

      {/* Información del usuario (opcional) */}
      {!collapsed && (
        <div className="px-4 py-2 border-t border-blue-900 bg-blue-950 text-center">
          <div className="text-xs text-blue-200">
            {typedUser?.nombre || 'Usuario'}
          </div>
          <div className="text-xs text-blue-400">
            {roles.join(', ')}
          </div>
        </div>
      )}

      {/* Botón de cerrar sesión con diseño profesional */}
      <div className="p-4 border-t border-blue-900" style={{ backgroundColor: 'rgb(23, 37, 84)' }}>
        <button
          onClick={handleLogout}
          className="w-full bg-red-600 text-white font-semibold py-3 px-4 rounded-lg flex items-center justify-center hover:bg-red-700 transition-all duration-300 shadow-md hover:shadow-lg"
        >
          <LogoutOutlined className="text-lg" />
          {!collapsed && <span className="ml-2">Cerrar Sesión</span>}
        </button>
      </div>
    </div>
  );
};

export default AppSidebar;