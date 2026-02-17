import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import useAttendanceCampo from '../../hooks/useAttendanceCampo';
import { Ubicacion } from '../../types/Ubicacion';
import { Zap, AlertCircle, Navigation, CheckCircle, MapPin, Clock, User, Shield, RefreshCw } from 'lucide-react';
import { Modal } from 'antd';
import { Timestamp } from 'firebase/firestore';

// Componente de Header con información del usuario
const UserHeader: React.FC = () => (
  <div className="relative overflow-hidden bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 rounded-3xl p-6 mb-6 shadow-2xl">
    <div className="absolute inset-0 bg-black/20 backdrop-blur-sm"></div>
    <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-white/10 to-transparent rounded-full -translate-y-16 translate-x-16"></div>
    <div className="absolute bottom-0 left-0 w-24 h-24 bg-gradient-to-tr from-pink-500/20 to-transparent rounded-full translate-y-12 -translate-x-12"></div>
    
    <div className="relative z-10 flex items-center">
      <div className="flex items-center space-x-4">
        <div className="relative">
          <div className="w-16 h-16 bg-gradient-to-br from-blue-400 to-purple-500 rounded-2xl flex items-center justify-center shadow-xl">
            <User className="w-8 h-8 text-white" />
          </div>
          <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-green-400 rounded-full border-2 border-white shadow-lg"></div>
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Control de Asistencia</h1>
          <p className="text-blue-100 text-sm">Sistema de Verificación Inteligente</p>
        </div>
      </div>
    </div>
  </div>
);

// Componente de estado de carga
const LoadingState: React.FC<{ message: string; subtitle?: string }> = ({ message, subtitle }) => (
  <div className="bg-gradient-to-br from-slate-50 via-white to-blue-50 rounded-3xl p-8 border border-slate-200 shadow-xl mb-6">
    <div className="text-center">
      <div className="relative mb-6">
        <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center mx-auto shadow-lg">
          <div className="animate-spin w-8 h-8 border-4 border-white/30 border-t-white rounded-full"></div>
        </div>
        <div className="absolute inset-0 w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl mx-auto animate-ping opacity-20"></div>
      </div>
      <h3 className="text-xl font-bold text-slate-800 mb-2">{message}</h3>
      {subtitle && <p className="text-slate-600 text-sm">{subtitle}</p>}
    </div>
  </div>
);

// Componente de error mejorado
const ErrorState: React.FC<{ 
  title: string; 
  message: string; 
  onRetry?: () => void;
  showLocationHelp?: boolean;
}> = ({ title, message, onRetry, showLocationHelp }) => (
  <div className="bg-gradient-to-br from-red-50 via-white to-orange-50 rounded-3xl p-6 border border-red-200 shadow-xl mb-6">
    <div className="flex items-start space-x-4 mb-6">
      <div className="w-12 h-12 bg-gradient-to-br from-red-500 to-orange-500 rounded-2xl flex items-center justify-center shadow-lg">
        <AlertCircle className="w-6 h-6 text-white" />
      </div>
      <div className="flex-1">
        <h3 className="text-lg font-bold text-red-800 mb-1">{title}</h3>
        <p className="text-red-600 text-sm">{message}</p>
      </div>
    </div>
    
    {onRetry && (
      <div className="space-y-3">
        <button
          onClick={onRetry}
          className="w-full py-4 px-6 rounded-2xl font-bold text-white bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
        >
          <div className="flex items-center justify-center space-x-3">
            <RefreshCw className="w-5 h-5" />
            <span>Reintentar</span>
          </div>
        </button>
        
        {showLocationHelp && (
          <button
            onClick={() => window.open('https://support.google.com/chrome/answer/142065?hl=es', '_blank')}
            className="w-full py-4 px-6 rounded-2xl font-bold text-white bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
          >
            <div className="flex items-center justify-center space-x-3">
              <Shield className="w-5 h-5" />
              <span>Habilitar Ubicación</span>
            </div>
          </button>
        )}
      </div>
    )}
  </div>
);

