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
} from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';


// Extiende el tipo de usuario para incluir roles
type UserWithRoles = {
  roles?: string[];
  [key: string]: any;
};

const AppSidebar: React.FC<{
  collapsed: boolean;
  isMobile: boolean;
  onItemClick: () => void; 
}> = ({ collapsed, isMobile, onItemClick }) => {
  const { logout, user } = useAuth(); // Obtener el usuario del contexto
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

  // Definir los elementos del menú con iconos apropiados
  const menuItems = [
    {
      key: 'dashboard',
      icon: <DashboardOutlined className="text-lg" />,
      label: <Link to="/dashboard" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Dashboard</Link>,
    },
    
    {
      key: 'puestos',
      icon: <BankOutlined className="text-lg" />,
      label: <Link to="/dashboard/puestos" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Puestos</Link>,
    },
    {
      key: 'users',
      icon: <UserOutlined className="text-lg" />,
      label: <Link to="/dashboard/users" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Usuarios</Link>,
    },
    {
      key: 'attendance',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/attendance" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Verificar Asistencia</Link>,
    },
    {
      key: 'locations',
      icon: <EnvironmentOutlined className="text-lg" />,
      label: <Link to="/dashboard/locations" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Ubicaciones</Link>,
    },
    {
      key: 'asistencias',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/asistencias" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Control de Asistencias</Link>,
    },
    {
      key: 'asistenciasInventarios',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/asistencias-inventarios" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Control de Asistencias Inventarios</Link>,
    },
    {
      key: 'predefinedSchedules',
      icon: <ScheduleOutlined className="text-lg" />,
      label: <Link to="/dashboard/horarios" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Horarios</Link>,
    },
    {
      key: 'attendanceHistory',
      icon: <HistoryOutlined className="text-lg" />,
      label: <Link to="/dashboard/attendanceHistory" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Asistencias Marcadas</Link>,
    },
    {
      key: 'asistenciaCampo',
      icon: <CheckCircleOutlined className="text-lg" />,
      label: <Link to="/dashboard/asistencia-campo" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Asistencia de campo</Link>,
    },
    {
      key: 'solicitudesPapeleria',
      icon: <NotificationOutlined className="text-lg" />,
      label: <Link to="/dashboard/solicitudes-papeleria" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Solicitudes</Link>,
    },
    {
      key: 'jerarquia',
      icon: <NotificationOutlined className="text-lg" />,
      label: <Link to="/dashboard/jerarquia" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Control de Colaboradores</Link>,
    },
    {
      key: 'solicitudesPermisos',
      icon: <NotificationOutlined className="text-lg" />,
      label: <Link to="/dashboard/solicitudes-permisos" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Solicitudes-Permisos</Link>,
    },
    {
      key: 'solicitudesPermisos',
      icon: <NotificationOutlined className="text-lg" />,
      label: <Link to="/dashboard/solicitudes-permisos" onClick={onItemClick} className="hover:text-blue-300 transition-colors">Solicitudes-Permisos</Link>,
    },
    
  ];

  // Usar solo user.roles (array) para la lógica de menú
  const roles = Array.isArray(typedUser?.roles) ? typedUser.roles : [];

  const filteredMenuItems = menuItems.filter((item) => {
    if (roles.includes('admin')) return true;
    let show = false;
    if (roles.includes('editor')) {
      show = show || (item.key !== 'attendance' && item.key !== 'attendanceHistory' && item.key !== 'asistenciaCampo' && item.key !== 'solicitudesPapeleria'
      );
    }
    if (roles.includes('usuario')) {
      show = show || (item.key === 'attendance' || item.key === 'attendanceHistory' || item.key === 'solicitudesPapeleria');
    }
    if (roles.includes('usuario_campo')) {
      show = show || (item.key === 'asistenciaCampo' || item.key === 'solicitudesPapeleria');
    }
    return show;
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
        items={filteredMenuItems}
        style={{
          background: 'transparent',
          border: 'none',
        }}
      />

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