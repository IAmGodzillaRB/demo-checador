import React from 'react';
import { useVacaciones } from '../../hooks/useVacaciones';

interface HistorialVacacionesProps {
  userId: string;
}

export const HistorialVacaciones: React.FC<HistorialVacacionesProps> = ({ userId }) => {
  const { historial, loading, error } = useVacaciones(userId);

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

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'activo':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'vencido':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'usado':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  // Derivar un estado para el período con base en sus valores actuales
  const getPeriodoStatus = (periodo: {
    año: number;
    diasCorresponden: number;
    diasTomados: number;
    diasVencidos: number;
    fechaVencimiento: Date | string;
    solicitudesIds: string[];
  }): 'activo' | 'vencido' | 'usado' => {
    const total = periodo.diasCorresponden || 0;
    const tomados = periodo.diasTomados || 0;
    const vencidos = periodo.diasVencidos || 0;
    const fv = typeof periodo.fechaVencimiento === 'string'
      ? new Date(periodo.fechaVencimiento)
      : (periodo.fechaVencimiento as Date);

    if (vencidos > 0 || (fv && fv < new Date())) return 'vencido';
    if (total > 0 && tomados >= total) return 'usado';
    return 'activo';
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
        <p className="text-red-800">Error al cargar historial: {error}</p>
      </div>
    );
  }

  if (!historial) {
    return (
      <div className="bg-white rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Historial de Vacaciones</h2>
        <p className="text-gray-500">No hay historial disponible</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-md">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200">
        <h2 className="text-xl font-semibold text-gray-800">Historial de Vacaciones</h2>
      </div>

      {/* Resumen Actual */}
      <div className="px-6 py-4 bg-blue-50 border-b border-blue-200">
        <h3 className="text-lg font-medium text-blue-800 mb-3">Resumen Actual</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center">
            <p className="text-2xl font-bold text-blue-600">{historial.resumenActual.totalAcumuladas}</p>
            <p className="text-sm text-blue-700">Total Acumuladas</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-green-600">{historial.resumenActual.totalTomadas}</p>
            <p className="text-sm text-green-700">Total Tomadas</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-blue-600">{historial.resumenActual.totalDisponibles}</p>
            <p className="text-sm text-blue-700">Disponibles</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-red-600">{historial.resumenActual.totalVencidas}</p>
            <p className="text-sm text-red-700">Vencidas</p>
          </div>
        </div>
        <p className="text-xs text-blue-600 mt-2">
          Última actualización: {formatDate(historial.resumenActual.ultimaActualizacion)}
        </p>
      </div>

      {/* Períodos */}
      <div className="divide-y divide-gray-200">
        {historial.periodos.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <p className="text-gray-500">No hay períodos registrados</p>
          </div>
        ) : (
          historial.periodos.map((periodo, index) => (
            <div key={index} className="px-6 py-4">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <h4 className="text-lg font-medium text-gray-800">Año {periodo.año}</h4>
                  <p className="text-sm text-gray-600">
                    Vencimiento: {formatDate(periodo.fechaVencimiento)}
                  </p>
                </div>
                {(() => {
                  const status = getPeriodoStatus(periodo as any);
                  return (
                    <span className={`px-2 py-1 text-xs font-medium rounded-full border ${getStatusColor(status)}`}>
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </span>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-3">
                <div>
                  <p className="text-sm text-gray-600">Días que corresponden</p>
                  <p className="font-medium text-gray-800">{periodo.diasCorresponden}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Días tomados</p>
                  <p className="font-medium text-green-600">{periodo.diasTomados}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Días vencidos</p>
                  <p className="font-medium text-red-600">{periodo.diasVencidos}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Disponibles</p>
                  <p className="font-medium text-blue-600">
                    {periodo.diasCorresponden - periodo.diasTomados - periodo.diasVencidos}
                  </p>
                </div>
              </div>

              {/* Solicitudes asociadas */}
              {periodo.solicitudesIds.length > 0 && (
                <div className="mt-3">
                  <p className="text-sm text-gray-600 mb-2">
                    Solicitudes asociadas: {periodo.solicitudesIds.length}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {periodo.solicitudesIds.map((solicitudId, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-1 text-xs bg-gray-100 text-gray-700 rounded"
                      >
                        {solicitudId.slice(-8)}...
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Barra de progreso visual */}
              <div className="mt-3">
                <div className="flex h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="bg-green-500 h-full"
                    style={{
                      width: `${(periodo.diasTomados / periodo.diasCorresponden) * 100}%`
                    }}
                  ></div>
                  <div
                    className="bg-red-500 h-full"
                    style={{
                      width: `${(periodo.diasVencidos / periodo.diasCorresponden) * 100}%`
                    }}
                  ></div>
                </div>
                <div className="flex justify-between text-xs text-gray-500 mt-1">
                  <span>Tomados: {periodo.diasTomados}</span>
                  <span>Vencidos: {periodo.diasVencidos}</span>
                  <span>Disponibles: {periodo.diasCorresponden - periodo.diasTomados - periodo.diasVencidos}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer con información adicional */}
      <div className="px-6 py-3 bg-gray-50 border-t border-gray-200">
        <div className="flex justify-between items-center text-sm text-gray-600">
          <span>Total de períodos: {historial.periodos.length}</span>
          <span>
            Última actualización: {formatDate(historial.resumenActual.ultimaActualizacion)}
          </span>
        </div>
      </div>
    </div>
  );
};