// Componente de información de ubicación mejorado
const LocationInfo: React.FC<{ ubicacion: Ubicacion }> = ({ ubicacion }) => (
  <div className="bg-gradient-to-br from-slate-50 via-white to-blue-50 rounded-3xl p-6 border border-slate-200 shadow-xl mb-6">
    <div className="flex items-center justify-between mb-4">
      <div className="flex items-center space-x-3">
        <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg">
          <MapPin className="w-6 h-6 text-white" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-800">{ubicacion.nombre}</h3>
          <p className="text-slate-600 text-sm">Ubicación activa</p>
        </div>
      </div>
      <div className="text-right">
        <div className="text-xs text-slate-500 mb-1">Radio permitido</div>
        <div className="text-lg font-bold text-blue-600">{ubicacion.radio}m</div>
      </div>
    </div>
    
    {ubicacion.horaEntrada && (
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gradient-to-br from-green-50 to-emerald-50 p-4 rounded-2xl border border-green-200">
          <div className="flex items-center justify-center mb-2">
            <Clock className="w-5 h-5 text-green-600 mr-2" />
            <span className="text-green-800 font-semibold text-sm">Entrada</span>
          </div>
          <div className="text-center">
            <span className="text-2xl font-bold text-green-700">
              {formatTime12Hour(ubicacion.horaEntrada)}
            </span>
          </div>
        </div>
        {ubicacion.horaSalida && (
          <div className="bg-gradient-to-br from-red-50 to-pink-50 p-4 rounded-2xl border border-red-200">
            <div className="flex items-center justify-center mb-2">
              <Clock className="w-5 h-5 text-red-600 mr-2" />
              <span className="text-red-800 font-semibold text-sm">Salida</span>
            </div>
            <div className="text-center">
              <span className="text-2xl font-bold text-red-700">
                {formatTime12Hour(ubicacion.horaSalida)}
              </span>
            </div>
          </div>
        )}
      </div>
    )}
  </div>
);

