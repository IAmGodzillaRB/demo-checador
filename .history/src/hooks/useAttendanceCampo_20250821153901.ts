import React from 'react';
import { Button, Card, Alert, Progress, Spin, Select, Typography } from 'antd';
import { EnvironmentOutlined, ClockCircleOutlined, CheckCircleOutlined } from '@ant-design/icons';
import useAttendanceCampo from '../hooks/useAttendanceCampo';

const { Title, Text } = Typography;
const { Option } = Select;

interface Props {
  userId: string;
}

const AsistenciaUsuarioCampo: React.FC<Props> = ({ userId }) => {
  const {
    // ✅ Estados centralizados del nuevo hook
    canRegister,
    buttonText,
    nextActionMessage,
    isLate,
    buttonColor,
    nextAction,
    
    // Estados adicionales
    journeyProgress,
    statusSummary,
    hasCriticalIssues,
    
    // Estados básicos
    ubicacionesAsignadas,
    selectedUbicacion,
    locationError,
    loading,
    estado,
    currentDistance,
    isWithinRadius,
    locationLoading,
    
    // Funciones
    handleCheckIn,
    handleSelectUbicacion,
    refreshLocation,
    getCurrentPosition,
  } = useAttendanceCampo(userId);

  // 🎨 Función para obtener el color del botón según Ant Design
  const getButtonType = () => {
    switch (buttonColor) {
      case 'primary': return 'primary';
      case 'success': return 'default'; // Ant no tiene 'success', usamos default con clase custom
      case 'warning': return 'default';
      case 'disabled': return 'default';
      default: return 'default';
    }
  };

  // 🎨 Clase CSS adicional para colores custom
  const getButtonClass = () => {
    switch (buttonColor) {
      case 'success': return 'btn-success';
      case 'warning': return 'btn-warning';
      case 'disabled': return 'btn-disabled';
      default: return '';
    }
  };

  return (
    <div className="asistencia-campo-container">
      {/* 📊 Header con progreso */}
      <Card className="mb-4">
        <div className="text-center">
          <Title level={3}>Control de Asistencia - Campo</Title>
          <Text type="secondary">{statusSummary}</Text>
          
          {/* Barra de progreso */}
          <div className="mt-3">
            <Progress 
              percent={journeyProgress.percentage} 
              strokeColor={journeyProgress.percentage === 100 ? '#52c41a' : '#1890ff'}
              format={(percent) => `${journeyProgress.current}/4`}
            />
            <Text type="secondary">
              Registros completados hoy
            </Text>
          </div>
        </div>
      </Card>

      {/* 🚨 Alertas críticas */}
      {hasCriticalIssues && (
        <Alert
          type="warning"
          message="Atención requerida"
          description="Revisa tu ubicación y permisos para continuar"
          showIcon
          className="mb-4"
        />
      )}

      {/* 📍 Información de ubicación */}
      <Card className="mb-4" title={<><EnvironmentOutlined /> Ubicación Actual</>}>
        {locationLoading ? (
          <div className="text-center">
            <Spin size="small" />
            <Text className="ml-2">Obteniendo ubicación...</Text>
          </div>
        ) : (
          <>
            {/* Selector de ubicación (si hay múltiples) */}
            {ubicacionesAsignadas.length > 1 && (
              <div className="mb-3">
                <Text strong>Seleccionar ubicación:</Text>
                <Select
                  value={selectedUbicacion?.id || ''}
                  onChange={(value) => {
                    const e = { target: { value } } as React.ChangeEvent<HTMLSelectElement>;
                    handleSelectUbicacion(e);
                  }}
                  style={{ width: '100%' }}
                  placeholder="Selecciona una ubicación"
                >
                  {ubicacionesAsignadas.map((ubic) => (
                    <Option key={ubic.id} value={ubic.id}>
                      {ubic.nombre}
                    </Option>
                  ))}
                </Select>
              </div>
            )}

            {/* Info de ubicación seleccionada */}
            {selectedUbicacion && (
              <div>
                <Text strong>{selectedUbicacion.nombre}</Text>
                <br />
                {currentDistance !== null && (
                  <>
                    <Text type={isWithinRadius ? 'success' : 'danger'}>
                      📍 Distancia: {currentDistance.toFixed(0)}m 
                      {isWithinRadius ? ' ✓' : ` (Máx: ${selectedUbicacion.radio}m)`}
                    </Text>
                    <br />
                  </>
                )}
                <Text type="secondary">
                  Horario: {selectedUbicacion.horaEntrada || 'No definido'} - {selectedUbicacion.horaSalida || 'No definido'}
                </Text>
              </div>
            )}

            {/* Botón para refrescar ubicación */}
            <div className="mt-2">
              <Button 
                size="small" 
                type="link" 
                icon={<EnvironmentOutlined />}
                onClick={refreshLocation}
                loading={locationLoading}
              >
                Actualizar ubicación
              </Button>
            </div>
          </>
        )}

        {/* Error de ubicación */}
        {locationError && (
          <Alert
            type="error"
            message={locationError}
            className="mt-3"
          />
        )}
      </Card>

      {/* 🎯 Botón principal de registro */}
      <Card className="mb-4">
        <div className="text-center">
          {/* Mensaje descriptivo */}
          <div className="mb-3">
            <Text className={isLate ? 'text-warning' : ''}>
              <ClockCircleOutlined className="mr-1" />
              {nextActionMessage}
              {isLate && <span className="ml-2">⚠️ (Retardo detectado)</span>}
            </Text>
          </div>

          {/* Botón principal */}
          <Button
            type={getButtonType()}
            size="large"
            className={`${getButtonClass()} main-register-btn`}
            onClick={handleCheckIn}
            disabled={!canRegister}
            loading={loading}
            block
          >
            {loading ? 'Registrando...' : buttonText}
          </Button>

          {/* Información adicional del próximo paso */}
          {nextAction && (
            <div className="mt-2">
              <Text type="secondary">
                Próximo: {nextAction === 'entrada1' && 'Primera entrada'}
                {nextAction === 'salida1' && 'Primera salida'}
                {nextAction === 'entrada2' && 'Segunda entrada'}
                {nextAction === 'salida2' && 'Segunda salida'}
              </Text>
            </div>
          )}
        </div>
      </Card>

      {/* 📋 Resumen de registros del día */}
      {estado && (
        <Card title={<><CheckCircleOutlined /> Registros de Hoy</>} size="small">
          <div className="grid grid-cols-2 gap-2">
            <div className={`registro-item ${estado.entrada1 ? 'completed' : 'pending'}`}>
              <Text strong>Primera Entrada</Text>
              <br />
              <Text type={estado.entrada1 ? 'success' : 'secondary'}>
                {estado.entrada1 
                  ? estado.entrada1Timestamp?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
                  : 'Pendiente'
                }
                {estado.entrada1 && estado.esRetardo && <span className="ml-1">⚠️</span>}
              </Text>
            </div>

            <div className={`registro-item ${estado.salida1 ? 'completed' : 'pending'}`}>
              <Text strong>Primera Salida</Text>
              <br />
              <Text type={estado.salida1 ? 'success' : 'secondary'}>
                {estado.salida1 
                  ? estado.salida1Timestamp?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
                  : 'Pendiente'
                }
              </Text>
            </div>

            <div className={`registro-item ${estado.entrada2 ? 'completed' : 'pending'}`}>
              <Text strong>Segunda Entrada</Text>
              <br />
              <Text type={estado.entrada2 ? 'success' : 'secondary'}>
                {estado.entrada2 
                  ? estado.entrada2Timestamp?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
                  : 'Opcional'
                }
              </Text>
            </div>

            <div className={`registro-item ${estado.salida2 ? 'completed' : 'pending'}`}>
              <Text strong>Segunda Salida</Text>
              <br />
              <Text type={estado.salida2 ? 'success' : 'secondary'}>
                {estado.salida2 
                  ? estado.salida2Timestamp?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
                  : 'Opcional'
                }
              </Text>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};

export default AsistenciaUsuarioCampo;