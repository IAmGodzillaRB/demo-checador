import React, { useState, useEffect } from 'react';
import { useVacaciones } from '../../hooks/useVacaciones';
import { SolicitudVacaciones } from '../../types/Vacaciones';

interface PanelAprobacionVacacionesProps {
  userId: string; // ID del usuario que está aprobando
  userRole: string;
}

export const PanelAprobacionVacaciones: React.FC<PanelAprobacionVacacionesProps> = ({
  userId,
  userRole
}) => {
  const [solicitudesPendientes, setSolicitudesPendientes] = useState<SolicitudVacaciones[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSolicitud, setSelectedSolicitud] = useState<SolicitudVacaciones | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [comentarios, setComentarios] = useState('');
  const [processingAction, setProcessingAction] = useState(false);

  // Por ahora, simulamos datos. En una implementación real, necesitarías
  // un servicio que consulte todas las solicitudes pendientes de todos los usuarios
  useEffect(() => {
    // Simular carga de solicitudes pendientes
    setLoading(true);
    setTimeout(() => {
      setSolicitudesPendientes([]);
      setLoading(false);
    }, 1000);
  }, []);

  const handleAprobarSolicitud = async (solicitud: SolicitudVacaciones) => {
    setProcessingAction(true);
    try {
      // Aquí necesitarías implementar la lógica para aprobar la solicitud
      // usando el servicio de vacaciones
      console.log('Aprobando solicitud:', solicitud.id);
      
      // Simular procesamiento
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Actualizar la lista
      setSolicitudesPendientes(prev => 
        prev.filter(s => s.id !== solicitud.id)
      );
      
      setShowDetailModal(false);
      setComentarios('');
    } catch (err) {
      setError('Error al aprobar la solicitud');
    } finally {
      setProcessingAction(false);
    }
  };

  const handleRechazarSolicitud = async (solicitud: SolicitudVacaciones) => {
    if (!comentarios.trim()) {
      setError('Debes agregar un comentario para rechazar la solicitud');
      return;
    }

    setProcessingAction(true);
    try {
      // Aquí necesitarías implementar la lógica para rechazar la solicitud
      console.log('Rechazando solicitud:', solicitud.id, comentarios);
      
      // Simular procesamiento
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Actualizar la lista
      setSolicitudesPendientes(prev => 
        prev.filter(s => s.id !== solicitud.id)
      );
      
      setShowDetailModal(false);
      setComentarios('');
    } catch (err) {
      setError('Error al rechazar la solicitud');
    } finally {
      setProcessingAction(false);
    }
  };

  const formatDate = (date: Date | string) => {
    if (typeof date === 'string') {
      date = new Date(date);
    }
    return date.toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatDateTime = (date: Date | string) => {
    if (typeof date === 'string') {
      date = new Date(date);
    }
    return date.toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-md">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-xl font-semibold text-gray-800">
              Panel de Aprobación de Vacaciones
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              {userRole === 'jefe' ? 'Como jefe, puedes aprobar solicitudes de tu equipo' : 'Como RH, puedes gestionar todas las solicitudes'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm text-gray-600">Solicitudes pendientes</p>
            <p className="text-2xl font-bold text-blue-600">{solicitudesPendientes.length}</p>
          </div>
        </div>
      </div>

      {/* Lista de solicitudes pendientes */}
      <div className="divide-y divide-gray-200">
        {solicitudesPendientes.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <div className="text-gray-400 mb-4">
              <svg className="mx-auto h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <p className="text-gray-500">No hay solicitudes pendientes de aprobación</p>
          </div>
        ) : (
          solicitudesPendientes.map((solicitud) => (
            <div key={solicitud.id} className="px-6 py-4">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center space-x-3 mb-2">
                    <span className="px-2 py-1 text-xs font-medium bg-yellow-100 text-yellow-800 rounded-full border border-yellow-200">
                      Pendiente
                    </span>
                    <span className="text-sm text-gray-500">
                      {formatDateTime(solicitud.fechaSolicitud)}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-3">
                    <div>
                      <p className="text-sm text-gray-600">Empleado</p>
                      <p className="font-medium">{solicitud.empleadoId}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Período</p>
                      <p className="font-medium">
                        {formatDate(solicitud.fechaInicio)} - {formatDate(solicitud.fechaFin)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Días solicitados</p>
                      <p className="font-medium">{solicitud.diasSolicitados} días</p>
                    </div>
                  </div>

                  {solicitud.motivo && (
                    <div className="mb-3">
                      <p className="text-sm text-gray-600">Motivo</p>
                      <p className="text-sm">{solicitud.motivo}</p>
                    </div>
                  )}
                </div>

                <div className="flex space-x-2 ml-4">
                  <button
                    onClick={() => {
                      setSelectedSolicitud(solicitud);
                      setShowDetailModal(true);
                    }}
                    className="px-3 py-1 text-sm text-blue-600 hover:text-blue-800"
                  >
                    Ver detalle
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal de detalle y aprobación */}
      {showDetailModal && selectedSolicitud && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">
                  Aprobar/Rechazar Solicitud
                </h3>
                <button
                  onClick={() => setShowDetailModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
            
            <div className="px-6 py-4">
              <div className="space-y-4">
                <div>
                  <h4 className="text-sm font-medium text-gray-700">Empleado</h4>
                  <p className="mt-1 text-sm text-gray-900">{selectedSolicitud.empleadoId}</p>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <h4 className="text-sm font-medium text-gray-700">Fecha de Inicio</h4>
                    <p className="mt-1 text-sm text-gray-900">
                      {formatDate(selectedSolicitud.fechaInicio)}
                    </p>
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-gray-700">Fecha de Fin</h4>
                    <p className="mt-1 text-sm text-gray-900">
                      {formatDate(selectedSolicitud.fechaFin)}
                    </p>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <h4 className="text-sm font-medium text-gray-700">Días Solicitados</h4>
                    <p className="mt-1 text-sm text-gray-900">{selectedSolicitud.diasSolicitados}</p>
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-gray-700">Días Hábiles</h4>
                    <p className="mt-1 text-sm text-gray-900">{selectedSolicitud.diasHabiles}</p>
                  </div>
                </div>
                
                {selectedSolicitud.motivo && (
                  <div>
                    <h4 className="text-sm font-medium text-gray-700">Motivo</h4>
                    <p className="mt-1 text-sm text-gray-900">{selectedSolicitud.motivo}</p>
                  </div>
                )}
                
                <div>
                  <h4 className="text-sm font-medium text-gray-700">Fecha de Solicitud</h4>
                  <p className="mt-1 text-sm text-gray-900">
                    {formatDateTime(selectedSolicitud.fechaSolicitud)}
                  </p>
                </div>

                {/* Comentarios para aprobación/rechazo */}
                <div>
                  <label htmlFor="comentarios" className="block text-sm font-medium text-gray-700 mb-2">
                    Comentarios (opcional para aprobar, requerido para rechazar)
                  </label>
                  <textarea
                    id="comentarios"
                    value={comentarios}
                    onChange={(e) => setComentarios(e.target.value)}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Agrega comentarios sobre tu decisión..."
                  />
                </div>

                {/* Error */}
                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                    <p className="text-sm text-red-800">{error}</p>
                  </div>
                )}
              </div>
            </div>
            
            <div className="px-6 py-4 border-t border-gray-200">
              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setShowDetailModal(false)}
                  disabled={processingAction}
                  className="px-4 py-2 text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => handleRechazarSolicitud(selectedSolicitud)}
                  disabled={processingAction}
                  className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-50"
                >
                  {processingAction ? 'Procesando...' : 'Rechazar'}
                </button>
                <button
                  onClick={() => handleAprobarSolicitud(selectedSolicitud)}
                  disabled={processingAction}
                  className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 disabled:opacity-50"
                >
                  {processingAction ? 'Procesando...' : 'Aprobar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

