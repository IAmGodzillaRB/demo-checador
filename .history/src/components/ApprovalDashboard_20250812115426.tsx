// UserSolicitudesDashboard.tsx
import React, { useState } from 'react';
import { useSolicitudesPermiso } from '../../hooks/useSolicitudesPermiso';
import { useUsersManagement } from '../../hooks/useUsers';
import { SolicitudPermiso, EstadoSolicitud } from '../../types/solicitudPermiso';
import PermissionRequestForm from '../../components/modals/forms/PermissionRequestForm';

// ... (importa antd, íconos, etc.)

const UserSolicitudesDashboard: React.FC = () => {
  const { solicitudes, loading, cargarSolicitudes } = useSolicitudesPermiso();
  const { sortedActiveUsers } = useUsersManagement();

  const [activeTab, setActiveTab] = useState('todas');
  const [modalCrear, setModalCrear] = useState(false);
  const [modalDetalle, setModalDetalle] = useState<{ visible: boolean; solicitud?: SolicitudPermiso }>({
    visible: false,
  });

  const obtenerNombreUsuario = (usuarioId: string) =>
    sortedActiveUsers.find((u) => u.id === usuarioId)?.nombre || 'Usuario desconocido';

  const formatearFecha = (fecha: any) => {
    const date = fecha?.toDate ? fecha.toDate() : new Date(fecha);
    return date.toLocaleDateString('es-MX', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const filtrarPorTab = () => {
    switch (activeTab) {
      case 'borradores':
        return solicitudes.filter((s) => s.estado === 'BORRADOR');
      case 'pendientes':
        return solicitudes.filter((s) => ['ENVIADO', 'EN_REVISION'].includes(s.estado));
      case 'completadas':
        return solicitudes.filter((s) => ['APROBADO', 'RECHAZADO', 'CANCELADO'].includes(s.estado));
      default:
        return solicitudes;
    }
  };

  const solicitudesFiltradas = filtrarPorTab();

  return (
    <div>
      {/* Cabecera */}
      <div className="mb-6 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-semibold">Mis Solicitudes de Permisos</h2>
          <p className="text-gray-500">Gestiona todas tus solicitudes</p>
        </div>
        <button
          onClick={() => setModalCrear(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
        >
          + Nueva Solicitud
        </button>
      </div>

      {/* Tabs */}
      <div className="mb-4 flex space-x-4">
        <button
          onClick={() => setActiveTab('todas')}
          className={activeTab === 'todas' ? 'font-bold text-blue-600' : ''}
        >
          Todas ({solicitudes.length})
        </button>
        <button
          onClick={() => setActiveTab('borradores')}
          className={activeTab === 'borradores' ? 'font-bold text-blue-600' : ''}
        >
          Borradores
        </button>
        <button
          onClick={() => setActiveTab('pendientes')}
          className={activeTab === 'pendientes' ? 'font-bold text-blue-600' : ''}
        >
          Pendientes
        </button>
        <button
          onClick={() => setActiveTab('completadas')}
          className={activeTab === 'completadas' ? 'font-bold text-blue-600' : ''}
        >
          Completadas
        </button>
      </div>

      {/* Lista */}
      {solicitudesFiltradas.length === 0 ? (
        <p>No hay solicitudes.</p>
      ) : (
        solicitudesFiltradas.map((s) => (
          <div key={s.id} className="border p-4 mb-4 rounded">
            <h3>{s.tipo}</h3>
            <p>{formatearFecha(s.fechaInicio)} - {formatearFecha(s.fechaFin)}</p>
            <button onClick={() => setModalDetalle({ visible: true, solicitud: s })}>
              Ver detalle
            </button>
          </div>
        ))
      )}

      {/* Modales */}
      <Modal
        title="Nueva Solicitud"
        open={modalCrear}
        onCancel={() => setModalCrear(false)}
        footer={null}
      >
        <PermissionRequestForm
          onSuccess={() => {
            setModalCrear(false);
            cargarSolicitudes();
          }}
        />
      </Modal>

      {/* Modal detalle */}
      {modalDetalle.visible && (
        <Modal
          title="Detalle"
          open={true}
          onCancel={() => setModalDetalle({ visible: false })}
          footer={null}
        >
          <p><strong>Tipo:</strong> {modalDetalle.solicitud?.tipo}</p>
          <p><strong>Motivo:</strong> {modalDetalle.solicitud?.motivo}</p>
          <p><strong>Estado:</strong> {modalDetalle.solicitud?.estado}</p>
        </Modal>
      )}
    </div>
  );
};