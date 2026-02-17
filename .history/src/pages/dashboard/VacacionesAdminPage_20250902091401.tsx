import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card, Typography, Tabs, Alert } from 'antd';
import { CalendarOutlined, TeamOutlined, UserOutlined } from '@ant-design/icons';
import VacationManagement from '../../components/vacation/VacationManagement';
import { VacacionesDashboard } from '../../components/vacation/VacacionesDashboard';
import { PanelAprobacionVacaciones } from '../../components/vacation/PanelAprobacionVacaciones';
import AniversariosNotification from '../../components/vacation/AniversariosNotification';

const { Title } = Typography;
const { TabPane } = Tabs;

const VacacionesAdminPage: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('gestion');

  if (!user) {
    return (
      <div className="p-6">
        <Alert
          message="Acceso Denegado"
          description="Debes iniciar sesión para acceder al sistema de vacaciones."
          type="error"
          showIcon
        />
      </div>
    );
  }

  return (
    <div className="p-6">
      <Card>
        <div className="mb-6">
          <div className="flex items-center space-x-3">
            <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl shadow-lg">
              <CalendarOutlined className="text-white text-xl" />
            </div>
            <div>
              <Title level={2} className="mb-0">Administración de Vacaciones</Title>
              <p className="text-gray-600 mt-1">
                Gestión completa del sistema de vacaciones para administradores
              </p>
            </div>
          </div>
        </div>

        {/* Notificación de aniversarios */}
        <AniversariosNotification />

        <Tabs 
          activeKey={activeTab} 
          onChange={setActiveTab}
          type="card"
          size="large"
        >
          <TabPane 
            tab={
              <span>
                <TeamOutlined />
                Gestión de Empleados
              </span>
            } 
            key="gestion"
          >
            <VacationManagement />
          </TabPane>
          
          <TabPane 
            tab={
              <span>
                <CalendarOutlined />
                Aprobar Solicitudes
              </span>
            } 
            key="aprobacion"
          >
            <PanelAprobacionVacaciones userId={user.id} userRole="admin" />
          </TabPane>
          
          <TabPane 
            tab={
              <span>
                <UserOutlined />
                Mis Vacaciones
              </span>
            } 
            key="mis-vacaciones"
          >
            <VacacionesDashboard userId={user.id} />
          </TabPane>
        </Tabs>
      </Card>
    </div>
  );
};

export default VacacionesAdminPage;
