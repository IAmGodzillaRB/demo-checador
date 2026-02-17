import React, { useState } from 'react';
import { SolicitudVacacionesForm } from './SolicitudVacacionesForm';
import { ListaSolicitudesVacaciones } from './ListaSolicitudesVacaciones';
import { HistorialVacaciones } from './HistorialVacaciones';
import { SolicitudVacaciones } from '../../types/Vacaciones';

interface VacacionesDashboardProps {
  userId: string;
}

type TabType = 'solicitar' | 'mis-solicitudes' | 'historial';

export const VacacionesDashboard: React.FC<VacacionesDashboardProps> = ({ userId }) => {
  const [activeTab, setActiveTab] = useState<TabType>('solicitar');
  const [selectedSolicitud, setSelectedSolicitud] = useState<SolicitudVacaciones | null>(null);
  const [showSolicitudDetail, setShowSolicitudDetail] = useState(false);

  const tabs = [
    { id: 'solicitar', label: 'Solicitar Vacaciones', icon: '📝' },
    { id: 'mis-solicitudes', label: 'Mis Solicitudes', icon: '📋' },
    { id: 'historial', label: 'Historial', icon: '📊' }
  ] as const;

  const handleSolicitudClick = (solicitud: SolicitudVacaciones) => {
    setSelectedSolicitud(solicitud);
    setShowSolicitudDetail(true);
  };

  const handleSolicitudSuccess = () => {
    setActiveTab('mis-solicitudes');
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'solicitar':
        return (
          <SolicitudVacacionesForm
            userId={userId}
            onSuccess={handleSolicitudSuccess}
            onCancel={() => setActiveTab('mis-solicitudes')}
          />
        );
      
      case 'mis-solicitudes':
        return (
          <ListaSolicitudesVacaciones
            userId={userId}
            onSolicitudClick={handleSolicitudClick}
          />
        );
      
      case 'historial':
        return <HistorialVacaciones userId={userId} />;
      
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Sistema de Vacaciones</h1>
          <p className="mt-2 text-gray-600">
            Gestiona tus solicitudes de vacaciones y consulta tu historial
          </p>
        </div>

        {/* Tabs */}
        <div className="mb-6">
          <nav className="flex space-x-8" aria-label="Tabs">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`
                  flex items-center space-x-2 px-3 py-2 text-sm font-medium rounded-md transition-colors
                  ${activeTab === tab.id
                    ? 'bg-blue-100 text-blue-700 border-b-2 border-blue-700'
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100'
                  }
                `}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>

        {/* Content */}
        <div className="space-y-6">
          {renderTabContent()}
        </div>

        {/* Modal de detalle de solicitud */}
        {showSolicitudDetail && selectedSolicitud && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
              <div className="px-6 py-4 border-b border-gray-200">
                <div className="flex justify-between items-center">
                  <h3 className="text-lg font-medium text-gray-900">
                    Detalle de Solicitud
                  </h3>
                  <button
                    onClick={() => setShowSolicitudDetail(false)}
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
                    <h4 className="text-sm font-medium text-gray-700">Estado</h4>
                    <p className="mt-1 text-sm text-gray-900 capitalize">{selectedSolicitud.estado}</p>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <h4 className="text-sm font-medium text-gray-700">Fecha de Inicio</h4>
                      <p className="mt-1 text-sm text-gray-900">
                        {new Date(selectedSolicitud.fechaInicio).toLocaleDateString('es-ES')}
                      </p>
                    </div>
                    <div>
                      <h4 className="text-sm font-medium text-gray-700">Fecha de Fin</h4>
                      <p className="mt-1 text-sm text-gray-900">
                        {new Date(selectedSolicitud.fechaFin).toLocaleDateString('es-ES')}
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
                  
                  {selectedSolicitud.comentarios && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-700">Comentarios</h4>
                      <p className="mt-1 text-sm text-gray-900">{selectedSolicitud.comentarios}</p>
                    </div>
                  )}
                  
                  <div>
                    <h4 className="text-sm font-medium text-gray-700">Fecha de Solicitud</h4>
                    <p className="mt-1 text-sm text-gray-900">
                      {new Date(selectedSolicitud.fechaSolicitud).toLocaleString('es-ES')}
                    </p>
                  </div>
                  
                  {selectedSolicitud.fechaRespuesta && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-700">Fecha de Respuesta</h4>
                      <p className="mt-1 text-sm text-gray-900">
                        {new Date(selectedSolicitud.fechaRespuesta).toLocaleString('es-ES')}
                      </p>
                    </div>
                  )}
                  
                  {selectedSolicitud.aprobadoPor && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-700">Aprobado por</h4>
                      <p className="mt-1 text-sm text-gray-900">{selectedSolicitud.aprobadoPor}</p>
                    </div>
                  )}
                  
                  {/* Historial */}
                  {selectedSolicitud.historial && selectedSolicitud.historial.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Historial</h4>
                      <div className="space-y-2">
                        {selectedSolicitud.historial.map((evento, index) => (
                          <div key={index} className="bg-gray-50 rounded-lg p-3">
                            <div className="flex justify-between items-start">
                              <div>
                                <p className="text-sm font-medium text-gray-900">{evento.accion}</p>
                                {evento.comentario && (
                                  <p className="text-sm text-gray-600 mt-1">{evento.comentario}</p>
                                )}
                              </div>
                              <p className="text-xs text-gray-500">
                                {new Date(evento.fecha).toLocaleString('es-ES')}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              
              <div className="px-6 py-4 border-t border-gray-200">
                <button
                  onClick={() => setShowSolicitudDetail(false)}
                  className="w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

