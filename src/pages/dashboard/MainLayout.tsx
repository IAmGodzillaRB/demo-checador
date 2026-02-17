import { useState, useEffect, useRef } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import SidebarComponent from '../../components/AppSidebar';
import Puestos from './Puestos';
import Users from './UsersManagement';
import { Helmet } from 'react-helmet';
import { useAuth } from '../../context/AuthContext';
import { Avatar, Button, Modal } from 'antd';
import { MenuUnfoldOutlined, MenuFoldOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { NotificationBell } from '../../components/notifications/NotificationBell';
import AttendanceVerification from './AttendanceVerification';
import LocationManagement from './LocationManagement';
import AsistenciasAdmin from './ControlAsistencia';
import PredefinedSchedulesManagement from './PredefinedSchedulesManagement';
import AttendanceHistory from './AttendanceHistory';
import Solicitudes from './SolicitudespPapeleria';
import SolicitudesEnviadas from './SolicitudesEnviadas';
import AsistenciaUsuarioCampo from './AsistenciaUsuarioCampo';
import LocationMapPage from './LocationMapPage';
import { db, collection, getDocs, query, where } from '../../services/firebaseConfig';
import dayjs from 'dayjs';
import ModalUsuariosActivos from '../../components/modals/ModalUsuariosActivos';
import ModalAsistenciasHoy from '../../components/modals/ModalAsistenciasHoy';
import KpiGrid from '../../components/KpiGrid';
import BirthdaysSection from '../../components/BirthdaysSection';
import PuestoFilter from '../../utils/PuestoFilter';
import HierarchyAndPermissions from './EmployeeControlPage';
//import UserSolicitudesDashboard from './UserSolicitudesDashboard';
import { useCumpleaniosMes } from '../../hooks/useCumpleaniosMes';
import ApprovalDashboard from './ApprovalDashboard';
import { useRoleSystem } from '../../hooks/useRoleSystem';
import { RouteProtector } from '../../components/RouteProtector';
import VacacionesPage from './VacacionesPage';
import VacacionesAdminPage from './VacacionesAdminPage';
import VacacionesSemanalesPage from './VacacionesSemanales';
import AsistenciasEquipoPage from './AsistenciasEquipoPage';
import EmpresasPage from './EmpresasPage';
import EmployeeDocumentsPage from './EmployeeDocumentsPage';

const DashboardLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const { user, logout } = useAuth();
  const {
    hasPermission,
    userInfo,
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
  const [selectedBirthdayMonth, setSelectedBirthdayMonth] = useState<number>(dayjs().month() + 1);
  const { cumpleaniosMes, loadingCumpleanios } = useCumpleaniosMes(selectedBirthdayMonth);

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
    <div className="flex h-screen bg-gray-50 relative overflow-hidden">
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

      <main className="flex-1 bg-gray-50 overflow-auto transition-all relative z-10">
        <div className="bg-white p-3 lg:p-4 flex justify-between items-center text-gray-900 relative border-b border-gray-200 z-20">
          <div className="flex items-center gap-2 lg:gap-4">
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={toggleCollapse}
              className="flex justify-center text-gray-700 p-3 text-xl hover:bg-gray-100 hover:text-gray-900 transition-colors rounded-lg"
            />
            <div className="flex flex-col">
              <h1 className="text-sm lg:text-sm font-semibold m-0 text-gray-900 tracking-wide">
                Bienvenido, {userInfo.displayName}
              </h1>
            </div>
          </div>
          <div className="relative flex items-center space-x-3">
            <NotificationBell />
            <div
              className="w-12 h-12 lg:w-14 lg:h-14 rounded-full flex items-center justify-center cursor-pointer relative group"
              onClick={() => setIsUserModalOpen(true)}
            >
              <div className="relative rounded-full p-1 border border-gray-200 bg-white">
                <Avatar
                  src={user?.photoUrl || undefined}
                  size={{ xs: 44, lg: 52 }}
                  style={{ backgroundColor: '#3B82F6' }}
                  className="relative z-10 hover:scale-105 transition-transform duration-200"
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
                <div className="bg-white rounded-2xl p-8 border border-gray-200 w-full">
                  <div>
                    <h1 className="text-base lg:text-lg font-semibold text-gray-900 mb-2 tracking-wide">
                      Dashboard
                    </h1>
                    <p className="text-gray-600 text-base mb-6">
                      Gestiona colaboradores, puestos, usuarios y controla la asistencia de tu equipo.
                    </p>

                    {/* Botones de acceso rápido basados en permisos */}
                    <div className="flex flex-wrap gap-3 mb-8">
                      {hasPermission('canManageUsers') && (
                        <button
                          className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 text-white font-medium py-2.5 px-4 rounded-lg transition-colors"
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
                          selectedMonth={selectedBirthdayMonth}
                          onChangeMonth={setSelectedBirthdayMonth}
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

            {/* Gestión de empresas */}
            <Route path="empresas" element={
              <RouteProtector requiredRoute="/dashboard/empresas">
                <EmpresasPage />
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

            {/* Control de colaboradores / empleados */}
            <Route path="employee-control" element={
              <RouteProtector requiredRoute="/dashboard/employee-control">
                <HierarchyAndPermissions />
              </RouteProtector>
            } />

            <Route path="employee-control/:id/documentos" element={
              <RouteProtector requiredRoute="/dashboard/employee-control">
                <EmployeeDocumentsPage />
              </RouteProtector>
            } />

            {/* Solicitar permisos */}
            {/* <Route path="permisos" element={
              <RouteProtector requiredRoute="/dashboard/permisos">
                <UserSolicitudesDashboard />
              </RouteProtector>
            } />

            {/* Aprobar permisos */}
            <Route path="aprobar-permisos" element={
              <RouteProtector requiredRoute="/dashboard/aprobar-permisos">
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

            {/* Sistema de Vacaciones */}
            <Route path="vacaciones" element={
              <RouteProtector requiredRoute="/dashboard/vacaciones">
                <VacacionesPage />
              </RouteProtector>
            } />

            {/* Administración de Vacaciones */}
            <Route path="admin-vacaciones" element={
              <RouteProtector requiredRoute="/dashboard/admin-vacaciones">
                <VacacionesAdminPage />
              </RouteProtector>
            } />

            {/* Ausencias Semanales */}
            <Route path="vacaciones-semana" element={
              <RouteProtector requiredRoute="/dashboard/vacaciones-semana">
                <VacacionesSemanalesPage />
              </RouteProtector>
            } />

            {/* Asistencias de mi Equipo */}
            <Route path="asistencias-equipo" element={
              <RouteProtector requiredRoute="/dashboard/asistencias-equipo">
                <AsistenciasEquipoPage />
              </RouteProtector>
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
          content: { background: '#ffffff', borderRadius: '16px', border: '1px solid #E5E7EB', boxShadow: 'none' },
        }}
      >
        <div className="text-center p-6">
          <div className="relative mb-6">
            <div className="w-24 h-24 mx-auto rounded-full p-1 bg-gray-50 border border-gray-200">
              <Avatar
                src={user?.photoUrl || undefined}
                size={96}
                style={{ backgroundColor: '#3B82F6' }}
                icon={<UserOutlined />}
              >
                {userInfo.displayName.charAt(0).toUpperCase()}
              </Avatar>
            </div>
          </div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">{userInfo.displayName}</h2>
          <p className="text-gray-600 mb-1 capitalize">{userInfo.roleNames}</p>
          <p className="text-gray-900 mb-1 font-medium">{getCurrentPuestoName()}</p>
          <button
            onClick={() => {
              handleLogout();
              setIsUserModalOpen(false);
            }}
            className="w-full bg-gray-900 text-white font-medium py-3 px-6 rounded-lg hover:bg-gray-800 transition-colors"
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