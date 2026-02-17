import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { fetchUbicacionesAsignadas } from '../../services/attendanceService';
import useAttendance from '../../hooks/useAttendance';
import { Ubicacion } from '../../types/Ubicacion';
import { AttendanceStatus } from '../../types/RegistroAsistencia';
import { Building2, Zap, AlertCircle, Navigation, CheckCircle, MapPin, Clock } from 'lucide-react';
import { Modal } from 'antd';
import { Timestamp } from 'firebase/firestore';
import UserAvatar from '../../components/cards/UserAvatar';
import Confetti from 'react-confetti';
import dayjs from 'dayjs';

type AccionAsistencia = "entrada" | "inicioComida" | "finComida" | "salida";

const AttendanceVerification: React.FC = () => {
  const { user } = useAuth();
  const [ubicacionesAsignadas, setUbicacionesAsignadas] = useState<Ubicacion[]>([]);
  const [_selectedUbicacion, setSelectedUbicacion] = useState<Ubicacion | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showConfirmActionModal, setShowConfirmActionModal] = useState(false);
  const [pendingAction, setPendingAction] = useState<AccionAsistencia | null>(null);
  const [showBirthdayModal, setShowBirthdayModal] = useState(false);

  const {
    isWithinRadius,
    currentDistance,
    locationLoading,
    locationError: attendanceLocationError,
    loading: attendanceLoading,
    handleCheckIn,
    handleOmitirComida,
    confirmOmitirComida,
    showOmitirComidaModal,
    setShowOmitirComidaModal,
    getActiveButton,
    getCurrentPosition,
    showEntradaExitosaModal,
    setShowEntradaExitosaModal,
    showRetardoModal,
    setShowRetardoModal,
    showInicioComidaModal,
    setShowInicioComidaModal,
    showFinComidaModal,
    setShowFinComidaModal,
    showSalidaModal,
    setShowSalidaModal,
    selectedUbicacion: autoSelectedUbicacion,
    attendanceStatus,
    ubicacionNamesMap,
  } = useAttendance(user?.id, ubicacionesAsignadas, setSelectedUbicacion, user?.ignorarRetardo || false);

  // Verificar si hoy es el cumpleaños del usuario y mostrar el modal solo una vez
  useEffect(() => {
    if (user?.fechaNacimiento) {
      const today = dayjs();
      let birthDate: dayjs.Dayjs | null = null;
      if (typeof user.fechaNacimiento === 'string') {
        birthDate = dayjs(user.fechaNacimiento);
      } else if (user.fechaNacimiento?.toDate) {
        birthDate = dayjs(user.fechaNacimiento.toDate());
      }
      if (birthDate && today.format('DD/MM') === birthDate.format('DD/MM')) {
        const birthdayShown = sessionStorage.getItem(`birthdayModalShown_${user.id}_${today.format('YYYY-MM-DD')}`);
        if (!birthdayShown) {
          setShowBirthdayModal(true);
          sessionStorage.setItem(`birthdayModalShown_${user.id}_${today.format('YYYY-MM-DD')}`, 'true');
        }
      }
    }
  }, [user]);

  // Obtener ubicaciones asignadas
  useEffect(() => {
    if (user?.id) {
      fetchUbicacionesAsignadas(
        user.id,
        setUbicacionesAsignadas,
        setSelectedUbicacion,
        (status: AttendanceStatus) => {
          console.log('fetchUbicacionesAsignadas: Estado de asistencia actualizado:', status);
        },
        setLocationError,
        setLoading
      );
    } else {
      setLocationError('Usuario no autenticado. Por favor, inicia sesión.');
    }
  }, [user]);

  // Funciones auxiliares para el card integrado
  const formatTime12Hour = (timeString: string): string => {
    if (!timeString) return '--:--';

    try {
      const [hours, minutes] = timeString.split(':').map(Number);
      const date = new Date();
      date.setHours(hours, minutes, 0, 0);

      return date.toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch (error) {
      return timeString;
    }
  };

  const getLocationName = (ubicacionId?: string): string => {
    return ubicacionId ? ubicacionNamesMap.get(ubicacionId) || 'Ubicación desconocida' : 'Sin ubicación';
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

  const getActionDisplayName = (tipo: string): string => {
    switch (tipo) {
      case 'entrada': return 'Entrada';
      case 'inicioComida': return 'Inicio de Comida';
      case 'finComida': return 'Fin de Comida';
      case 'salida': return 'Salida';
      default: return tipo.charAt(0).toUpperCase() + tipo.slice(1).replace(/([A-Z])/g, ' $1').trim();
    }
  };

  const handleConfirmAction = () => {
    if (pendingAction) {
      handleCheckIn(pendingAction);
      setShowConfirmActionModal(false);
      setPendingAction(null);
    }
  };

  const handleActionClick = (tipo: AccionAsistencia) => {
    setPendingAction(tipo);
    setShowConfirmActionModal(true);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-slate-50 to-indigo-50 py-4 px-2">
      <div className="max-w-lg mx-auto">
        <div className="text-center mb-6">
          <div className="relative mb-4">
            <div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-blue-600 rounded-xl blur-lg opacity-20"></div>
            <div className="relative bg-gradient-to-r from-blue-500 to-blue-600 rounded-xl p-4 text-white shadow-xl">
              <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-3 backdrop-blur-sm">
                <Building2 className="w-6 h-6 text-white" />
              </div>
              <h1 className="text-xl font-bold mb-1">Verificación</h1>
              <p className="text-blue-100 text-sm">Control de Asistencia</p>
            </div>
          </div>
        </div>

        {loading && (
          <div className="text-center mb-4">
            <div className="bg-gradient-to-br from-blue-50 to-white rounded-xl p-4 border border-blue-200 shadow-lg">
              <div className="relative mb-3">
                <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-200 border-t-blue-600 mx-auto"></div>
                <div className="absolute inset-0 animate-ping rounded-full h-10 w-10 border-2 border-blue-400/30"></div>
              </div>
              <p className="text-slate-700 font-medium animate-pulse text-sm">Cargando ubicaciones...</p>
              <p className="text-slate-500 text-xs mt-1">Obteniendo tu información</p>
            </div>
          </div>
        )}

        {!loading && !locationError && !attendanceLocationError && !autoSelectedUbicacion && ubicacionesAsignadas.length > 0 && (
          <div className="text-center mb-4">
            <div className="bg-gradient-to-br from-green-50 to-white rounded-xl p-4 border border-green-200 shadow-lg">
              <div className="relative mb-3">
                <div className="animate-spin rounded-full h-10 w-10 border-4 border-green-200 border-t-green-600 mx-auto"></div>
                <div className="absolute inset-0 animate-ping rounded-full h-10 w-10 border-2 border-green-400/30"></div>
              </div>
              <p className="text-slate-700 font-medium animate-pulse text-sm">Buscando ubicación...</p>
              <p className="text-slate-500 text-xs mt-1">Detectando tu ubicación más cercana</p>
            </div>
          </div>
        )}

        {!loading && !locationError && !attendanceLocationError && ubicacionesAsignadas.length === 0 && (
          <div className="bg-gradient-to-br from-red-50 to-white rounded-xl p-4 border border-red-200 shadow-lg mb-4">
            <div className="flex items-center mb-3">
              <div className="w-10 h-10 bg-red-500 rounded-full flex items-center justify-center mr-3">
                <AlertCircle className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-red-800 font-bold text-base">Sin ubicaciones asignadas</h3>
                <p className="text-red-600 text-xs">
                  No tienes ubicaciones asignadas. Contacta a tu supervisor.
                </p>
              </div>
            </div>
            <div className="bg-red-100 rounded-lg p-3">
              <p className="text-red-700 text-xs font-medium">¿Qué hacer?</p>
              <ul className="text-red-600 text-xs mt-2 space-y-1">
                <li>• Contacta a tu supervisor</li>
                <li>• Solicita que te asigne una ubicación</li>
                <li>• Verifica tu información de empleado</li>
              </ul>
            </div>
          </div>
        )}

        {(locationError || attendanceLocationError) && (currentDistance === null || currentDistance === undefined) && (
          <div className="mb-4">
            <div className="bg-gradient-to-br from-red-50 to-white rounded-xl p-4 border border-red-200 shadow-lg mb-4">
              <div className="flex items-center mb-3">
                <div className="w-10 h-10 bg-red-500 rounded-full flex items-center justify-center mr-3">
                  <AlertCircle className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-red-800 font-bold text-base">Error de Ubicación</h3>
                  <p className="text-red-600 text-xs">{locationError || attendanceLocationError}</p>
                </div>
              </div>
              <div className="space-y-4">
                <button
                  onClick={getCurrentPosition}
                  disabled={locationLoading}
                  className="w-full py-4 px-6 rounded-xl font-medium text-white bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
                >
                  {locationLoading ? (
                    <div className="flex items-center justify-center space-x-3">
                      <div className="relative">
                        <div className="animate-spin w-5 h-5 border-3 border-white border-t-transparent rounded-full"></div>
                        <div className="absolute inset-0 animate-ping w-5 h-5 border-2 border-white/30 rounded-full"></div>
                      </div>
                      <span className="font-semibold">Intentando de nuevo...</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center space-x-3">
                      <div className="w-6 h-6 bg-white/20 rounded-full flex items-center justify-center">
                        <Navigation className="w-4 h-4 text-white" />
                      </div>
                      <span className="font-semibold">Actualizar Ubicación</span>
                    </div>
                  )}
                </button>
                {(locationError?.includes('Permiso de ubicación denegado') || attendanceLocationError?.includes('Permiso de ubicación denegado')) && (
                  <button
                    onClick={() => window.open('https://support.google.com/chrome/answer/142065?hl=es', '_blank')}
                    className="w-full py-4 px-6 rounded-xl font-medium text-white bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
                  >
                    <div className="flex items-center justify-center space-x-3">
                      <div className="w-6 h-6 bg-white/20 rounded-full flex items-center justify-center">
                        <Navigation className="w-4 h-4 text-white" />
                      </div>
                      <span className="font-semibold">Permitir Ubicación</span>
                    </div>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {autoSelectedUbicacion && !loading && (
          <div className="space-y-4">
            {/* Información de ubicación */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-xl p-4 border border-slate-200 shadow-lg">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center">
                  <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center mr-3">
                    <MapPin className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <h3 className="text-slate-800 font-bold text-sm">{autoSelectedUbicacion.nombre}</h3>
                    <p className="text-slate-600 text-xs">Ubicación asignada</p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Radio</div>
                  <div className="text-sm font-bold text-blue-600">{autoSelectedUbicacion.radio}m</div>
                </div>
              </div>

              {/* Horarios */}
              {autoSelectedUbicacion.horaEntrada && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-green-50 p-3 rounded-lg border border-green-200">
                    <div className="flex items-center justify-center mb-1">
                      <Clock className="w-4 h-4 text-green-600 mr-1" />
                      <span className="text-green-800 font-semibold text-xs">Entrada</span>
                    </div>
                    <div className="text-center">
                      <span className="text-lg font-bold text-green-700">{formatTime12Hour(autoSelectedUbicacion.horaEntrada)}</span>
                    </div>
                  </div>
                  {autoSelectedUbicacion.horaSalida && (
                    <div className="bg-red-50 p-3 rounded-lg border border-red-200">
                      <div className="flex items-center justify-center mb-1">
                        <Clock className="w-4 h-4 text-red-600 mr-1" />
                        <span className="text-red-800 font-semibold text-xs">Salida</span>
                      </div>
                      <div className="text-center">
                        <span className="text-lg font-bold text-red-700">{formatTime12Hour(autoSelectedUbicacion.horaSalida)}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Estado de asistencia completa */}
            {!attendanceLocationError && attendanceStatus.salida && (
              <div className="text-center">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-green-500 to-green-600 rounded-full mb-3 shadow-lg animate-bounce">
                  <CheckCircle className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-xl font-bold text-green-800 mb-2 animate-pulse">¡Asistencia Completa!</h3>
                <p className="text-green-600 text-sm">Has registrado todas las asistencias para hoy</p>
              </div>
            )}

            {/* Información de distancia y botones */}
            {currentDistance !== null && !attendanceStatus.salida && (
              <>
                <div className="bg-gradient-to-br from-slate-50 to-white rounded-xl p-4 border border-slate-200">
                  <div className="text-center mb-4">
                    <div className={`inline-flex items-center justify-center w-12 h-12 ${locationLoading ? 'animate-pulse' : ''} bg-gradient-to-r from-blue-500 to-blue-600 rounded-full mb-3 shadow-lg`}>
                      <MapPin className="w-6 h-6 text-white" />
                    </div>
                    {currentDistance !== null && autoSelectedUbicacion ? (
                      <>
                        <div className="mb-4 animate-fade-in">
                          <div className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-blue-700 bg-clip-text text-transparent mb-1 animate-pulse">
                            {currentDistance.toFixed(0)}m
                          </div>
                          <p className="text-slate-600 text-xs">Distancia actual</p>
                        </div>

                        {isWithinRadius ? (
                          <div className="bg-gradient-to-r from-green-50 to-green-100 border border-green-200 rounded-lg p-3 animate-pulse">
                            <div className="flex items-center justify-center mb-1">
                              <div className="w-6 h-6 bg-green-500 rounded-full flex items-center justify-center mr-2 animate-bounce">
                                <CheckCircle className="w-4 h-4 text-white" />
                              </div>
                              <span className="text-green-800 font-bold text-sm">¡Dentro del rango!</span>
                            </div>
                            <p className="text-green-700 text-center text-xs">Perfecto, puedes registrar tu asistencia</p>
                          </div>
                        ) : (
                          <div className="bg-gradient-to-r from-orange-50 to-orange-100 border border-orange-200 rounded-lg p-3">
                            <div className="flex items-center justify-center mb-1">
                              <div className="w-6 h-6 bg-orange-500 rounded-full flex items-center justify-center mr-2 animate-pulse">
                                <AlertCircle className="w-4 h-4 text-white" />
                              </div>
                              <span className="text-orange-800 font-bold text-sm">Te faltan {Math.max(0, currentDistance - autoSelectedUbicacion.radio).toFixed(0)}m</span>
                            </div>
                            <p className="text-orange-700 text-center text-xs">Acércate más a {autoSelectedUbicacion.nombre}</p>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="space-y-3">
                        <div className="relative">
                          <div className="animate-spin w-6 h-6 border-3 border-slate-300 border-t-blue-600 rounded-full mx-auto"></div>
                          <div className="absolute inset-0 animate-ping w-6 h-6 border-2 border-blue-400/30 rounded-full"></div>
                        </div>
                        <div className="text-slate-600 text-center">
                          <p className="font-medium animate-pulse text-sm">Calculando distancia...</p>
                          <p className="text-xs text-slate-500">Obteniendo tu ubicación actual</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Botones de acción */}
                <div className="space-y-3">
                  {getActiveButton()
                    .filter((tipo) => tipo !== 'omitirComida')
                    .map((tipo) => {
                      const isButtonEnabled = isWithinRadius && !attendanceLoading && !locationLoading;

                      const getButtonStyle = () => {
                        if (!isButtonEnabled) return 'bg-slate-200 text-slate-400 cursor-not-allowed';

                        switch (tipo) {
                          case 'entrada':
                            return 'bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white';
                          case 'inicioComida':
                            return 'bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white';
                          case 'finComida':
                            return 'bg-gradient-to-r from-yellow-500 to-yellow-600 hover:from-yellow-600 hover:to-yellow-700 text-white';
                          case 'salida':
                            return 'bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white';
                          default:
                            return 'bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white';
                        }
                      };

                      const getButtonIcon = () => {
                        switch (tipo) {
                          case 'entrada': return '🚀';
                          case 'inicioComida': return '🍽️';
                          case 'finComida': return '✅';
                          case 'salida': return '🏠';
                          default: return '📝';
                        }
                      };

                      const getButtonText = () => {
                        switch (tipo) {
                          case 'entrada': return 'Registrar Entrada';
                          case 'inicioComida': return 'Iniciar Comida';
                          case 'finComida': return 'Finalizar Comida';
                          case 'salida': return 'Registrar Salida';
                          default: return `Registrar ${String(tipo).charAt(0).toUpperCase() + String(tipo).slice(1).replace(/([A-Z])/g, ' $1').trim()}`;
                        }
                      };

                      return (
                        <button
                          key={tipo}
                          onClick={() => handleActionClick(tipo)}
                          disabled={!isButtonEnabled}
                          className={`w-full py-3 px-4 rounded-xl font-bold transition-all duration-300 transform ${isButtonEnabled
                            ? `${getButtonStyle()} hover:scale-105 shadow-lg hover:shadow-xl active:scale-95`
                            : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            }`}
                        >
                          {attendanceLoading ? (
                            <div className="flex items-center justify-center space-x-2">
                              <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></div>
                              <span className="text-sm">Procesando...</span>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center space-x-2">
                              <span className="text-lg">{getButtonIcon()}</span>
                              <span className="text-sm">{getButtonText()}</span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                </div>

                {/* Botón de omitir comida */}
                {getActiveButton().includes('omitirComida') && (
                  <button
                    onClick={handleOmitirComida}
                    disabled={!isWithinRadius || attendanceLoading || locationLoading}
                    className="w-full py-3 px-4 rounded-xl font-bold bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 text-white transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
                  >
                    <div className="flex items-center justify-center space-x-2">
                      <span className="text-lg">⏭️</span>
                      <span className="text-sm">Omitir Comida y Salir</span>
                    </div>
                  </button>
                )}
              </>
            )}

            {/* Registros del día */}
            <div className="bg-gradient-to-br from-slate-50 to-white rounded-xl p-4 border border-slate-200">
              <h3 className="text-lg font-bold text-slate-800 mb-3 flex items-center">
                <Clock className="w-5 h-5 text-blue-600 mr-2" />
                Registros del Día
              </h3>

              <div className="space-y-2">
                {/* Entrada */}
                <div className={`p-3 rounded-lg border-2 transition-all duration-500 hover:scale-105 ${attendanceStatus.entrada
                  ? 'bg-gradient-to-r from-green-50 to-green-100 border-green-200 shadow-lg'
                  : 'bg-gradient-to-r from-slate-50 to-slate-100 border-slate-200'
                  }`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center mr-3 transition-all duration-300 ${attendanceStatus.entrada ? 'bg-green-500 shadow-lg animate-pulse' : 'bg-slate-300'
                        }`}>
                        <span className="text-white font-bold text-sm">🚀</span>
                      </div>
                      <div>
                        <p className={`font-semibold text-sm ${attendanceStatus.entrada ? 'text-green-800' : 'text-slate-600'}`}>
                          Entrada
                        </p>
                        <p className="text-xs text-slate-500">
                          {getLocationName(attendanceStatus.entradaUbicacionId)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`font-bold text-base ${attendanceStatus.entrada ? 'text-green-700' : 'text-slate-400'}`}>
                        {formatServerTimestamp(attendanceStatus.entradaTimestamp)}
                      </p>
                      <p className={`text-xs font-medium ${attendanceStatus.entrada ? 'text-green-600' : 'text-slate-500'}`}>
                        {attendanceStatus.entrada ? '✅ Registrado' : '⏳ Pendiente'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Comida */}
                {autoSelectedUbicacion.tieneComida && (
                  <>
                    <div className={`p-3 rounded-lg border-2 transition-all duration-500 hover:scale-105 ${attendanceStatus.inicioComida
                      ? 'bg-gradient-to-r from-orange-50 to-orange-100 border-orange-200 shadow-lg'
                      : 'bg-gradient-to-r from-slate-50 to-slate-100 border-slate-200'
                      }`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center mr-3 transition-all duration-300 ${attendanceStatus.inicioComida ? 'bg-orange-500 shadow-lg animate-pulse' : 'bg-slate-300'
                            }`}>
                            <span className="text-white font-bold text-sm">🍽️</span>
                          </div>
                          <div>
                            <p className={`font-semibold text-sm ${attendanceStatus.inicioComida ? 'text-orange-800' : 'text-slate-600'}`}>
                              Inicio Comida
                            </p>
                            <p className="text-xs text-slate-500">
                              {getLocationName(attendanceStatus.inicioComidaUbicacionId)}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className={`font-bold text-base ${attendanceStatus.inicioComida ? 'text-orange-700' : 'text-slate-400'}`}>
                            {formatServerTimestamp(attendanceStatus.inicioComidaTimestamp)}
                          </p>
                          <p className={`text-xs font-medium ${attendanceStatus.inicioComida ? 'text-orange-600' : 'text-slate-500'}`}>
                            {attendanceStatus.inicioComida ? '✅ Registrado' : '⏳ Pendiente'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className={`p-3 rounded-lg border-2 transition-all duration-500 hover:scale-105 ${attendanceStatus.finComida
                      ? 'bg-gradient-to-r from-yellow-50 to-yellow-100 border-yellow-200 shadow-lg'
                      : 'bg-gradient-to-r from-slate-50 to-slate-100 border-slate-200'
                      }`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center mr-3 transition-all duration-300 ${attendanceStatus.finComida ? 'bg-yellow-500 shadow-lg animate-pulse' : 'bg-slate-300'
                            }`}>
                            <span className="text-white font-bold text-sm">✅</span>
                          </div>
                          <div>
                            <p className={`font-semibold text-sm ${attendanceStatus.finComida ? 'text-yellow-800' : 'text-slate-600'}`}>
                              Fin Comida
                            </p>
                            <p className="text-xs text-slate-500">
                              {getLocationName(attendanceStatus.finComidaUbicacionId)}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className={`font-bold text-base ${attendanceStatus.finComida ? 'text-yellow-700' : 'text-slate-400'}`}>
                            {formatServerTimestamp(attendanceStatus.finComidaTimestamp)}
                          </p>
                          <p className={`text-xs font-medium ${attendanceStatus.finComida ? 'text-yellow-600' : 'text-slate-500'}`}>
                            {attendanceStatus.finComida ? '✅ Registrado' : '⏳ Pendiente'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Salida */}
                <div className={`p-3 rounded-lg border-2 transition-all duration-500 hover:scale-105 ${attendanceStatus.salida
                  ? 'bg-gradient-to-r from-red-50 to-red-100 border-red-200 shadow-lg'
                  : 'bg-gradient-to-r from-slate-50 to-slate-100 border-slate-200'
                  }`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center mr-3 transition-all duration-300 ${attendanceStatus.salida ? 'bg-red-500 shadow-lg animate-pulse' : 'bg-slate-300'
                        }`}>
                        <span className="text-white font-bold text-sm">🏠</span>
                      </div>
                      <div>
                        <p className={`font-semibold text-sm ${attendanceStatus.salida ? 'text-red-800' : 'text-slate-600'}`}>
                          Salida
                        </p>
                        <p className="text-xs text-slate-500">
                          {getLocationName(attendanceStatus.salidaUbicacionId)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`font-bold text-base ${attendanceStatus.salida ? 'text-red-700' : 'text-slate-400'}`}>
                        {formatServerTimestamp(attendanceStatus.salidaTimestamp)}
                      </p>
                      <p className={`text-xs font-medium ${attendanceStatus.salida ? 'text-red-600' : 'text-slate-500'}`}>
                        {attendanceStatus.salida ? '✅ Registrado' : '⏳ Pendiente'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Botón de actualizar ubicación */}
                {getActiveButton().length > 0 && (
                  <button
                    onClick={getCurrentPosition}
                    disabled={locationLoading}
                    className={`w-full py-3 px-4 rounded-xl font-medium transition-all duration-300 transform ${locationLoading
                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      : 'bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white hover:scale-105 shadow-lg hover:shadow-xl active:scale-95'
                      }`}
                  >
                    {locationLoading ? (
                      <div className="flex items-center justify-center space-x-2">
                        <div className="animate-spin w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full"></div>
                        <span className="text-sm animate-pulse">Actualizando ubicación...</span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center space-x-2">
                        <div className="w-6 h-6 bg-white/20 rounded-full flex items-center justify-center">
                          <MapPin className="w-4 h-4 text-white" />
                        </div>
                        <span className="text-sm font-semibold">Actualizar Ubicación</span>
                      </div>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="text-center mt-6">
          <div className="bg-gradient-to-br from-slate-50 to-white rounded-xl p-4 border border-slate-200 shadow-lg">
            <div className="flex items-center justify-center space-x-2 mb-2">
              <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center">
                <Zap className="w-3 h-3 text-blue-600" />
              </div>
              <span className="text-slate-700 font-semibold text-sm">Sistema de Control de Asistencia</span>
            </div>
            <p className="text-slate-600 text-xs">Mantén activada tu ubicación para mejores resultados</p>
            <div className="mt-3 pt-3 border-t border-slate-200">
              <div className="flex items-center justify-center space-x-3 text-xs text-slate-500">
                <div className="flex items-center space-x-1">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  <span>Conectado</span>
                </div>
                <div className="flex items-center space-x-1">
                  <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                  <span>En línea</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal de felicitación de cumpleaños */}
        <Modal
          title={
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-gradient-to-r from-pink-500 to-purple-600 rounded-full flex items-center justify-center animate-pulse">
                <span className="text-white text-lg">🎉</span>
              </div>
              <span className="text-xl font-bold text-slate-800">¡Feliz Cumpleaños!</span>
            </div>
          }
          open={showBirthdayModal}
          onOk={() => setShowBirthdayModal(false)}
          onCancel={() => setShowBirthdayModal(false)}
          footer={[
            <button
              key="ok"
              className="bg-gradient-to-r from-blue-500 to-blue-600 text-white py-3 px-6 rounded-xl hover:from-blue-600 hover:to-blue-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
              onClick={() => setShowBirthdayModal(false)}
            >
              ¡Gracias!
            </button>,
          ]}
          centered
          className="rounded-2xl"
        >
          <div className="relative text-center py-4">
            <Confetti
              width={window.innerWidth}
              height={window.innerHeight}
              numberOfPieces={200}
              recycle={false}
              run={showBirthdayModal}
              className="absolute inset-0"
            />
            <div className="relative z-10">
              <div className="mb-6">
                <UserAvatar
                  photoUrl={user?.photoUrl || null}
                  nombre={user?.nombre || 'Usuario'}
                  size={96}
                  shape="circle"
                  className="mx-auto border-4 border-yellow-300 shadow-lg"
                />
                <h3 className="text-2xl font-bold text-blue-600 mt-4 mb-2">¡{user?.nombre || 'Usuario'}, feliz cumpleaños!</h3>
              </div>
              <p className="text-slate-600 mb-4 text-lg">
                ¡Que tengas un día increíble lleno de alegría y celebración! 🎂🎈
              </p>
              <p className="text-slate-800 font-semibold text-lg">¡Disfruta tu día especial!</p>
            </div>
          </div>
        </Modal>

        {/* Modal de confirmación de acción */}
        <Modal
          title={
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-blue-600 rounded-full flex items-center justify-center animate-pulse">
                <AlertCircle className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-slate-800">Confirmar Acción</span>
            </div>
          }
          open={showConfirmActionModal}
          onOk={handleConfirmAction}
          onCancel={() => {
            setShowConfirmActionModal(false);
            setPendingAction(null);
          }}
          footer={[
            <button
              key="cancel"
              className="bg-gradient-to-r from-slate-400 to-slate-500 text-white py-3 px-6 rounded-xl hover:from-slate-500 hover:to-slate-600 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl mr-3"
              onClick={() => {
                setShowConfirmActionModal(false);
                setPendingAction(null);
              }}
            >
              Cancelar
            </button>,
            <button
              key="confirm"
              className="bg-gradient-to-r from-blue-500 to-blue-600 text-white py-3 px-6 rounded-xl hover:from-blue-600 hover:to-blue-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
              onClick={handleConfirmAction}
            >
              Confirmar
            </button>,
          ]}
          centered
          className="rounded-2xl"
        >
          <div className="text-center py-4">
            <div className="mb-6">
              <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-blue-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-pulse">
                <AlertCircle className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-2xl font-bold text-blue-700 mb-2">¿Confirmar {pendingAction ? getActionDisplayName(pendingAction) : 'Acción'}?</h3>
            </div>
            <p className="text-slate-600 mb-4 text-lg">
              ¿Estás seguro de que quieres registrar {pendingAction ? getActionDisplayName(pendingAction).toLowerCase() : 'esta acción'}?
            </p>
            <p className="text-slate-800 font-semibold text-lg">Esta acción no se puede deshacer.</p>
          </div>
        </Modal>

        {/* Modales existentes */}
        <Modal
          title={
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-gradient-to-r from-green-500 to-green-600 rounded-full flex items-center justify-center animate-pulse">
                <CheckCircle className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-slate-800">Entrada Registrada</span>
            </div>
          }
          open={showEntradaExitosaModal}
          onOk={() => setShowEntradaExitosaModal(false)}
          onCancel={() => setShowEntradaExitosaModal(false)}
          footer={[
            <button
              key="ok"
              className="bg-gradient-to-r from-green-500 to-green-600 text-white py-3 px-6 rounded-xl hover:from-green-600 hover:to-green-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
              onClick={() => setShowEntradaExitosaModal(false)}
            >
              ¡Entendido!
            </button>,
          ]}
          centered
          className="rounded-2xl"
        >
          <div className="text-center py-4">
            <div className="mb-6">
              <div className="w-16 h-16 bg-gradient-to-r from-green-500 to-green-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                <CheckCircle className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-2xl font-bold text-green-700 mb-2">¡Entrada Exitosa!</h3>
            </div>
            <p className="text-slate-600 mb-4 text-lg">
              Tu entrada fue registrada exitosamente en <span className="font-semibold text-blue-600">{getLocationName(attendanceStatus.entradaUbicacionId)}</span>.
            </p>
            <p className="text-slate-800 font-semibold text-lg">¡Buen comienzo, sigue así! 🚀</p>
          </div>
        </Modal>

        <Modal
          title={
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-gradient-to-r from-yellow-500 to-yellow-600 rounded-full flex items-center justify-center animate-pulse">
                <AlertCircle className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-slate-800">¡Llegaste tarde!</span>
            </div>
          }
          open={showRetardoModal}
          onOk={() => setShowRetardoModal(false)}
          onCancel={() => setShowRetardoModal(false)}
          footer={[
            <button
              key="ok"
              className="bg-gradient-to-r from-yellow-500 to-yellow-600 text-white py-3 px-6 rounded-xl hover:from-yellow-600 hover:to-yellow-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
              onClick={() => setShowRetardoModal(false)}
            >
              Entendido
            </button>,
          ]}
          centered
          className="rounded-2xl"
        >
          <div className="text-center py-4">
            <div className="mb-6">
              <div className="w-16 h-16 bg-gradient-to-r from-yellow-500 to-yellow-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-pulse">
                <AlertCircle className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-2xl font-bold text-yellow-700 mb-2">¡Retardo Detectado!</h3>
            </div>
            <p className="text-slate-600 mb-4 text-lg">
              Tu entrada fue registrada con retardo en <span className="font-semibold text-blue-600">{getLocationName(attendanceStatus.entradaUbicacionId)}</span> porque se realizó más de 10 minutos después de tu horario (<span className="font-bold text-red-600">{formatTime12Hour(autoSelectedUbicacion?.horaEntrada || '')}</span>).
            </p>
            <p className="text-slate-800 font-semibold text-lg">¡Procura llegar temprano mañana! ⏰</p>
          </div>
        </Modal>

        <Modal
          title={
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-gradient-to-r from-orange-500 to-orange-600 rounded-full flex items-center justify-center animate-pulse">
                <CheckCircle className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-slate-800">Inicio de Comida Registrado</span>
            </div>
          }
          open={showInicioComidaModal}
          onOk={() => setShowInicioComidaModal(false)}
          onCancel={() => setShowInicioComidaModal(false)}
          footer={[
            <button
              key="ok"
              className="bg-gradient-to-r from-orange-500 to-orange-600 text-white py-3 px-6 rounded-xl hover:from-orange-600 hover:to-orange-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
              onClick={() => setShowInicioComidaModal(false)}
            >
              ¡Entendido!
            </button>,
          ]}
          centered
          className="rounded-2xl"
        >
          <div className="text-center py-4">
            <div className="mb-6">
              <div className="w-16 h-16 bg-gradient-to-r from-orange-500 to-orange-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                <CheckCircle className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-2xl font-bold text-orange-700 mb-2">¡Comida Iniciada!</h3>
            </div>
            <p className="text-slate-600 mb-4 text-lg">
              Tu inicio de comida fue registrado exitosamente en <span className="font-semibold text-blue-600">{getLocationName(attendanceStatus.inicioComidaUbicacionId)}</span>.
            </p>
            <p className="text-slate-800 font-semibold text-lg">¡Disfruta tu comida! 🍽️</p>
          </div>
        </Modal>

        <Modal
          title={
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-gradient-to-r from-yellow-500 to-yellow-600 rounded-full flex items-center justify-center animate-pulse">
                <CheckCircle className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-slate-800">Fin de Comida Registrado</span>
            </div>
          }
          open={showFinComidaModal}
          onOk={() => setShowFinComidaModal(false)}
          onCancel={() => setShowFinComidaModal(false)}
          footer={[
            <button
              key="ok"
              className="bg-gradient-to-r from-yellow-500 to-yellow-600 text-white py-3 px-6 rounded-xl hover:from-yellow-600 hover:to-yellow-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
              onClick={() => setShowFinComidaModal(false)}
            >
              ¡Entendido!
            </button>,
          ]}
          centered
          className="rounded-2xl"
        >
          <div className="text-center py-4">
            <div className="mb-6">
              <div className="w-16 h-16 bg-gradient-to-r from-yellow-500 to-yellow-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                <CheckCircle className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-2xl font-bold text-yellow-700 mb-2">¡Comida Finalizada!</h3>
            </div>
            <p className="text-slate-600 mb-4 text-lg">
              Tu fin de comida fue registrado exitosamente en <span className="font-semibold text-blue-600">{getLocationName(attendanceStatus.finComidaUbicacionId)}</span>.
            </p>
            <p className="text-slate-800 font-semibold text-lg">¡A seguir con el trabajo! 💪</p>
          </div>
        </Modal>

        <Modal
          title={
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-gradient-to-r from-red-500 to-red-600 rounded-full flex items-center justify-center animate-pulse">
                <CheckCircle className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-slate-800">Salida Registrada</span>
            </div>
          }
          open={showSalidaModal}
          onOk={() => setShowSalidaModal(false)}
          onCancel={() => setShowSalidaModal(false)}
          footer={[
            <button
              key="ok"
              className="bg-gradient-to-r from-red-500 to-red-600 text-white py-3 px-6 rounded-xl hover:from-red-600 hover:to-red-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
              onClick={() => setShowSalidaModal(false)}
            >
              ¡Entendido!
            </button>,
          ]}
          centered
          className="rounded-2xl"
        >
          <div className="text-center py-4">
            <div className="mb-6">
              <div className="w-16 h-16 bg-gradient-to-r from-red-500 to-red-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                <CheckCircle className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-2xl font-bold text-red-700 mb-2">¡Salida Exitosa!</h3>
            </div>
            <p className="text-slate-600 mb-4 text-lg">
              Tu salida fue registrada exitosamente en <span className="font-semibold text-blue-600">{getLocationName(attendanceStatus.salidaUbicacionId)}</span>.
            </p>
            <p className="text-slate-800 font-semibold text-lg">¡Buen trabajo, hasta mañana! 👋</p>
          </div>
        </Modal>

        <Modal
          title={
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-gradient-to-r from-purple-500 to-purple-600 rounded-full flex items-center justify-center animate-pulse">
                <AlertCircle className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-slate-800">Confirmar Omisión de Comida</span>
            </div>
          }
          open={showOmitirComidaModal}
          onOk={confirmOmitirComida}
          onCancel={() => setShowOmitirComidaModal(false)}
          footer={[
            <button
              key="cancel"
              className="bg-gradient-to-r from-slate-400 to-slate-500 text-white py-3 px-6 rounded-xl hover:from-slate-500 hover:to-slate-600 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl mr-3"
              onClick={() => setShowOmitirComidaModal(false)}
            >
              Cancelar
            </button>,
            <button
              key="confirm"
              className="bg-gradient-to-r from-purple-500 to-purple-600 text-white py-3 px-6 rounded-xl hover:from-purple-600 hover:to-purple-700 transition-all duration-300 transform hover:scale-105 active:scale-95 shadow-lg hover:shadow-xl"
              onClick={confirmOmitirComida}
            >
              Confirmar
            </button>,
          ]}
          centered
          className="rounded-2xl"
        >
          <div className="text-center py-4">
            <div className="mb-6">
              <div className="w-16 h-16 bg-gradient-to-r from-purple-500 to-purple-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-pulse">
                <AlertCircle className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-2xl font-bold text-purple-700 mb-2">¿Omitir Comida?</h3>
            </div>
            <p className="text-slate-600 mb-4 text-lg">
              ¿Estás seguro de que quieres omitir tu comida y registrar la salida directamente?
            </p>
            <p className="text-slate-800 font-semibold text-lg">Esta acción no se puede deshacer.</p>
          </div>
        </Modal>
      </div>
    </div>
  );
};

export default AttendanceVerification;
