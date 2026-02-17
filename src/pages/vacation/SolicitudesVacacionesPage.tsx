import React, { useState } from 'react';
import { Tabs, Card, Typography } from 'antd';
import { 
  CalendarOutlined, 
  CheckCircleOutlined
} from '@ant-design/icons';
import { useAuth } from '../../context/AuthContext';
import DashboardSolicitudesUsuario from '../../components/vacation/DashboardSolicitudesUsuario';
import AprobacionSolicitudesPanel from '../../components/vacation/AprobacionSolicitudesPanel';
import PanelRRHHSolicitudes from '../../components/vacation/PanelRRHHSolicitudes';

const { Title, Text } = Typography;

const SolicitudesVacacionesPage: React.FC = () => {
  const { user } = useAuth();

  // Verificar roles del usuario (case-insensitive)
  const rolesUpper = (user?.roles || []).map(r => (r || '').toString().toUpperCase());
  const esRRHH = rolesUpper.some(rol => 
    ['RRHH', 'HR', 'RECURSOS_HUMANOS'].includes(rol)
  ) || false;

  const esDireccion = rolesUpper.some(rol => 
    ['DIRECCION', 'DIRECTOR', 'GERENTE_GENERAL', 'CEO'].includes(rol)
  ) || false;

  const esAdmin = rolesUpper.some(rol => 
    ['ADMIN'].includes(rol)
  ) || false;

  const esJefe = user?.esJefe || false;

  // Tab por defecto: si es RRHH o ADMIN, ir directo a aprobaciones
  const [activeTab, setActiveTab] = useState((esRRHH || esAdmin) ? 'aprobaciones' : 'mis-solicitudes');

  const items: any[] = [];

  // Solo mostrar "Mis Solicitudes" a quienes NO son RRHH ni ADMIN
  if (!esRRHH && !esAdmin) {
    items.push({
      key: 'mis-solicitudes',
      label: (
        <span>
          <CalendarOutlined />
          Mis Solicitudes
        </span>
      ),
      children: (
        <DashboardSolicitudesUsuario 
          usuarioNombre={user?.nombre || 'Usuario'}
          allowCrear={!esRRHH && !esAdmin}
        />
      )
    });
  }

  // Agregar tab de aprobaciones si es jefe, RRHH, dirección o admin
  if (esJefe || esRRHH || esDireccion || esAdmin) {
    items.push({
      key: 'aprobaciones',
      label: (
        <span>
          <CheckCircleOutlined />
          Solicitudes de Permisos
        </span>
      ),
      children: (
        (esRRHH || esAdmin) ? (
          <PanelRRHHSolicitudes />
        ) : (
          <AprobacionSolicitudesPanel 
            esRRHH={esRRHH}
            esDireccion={esDireccion}
          />
        )
      )
    });
  }

  // Si es ADMIN + JEFE, agregar tab adicional para vista de jefe
  if (esAdmin && esJefe) {
    items.push({
      key: 'mi-equipo',
      label: (
        <span>
          <CheckCircleOutlined />
          Mi Equipo
        </span>
      ),
      children: (
        <AprobacionSolicitudesPanel 
          esRRHH={false}
          esDireccion={esDireccion}
        />
      )
    });
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center space-x-4 mb-4">
            <div className="flex items-center justify-center w-16 h-16 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-2xl shadow-lg">
              <CalendarOutlined className="text-white text-2xl" />
            </div>
            <div>
              <Title level={2} className="m-0 text-gray-800">
                Vacaciones y Permisos
              </Title>
              <Text className="text-gray-600 text-lg">
                Sistema integral de gestión de tiempo libre
              </Text>
            </div>
          </div>
        </div>

        {/* Contenido principal */}
        <Card className="shadow-lg">
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            size="large"
            items={items}
          />
        </Card>
      </div>
    </div>
  );
};

export default SolicitudesVacacionesPage;
