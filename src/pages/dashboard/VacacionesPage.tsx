import React, { useState, useEffect } from 'react';
import { Tabs, Card, Typography } from 'antd';
import { 
  CalendarOutlined, 
  CheckCircleOutlined,
  TeamOutlined
} from '@ant-design/icons';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from 'react-router-dom';
import DashboardSolicitudesUsuario from '../../components/vacation/DashboardSolicitudesUsuario';
import AprobacionSolicitudesPanel from '../../components/vacation/AprobacionSolicitudesPanel';
import PanelRRHHSolicitudes from '../../components/vacation/PanelRRHHSolicitudes';
import VacacionesEquipoPanel from '../../components/vacation/VacacionesEquipoPanel';
import AdminAprobacionJefeOverridePanel from '../../components/vacation/AdminAprobacionJefeOverridePanel';

const { Title, Text } = Typography;

const VacacionesPage: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();

  // Verificar roles del usuario (case-insensitive)
  const rolesUpper = (user?.roles || []).map(r => (r || '').toString().toUpperCase());
  const esRRHH = rolesUpper.some(rol => 
    ['RRHH', 'HR', 'RECURSOS_HUMANOS'].includes(rol)
  ) || false;

  const esDireccion = rolesUpper.some(rol => 
    ['DIRECCION', 'DIRECTOR', 'GERENTE_GENERAL', 'CEO'].includes(rol)
  ) || false;

  const esAdmin = rolesUpper.some(rol => 
    ['ADMIN', 'ADMINISTRADOR'].includes(rol)
  ) || false;

  const esJefe = user?.esJefe || false;

  const esRRHHOnly = esRRHH && !esAdmin && !esJefe;

  // Obtener solicitudId de la URL si existe
  const urlParams = new URLSearchParams(location.search);
  const solicitudIdFromUrl = urlParams.get('solicitud');

  // Tab por defecto: determinar según roles del usuario
  // Si hay solicitudId en URL, ir al tab apropiado para mostrar la solicitud
  const [activeTab, setActiveTab] = useState(() => {
    if (solicitudIdFromUrl) {
      // Si es RH/Admin, ir al panel de RH
      if (esRRHH || esAdmin) return 'rrhh-panel';
      // Si es solo jefe, ir a aprobaciones
      if (esJefe) return 'aprobaciones';
      // Si no tiene roles de aprobación, ir a mis solicitudes
      return 'mis-solicitudes';
    }
    
    // Tab por defecto sin solicitud específica
    if (esRRHHOnly) return 'rrhh-panel';
    if (esJefe && !esRRHH && !esAdmin) return 'aprobaciones';
    return 'mis-solicitudes';
  });

  // Estado para la solicitud seleccionada desde notificación
  const [solicitudSeleccionadaId, setSolicitudSeleccionadaId] = useState<string | null>(solicitudIdFromUrl);

  // Efecto para manejar cambios en la URL
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const solicitudId = params.get('solicitud');
    
    if (solicitudId) {
      setSolicitudSeleccionadaId(solicitudId);
      // Determinar tab correcto según roles
      if (esRRHH || esAdmin) {
        setActiveTab('rrhh-panel');
      } else if (esJefe) {
        setActiveTab('aprobaciones');
      }
    } else {
      setSolicitudSeleccionadaId(null);
    }
  }, [location.search]);

  const items: any[] = [];

  // "Mis Solicitudes": ocultar para RRHH-only (según requerimiento)
  if (!esRRHHOnly) {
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
          usuarioNombre={user?.nombre && user.nombre !== 'Usuario sin nombre' && user.nombre !== 'Usuario no registrado' ? user.nombre : user?.email || 'Usuario'}
          allowCrear={true}
        />
      )
    });
  }

  // Tab adicional para Administrador: override del paso del jefe (RRHH sigue pendiente)
  if (esAdmin) {
    items.push({
      key: 'admin-override-jefe',
      label: (
        <span>
          <CheckCircleOutlined />
          Aprobación Admin
        </span>
      ),
      children: (
        <AdminAprobacionJefeOverridePanel />
      )
    });
  }

  // Si es jefe directo (pero no RH/Admin), mostrar panel de jefe
  if (esJefe && !esRRHH && !esAdmin) {
    items.push({
      key: 'aprobaciones',
      label: (
        <span>
          <CheckCircleOutlined />
          Solicitudes de Mi Equipo
        </span>
      ),
      children: (
        <AprobacionSolicitudesPanel 
          esRRHH={false}
          esDireccion={esDireccion}
          solicitudSeleccionadaId={solicitudSeleccionadaId}
        />
      )
    });

    // Agregar pestaña de vacaciones del equipo
    items.push({
      key: 'vacaciones-equipo',
      label: (
        <span>
          <TeamOutlined />
          Vacaciones del Equipo
        </span>
      ),
      children: (
        <VacacionesEquipoPanel />
      )
    });
  }

  // Si es RH o Admin, mostrar panel de RH
  if (esRRHH || esAdmin) {
    items.push({
      key: 'rrhh-panel',
      label: (
        <span>
          <CheckCircleOutlined />
          Panel de RRHH
        </span>
      ),
      children: (
        <PanelRRHHSolicitudes solicitudSeleccionadaId={solicitudSeleccionadaId} />
      )
    });
  }

  // Si es RH/Admin Y también jefe directo, agregar tab adicional para vista de jefe
  if ((esRRHH || esAdmin) && esJefe) {
    items.push({
      key: 'mi-equipo',
      label: (
        <span>
          <CheckCircleOutlined />
          Mi Equipo Directo
        </span>
      ),
      children: (
        <AprobacionSolicitudesPanel 
          esRRHH={false}
          esDireccion={esDireccion}
          solicitudSeleccionadaId={solicitudSeleccionadaId}
        />
      )
    });

    // Agregar pestaña de vacaciones del equipo para RH/Admin que también son jefes
    items.push({
      key: 'vacaciones-mi-equipo',
      label: (
        <span>
          <TeamOutlined />
          Vacaciones Mi Equipo
        </span>
      ),
      children: (
        <VacacionesEquipoPanel />
      )
    });
  }

  // Si solo es dirección (sin ser RH/Admin/Jefe), mostrar panel de dirección
  if (esDireccion && !esRRHH && !esAdmin && !esJefe) {
    items.push({
      key: 'direccion-panel',
      label: (
        <span>
          <CheckCircleOutlined />
          Panel de Dirección
        </span>
      ),
      children: (
        <AprobacionSolicitudesPanel 
          esRRHH={false}
          esDireccion={true}
          solicitudSeleccionadaId={solicitudSeleccionadaId}
        />
      )
    });
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-full mx-auto">
        {/* Header */}
        <div className="mb-4">
          <div className="flex items-center space-x-4 mb-4">
            <div className="flex items-center justify-center w-14 h-14 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-xl shadow-lg">
              <CalendarOutlined className="text-white text-xl" />
            </div>
            <div>
              <Title level={2} className="m-0 text-gray-800">
                Vacaciones y Permisos
              </Title>
              <Text className="text-gray-600">
                Sistema integral de gestión de tiempo libre - v2.0
              </Text>
            </div>
          </div>
        </div>

        {/* Contenido principal */}
        <Card className="shadow-sm">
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

export default VacacionesPage;
