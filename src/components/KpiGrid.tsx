import React from 'react';
import KpiCard from './modals/KpiCard';

interface KpiGridProps {
  activos: number;
  inactivos: number;
  totalColaboradores: number;
  totalAsistenciasHoy: number;
  totalFaltasHoy: number;
  asistenciasPerfectas: number;
  loadingActivos: boolean;
  kpiLoading: boolean;
  loadingPerfectas: boolean;
  setShowModalActivos: (value: boolean) => void;
  setShowModalInactivos: (value: boolean) => void;
  setShowModalAsistencias: (value: boolean) => void;
  navigate: (path: string) => void;
}

const KpiGrid: React.FC<KpiGridProps> = ({
  activos,
  inactivos,
  totalColaboradores,
  totalAsistenciasHoy,
  totalFaltasHoy,
  asistenciasPerfectas,
  loadingActivos,
  kpiLoading,
  loadingPerfectas,
  setShowModalActivos,
  setShowModalInactivos,
  setShowModalAsistencias,
  navigate,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6 mb-10 w-full">
      <KpiCard
        color="green"
        value={loadingActivos ? '...' : activos}
        title="Colaboradores activos"
        description="Actualmente activos"
        loading={loadingActivos}
        onClick={() => setShowModalActivos(true)}
      />
      <KpiCard
        color="red"
        value={loadingActivos ? '...' : inactivos}
        title="Colaboradores inactivos"
        description="Actualmente inactivos"
        loading={loadingActivos}
        onClick={() => setShowModalInactivos(true)}
      />
      <KpiCard
        color="blue"
        value={kpiLoading ? '...' : totalColaboradores}
        title="Colaboradores"
        description="Total registrados"
        loading={kpiLoading}
        onClick={() => navigate('/dashboard/users')}
      />
      <KpiCard
        color="green"
        value={kpiLoading ? '...' : totalAsistenciasHoy}
        title="Asistencias hoy"
        description="Usuarios que asistieron"
        loading={kpiLoading}
        onClick={() => setShowModalAsistencias(true)}
      />
      <KpiCard
        color="red"
        value={kpiLoading ? '...' : totalFaltasHoy}
        title="Faltas hoy"
        description="Colaboradores sin asistencia"
        loading={kpiLoading}
        onClick={() => setShowModalAsistencias(true)}
      />
      <KpiCard
        color="blue"
        value={loadingPerfectas ? '...' : asistenciasPerfectas}
        title="Asistencias perfectas"
        description="Sin faltas ni retardos (semana)"
        loading={loadingPerfectas}
      />
    </div>
  );
};

export default KpiGrid;