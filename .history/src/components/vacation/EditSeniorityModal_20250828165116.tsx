import React from 'react';
import { Form, Button, Modal, DatePicker, InputNumber, Card, Row, Col, Alert, Typography, Statistic, Divider, Space } from 'antd';
import { CalendarOutlined, UserOutlined, TrophyOutlined, ClockCircleOutlined, WarningOutlined, CheckCircleOutlined, EditOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { UserWithPuesto } from '../../hooks/useUsers';

dayjs.extend(customParseFormat);

const { Text, Title } = Typography;

interface EditSeniorityModalProps {
  visible: boolean;
  user: UserWithPuesto | null;
  onClose: () => void;
  onSuccess: (updatedUser: UserWithPuesto) => void;
  calcularAntiguedad: (fechaIngreso: string | Date) => { años: number; meses: number; dias: number };
  calcularDiasVacaciones: (fechaIngreso: string | Date) => number;
  calcularDiasVencidos: (fechaIngreso: string | Date, diasDisponibles: number) => number;
}

const EditSeniorityModal: React.FC<EditSeniorityModalProps> = ({
  visible,
  user,
  onClose,
  onSuccess,
  calcularAntiguedad,
  calcularDiasVacaciones,
  calcularDiasVencidos,
}) => {
  const [form] = Form.useForm();

  React.useEffect(() => {
    if (user) {
      form.setFieldsValue({
        fechaIngreso: user.fechaIngreso ? dayjs(user.fechaIngreso) : null,
        diasDisponibles: user.diasVacacionesDisponibles ?? (user.fechaIngreso ? calcularDiasVacaciones(user.fechaIngreso) : 0),
      });
    }
  }, [user, form, calcularDiasVacaciones]);

  const handleSubmit = (values: any) => {
    if (!user) return;
    
    const fechaIngreso = values.fechaIngreso ? values.fechaIngreso.toDate() : null;
    
    if (!fechaIngreso) {
      return;
    }

    const updatedUser = {
      ...user,
      fechaIngreso,
      diasVacacionesDisponibles: values.diasDisponibles,
    };
    onSuccess(updatedUser);
  };

  // Prevenir envío con Enter
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const currentValues = Form.useWatch([], form);

  // Calcular días vencidos correctamente según LFT México
  const calcularDiasVencidosCorregido = (fechaIngreso: dayjs.Dayjs, diasDisponibles: number) => {
    const now = dayjs('2025-08-28');
    const años = now.diff(fechaIngreso, 'year');
    
    if (años < 1) return 0;

    let totalVencido = 0;
    
    for (let año = 1; año <= años; año++) {
      // Días que corresponden por año según LFT México 2023
      const diasPorAño = año <= 5 ? 10 + 2 * año : 20 + 2 * Math.ceil((año - 5) / 5);
      
      // Los días vencen 12 meses después de completado el año de servicio
      const finAñoLaboral = fechaIngreso.add(año, 'year');
      const fechaVencimiento = finAñoLaboral.add(1, 'year');
      
      if (now.isAfter(fechaVencimiento)) {
        totalVencido += diasPorAño;
      }
    }
    
    // Los días vencidos son todos aquellos períodos que ya expiraron
    // independientemente de cuántos días tenga disponibles el empleado
    return totalVencido;
  };

  const getCalculatedValues = () => {
    if (!currentValues?.fechaIngreso) {
      return {
        antiguedad: { años: 0, meses: 0, dias: 0 },
        diasCorresponden: 0,
        diasVencidos: 0,
        diasDisponibles: currentValues?.diasDisponibles || 0,
        totalAcumulados: 0,
        proximoVencimiento: null,
        periodosDetalle: []
      };
    }

    const fechaIngreso = currentValues.fechaIngreso;
    const diasDisponibles = currentValues?.diasDisponibles || 0;
    
    const antiguedad = calcularAntiguedad(fechaIngreso);
    const diasCorresponden = calcularDiasVacaciones(fechaIngreso);
    const diasVencidos = calcularDiasVencidosCorregido(fechaIngreso, diasDisponibles);

    // Calcular total acumulado en toda la antigüedad
    const now = dayjs('2025-08-28');
    const años = now.diff(fechaIngreso, 'year');
    let totalAcumulados = 0;
    let periodosDetalle = [];
    
    for (let año = 1; año <= años; año++) {
      const diasPorAño = año <= 5 ? 10 + 2 * año : 20 + 2 * Math.ceil((año - 5) / 5);
      totalAcumulados += diasPorAño;
      
      // Calcular fechas importantes para cada período
      const finAñoLaboral = fechaIngreso.add(año, 'year');
      // CORRECCIÓN: Las vacaciones vencen 12 meses después de completar el año de servicio
      const fechaVencimiento = finAñoLaboral.add(1, 'year');
      // CORRECCIÓN: Un período está vencido si ya pasó su fecha de vencimiento
      const estaVencido = now.isAfter(fechaVencimiento);
      
      periodosDetalle.push({
        año,
        diasPorAño,
        finAñoLaboral: finAñoLaboral.format('DD/MM/YYYY'),
        fechaVencimiento: fechaVencimiento.format('DD/MM/YYYY'),
        estaVencido
      });
    }

    // Próximo vencimiento (del período más cercano que aún no ha vencido)
    const proximoPeriodoNoVencido = periodosDetalle.find(p => !p.estaVencido);
    const proximoVencimiento = proximoPeriodoNoVencido ? dayjs(proximoPeriodoNoVencido.fechaVencimiento, 'DD/MM/YYYY') : null;

    return {
      antiguedad,
      diasCorresponden,
      diasVencidos,
      diasDisponibles,
      totalAcumulados,
      proximoVencimiento,
      periodosDetalle
    };
  };

  const calculatedValues = getCalculatedValues();

  return (
    <Modal
      title={
        <div className="flex items-center space-x-3 py-2">
          <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl shadow-lg">
            <CalendarOutlined className="text-white text-xl" />
          </div>
          <div>
            <Title level={4} className="mb-0 text-gray-800">Gestión de Vacaciones y Antigüedad</Title>
          </div>
        </div>
      }
      open={visible}
      onCancel={onClose}
      footer={null}
      destroyOnClose
      width={1200}
      className="vacation-modal"
      maskClosable={false}
    >
      <div className="space-y-6" onKeyDown={handleKeyDown}>
        {/* Información del empleado */}
        <Alert
          message={
            <div className="flex items-center space-x-2">
              <UserOutlined className="text-blue-600" />
              <span className="font-semibold">Información del Empleado</span>
            </div>
          }
          description={
            <div className="mt-3 grid grid-cols-2 gap-4 text-sm">
              <div><span className="font-medium text-gray-600">Nombre:</span> <span className="text-gray-800">{user?.nombre}</span></div>
              <div><span className="font-medium text-gray-600">Días disponibles registrados:</span> <span className="text-gray-800">{user?.diasVacacionesDisponibles || 0} días</span></div>
            </div>
          }
          type="info"
          showIcon={false}
          className="border-l-4 border-l-blue-500 bg-blue-50"
        />

        <Form form={form} onFinish={handleSubmit} layout="vertical">
          <Row gutter={24}>
            {/* Formulario - Lado Izquierdo */}
            <Col span={8}>
              <Card title={
                <div className="flex items-center space-x-2">
                  <EditOutlined className="text-green-600" />
                  <span>Configuración</span>
                </div>
              } className="h-full">
                <div className="space-y-4">
                  <Form.Item
                    name="fechaIngreso"
                    label={<span className="font-medium">Fecha de Ingreso</span>}
                    rules={[{ required: true, message: 'Selecciona la fecha de ingreso' }]}
                  >
                    <DatePicker
                      style={{ width: '100%' }}
                      format="DD/MM/YYYY"
                      placeholder="Selecciona fecha de ingreso"
                      size="large"
                      onChange={(date) => {
                        if (date) {
                          const diasCorresponden = calcularDiasVacaciones(date);
                          const currentDias = form.getFieldValue('diasDisponibles');
                          if (!currentDias || currentDias === 0) {
                            form.setFieldsValue({
                              diasDisponibles: diasCorresponden,
                            });
                          }
                        }
                      }}
                    />
                  </Form.Item>

                  <Form.Item
                    name="diasDisponibles"
                    label={
                      <div className="space-y-1">
                        <span className="font-medium">Días Disponibles Actuales</span>
                        <div className="text-xs text-gray-500 font-normal">
                          Días que el empleado tiene disponibles en este momento
                        </div>
                      </div>
                    }
                    rules={[{ required: true, message: 'Ingresa los días disponibles' }]}
                  >
                    <InputNumber 
                      min={0} 
                      style={{ width: '100%' }} 
                      size="large"
                      placeholder="Ej: 12"
                    />
                  </Form.Item>

                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                    <div className="flex items-center space-x-2 mb-2">
                      <WarningOutlined className="text-amber-600" />
                      <Text className="font-medium text-amber-800">Importante</Text>
                    </div>
                    <Text className="text-xs text-amber-700">
                      Los días disponibles representan el saldo actual de vacaciones del empleado. 
                      Las vacaciones vencen 12 meses después de completar cada año de servicio.
                    </Text>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Cálculos - Centro */}
            <Col span={8}>
              {currentValues?.fechaIngreso && (
                <Card 
                  title={
                    <div className="flex items-center space-x-2">
                      <TrophyOutlined className="text-orange-500" />
                      <span>Cálculos Automáticos</span>
                    </div>
                  } 
                  className="h-full bg-gradient-to-br from-orange-50 to-amber-50 border-orange-200"
                >
                  {/* Estadísticas principales */}
                  <Row gutter={[8, 16]} className="mb-4">
                    <Col span={12}>
                      <div className="text-center p-2 bg-white rounded-lg shadow-sm">
                        <Statistic
                          title="Antigüedad"
                          value={calculatedValues.antiguedad.años}
                          suffix="años"
                          valueStyle={{ color: '#1890ff', fontSize: '20px', fontWeight: 'bold' }}
                        />
                        <Text type="secondary" className="text-xs">
                          {calculatedValues.antiguedad.meses} meses, {calculatedValues.antiguedad.dias} días
                        </Text>
                      </div>
                    </Col>
                    <Col span={12}>
                      <div className="text-center p-2 bg-white rounded-lg shadow-sm">
                        <Statistic
                          title="Corresponden"
                          value={calculatedValues.diasCorresponden}
                          suffix="días"
                          valueStyle={{ color: '#52c41a', fontSize: '20px', fontWeight: 'bold' }}
                        />
                        <Text type="secondary" className="text-xs">Por año actual</Text>
                      </div>
                    </Col>
                    <Col span={12}>
                      <div className="text-center p-2 bg-white rounded-lg shadow-sm">
                        <Statistic
                          title="Disponibles"
                          value={calculatedValues.diasDisponibles}
                          suffix="días"
                          valueStyle={{ color: '#1890ff', fontSize: '20px', fontWeight: 'bold' }}
                        />
                        <Text type="secondary" className="text-xs">Actuales</Text>
                      </div>
                    </Col>
                    <Col span={12}>
                      <div className="text-center p-2 bg-white rounded-lg shadow-sm">
                        <Statistic
                          title="Vencidos"
                          value={calculatedValues.diasVencidos}
                          suffix="días"
                          valueStyle={{ 
                            color: calculatedValues.diasVencidos > 0 ? '#ff4d4f' : '#52c41a', 
                            fontSize: '20px', 
                            fontWeight: 'bold' 
                          }}
                        />
                        <Text type="secondary" className="text-xs">
                          {calculatedValues.diasVencidos > 0 ? 'Perdidos' : 'Todo al día'}
                        </Text>
                      </div>
                    </Col>
                  </Row>

                  <Divider className="my-3" />

                  {/* Resumen detallado */}
                  <div className="bg-white rounded-lg p-3 space-y-2">
                    <div className="flex items-center space-x-2 mb-2">
                      <ClockCircleOutlined className="text-blue-600" />
                      <Text strong className="text-sm">Resumen de Vacaciones</Text>
                    </div>
                    
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Total acumulados:</span>
                        <span className="font-semibold text-green-600">{calculatedValues.totalAcumulados} días</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Días tomados/usados:</span>
                        <span className="font-semibold text-orange-600">{calculatedValues.totalAcumulados - calculatedValues.diasDisponibles - calculatedValues.diasVencidos} días</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Días perdidos (vencidos):</span>
                        <span className="font-semibold text-red-600">{calculatedValues.diasVencidos} días</span>
                      </div>
                      <div className="flex justify-between border-t pt-2">
                        <span className="text-gray-700 font-medium">Disponibles actuales:</span>
                        <span className="font-bold text-blue-600">{calculatedValues.diasDisponibles} días</span>
                      </div>
                    </div>

                    {calculatedValues.proximoVencimiento && (
                      <div className="mt-3 p-2 bg-yellow-50 border border-yellow-200 rounded">
                        <div className="flex items-center space-x-2">
                          <WarningOutlined className="text-yellow-600 text-xs" />
                          <Text className="text-xs font-medium text-yellow-800">
                            Próximo vencimiento: {calculatedValues.proximoVencimiento.format('DD/MM/YYYY')}
                          </Text>
                        </div>
                      </div>
                    )}

                    {calculatedValues.diasVencidos > 0 && (
                      <Alert
                        message="Días Vencidos Detectados"
                        description={
                          <div className="text-xs">
                            Este empleado tiene <strong>{calculatedValues.diasVencidos} días vencidos</strong>. 
                            Las vacaciones vencen 12 meses después de completar el año de servicio.
                          </div>
                        }
                        type="error"
                        size="small"
                        showIcon
                        className="mt-2"
                      />
                    )}
                  </div>
                </Card>
              )}
            </Col>

            {/* Detalle por períodos - Derecha */}
            <Col span={8}>
              {currentValues?.fechaIngreso && calculatedValues.periodosDetalle.length > 0 && (
                <Card 
                  title={
                    <div className="flex items-center space-x-2">
                      <CalendarOutlined className="text-purple-500" />
                      <span>Períodos de Vacaciones</span>
                    </div>
                  } 
                  className="h-full bg-gradient-to-br from-purple-50 to-pink-50 border-purple-200"
                >
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {calculatedValues.periodosDetalle.map((periodo, index) => (
                      <div 
                        key={index}
                        className={`p-3 rounded-lg border-2 ${
                          periodo.estaVencido 
                            ? 'bg-red-50 border-red-200' 
                            : 'bg-green-50 border-green-200'
                        }`}
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex-1">
                            <Text strong className="text-sm">
                              Año {periodo.año} ({periodo.diasPorAño} días)
                            </Text>
                            <div className={`text-xs px-2 py-1 rounded-full inline-block ml-2 ${
                              periodo.estaVencido 
                                ? 'bg-red-100 text-red-700' 
                                : 'bg-green-100 text-green-700'
                            }`}>
                              {periodo.estaVencido ? 'VENCIDO' : 'VIGENTE'}
                            </div>
                          </div>
                          <div className="flex flex-col space-y-1">
                            <Button 
                              type="text" 
                              size="small" 
                              className="text-xs px-2 py-1 h-auto"
                              onClick={() => {
                                // Función para editar período específico
                                console.log('Editar período', periodo.año);
                              }}
                            >
                              ✏️ Editar
                            </Button>
                          </div>
                        </div>
                        
                        <div className="space-y-1 text-xs text-gray-600">
                          <div className="flex justify-between">
                            <span>Fin año laboral:</span>
                            <span className="font-medium">{periodo.finAñoLaboral}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>{periodo.estaVencido ? 'Venció el:' : 'Vence el:'}</span>
                            <span className={`font-medium ${
                              periodo.estaVencido ? 'text-red-600' : 'text-green-600'
                            }`}>
                              {periodo.fechaVencimiento}
                            </span>
                          </div>
                        </div>
                        
                        {/* Panel de edición expandible */}
                        <div className="mt-2 space-y-2 bg-white rounded p-2 border border-gray-200">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <Text className="text-xs text-gray-600">Días del período:</Text>
                              <InputNumber 
                                size="small" 
                                value={periodo.diasPorAño}
                                min={0}
                                max={50}
                                className="w-full"
                                onChange={(value) => {
                                  // Función para actualizar días del período
                                  console.log('Actualizar días período', periodo.año, value);
                                }}
                              />
                            </div>
                            <div>
                              <Text className="text-xs text-gray-600">Estado:</Text>
                              <div className="flex space-x-1 mt-1">
                                <Button 
                                  size="small"
                                  type={!periodo.estaVencido ? 'primary' : 'default'}
                                  className={`text-xs px-2 py-1 h-auto ${!periodo.estaVencido ? 'bg-green-500 border-green-500' : ''}`}
                                  onClick={() => {
                                    // Marcar como vigente
                                    console.log('Marcar vigente', periodo.año);
                                  }}
                                >
                                  Vigente
                                </Button>
                                <Button 
                                  size="small"
                                  type={periodo.estaVencido ? 'primary' : 'default'}
                                  className={`text-xs px-2 py-1 h-auto ${periodo.estaVencido ? 'bg-red-500 border-red-500' : ''}`}
                                  onClick={() => {
                                    // Marcar como vencido
                                    console.log('Marcar vencido', periodo.año);
                                  }}
                                >
                                  Vencido
                                </Button>
                              </div>
                            </div>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <Text className="text-xs text-gray-600">Fin año laboral:</Text>
                              <DatePicker
                                size="small"
                                format="DD/MM/YYYY"
                                value={dayjs(periodo.finAñoLaboral, 'DD/MM/YYYY')}
                                className="w-full"
                                onChange={(date) => {
                                  // Actualizar fecha fin año laboral
                                  console.log('Actualizar fin año laboral', periodo.año, date);
                                }}
                              />
                            </div>
                            <div>
                              <Text className="text-xs text-gray-600">Fecha vencimiento:</Text>
                              <DatePicker
                                size="small"
                                format="DD/MM/YYYY"
                                value={dayjs(periodo.fechaVencimiento, 'DD/MM/YYYY')}
                                className="w-full"
                                onChange={(date) => {
                                  // Actualizar fecha vencimiento
                                  console.log('Actualizar fecha vencimiento', periodo.año, date);
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  
                  <Divider className="my-3" />
                  
                  <div className="text-xs text-gray-500 bg-white p-2 rounded">
                    <div className="flex items-start space-x-2">
                      <WarningOutlined className="text-amber-500 mt-0.5" />
                      <div>
                        <Text className="text-xs font-medium text-gray-700">
                          Ley Federal del Trabajo:
                        </Text>
                        <div className="text-xs text-gray-600 mt-1">
                          • Las vacaciones deben concederse dentro de los 6 meses siguientes al cumplimiento del año de servicios.
                          <br />
                          • Si no se toman, vencen 12 meses después de completar el año de servicio.
                        </div>
                      </div>
                    </div>
                  </div>
                </Card>
              )}
            </Col>
          </Row>

          <Divider />

          <div className="flex justify-end space-x-3 pt-4">
            <Button onClick={onClose} size="large">
              Cancelar
            </Button>
            <Button 
              type="primary" 
              htmlType="submit" 
              size="large"
              className="bg-gradient-to-r from-blue-500 to-indigo-600 border-none"
            >
              Guardar Cambios
            </Button>
          </div>
        </Form>
      </div>
    </Modal>
  );
};

export default EditSeniorityModal;