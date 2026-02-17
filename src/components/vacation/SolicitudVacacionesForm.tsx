import React, { useState, useEffect } from 'react';
import { useVacaciones } from '../../hooks/useVacaciones';
import { FormularioSolicitud } from '../../types/Vacaciones';

interface SolicitudVacacionesFormProps {
  userId: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export const SolicitudVacacionesForm: React.FC<SolicitudVacacionesFormProps> = ({
  userId,
  onSuccess,
  onCancel
}) => {
  const { crearSolicitud, validarSolicitud, diasDisponibles, loading, error } = useVacaciones(userId);
  
  const [formData, setFormData] = useState<FormularioSolicitud>({
    fechaInicio: new Date(),
    fechaFin: new Date(),
    motivo: '',
    diasSolicitados: 0,
    diasDisponibles: 0,
    periodosAfectados: []
  });

  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isValidating, setIsValidating] = useState(false);

  // Actualizar días disponibles cuando cambie
  useEffect(() => {
    setFormData(prev => ({ ...prev, diasDisponibles }));
  }, [diasDisponibles]);

  // Calcular días solicitados cuando cambien las fechas
  useEffect(() => {
    const dias = calcularDiasHabiles(formData.fechaInicio, formData.fechaFin);
    setFormData(prev => ({ 
      ...prev, 
      diasSolicitados: dias,
      periodosAfectados: calcularPeriodosAfectados(formData.fechaInicio, formData.fechaFin)
    }));
  }, [formData.fechaInicio, formData.fechaFin]);

  const calcularDiasHabiles = (fechaInicio: Date, fechaFin: Date): number => {
    let diasHabiles = 0;
    const fecha = new Date(fechaInicio);
    
    while (fecha <= fechaFin) {
      const diaSemana = fecha.getDay();
      if (diaSemana !== 0 && diaSemana !== 6) { // Excluir sábado (6) y domingo (0)
        diasHabiles++;
      }
      fecha.setDate(fecha.getDate() + 1);
    }
    
    return diasHabiles;
  };

  const calcularPeriodosAfectados = (fechaInicio: Date, fechaFin: Date) => {
    const periodos: Array<{año: number, diasUtilizados: number}> = [];
    const añoInicio = fechaInicio.getFullYear();
    const añoFin = fechaFin.getFullYear();
    
    if (añoInicio === añoFin) {
      const dias = calcularDiasHabiles(fechaInicio, fechaFin);
      periodos.push({ año: añoInicio, diasUtilizados: dias });
    } else {
      // Si cruza años, dividir por períodos
      const finAñoInicio = new Date(añoInicio, 11, 31);
      const inicioAñoFin = new Date(añoFin, 0, 1);
      
      const diasAñoInicio = calcularDiasHabiles(fechaInicio, finAñoInicio);
      const diasAñoFin = calcularDiasHabiles(inicioAñoFin, fechaFin);
      
      periodos.push({ año: añoInicio, diasUtilizados: diasAñoInicio });
      periodos.push({ año: añoFin, diasUtilizados: diasAñoFin });
    }
    
    return periodos;
  };

  const handleInputChange = (field: keyof FormularioSolicitud, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    setIsValidating(true);
    setValidationErrors([]);
    
    try {
      // Validar la solicitud
      const validacion = await validarSolicitud(formData.fechaInicio, formData.fechaFin);
      
      if (!validacion.esValida) {
        setValidationErrors(validacion.errores);
        return;
      }
      
      // Crear la solicitud
      await crearSolicitud(formData);
      
      // Limpiar formulario
      setFormData({
        fechaInicio: new Date(),
        fechaFin: new Date(),
        motivo: '',
        diasSolicitados: 0,
        diasDisponibles: 0,
        periodosAfectados: []
      });
      
      onSuccess?.();
    } catch (err) {
      console.error('Error al crear solicitud:', err);
    } finally {
      setIsValidating(false);
    }
  };

  const formatDate = (date: Date): string => {
    return date.toISOString().split('T')[0];
  };

  const getMinDate = (): string => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return formatDate(tomorrow);
  };

  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <h2 className="text-2xl font-bold text-gray-800 mb-6">
        Solicitar Vacaciones
      </h2>

      {/* Resumen de días disponibles */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-blue-800">Días Disponibles</h3>
            <p className="text-blue-600">{diasDisponibles} días</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-blue-600">Días solicitados</p>
            <p className="text-lg font-bold text-blue-800">{formData.diasSolicitados}</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Fechas */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="fechaInicio" className="block text-sm font-medium text-gray-700 mb-2">
              Fecha de Inicio
            </label>
            <input
              type="date"
              id="fechaInicio"
              min={getMinDate()}
              value={formatDate(formData.fechaInicio)}
              onChange={(e) => handleInputChange('fechaInicio', new Date(e.target.value))}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>
          
          <div>
            <label htmlFor="fechaFin" className="block text-sm font-medium text-gray-700 mb-2">
              Fecha de Fin
            </label>
            <input
              type="date"
              id="fechaFin"
              min={formatDate(formData.fechaInicio)}
              value={formatDate(formData.fechaFin)}
              onChange={(e) => handleInputChange('fechaFin', new Date(e.target.value))}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>
        </div>

        {/* Motivo */}
        <div>
          <label htmlFor="motivo" className="block text-sm font-medium text-gray-700 mb-2">
            Motivo (opcional)
          </label>
          <textarea
            id="motivo"
            value={formData.motivo}
            onChange={(e) => handleInputChange('motivo', e.target.value)}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Describe el motivo de tu solicitud de vacaciones..."
          />
        </div>

        {/* Períodos afectados */}
        {formData.periodosAfectados.length > 0 && (
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">Períodos Afectados</h4>
            <div className="bg-gray-50 rounded-lg p-3">
              {formData.periodosAfectados.map((periodo, index) => (
                <div key={index} className="flex justify-between items-center py-1">
                  <span className="text-sm text-gray-600">Año {periodo.año}</span>
                  <span className="text-sm font-medium text-gray-800">{periodo.diasUtilizados} días</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Errores de validación */}
        {(validationErrors.length > 0 || error) && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <h4 className="text-sm font-medium text-red-800 mb-2">Errores de validación</h4>
            <ul className="text-sm text-red-600 space-y-1">
              {validationErrors.map((error, index) => (
                <li key={index}>• {error}</li>
              ))}
              {error && <li>• {error}</li>}
            </ul>
          </div>
        )}

        {/* Botones */}
        <div className="flex justify-end space-x-4">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading || isValidating || formData.diasSolicitados === 0}
            className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading || isValidating ? 'Procesando...' : 'Solicitar Vacaciones'}
          </button>
        </div>
      </form>
    </div>
  );
};
