import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu } from 'antd';
import { 
  DashboardOutlined, BankOutlined, UserOutlined, LogoutOutlined,
  CheckCircleOutlined, HistoryOutlined, EnvironmentOutlined, ScheduleOutlined,
  NotificationOutlined, CrownOutlined, TeamOutlined, SettingOutlined,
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
      <Link to={item.path} onClick={onItemClick} className="hover:text-blue-300 transition-colors">
        {item.label}
      </Link>
    ),
  }));

  return (
    <div
      className={`flex flex-col h-screen border-r border-blue-900 shadow-lg ${
        collapsed && !isMobile ? 'w-20' : 'w-64'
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
      {/* Logo */}
      <div className="flex items-center justify-center p-6 border-b border-blue-900">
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

      {/* Menú */}
      <Menu
        theme="dark"
        mode="inline"
        className="bg-transparent flex-1 border-none"
        inlineCollapsed={collapsed && !isMobile}
        items={menuItems}
        style={{ background: 'transparent', border: 'none' }}
      />

      {/* Info usuario */}
      {!collapsed && (
        <div className="px-4 py-2 border-t border-blue-900 bg-blue-950 text-center">
          <div className="text-xs text-blue-200">{userInfo.displayName}</div>
          <div className="text-xs text-blue-400">{userInfo.roleNames}</div>
        </div>
      )}

      {/* Cerrar sesión */}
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