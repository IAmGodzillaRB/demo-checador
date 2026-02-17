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

  // Calcular días vencidos correctamente
  const calcularDiasVencidosCorregido = (fechaIngreso: dayjs.Dayjs, diasDisponibles: number) => {
    const now = dayjs('2025-08-28');
    const años = now.diff(fechaIngreso, 'year');
    
    if (años < 1) return 0;

    let totalAcumulado = 0;
    let totalVencido = 0;
    
    for (let año = 1; año <= años; año++) {
      // Días que corresponden por año según LFT México 2023
      const diasPorAño = año <= 5 ? 10 + 2 * año : 20 + 2 * Math.ceil((año - 5) / 5);
      totalAcumulado += diasPorAño;
      
      // Los días vencen 18 meses después del fin del año laboral
      const finAñoLaboral = fechaIngreso.add(año, 'year');
      const fechaVencimiento = finAñoLaboral.add(18, 'month');
      
      if (now.isAfter(fechaVencimiento)) {
        totalVencido += diasPorAño;
      }
    }
    
    // Los días vencidos son los que ya expiraron menos los que aún tiene disponibles
    const diasTomados = totalAcumulado - diasDisponibles;
    const diasVencidos = Math.max(0, totalVencido - Math.max(0, diasDisponibles - (totalAcumulado - totalVencido)));
    
    return diasVencidos;
  };

  const getCalculatedValues = () => {
    if (!currentValues?.fechaIngreso) {
      return {
        antiguedad: { años: 0, meses: 0, dias: 0 },
        diasCorresponden: 0,
        diasVencidos: 0,
        diasDisponibles: currentValues?.diasDisponibles || 0,
        totalAcumulados: 0,
        proximoVencimiento: null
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
    
    for (let año = 1; año <= años; año++) {
      const diasPorAño = año <= 5 ? 10 + 2 * año : 20 + 2 * Math.ceil((año - 5) / 5);
      totalAcumulados += diasPorAño;
    }

    // Próximo vencimiento
    const proximoAño = años + 1;
    const proximoVencimiento = fechaIngreso.add(proximoAño, 'year').add(18, 'month');

    return {
      antiguedad,
      diasCorresponden,
      diasVencidos,
      diasDisponibles,
      totalAcumulados,
      proximoVencimiento: proximoVencimiento.isAfter(now) ? proximoVencimiento : null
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
            <Text type="secondary" className="text-sm">{user?.nombre}</Text>
          </div>
        </div>
      }
      open={visible}
      onCancel={onClose}
      footer={null}
      destroyOnClose
      width={1000}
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
              <div><span className="font-medium text-gray-600">Email:</span> <span className="text-gray-800">{user?.email}</span></div>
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
            <Col span={12}>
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
                      Este número se usa para calcular automáticamente los días vencidos según la ley.
                    </Text>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Cálculos - Lado Derecho */}
            <Col span={12}>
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
                  <Row gutter={[16, 16]} className="mb-4">
                    <Col span={8}>
                      <div className="text-center p-3 bg-white rounded-lg shadow-sm">
                        <Statistic
                          title="Antigüedad"
                          value={calculatedValues.antiguedad.años}
                          suffix="años"
                          valueStyle={{ color: '#1890ff', fontSize: '24px', fontWeight: 'bold' }}
                        />
                        <Text type="secondary" className="text-xs">
                          {calculatedValues.antiguedad.meses} meses, {calculatedValues.antiguedad.dias} días
                        </Text>
                      </div>
                    </Col>
                    <Col span={8}>
                      <div className="text-center p-3 bg-white rounded-lg shadow-sm">
                        <Statistic
                          title="Corresponden"
                          value={calculatedValues.diasCorresponden}
                          suffix="días"
                          valueStyle={{ color: '#52c41a', fontSize: '24px', fontWeight: 'bold' }}
                        />
                        <Text type="secondary" className="text-xs">Por año actual</Text>
                      </div>
                    </Col>
                    <Col span={8}>
                      <div className="text-center p-3 bg-white rounded-lg shadow-sm">
                        <Statistic
                          title="Vencidos"
                          value={calculatedValues.diasVencidos}
                          suffix="días"
                          valueStyle={{ 
                            color: calculatedValues.diasVencidos > 0 ? '#ff4d4f' : '#52c41a', 
                            fontSize: '24px', 
                            fontWeight: 'bold' 
                          }}
                        />
                        <Text type="secondary" className="text-xs">
                          {calculatedValues.diasVencidos > 0 ? 'Requiere atención' : 'Todo al día'}
                        </Text>
                      </div>
                    </Col>
                  </Row>

                  <Divider className="my-4" />

                  {/* Resumen detallado */}
                  <div className="bg-white rounded-lg p-4 space-y-3">
                    <div className="flex items-center space-x-2 mb-3">
                      <ClockCircleOutlined className="text-blue-600" />
                      <Text strong>Resumen Detallado de Vacaciones</Text>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Días por año actual (LFT):</span>
                        <span className="font-semibold text-blue-600">{calculatedValues.diasCorresponden} días</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Total acumulados:</span>
                        <span className="font-semibold text-green-600">{calculatedValues.totalAcumulados} días</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Disponibles actuales:</span>
                        <span className="font-semibold text-indigo-600">{calculatedValues.diasDisponibles} días</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Días tomados:</span>
                        <span className="font-semibold text-orange-600">{calculatedValues.totalAcumulados - calculatedValues.diasDisponibles} días</span>
                      </div>
                    </div>

                    <Divider className="my-3" />
                    
                    <div className="flex justify-between items-center p-3 bg-gray-50 rounded">
                      <span className="font-medium text-gray-700">Días vencidos (perdidos):</span>
                      <span className={`font-bold text-lg ${calculatedValues.diasVencidos > 0 ? 'text-red-600' : 'text-green-600'}`}>
                        {calculatedValues.diasVencidos} días
                      </span>
                    </div>

                    {calculatedValues.proximoVencimiento && (
                      <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded">
                        <div className="flex items-center space-x-2">
                          <WarningOutlined className="text-yellow-600" />
                          <Text className="text-sm font-medium text-yellow-800">
                            Próximo vencimiento: {calculatedValues.proximoVencimiento.format('DD/MM/YYYY')}
                          </Text>
                        </div>
                      </div>
                    )}

                    {calculatedValues.diasVencidos > 0 && (
                      <Alert
                        message="Días Vencidos Detectados"
                        description={
                          <div className="text-sm">
                            Este empleado tiene <strong>{calculatedValues.diasVencidos} días vencidos</strong> según la legislación laboral. 
                            Los días de vacaciones vencen 18 meses después del fin del año laboral correspondiente.
                          </div>
                        }
                        type="error"
                        size="small"
                        showIcon
                        className="mt-3"
                      />
                    )}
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