// Componente de distancia simplificado
const DistanceStatus: React.FC<{
  currentDistance: number | null;
  ubicacion: Ubicacion;
  isWithinRadius: boolean;
  locationLoading: boolean;
  onUpdateLocation: () => void;
}> = ({ currentDistance, ubicacion, isWithinRadius, locationLoading, onUpdateLocation }) => (
  <div className="bg-gradient-to-br from-slate-50 via-white to-blue-50 rounded-3xl p-6 border border-slate-200 shadow-xl mb-6">
    <div className="text-center mb-6">
      <button
        onClick={onUpdateLocation}
        disabled={locationLoading}
        className="w-full py-4 px-6 rounded-2xl font-medium text-slate-700 bg-gradient-to-r from-slate-50 to-white border-2 border-slate-200 hover:border-blue-300 hover:from-blue-50 hover:to-white transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl mb-6 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {locationLoading ? (
          <div className="flex items-center justify-center space-x-3">
            <div className="animate-spin w-5 h-5 border-3 border-slate-400 border-t-transparent rounded-full"></div>
            <span className="font-semibold">Actualizando ubicación...</span>
          </div>
        ) : (
          <div className="flex items-center justify-center space-x-3">
            <div className="w-6 h-6 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
              <MapPin className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold">Actualizar Ubicación</span>
          </div>
        )}
      </button>
      
      <div className="relative mb-6">
        <div className={`w-20 h-20 ${locationLoading ? 'animate-pulse' : ''} bg-gradient-to-br from-blue-500 to-purple-600 rounded-3xl flex items-center justify-center mx-auto shadow-xl`}>
          <Navigation className="w-10 h-10 text-white" />
        </div>
        {!locationLoading && (
          <div className="absolute inset-0 w-20 h-20 bg-gradient-to-br from-blue-500 to-purple-600 rounded-3xl mx-auto animate-ping opacity-20"></div>
        )}
      </div>
      
      {currentDistance !== null ? (
        <>
          <div className="mb-6">
            <div className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-2">
              {currentDistance.toFixed(0)}m
            </div>
            <p className="text-slate-600 text-sm">Distancia actual</p>
          </div>
          
          {isWithinRadius ? (
            <div className="bg-gradient-to-r from-green-50 to-emerald-50 border-2 border-green-200 rounded-2xl p-4 animate-pulse">
              <div className="flex items-center justify-center mb-2">
                <div className="w-8 h-8 bg-gradient-to-br from-green-500 to-emerald-600 rounded-full flex items-center justify-center mr-3 animate-bounce">
                  <CheckCircle className="w-5 h-5 text-white" />
                </div>
                <span className="text-green-800 font-bold text-lg">¡Dentro del área!</span>
              </div>
              <p className="text-green-700 text-center text-sm">Ubicación verificada correctamente</p>
            </div>
          ) : (
            <div className="bg-gradient-to-r from-orange-50 to-red-50 border-2 border-orange-200 rounded-2xl p-4">
              <div className="flex items-center justify-center mb-2">
                <div className="w-8 h-8 bg-gradient-to-br from-orange-500 to-red-600 rounded-full flex items-center justify-center mr-3 animate-pulse">
                  <AlertCircle className="w-5 h-5 text-white" />
                </div>
                <span className="text-orange-800 font-bold text-lg">
                  Te faltan {Math.max(0, currentDistance - ubicacion.radio).toFixed(0)}m
                </span>
              </div>
              <p className="text-orange-700 text-center text-sm">Acércate más a {ubicacion.nombre}</p>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          <div className="relative">
            <div className="animate-spin w-8 h-8 border-4 border-slate-300 border-t-blue-600 rounded-full mx-auto"></div>
            <div className="absolute inset-0 animate-ping w-8 h-8 border-2 border-blue-400/30 rounded-full"></div>
          </div>
          <div className="text-slate-600 text-center">
            <p className="font-medium animate-pulse text-lg">Calculando distancia...</p>
            <p className="text-sm text-slate-500">Obteniendo tu ubicación actual</p>
          </div>
        </div>
      )}
    </div>
  </div>
);

// Componente de mensaje de estado centralizado
const StatusMessage: React.FC<{ 
  message: string; 
  isLate?: boolean;
  canRegister: boolean;
}> = ({ message, isLate, canRegister }) => {
  const getMessageStyle = () => {
    if (!canRegister) {
      if (message.includes('⏰') || message.includes('Fuera del horario')) {
        return 'bg-gradient-to-r from-orange-50 to-red-50 border-orange-200 text-orange-800';
      }
      if (message.includes('📍') || message.includes('ubicación')) {
        return 'bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200 text-blue-800';
      }
      if (message.includes('⏱️') || message.includes('esperar')) {
        return 'bg-gradient-to-r from-purple-50 to-pink-50 border-purple-200 text-purple-800';
      }
      return 'bg-gradient-to-r from-slate-50 to-gray-50 border-slate-200 text-slate-700';
    }
    
    if (isLate) {
      return 'bg-gradient-to-r from-orange-50 to-yellow-50 border-orange-200 text-orange-800';
    }
    
    return 'bg-gradient-to-r from-green-50 to-emerald-50 border-green-200 text-green-800';
  };

  return (
    <div className={`rounded-2xl p-4 border-2 mb-6 ${getMessageStyle()}`}>
      <div className="text-center">
        <p className="font-semibold text-lg">{message}</p>
      </div>
    </div>
  );
};

// Botón principal simplificado que usa toda la lógica del hook
const MainActionButton: React.FC<{
  buttonText: string;
  canRegister: boolean;
  loading: boolean;
  buttonColor: string;
  isLate: boolean;
  hasCriticalIssues: boolean;
  onCheckIn: () => void;
}> = ({ buttonText, canRegister, loading, buttonColor, isLate, hasCriticalIssues, onCheckIn }) => {
  const getButtonStyle = () => {
    if (loading) {
      return 'bg-gradient-to-r from-slate-400 to-slate-500 cursor-not-allowed';
    }
    
    if (!canRegister || hasCriticalIssues) {
      return 'bg-gradient-to-r from-slate-300 to-slate-400 cursor-not-allowed opacity-50';
    }

    switch (buttonColor) {
      case 'warning':
        return 'bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700';
      case 'success':
        return 'bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700';
      case 'primary':
      default:
        return 'bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700';
    }
  };

  const getButtonIcon = () => {
    if (loading) return <div className="animate-spin w-6 h-6 border-3 border-white border-t-transparent rounded-full"></div>;
    if (isLate) return '⚠️';
    if (buttonText.includes('Entrada')) return '🚀';
    if (buttonText.includes('Salida')) return '🏠';
    return '✅';
  };

  return (
    <button
      onClick={onCheckIn}
      disabled={loading || !canRegister || hasCriticalIssues}
      className={`w-full py-5 px-6 rounded-2xl font-bold text-white transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-xl hover:shadow-2xl disabled:transform-none ${getButtonStyle()}`}
    >
      <div className="flex items-center justify-center space-x-3">
        <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
          {getButtonIcon()}
        </div>
        <span className="text-lg">
          {loading ? 'Registrando...' : buttonText}
        </span>
      </div>
    </button>
  );
};

// Componente de progreso de jornada
const JourneyProgress: React.FC<{ progress: { current: number; total: number; percentage: number }; statusSummary: string }> = ({ progress, statusSummary }) => (
  <div className="bg-gradient-to-br from-purple-50 via-white to-pink-50 rounded-3xl p-6 border border-purple-200 shadow-xl mb-6">
    <div className="mb-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-lg font-bold text-purple-800">Progreso del día</h3>
        <span className="text-purple-600 font-semibold">{progress.current}/{progress.total}</span>
      </div>
      <div className="w-full bg-purple-100 rounded-full h-3">
        <div 
          className="bg-gradient-to-r from-purple-500 to-pink-600 h-3 rounded-full transition-all duration-500 ease-out"
          style={{ width: `${progress.percentage}%` }}
        ></div>
      </div>
    </div>
    <p className="text-purple-700 font-medium text-center">{statusSummary}</p>
  </div>
);

// Componente de registros del día simplificado
const DailyRecords: React.FC<{ estado: any; ubicacionesAsignadas: Ubicacion[] }> = ({ estado, ubicacionesAsignadas }) => (
  <div className="bg-gradient-to-br from-slate-50 via-white to-blue-50 rounded-3xl p-6 border border-slate-200 shadow-xl mb-6">
    <h3 className="text-xl font-bold text-slate-800 mb-6 flex items-center">
      <Clock className="w-6 h-6 text-blue-600 mr-3" />
      Registros del Día
    </h3>
    
    <div className="space-y-4">
      {/* Primera Entrada */}
      <div className={`p-5 rounded-2xl border-2 transition-all duration-500 hover:scale-105 ${
        estado.entrada1 
          ? estado.esRetardo 
            ? 'bg-gradient-to-r from-orange-50 to-red-50 border-orange-200 shadow-lg' 
            : 'bg-gradient-to-r from-green-50 to-emerald-50 border-green-200 shadow-lg'
          : 'bg-gradient-to-r from-slate-50 to-slate-100 border-slate-200'
      }`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mr-4 transition-all duration-300 ${
              estado.entrada1 
                ? estado.esRetardo 
                  ? 'bg-gradient-to-br from-orange-500 to-red-600 shadow-lg animate-pulse' 
                  : 'bg-gradient-to-br from-green-500 to-emerald-600 shadow-lg animate-pulse'
                : 'bg-slate-300'
            }`}>
              <span className="text-white font-bold text-lg">🚀</span>
            </div>
            <div>
              <p className={`font-bold text-lg ${
                estado.entrada1 
                  ? estado.esRetardo 
                    ? 'text-orange-800' 
                    : 'text-green-800'
                  : 'text-slate-600'
              }`}>
                Primera Entrada
                {estado.entrada1 && estado.esRetardo && (
                  <span className="ml-2 text-xs bg-orange-100 text-orange-800 px-2 py-1 rounded-full">
                    ⚠️ RETARDO
                  </span>
                )}
              </p>
              <p className="text-sm text-slate-500">
                {getLocationName(estado.entrada1UbicacionId, ubicacionesAsignadas)}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className={`font-bold text-xl ${
              estado.entrada1 
                ? estado.esRetardo 
                  ? 'text-orange-700' 
                  : 'text-green-700'
                : 'text-slate-400'
            }`}>
              {formatServerTimestamp(estado.entrada1Timestamp)}
            </p>
            <p className={`text-sm font-medium ${
              estado.entrada1 
                ? estado.esRetardo 
                  ? 'text-orange-600' 
                  : 'text-green-600'
                : 'text-slate-500'
            }`}>
              {estado.entrada1 
                ? estado.esRetardo 
                  ? '⚠️ Registrado con RETARDO' 
                  : '✅ Registrado a tiempo'
                : '⏳ Pendiente'
              }
            </p>
          </div>
        </div>
      </div>

      {/* Primera Salida */}
      <div className={`p-5 rounded-2xl border-2 transition-all duration-500 hover:scale-105 ${
        estado.salida1 
          ? 'bg-gradient-to-r from-red-50 to-pink-50 border-red-200 shadow-lg' 
          : 'bg-gradient-to-r from-slate-50 to-slate-100 border-slate-200'
      }`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mr-4 transition-all duration-300 ${
              estado.salida1 ? 'bg-gradient-to-br from-red-500 to-pink-600 shadow-lg animate-pulse' : 'bg-slate-300'
            }`}>
              <span className="text-white font-bold text-lg">🏠</span>
            </div>
            <div>
              <p className={`font-bold text-lg ${estado.salida1 ? 'text-red-800' : 'text-slate-600'}`}>
                Primera Salida
              </p>
              <p className="text-sm text-slate-500">
                {getLocationName(estado.salida1UbicacionId, ubicacionesAsignadas)}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className={`font-bold text-xl ${estado.salida1 ? 'text-red-700' : 'text-slate-400'}`}>
              {formatServerTimestamp(estado.salida1Timestamp)}
            </p>
            <p className={`text-sm font-medium ${estado.salida1 ? 'text-red-600' : 'text-slate-500'}`}>
              {estado.salida1 ? '✅ Registrado' : '⏳ Pendiente'}
            </p>
          </div>
        </div>
      </div>

      {/* Segunda Entrada */}
      <div className={`p-5 rounded-2xl border-2 transition-all duration-500 hover:scale-105 ${
        estado.entrada2 
          ? 'bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200 shadow-lg' 
          : 'bg-gradient-to-r from-slate-50 to-slate-100 border-slate-200'
      }`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mr-4 transition-all duration-300 ${
              estado.entrada2 ? 'bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg animate-pulse' : 'bg-slate-300'
            }`}>
              <span className="text-white font-bold text-lg">🚀</span>
            </div>
            <div>
              <p className={`font-bold text-lg ${estado.entrada2 ? 'text-blue-800' : 'text-slate-600'}`}>
                Segunda Entrada (Opcional)
              </p>
              <p className="text-sm text-slate-500">
                {getLocationName(estado.entrada2UbicacionId, ubicacionesAsignadas)}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className={`font-bold text-xl ${estado.entrada2 ? 'text-blue-700' : 'text-slate-400'}`}>
              {formatServerTimestamp(estado.entrada2Timestamp)}
            </p>
            <p className={`text-sm font-medium ${estado.entrada2 ? 'text-blue-600' : 'text-slate-500'}`}>
              {estado.entrada2 ? '✅ Registrado' : '⏳ Opcional'}
            </p>
          </div>
        </div>
      </div>

      {/* Segunda Salida */}
      <div className={`p-5 rounded-2xl border-2 transition-all duration-500 hover:scale-105 ${
        estado.salida2 
          ? 'bg-gradient-to-r from-purple-50 to-pink-50 border-purple-200 shadow-lg' 
          : 'bg-gradient-to-r from-slate-50 to-slate-100 border-slate-200'
      }`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mr-4 transition-all duration-300 ${
              estado.salida2 ? 'bg-gradient-to-br from-purple-500 to-pink-600 shadow-lg animate-pulse' : 'bg-slate-300'
            }`}>
              <span className="text-white font-bold text-lg">🏠</span>
            </div>
            <div>
              <p className={`font-bold text-lg ${estado.salida2 ? 'text-purple-800' : 'text-slate-600'}`}>
                Segunda Salida (Opcional)
              </p>
              <p className="text-sm text-slate-500">
                {getLocationName(estado.salida2UbicacionId, ubicacionesAsignadas)}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className={`font-bold text-xl ${estado.salida2 ? 'text-purple-700' : 'text-slate-400'}`}>
              {formatServerTimestamp(estado.salida2Timestamp)}
            </p>
            <p className={`text-sm font-medium ${estado.salida2 ? 'text-purple-600' : 'text-slate-500'}`}>
              {estado.salida2 ? '✅ Registrado' : '⏳ Opcional'}
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
);

// Componente de footer
const Footer: React.FC = () => (
  <div className="text-center mt-8">
    <div className="bg-gradient-to-br from-slate-50 via-white to-blue-50 rounded-3xl p-6 border border-slate-200 shadow-xl">
      <div className="flex items-center justify-center space-x-3 mb-3">
        <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center">
          <Zap className="w-4 h-4 text-white" />
        </div>
        <span className="text-slate-700 font-bold text-lg">Control de Asistencia</span>
      </div>
      <p className="text-slate-600 text-sm">Sistema de verificación inteligente</p>
    </div>
  </div>
);

// Funciones auxiliares
const formatTime12Hour = (timeString: string): string => {
  if (!timeString) return '--:--';
  
  try {
    const [hours, minutes] = timeString.split(':').map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    
    return date.toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch (error) {
    return timeString;
  }
};

const getLocationName = (ubicacionId?: string, ubicacionesAsignadas?: Ubicacion[]): string => {
  if (!ubicacionId) return 'Sin ubicación';
  
  const ubicacion = ubicacionesAsignadas?.find(u => u.id === ubicacionId);
  return ubicacion ? ubicacion.nombre : 'Ubicación no encontrada';
};

const formatServerTimestamp = (timestamp?: Date | Timestamp): string => {
  if (!timestamp) return '--:--';
  const date = timestamp instanceof Timestamp ? timestamp.toDate() : timestamp;
  return date.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'America/Mexico_City',
  });
};

