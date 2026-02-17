import React from 'react';
import { Button, Card, Alert, Progress, Spin, Select, Typography, Row, Col, Divider } from 'antd';
import { 
  EnvironmentOutlined, 
  ClockCircleOutlined, 
  CheckCircleOutlined,
  ReloadOutlined,
  UserOutlined,
  CalendarOutlined
} from '@ant-design/icons';
import useAttendanceCampo from '../hooks/useAttendanceCampo';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

interface Props {
  userId: string;
}

const AsistenciaUsuarioCampo: React.FC<Props> = ({ userId }) => {
  const {
    // Estados centralizados del nuevo hook (SIN canRegisterEntry ni isLate como funciones)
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
    handleCheckIn, // ✅ SIN PARÁMETROS
    handleSelectUbicacion,
    refreshLocation,
  } = useAttendanceCampo(userId);

  // Función para obtener el tipo de botón según Ant Design
  const getButtonType = () => {
    if (!canRegister) return 'default';
    switch (buttonColor) {
      case 'primary': return 'primary';
      case 'success': return 'default';
      case 'warning': return 'default';
      default: return 'default';
    }
  };

  // Clase CSS adicional para colores custom
  const getButtonClassName = () => {
    let baseClass = 'main-register-btn';
    if (!canRegister) return `${baseClass} btn-disabled`;
    
    switch (buttonColor) {
      case 'success': return `${baseClass} btn-success`;
      case 'warning': return `${baseClass} btn-warning`;
      case 'primary': return `${baseClass} btn-primary`;
      default: return baseClass;
    }
  };

  return (
    <div className="asistencia-campo-container p-4">
      {/* Header con progreso */}
      <Card className="mb-4 text-center">
        <Title level={3}>
          <UserOutlined className="mr-2" />
          Control de Asistencia - Campo
        </Title>
        <Text type="secondary" className="block mb-3">
          <CalendarOutlined className="mr-1" />
          {statusSummary}
        </Text>
        
        {/* Barra de progreso */}
        <Progress 
          percent={Math.round(journeyProgress.percentage)} 
          strokeColor={journeyProgress.percentage === 100 ? '#52c41a' : '#1890ff'}
          format={() => `${journeyProgress.current}/4 registros`}
          className="mb-2"
        />
        <Text type="secondary">Progreso de jornada diaria</Text>
      </Card>

      {/* Alertas críticas */}
      {hasCriticalIssues && (
        <Alert
          type="warning"
          message="⚠️ Atención requerida"
          description="Revisa tu ubicación y permisos para poder registrar tu asistencia"
          showIcon
          className="mb-4"
        />
      )}

      {/* Información de ubicación */}
      <Card 
        className="mb-4" 
        title={
          <span>
            <EnvironmentOutlined className="mr-2" />
            Información de Ubicación
          </span>
        }
      >
        {locationLoading ? (
          <div className="text-center py-4">
            <Spin size="default" />
            <div className="mt-2">
              <Text>Obteniendo tu ubicación actual...</Text>
            </div>
          </div>
        ) : (
          <>
            {/* Selector de ubicación si hay múltiples opciones */}
            {ubicacionesAsignadas.length > 1 && (
              <div className="mb-4">
                <Text strong className="block mb-2">Seleccionar ubicación de trabajo:</Text>
                <Select
                  value={selectedUbicacion?.id || ''}
                  onChange={(value) => {
                    const event = { target: { value } } as React.ChangeEvent<HTMLSelectElement>;
                    handleSelectUbicacion(event);
                  }}
                  style={{ width: '100%' }}
                  placeholder="Elige tu ubicación de trabajo"
                  size="large"
                >
                  {ubicacionesAsignadas.map((ubic) => (
                    <Option key={ubic.id} value={ubic.id}>
                      📍 {ubic.nombre}
                    </Option>
                  ))}
                </Select>
              </div>
            )}

            {/* Información de la ubicación seleccionada */}
            {selectedUbicacion ? (
              <Row gutter={[16, 16]}>
                <Col xs={24} md={12}>
                  <Card size="small" className="h-full">
                    <Title level={5}>📍 Ubicación Actual</Title>
                    <Text strong className="block">{selectedUbicacion.nombre}</Text>
                    <Text type="secondary">
                      {selectedUbicacion.direccion || 'Dirección no especificada'}
                    </Text>
                  </Card>
                </Col>
                
                <Col xs={24} md={12}>
                  <Card size="small" className="h-full">
                    <Title level={5}>🕒 Horario Laboral</Title>
                    <Text className="block">
                      <strong>Entrada:</strong> {selectedUbicacion.horaEntrada || 'No definido'}
                    </Text>
                    <Text className="block">
                      <strong>Salida:</strong> {selectedUbicacion.horaSalida || 'No definido'}
                    </Text>
                  </Card>
                </Col>

                {currentDistance !== null && (
                  <Col xs={24}>
                    <Card size="small">
                      <Title level={5}>📏 Distancia</Title>
                      <Text className={isWithinRadius ? 'text-success' : 'text-danger'}>
                        📍 Estás a <strong>{currentDistance.toFixed(0)}m</strong> de {selectedUbicacion.nombre}
                        {isWithinRadius ? (
                          <span className="text-success ml-2">✅ Dentro del área permitida</span>
                        ) : (
                          <span className="text-danger ml-2">
                            ❌ Fuera del área (máximo {selectedUbicacion.radio}m)
                          </span>
                        )}
                      </Text>
                    </Card>
                  </Col>
                )}
              </Row>
            ) : (
              <div className="text-center py-4">
                <Text type="secondary">No hay ubicación seleccionada</Text>
              </div>
            )}

            {/* Botón para refrescar ubicación */}
            <div className="text-center mt-3">
              <Button 
                type="link" 
                icon={<ReloadOutlined />}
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
            message="Error de ubicación"
            description={locationError}
            className="mt-3"
            showIcon
          />
        )}
      </Card>

      {/* Botón principal de registro */}
      <Card className="mb-4">
        <div className="text-center">
          {/* Mensaje descriptivo del próximo registro */}
          <div className="mb-4">
            <Text className={`text-lg ${isLate ? 'text-warning' : ''}`}>
              <ClockCircleOutlined className="mr-2" />
              {nextActionMessage}
            </Text>
            {isLate && (
              <div className="mt-2">
                <Text type="warning" className="text-sm">
                  ⚠️ Se detectará un retardo en este registro
                </Text>
              </div>
            )}
          </div>

          {/* Botón principal - ✅ SIN PARÁMETROS */}
          <Button
            type={getButtonType()}
            size="large"
            className={getButtonClassName()}
            onClick={handleCheckIn} // ✅ SIN PARÁMETROS
            disabled={!canRegister}
            loading={loading}
            block
            style={{ height: '60px', fontSize: '16px', fontWeight: 'bold' }}
          >
            {loading ? (
              <>
                <Spin size="small" className="mr-2" />
                Registrando...
              </>
            ) : (
              buttonText
            )}
          </Button>

          {/* Información del próximo paso */}
          {nextAction && canRegister && (
            <div className="mt-3">
              <Text type="secondary" className="text-sm">
                📋 Próxima acción: {
                  nextAction === 'entrada1' ? 'Primera entrada' :
                  nextAction === 'salida1' ? 'Primera salida' :
                  nextAction === 'entrada2' ? 'Segunda entrada' :
                  nextAction === 'salida2' ? 'Segunda salida' :
                  'Registro'
                }
              </Text>
            </div>
          )}
        </div>
      </Card>

      {/* Resumen de registros del día */}
      {estado && (
        <Card 
          title={
            <span>
              <CheckCircleOutlined className="mr-2" />
              Registros de Hoy
            </span>
          }
          size="small"
        >
          <Row gutter={[8, 8]}>
            <Col xs={12} sm={6}>
              <div className={`registro-item ${estado.entrada1 ? 'completed' : 'pending'}`}>
                <Text strong className="block">1ª Entrada</Text>
                <Text type={estado.entrada1 ? 'success' : 'secondary'} className="text-sm">
                  {estado.entrada1 
                    ? `✅ ${estado.entrada1Timestamp?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
                    : '⏳ Pendiente'
                  }
                  {estado.entrada1 && estado.esRetardo && (
                    <div className="text-warning text-xs">⚠️ Retardo</div>
                  )}
                </Text>
              </div>
            </Col>

            <Col xs={12} sm={6}>
              <div className={`registro-item ${estado.salida1 ? 'completed' : 'pending'}`}>
                <Text strong className="block">1ª Salida</Text>
                <Text type={estado.salida1 ? 'success' : 'secondary'} className="text-sm">
                  {estado.salida1 
                    ? `✅ ${estado.salida1Timestamp?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
                    : '⏳ Pendiente'
                  }
                </Text>
              </div>
            </Col>

            <Col xs={12} sm={6}>
              <div className={`registro-item ${estado.entrada2 ? 'completed' : 'pending'}`}>
                <Text strong className="block">2ª Entrada</Text>
                <Text type={estado.entrada2 ? 'success' : 'secondary'} className="text-sm">
                  {estado.entrada2 
                    ? `✅ ${estado.entrada2Timestamp?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
                    : '📍 Opcional'
                  }
                </Text>
              </div>
            </Col>

            <Col xs={12} sm={6}>
              <div className={`registro-item ${estado.salida2 ? 'completed' : 'pending'}`}>
                <Text strong className="block">2ª Salida</Text>
                <Text type={estado.salida2 ? 'success' : 'secondary'} className="text-sm">
                  {estado.salida2 
                    ? `✅ ${estado.salida2Timestamp?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
                    : '📍 Opcional'
                  }
                </Text>
              </div>
            </Col>
          </Row>

          <Divider />
          
          <div className="text-center">
            <Text type="secondary" className="text-sm">
              💡 Los registros de segunda entrada y salida son opcionales para trabajos en múltiples ubicaciones
            </Text>
          </div>
        </Card>
      )}
    </div>
  );
};

export default AsistenciaUsuarioCampo;

/* 
✨ ESTILOS CSS ADICIONALES - Agregar a tu archivo CSS global:

.main-register-btn {
  transition: all 0.3s ease !important;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1) !important;
}

.btn-success {
  background: linear-gradient(135deg, #52c41a, #73d13d) !important;
  border-color: #52c41a !important;
  color: white !important;
}

.btn-success:hover {
  background: linear-gradient(135deg, #389e0d, #52c41a) !important;
  border-color: #389e0d !important;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(82, 196, 26, 0.3) !important;
}

.btn-warning {
  background: linear-gradient(135deg, #faad14, #ffc53d) !important;
  border-color: #faad14 !important;
  color: white !important;
}

.btn-warning:hover {
  background: linear-gradient(135deg, #d48806, #faad14) !important;
  border-color: #d48806 !important;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(250, 173, 20, 0.3) !important;
}

.btn-primary {
  background: linear-gradient(135deg, #1890ff, #40a9ff) !important;
  border-color: #1890ff !important;
}

.btn-primary:hover {
  background: linear-gradient(135deg, #096dd9, #1890ff) !important;
  border-color: #096dd9 !important;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(24, 144, 255, 0.3) !important;
}

.btn-disabled {
  opacity: 0.5 !important;
  cursor: not-allowed !important;
  background: #f5f5f5 !important;
  border-color: #d9d9d9 !important;
  color: #bfbfbf !important;
}

.btn-disabled:hover {
  transform: none !important;
  box-shadow: none !important;
}

.registro-item {
  padding: 12px;
  border-radius: 8px;
  text-align: center;
  transition: all 0.2s ease;
  border: 2px solid transparent;
}

.registro-item.completed {
  background: linear-gradient(135deg, #f6ffed, #f0f9f0);
  border-color: #b7eb8f;
  box-shadow: 0 2px 4px rgba(82, 196, 26, 0.1);
}

.registro-item.pending {
  background: #fafafa;
  border-color: #f0f0f0;
}

.text-success {
  color: #52c41a !important;
}

.text-danger {
  color: #ff4d4f !important;
}

.text-warning {
  color: #faad14 !important;
}

.asistencia-campo-container .ant-progress-text {
  color: #1890ff !important;
  font-weight: bold !important;
}
*/