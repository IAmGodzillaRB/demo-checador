import { useState, useEffect, useRef } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import SidebarComponent from '../../components/AppSidebar';
import Puestos from './Puestos';
import Users from './UsersManagement';
import { Helmet } from 'react-helmet';
import { useAuth } from '../../context/AuthContext';
import { Avatar, Button, Modal } from 'antd';
import { MenuUnfoldOutlined, MenuFoldOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons';
import NotificationBell from '../../components/NotificationBell';
import AttendanceVerification from './AttendanceVerification';
import LocationManagement from './LocationManagement';
import AsistenciasAdmin from './ControlAsistencia';
import PredefinedSchedulesManagement from './PredefinedSchedulesManagement';
import AttendanceHistory from './AttendanceHistory';
import Solicitudes from './SolicitudespPapeleria';
import SolicitudesEnviadas from './SolicitudesEnviadas';
import AsistenciaUsuarioCampo from './AsistenciaUsuarioCampo';
import ControlAsistenciaInventarios from './ControlAsistenciaInventarios';
import LocationMapPage from './LocationMapPage';
import { db, collection, getDocs, query, where } from '../../services/firebaseConfig';
import dayjs from 'dayjs';
import ModalUsuariosActivos from '../../components/modals/ModalUsuariosActivos';
import ModalAsistenciasHoy from '../../components/modals/ModalAsistenciasHoy';
import KpiGrid from '../../components/KpiGrid';
import BirthdaysSection from '../../components/BirthdaysSection';
import PuestoFilter from '../../utils/PuestoFilter';
import HierarchyAndPermissions from './HierarchyManagement';
import UserSolicitudesDashboard from './UserSolicitudesDashboard';
import { useCumpleaniosMes } from '../../hooks/useCumpleaniosMes';
import ApprovalDashboard from './ApprovalDashboard';
import { useRoleSystem } from '../../hooks/useRoleSystem';
import { RouteProtector } from '../../components/RouteProtector';

const DashboardLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const { user, logout } = useAuth();
  const { 
    hasPermission, 
    hasRole, 
    hasAnyRole, 
    userInfo, 
    canAccessRoute 
  } = useRoleSystem(user);
  
  const sidebarRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Estados para KPIs
  const [totalColaboradores, setTotalColaboradores] = useState<number>(0);
  const [totalAsistenciasHoy, setTotalAsistenciasHoy] = useState<number>(0);
  const [totalFaltasHoy, setTotalFaltasHoy] = useState<number>(0);
  const [kpiLoading, setKpiLoading] = useState<boolean>(true);

  // Estados para usuarios activos/inactivos
  const [activos, setActivos] = useState<number>(0);
  const [inactivos, setInactivos] = useState<number>(0);
  const [loadingActivos, setLoadingActivos] = useState<boolean>(true);

  // Estado para asistencias perfectas
  const [asistenciasPerfectas, setAsistenciasPerfectas] = useState<number>(0);
  const [loadingPerfectas, setLoadingPerfectas] = useState<boolean>(true);

  // Estado para puestos
  const [puestos, setPuestos] = useState<{ id: string; nombrePuesto: string }[]>([]);

  // Estado para cumpleaños
  const { cumpleaniosMes, loadingCumpleanios } = useCumpleaniosMes();

  // Estado para filtro por puesto
  const [filtroPuesto, setFiltroPuesto] = useState<string | undefined>(undefined);

  // Estados para modales
  const [showModalActivos, setShowModalActivos] = useState(false);
  const [showModalInactivos, setShowModalInactivos] = useState(false);
  const [showModalAsistencias, setShowModalAsistencias] = useState(false);

  // Efecto para KPIs
  useEffect(() => {
    const fetchKPIs = async () => {
      setKpiLoading(true);
      try {
        const usuariosSnap = await getDocs(collection(db, 'usuarios'));
        let usuarios = usuariosSnap.docs;
        if (filtroPuesto) {
          usuarios = usuarios.filter(doc => {
            const data = doc.data();
            let puestoId = '';
            if (typeof data.idPuesto === 'string') {
              puestoId = data.idPuesto.split('/').pop() || '';
            } else if (data.idPuesto && typeof data.idPuesto === 'object' && 'id' in data.idPuesto) {
              puestoId = data.idPuesto.id;
            }
            return puestoId === filtroPuesto;
          });
        }
        setTotalColaboradores(usuarios.length);

        const hoy = dayjs().startOf('day').toDate();
        const manana = dayjs().add(1, 'day').startOf('day').toDate();
        const asistenciasQuery = query(
          collection(db, 'registros_asistencia'),
          where('timestamp', '>=', hoy),
          where('timestamp', '<', manana)
        );
        const asistenciasSnap = await getDocs(asistenciasQuery);
        const userIds = new Set(
          asistenciasSnap.docs
            .filter(doc => {
              if (!filtroPuesto) return true;
              const data = doc.data();
              let puestoId = '';
              if (typeof data.idPuesto === 'string') {
                puestoId = data.idPuesto.split('/').pop() || '';
              } else if (data.idPuesto && typeof data.idPuesto === 'object' && 'id' in data.idPuesto) {
                puestoId = data.idPuesto.id;
              }
              return puestoId === filtroPuesto;
            })
            .map(doc => doc.data().userId)
        );
        setTotalAsistenciasHoy(userIds.size);
        setTotalFaltasHoy(usuarios.length - userIds.size);
      } catch (err) {
        setTotalColaboradores(0);
        setTotalAsistenciasHoy(0);
        setTotalFaltasHoy(0);
      } finally {
        setKpiLoading(false);
      }
    };
    fetchKPIs();
  }, [filtroPuesto]);

  // Efecto para usuarios activos/inactivos
  useEffect(() => {
    const fetchActivosInactivos = async () => {
      setLoadingActivos(true);
      try {
        const usuariosSnap = await getDocs(collection(db, 'usuarios'));
        let activosCount = 0;
        let inactivosCount = 0;
        usuariosSnap.forEach(docSnap => {
          const data = docSnap.data();
          if (data.estatus || data.disabled === false) activosCount++;
          else inactivosCount++;
        });
        setActivos(activosCount);
        setInactivos(inactivosCount);
      } catch (err) {
        setActivos(0);
        setInactivos(0);
      } finally {
        setLoadingActivos(false);
      }
    };
    fetchActivosInactivos();
  }, []);

  // Efecto para asistencias perfectas
  useEffect(() => {
    const fetchAsistenciasPerfectas = async () => {
      setLoadingPerfectas(true);
      try {
        const usuariosSnap = await getDocs(collection(db, 'usuarios'));
        const usuarios = usuariosSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const hoy = dayjs();
        const startOfWeek = hoy.startOf('week');
        const endOfWeek = hoy.endOf('week');
        const inicio = startOfWeek.startOf('day').toDate();
        const fin = endOfWeek.endOf('day').toDate();
        const asistenciasQuery = query(
          collection(db, 'registros_asistencia'),
          where('timestamp', '>=', inicio),
          where('timestamp', '<=', fin)
        );
        const asistenciasSnap = await getDocs(asistenciasQuery);
        const registrosPorUsuario: Record<string, any[]> = {};
        asistenciasSnap.forEach(docSnap => {
          const data = docSnap.data();
          if (!registrosPorUsuario[data.userId]) registrosPorUsuario[data.userId] = [];
          registrosPorUsuario[data.userId].push(data);
        });
        let perfectos = 0;
        usuarios.forEach(usuario => {
          const registros = registrosPorUsuario[usuario.id] || [];
          if (registros.length === 0) return;
          let tieneRetardo = false;
          registros.forEach(reg => {
            if (Array.isArray(reg.chequeos)) {
              if (reg.chequeos.some((chequeo: any) => chequeo.esRetardo)) {
                tieneRetardo = true;
              }
            }
          });
          if (!tieneRetardo) perfectos++;
        });
        setAsistenciasPerfectas(perfectos);
      } catch (err) {
        setAsistenciasPerfectas(0);
      } finally {
        setLoadingPerfectas(false);
      }
    };
    fetchAsistenciasPerfectas();
  }, []);

  // Efecto para puestos
  useEffect(() => {
    const fetchPuestos = async () => {
      try {
        const puestosSnap = await getDocs(collection(db, 'puestos'));
        const puestosData = puestosSnap.docs.map(doc => ({
          id: doc.id,
          nombrePuesto: doc.data().nombrePuesto || '',
        }));
        setPuestos(puestosData);
      } catch {
        setPuestos([]);
      }
    };
    fetchPuestos();
  }, []);

  // Efecto para manejar sidebar en móviles
  useEffect(() => {
    const handleResize = () => {
      const isMobileView = window.innerWidth <= 768;
      setIsMobile(isMobileView);
      setCollapsed(isMobileView);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Efecto para cerrar sidebar al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (isMobile && sidebarRef.current && !sidebarRef.current.contains(event.target as Node)) {
        setCollapsed(true);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMobile]);

  const toggleCollapse = () => setCollapsed(!collapsed);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };

  const handleItemClick = () => {
    if (isMobile) setCollapsed(true);
  };

  // Helper para obtener el nombre del puesto actual
  const getCurrentPuestoName = (): string => {
    if (!user?.idPuesto) return 'Sin puesto';
    
    let puestoId = '';
    if (typeof user.idPuesto === 'string') {
      puestoId = user.idPuesto.split('/').pop() || '';
    } else if (
      user.idPuesto &&
      typeof user.idPuesto === 'object' &&
      'id' in user.idPuesto &&
      typeof (user.idPuesto as { id?: string }).id === 'string'
    ) {
      puestoId = (user.idPuesto as { id: string }).id;
    }
    
    const puesto = puestos
      .slice()
      .sort((a, b) => a.nombrePuesto.localeCompare(b.nombrePuesto))
      .find(p => p.id === puestoId);
    
    return puesto ? puesto.nombrePuesto : 'Sin puesto';
  };

  return (
    <div className="flex h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-blue-400/5 via-purple-400/5 to-indigo-400/5"></div>
      <div className="absolute top-0 left-0 w-full h-full opacity-50" style={{
        backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%239C92AC' fill-opacity='0.03'%3E%3Ccircle cx='30' cy='30' r='2'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
      }}></div>
      
      <Helmet>
        <title>Dashboard - Administración</title>
        <meta name="description" content="Panel de administración para gestionar colaboradores, puestos y usuarios." />
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <div ref={sidebarRef} className="relative z-50">
        <SidebarComponent collapsed={collapsed} isMobile={isMobile} onItemClick={handleItemClick} />
      </div>

      {isMobile && !collapsed && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40" onClick={() => setCollapsed(true)} />
      )}

      <main className="flex-1 bg-gradient-to-br from-gray-50 via-blue-50 to-indigo-100 overflow-auto transition-all relative z-10">
        <div className="shadow-lg p-3 lg:p-4 flex justify-between items-center text-white relative border-b border-blue-900 z-20" style={{ backgroundColor: 'rgb(23, 37, 84)' }}>
          <div className="flex items-center gap-2 lg:gap-4">
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={toggleCollapse}
              className="flex justify-center text-white p-3 text-xl hover:bg-blue-800 hover:text-blue-200 transition-all duration-300 rounded-lg"
            />
            <div className="flex flex-col">
              <h1 className="text-sm lg:text-sm font-bold m-0 text-white uppercase tracking-wider">
                BIENVENIDO, {userInfo.displayName.toUpperCase()}
              </h1>
            </div>
          </div>
          <div className="relative flex items-center space-x-3">
            <NotificationBell />
            <div
              className="w-12 h-12 lg:w-14 lg:h-14 rounded-full flex items-center justify-center cursor-pointer relative group"
              onClick={() => setIsUserModalOpen(true)}
            >
              <div className="relative rounded-full p-1 border border-blue-800" style={{ backgroundColor: 'rgb(30, 58, 138)' }}>
                <Avatar
                  src={user?.photoUrl || undefined}
                  size={{ xs: 44, lg: 52 }}
                  style={{ backgroundColor: '#1e3a8a', border: '2px solid #1e40af', boxShadow: '0 4px 12px rgba(0, 0, 0, 0.2)' }}
                  className="relative z-10 hover:scale-105 transition-all duration-300"
                >
                  {userInfo.displayName.charAt(0).toUpperCase()}
                </Avatar>
              </div>
            </div>
          </div>
        </div>

        <div className="p-2 lg:p-4">
          <Routes>
            {/* Página principal del dashboard */}
            <Route index element={
              <div className="w-full">
                <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl p-8 border border-white/20 relative overflow-hidden w-full">
                  <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 via-purple-500/5 to-indigo-500/5"></div>
                  <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-400 via-purple-400 to-indigo-400"></div>
                  <div className="relative z-10">
                    <h1 className="text-base lg:text-lg font-bold bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-600 bg-clip-text text-transparent mb-4 uppercase tracking-wider">
                      BIENVENIDO AL DASHBOARD
                    </h1>
                    <p className="text-gray-600 text-lg mb-6">
                      Gestiona colaboradores, puestos, usuarios y controla la asistencia de tu equipo.
                    </p>
                    
                    {/* Botones de acceso rápido basados en permisos */}
                    <div className="flex flex-wrap gap-3 mb-8">
                      {hasPermission('canManageUsers') && (
                        <button
                          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 px-4 rounded-lg shadow transition-all duration-200"
                          onClick={() => navigate('/dashboard/users')}
                        >
                          <UserOutlined /> Gestión de usuarios
                        </button>
                      )}
                    </div>
                    
                    {/* Mostrar KPIs solo si tiene permisos para ver dashboard */}
                    {hasPermission('canViewDashboard') && (
                      <>
                        <PuestoFilter
                          puestos={puestos}
                          filtroPuesto={filtroPuesto}
                          setFiltroPuesto={setFiltroPuesto}
                        />
                        <KpiGrid
                          activos={activos}
                          inactivos={inactivos}
                          totalColaboradores={totalColaboradores}
                          totalAsistenciasHoy={totalAsistenciasHoy}
                          totalFaltasHoy={totalFaltasHoy}
                          asistenciasPerfectas={asistenciasPerfectas}
                          loadingActivos={loadingActivos}
                          kpiLoading={kpiLoading}
                          loadingPerfectas={loadingPerfectas}
                          setShowModalActivos={setShowModalActivos}
                          setShowModalInactivos={setShowModalInactivos}
                          setShowModalAsistencias={setShowModalAsistencias}
                          navigate={navigate}
                        />
                        <BirthdaysSection
                          cumpleaniosMes={cumpleaniosMes}
                          loadingCumpleanios={loadingCumpleanios}
                        />
                      </>
                    )}
                  </div>
                </div>
              </div>
            } />

            {/* Rutas protegidas por permisos específicos */}
            
            {/* Gestión de usuarios */}
            <Route path="users" element={
              <RouteProtector requiredRoute="/dashboard/users">
                <Users />
              </RouteProtector>
            } />

            {/* Gestión de puestos */}
            <Route path="puestos" element={
              <RouteProtector requiredRoute="/dashboard/puestos">
                <Puestos />
              </RouteProtector>
            } />

            {/* Gestión de ubicaciones */}
            <Route path="locations" element={
              <RouteProtector requiredRoute="/dashboard/locations">
                <LocationManagement />
              </RouteProtector>
            } />
            <Route path="ubicaciones/mapa/:id" element={
              <RouteProtector requiredRoute="/dashboard/locations">
                <LocationMapPage />
              </RouteProtector>
            } />

            {/* Gestión de horarios */}
            <Route path="horarios" element={
              <RouteProtector requiredRoute="/dashboard/horarios">
                <PredefinedSchedulesManagement />
              </RouteProtector>
            } />

            {/* Control de asistencias */}
            <Route path="asistencias" element={
              <RouteProtector requiredRoute="/dashboard/asistencias">
                <AsistenciasAdmin />
              </RouteProtector>
            } />

            {/* Asistencias de inventarios */}
            <Route path="asistencias-inventarios" element={
              <RouteProtector requiredRoute="/dashboard/asistencias-inventarios">
                <ControlAsistenciaInventarios />
              </RouteProtector>
            } />

            {/* Verificación de asistencia */}
            <Route path="attendance" element={
              <RouteProtector requiredRoute="/dashboard/attendance">
                <AttendanceVerification />
              </RouteProtector>
            } />

            {/* Asistencia de campo */}
            <Route path="asistencia-campo" element={
              <RouteProtector requiredRoute="/dashboard/asistencia-campo">
                <AsistenciaUsuarioCampo />
              </RouteProtector>
            } />

            {/* Historial de asistencias */}
            <Route path="attendanceHistory" element={
              <RouteProtector requiredRoute="/dashboard/attendanceHistory">
                <AttendanceHistory />
              </RouteProtector>
            } />

            {/* Gestión de colaboradores/jerarquía */}
            <Route path="jerarquia" element={
              <RouteProtector requiredRoute="/dashboard/jerarquia">
                <HierarchyAndPermissions />
              </RouteProtector>
            } />

            {/* Solicitar permisos */}
            <Route path="permisos" element={
              <RouteProtector requiredRoute="/dashboard/permisos">
                <div>Mis Permisos - {userInfo.roleNames}</div>
              </RouteProtector>
            } />

            {/* Aprobar permisos */}
            <Route path="solicitudes-permisos" element={
              <RouteProtector requiredRoute="/dashboard/solicitudes-permisos">
                <UserSolicitudesDashboard />
              </RouteProtector>
            } />

            <Route path="aprobarPermisos" element={
              <RouteProtector requiredRoute="/dashboard/solicitudes-permisos">
                <ApprovalDashboard />
              </RouteProtector>
            } />

            {/* Permisos aprobados */}
            <Route path="permisos-aprobados" element={
              <RouteProtector requiredRoute="/dashboard/permisos-aprobados">
                <div>Permisos Aprobados - {userInfo.roleNames}</div>
              </RouteProtector>
            } />

            {/* Gestión de papelería */}
            <Route path="gestion-papeleria" element={
              <RouteProtector requiredRoute="/dashboard/gestion-papeleria">
                <div>Gestión de Papelería - {userInfo.roleNames}</div>
              </RouteProtector>
            } />

            {/* Solicitudes de papelería */}
            <Route path="solicitudes-papeleria" element={
              <Solicitudes />
            } />

            <Route path="solicitudes-enviadas" element={
              <SolicitudesEnviadas />
            } />
          </Routes>
        </div>
      </main>

      {/* Modal de información del usuario */}
      <Modal
        open={isUserModalOpen}
        onCancel={() => setIsUserModalOpen(false)}
        footer={null}
        width={400}
        centered
        className="user-modal"
        styles={{
          mask: { backgroundColor: 'rgba(0, 0, 0, 0.5)' },
          content: { background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 20px 25px rgba(0, 0, 0, 0.1)' },
        }}
      >
        <div className="text-center p-6">
          <div className="relative mb-6">
            <div className="w-24 h-24 mx-auto rounded-full p-1" style={{ backgroundColor: 'rgb(219, 234, 254)' }}>
              <Avatar
                src={user?.photoUrl || undefined}
                size={96}
                style={{ backgroundColor: '#1e3a8a', border: '3px solid #1e40af' }}
                icon={<UserOutlined />}
              >
                {userInfo.displayName.charAt(0).toUpperCase()}
              </Avatar>
            </div>
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">{userInfo.displayName}</h2>
          <p className="text-gray-600 mb-1 capitalize">{userInfo.roleNames}</p>
          <p className="text-blue-700 mb-1 font-semibold">{getCurrentPuestoName()}</p>
          <button
            onClick={() => {
              handleLogout();
              setIsUserModalOpen(false);
            }}
            className="w-full bg-red-600 text-white font-semibold py-3 px-6 rounded-lg hover:bg-red-700 transition-all duration-300 shadow-md hover:shadow-lg"
          >
            <LogoutOutlined className="mr-2" />
            Cerrar Sesión
          </button>
        </div>
      </Modal>

      {/* Modales de KPIs */}
      <ModalUsuariosActivos open={showModalActivos} onClose={() => setShowModalActivos(false)} tipo="activos" />
      <ModalUsuariosActivos open={showModalInactivos} onClose={() => setShowModalInactivos(false)} tipo="inactivos" />
      <ModalAsistenciasHoy open={showModalAsistencias} onClose={() => setShowModalAsistencias(false)} />
    </div>
  );
};

export default DashboardLayout;