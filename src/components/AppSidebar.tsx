import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu } from 'antd';
import { 
  DashboardOutlined, BankOutlined, UserOutlined, LogoutOutlined,
  CheckCircleOutlined, HistoryOutlined, EnvironmentOutlined, ScheduleOutlined,
  NotificationOutlined, CrownOutlined, TeamOutlined, SettingOutlined,
  CalendarOutlined,
} from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import { useRoleSystem } from '../hooks/useRoleSystem';

const iconMap = {
  DashboardOutlined: <DashboardOutlined className="text-lg" />,
  BankOutlined: <BankOutlined className="text-lg" />,
  UserOutlined: <UserOutlined className="text-lg" />,
  CheckCircleOutlined: <CheckCircleOutlined className="text-lg" />,
  HistoryOutlined: <HistoryOutlined className="text-lg" />,
  EnvironmentOutlined: <EnvironmentOutlined className="text-lg" />,
  ScheduleOutlined: <ScheduleOutlined className="text-lg" />,
  NotificationOutlined: <NotificationOutlined className="text-lg" />,
  CrownOutlined: <CrownOutlined className="text-lg" />,
  TeamOutlined: <TeamOutlined className="text-lg" />,
  SettingOutlined: <SettingOutlined className="text-lg" />,
  CalendarOutlined: <CalendarOutlined className="text-lg" />,
};

const AppSidebar: React.FC<{
  collapsed: boolean;
  isMobile: boolean;
  onItemClick: () => void;
}> = ({ collapsed, isMobile, onItemClick }) => {
  const { logout, user } = useAuth();
  const { getMenuItems, userInfo } = useRoleSystem(user);
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/usuarios/login');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };

  const menuItems = getMenuItems().map(item => ({
    key: item.key,
    icon: iconMap[item.icon as keyof typeof iconMap],
    label: (
      <Link to={item.path} onClick={onItemClick} className="text-gray-800 hover:text-blue-600 transition-colors">
        {item.label}
      </Link>
    ),
  }));

  return (
    <div
      className={`flex flex-col h-screen border-r border-gray-200 bg-white ${
        collapsed && !isMobile ? 'w-20' : 'w-64'
      }`}
      style={{
        position: isMobile ? 'fixed' : 'static',
        height: '100vh',
        zIndex: isMobile ? 50 : 1,
        transition: isMobile ? 'transform 0.3s ease-in-out' : 'width 0.3s ease-in-out',
        transform: isMobile && collapsed ? 'translateX(-100%)' : 'translateX(0)',
      }}
    >
      {/* Logo */}
      <div className="flex items-center justify-center p-6 border-b border-gray-200">
        <img
          src={collapsed && !isMobile ? "/Isotipo-blanco.png" : "/logo-blanco.png"}
          alt="Logo"
          className={`${collapsed && !isMobile ? "w-8 h-8" : "w-28"} transition-all duration-200`}
        />
      </div>

      {/* Menú */}
      <div className="flex-1 overflow-y-auto">
        <Menu
          theme="light"
          mode="inline"
          className="bg-transparent border-none"
          inlineCollapsed={collapsed && !isMobile}
          items={menuItems}
          style={{ background: 'transparent', border: 'none' }}
        />
      </div>

      {/* Info usuario */}
      {!collapsed && (
        <div className="px-4 py-2 border-t border-gray-200 bg-gray-50 text-center">
          <div className="text-xs text-gray-900">{userInfo.displayName}</div>
          <div className="text-xs text-gray-500">{userInfo.roleNames}</div>
        </div>
      )}

      {/* Cerrar sesión */}
      <div className="p-4 border-t border-gray-200 bg-white">
        <button
          onClick={handleLogout}
          className="w-full bg-gray-100 text-gray-900 font-medium py-3 px-4 rounded-lg flex items-center justify-center hover:bg-gray-200 transition-colors"
        >
          <LogoutOutlined className="text-lg text-gray-700" />
          {!collapsed && <span className="ml-2">Cerrar Sesión</span>}
        </button>
      </div>
    </div>
  );
};

export default AppSidebar;