import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card, Typography, Alert } from 'antd';
import { CalendarOutlined } from '@ant-design/icons';
import VacationManagement from '../../components/vacation/VacationManagement';

const { Title } = Typography;

const VacacionesAdminPage: React.FC = () => {
  const { user } = useAuth();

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

        {/* Contenido único: Gestión de Empleados */}
        <VacationManagement />
      </Card>
    </div>
  );
};

export default VacacionesAdminPage;
