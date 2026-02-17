import React, { useState } from 'react';
import { useVacaciones } from '../../hooks/useVacaciones';
import { SolicitudVacaciones, FiltroSolicitudes } from '../../types/Vacaciones';

interface ListaSolicitudesVacacionesProps {
  userId: string;
  onSolicitudClick?: (solicitud: SolicitudVacaciones) => void;
}

export const ListaSolicitudesVacaciones: React.FC<ListaSolicitudesVacacionesProps> = ({
  userId,
  onSolicitudClick
}) => {
  const { solicitudes, cargarSolicitudes, loading, error } = useVacaciones(userId);
  
  const [filtros, setFiltros] = useState<FiltroSolicitudes>({});
  const [mostrarFiltros, setMostrarFiltros] = useState(false);

  const handleFiltroChange = (campo: keyof FiltroSolicitudes, valor: any) => {
    setFiltros(prev => ({ ...prev, [campo]: valor }));
  };

  const aplicarFiltros = () => {
    cargarSolicitudes(filtros);
  };

  const limpiarFiltros = () => {
    setFiltros({});
    cargarSolicitudes();
  };

  const getEstadoColor = (estado: string) => {
    switch (estado) {
      case 'pendiente':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'aprobada':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'rechazada':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'cancelada':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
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

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-800">Error al cargar solicitudes: {error}</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-md">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-semibold text-gray-800">
            Mis Solicitudes de Vacaciones
          </h2>
          <button
            onClick={() => setMostrarFiltros(!mostrarFiltros)}
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            {mostrarFiltros ? 'Ocultar filtros' : 'Mostrar filtros'}
          </button>
        </div>
      </div>

      {/* Filtros */}
      {mostrarFiltros && (
        <div className="px-6 py-4 bg-gray-50 border-b border-gray-200">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Estado
              </label>
              <select
                value={filtros.estado || ''}
                onChange={(e) => handleFiltroChange('estado', e.target.value || undefined)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Todos</option>
                <option value="pendiente">Pendiente</option>
                <option value="aprobada">Aprobada</option>
                <option value="rechazada">Rechazada</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Fecha Inicio
              </label>
              <input
                type="date"
                value={filtros.fechaInicio ? formatDate(filtros.fechaInicio) : ''}
                onChange={(e) => handleFiltroChange('fechaInicio', e.target.value ? new Date(e.target.value) : undefined)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Fecha Fin
              </label>
              <input
                type="date"
                value={filtros.fechaFin ? formatDate(filtros.fechaFin) : ''}
                onChange={(e) => handleFiltroChange('fechaFin', e.target.value ? new Date(e.target.value) : undefined)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-end space-x-2">
              <button
                onClick={aplicarFiltros}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                Aplicar
              </button>
              <button
                onClick={limpiarFiltros}
                className="px-4 py-2 text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500"
              >
                Limpiar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lista de solicitudes */}
      <div className="divide-y divide-gray-200">
        {solicitudes.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <p className="text-gray-500">No hay solicitudes de vacaciones</p>
          </div>
        ) : (
          solicitudes.map((solicitud) => (
            <div
              key={solicitud.id}
              className="px-6 py-4 hover:bg-gray-50 cursor-pointer transition-colors"
              onClick={() => onSolicitudClick?.(solicitud)}
            >
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center space-x-3 mb-2">
                    <span className={`px-2 py-1 text-xs font-medium rounded-full border ${getEstadoColor(solicitud.estado)}`}>
                      {solicitud.estado.charAt(0).toUpperCase() + solicitud.estado.slice(1)}
                    </span>
                    <span className="text-sm text-gray-500">
                      {formatDateTime(solicitud.fechaSolicitud)}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-2">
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
                    
                    <div>
                      <p className="text-sm text-gray-600">Días hábiles</p>
                      <p className="font-medium">{solicitud.diasHabiles} días</p>
                    </div>
                  </div>

                  {solicitud.motivo && (
                    <div className="mb-2">
                      <p className="text-sm text-gray-600">Motivo</p>
                      <p className="text-sm">{solicitud.motivo}</p>
                    </div>
                  )}

                  {solicitud.comentarios && (
                    <div className="mb-2">
                      <p className="text-sm text-gray-600">Comentarios</p>
                      <p className="text-sm">{solicitud.comentarios}</p>
                    </div>
                  )}

                  {/* Historial */}
                  {solicitud.historial && solicitud.historial.length > 0 && (
                    <div className="mt-3">
                      <p className="text-xs text-gray-500 mb-1">Historial</p>
                      <div className="space-y-1">
                        {solicitud.historial.slice(-3).map((evento, index) => (
                          <div key={index} className="text-xs text-gray-600">
                            <span className="font-medium">{evento.accion}</span>
                            {evento.comentario && ` - ${evento.comentario}`}
                            <span className="text-gray-400 ml-2">
                              {formatDateTime(evento.fecha)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="text-right">
                  {solicitud.fechaRespuesta && (
                    <p className="text-xs text-gray-500">
                      Respondido: {formatDate(solicitud.fechaRespuesta)}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