// Componente principal completamente modernizado
const AsistenciaUsuarioCampo: React.FC = () => {
  const { user } = useAuth();

  // Usar el hook modernizado que maneja TODA la lógica
  const {
    // Estados básicos
    ubicacionesAsignadas,
    selectedUbicacion,
    locationError,
    loading,
    estado,
    showSuccessModal,
    setShowSuccessModal,
    
    // Estados de geolocalización
    currentPosition,
    currentDistance,
    isWithinRadius,
    locationLoading,
    
    // Estados centralizados del próximo chequeo
    nextAction,
    nextActionMessage,
    canRegister,
    buttonText,
    isLate,
    buttonColor,
    
    // Estados derivados útiles
    journeyProgress,
    statusSummary,
    hasCriticalIssues,
    
    // Funciones principales simplificadas
    handleCheckIn, // Ya no necesita parámetros
    refreshLocation,
  } = useAttendanceCampo(user?.id);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 py-6 px-4">
      <div className="max-w-lg mx-auto">
        {/* Header del usuario */}
        <UserHeader />

        {/* Estados de carga */}
        {loading && (
          <LoadingState 
            message="Cargando ubicaciones..." 
            subtitle="Obteniendo tu información de asistencia"
          />
        )}

        {!loading && locationLoading && !selectedUbicacion && (
          <LoadingState 
            message="Detectando ubicación..." 
            subtitle="Buscando tu ubicación más cercana"
          />
        )}

        {/* Error sin ubicaciones asignadas */}
        {!loading && !locationError && ubicacionesAsignadas.length === 0 && (
          <ErrorState
            title="Sin ubicaciones asignadas"
            message="No tienes ubicaciones asignadas para registrar asistencia. Contacta a tu supervisor."
          />
        )}

        {/* Errores críticos de ubicación */}
        {locationError && (
          <ErrorState
            title="Error de Ubicación"
            message={locationError}
            onRetry={refreshLocation}
            showLocationHelp={locationError.includes('denegado') || locationError.includes('Permission')}
          />
        )}

        {/* Contenido principal cuando todo está listo */}
        {selectedUbicacion && !loading && estado && !locationError && (
          <>
            {/* Información de la ubicación activa */}
            <LocationInfo ubicacion={selectedUbicacion} />

            {/* Progreso de la jornada */}
            <JourneyProgress progress={journeyProgress} statusSummary={statusSummary} />

            {/* Estado/mensaje centralizado */}
            <StatusMessage 
              message={nextActionMessage} 
              isLate={isLate}
              canRegister={canRegister}
            />

            {/* Información de distancia si está disponible */}
            {currentDistance !== null && (
              <DistanceStatus
                currentDistance={currentDistance}
                ubicacion={selectedUbicacion}
                isWithinRadius={isWithinRadius}
                locationLoading={locationLoading}
                onUpdateLocation={refreshLocation}
              />
            )}

            {/* Botón principal - Toda la lógica centralizada */}
            {nextAction && (
              <div className="mb-6">
                <MainActionButton
                  buttonText={buttonText}
                  canRegister={canRegister}
                  loading={loading}
                  buttonColor={buttonColor}
                  isLate={isLate}
                  hasCriticalIssues={hasCriticalIssues || false}
                  onCheckIn={handleCheckIn} // Sin parámetros - automático
                />
              </div>
            )}

            {/* Estado completado */}
            {!nextAction && (
              <div className="text-center mb-6">
                <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-3xl p-8 border-2 border-green-200 shadow-xl">
                  <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-green-500 to-emerald-600 rounded-3xl mb-4 shadow-xl animate-bounce">
                    <CheckCircle className="w-10 h-10 text-white" />
                  </div>
                  <h3 className="text-2xl font-bold text-green-800 mb-2 animate-pulse">¡Jornada Completada!</h3>
                  <p className="text-green-600 text-lg">Has registrado todas las asistencias para hoy</p>
                </div>
              </div>
            )}

            {/* Registros detallados del día */}
            <DailyRecords estado={estado} ubicacionesAsignadas={ubicacionesAsignadas} />
          </>
        )}

        {/* Footer */}
        <Footer />
      </div>

      {/* Modal de éxito mejorado */}
      <Modal
        title={
          <div className="flex items-center space-x-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center animate-pulse ${
              showSuccessModal && isLate
                ? 'bg-gradient-to-br from-orange-500 to-red-600'
                : 'bg-gradient-to-br from-green-500 to-emerald-600'
            }`}>
              {showSuccessModal && isLate ? (
                <AlertCircle className="w-6 h-6 text-white" />
              ) : (
                <CheckCircle className="w-6 h-6 text-white" />
              )}
            </div>
            <span className="text-xl font-bold text-slate-800">
              {showSuccessModal && isLate ? 'Registro con Retardo' : 'Registro Exitoso'}
            </span>
          </div>
        }
        open={!!showSuccessModal}
        onOk={() => setShowSuccessModal(null)}
        onCancel={() => setShowSuccessModal(null)}
        footer={[
          <button
            key="ok"
            className={`text-white py-4 px-8 rounded-2xl transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-xl hover:shadow-2xl ${
              showSuccessModal && isLate
                ? 'bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700'
                : 'bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700'
            }`}
            onClick={() => setShowSuccessModal(null)}
          >
            ¡Entendido!
          </button>,
        ]}
        centered
        className="rounded-3xl"
      >
        <div className="text-center py-6">
          <div className="mb-6">
            <div className={`w-20 h-20 rounded-3xl flex items-center justify-center mx-auto mb-6 animate-bounce ${
              showSuccessModal && isLate
                ? 'bg-gradient-to-br from-orange-500 to-red-600'
                : 'bg-gradient-to-br from-green-500 to-emerald-600'
            }`}>
              {showSuccessModal && isLate ? (
                <AlertCircle className="w-10 h-10 text-white" />
              ) : (
                <CheckCircle className="w-10 h-10 text-white" />
              )}
            </div>
            <h3 className={`text-3xl font-bold mb-3 ${
              showSuccessModal && isLate
                ? 'text-orange-700'
                : 'text-green-700'
            }`}>
              {showSuccessModal && isLate ? 'Registro con Retardo' : '¡Registro Exitoso!'}
            </h3>
          </div>
          <p className="text-slate-600 mb-4 text-xl">
            {showSuccessModal && isLate 
              ? 'Tu entrada fue registrada pero con retardo. Recuerda llegar a tiempo.'
              : 'Tu registro de asistencia fue procesado correctamente.'
            }
          </p>
          <p className={`font-bold text-xl ${
            showSuccessModal && isLate
              ? 'text-orange-800'
              : 'text-slate-800'
          }`}>
            {showSuccessModal && isLate ? '¡Mejora tu puntualidad!' : '¡Buen trabajo!'}
          </p>
        </div>
      </Modal>
    </div>
  );
};

export default AsistenciaUsuarioCampo;