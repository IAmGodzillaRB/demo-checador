import React from 'react';
import { Form, Button, Modal, DatePicker, InputNumber, Descriptions, Card, Row, Col, Alert, Divider } from 'antd';
import { CalendarOutlined, UserOutlined, TrophyOutlined, ClockCircleOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { UserWithPuesto } from '../../hooks/useUsers';

// Habilitar el plugin para parsear formatos personalizados
dayjs.extend(customParseFormat);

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

  // Precargar datos del usuario en el formulario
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

  const currentValues = Form.useWatch([], form);

  // Calcular valores dinámicamente
  const getCalculatedValues = () => {
    if (!currentValues?.fechaIngreso) {
      return {
        antiguedad: { años: 0, meses: 0, dias: 0 },
        diasCorresponden: 0,
        diasVencidos: 0,
        diasDisponibles: currentValues?.diasDisponibles || 0
      };
    }

    const fechaIngreso = currentValues.fechaIngreso;
    const diasDisponibles = currentValues?.diasDisponibles || 0;
    
    const antiguedad = calcularAntiguedad(fechaIngreso);
    const diasCorresponden = calcularDiasVacaciones(fechaIngreso);
    const diasVencidos = calcularDiasVencidos(fechaIngreso, diasDisponibles);

    return {
      antiguedad,
      diasCorresponden,
      diasVencidos,
      diasDisponibles
    };
  };

  const calculatedValues = getCalculatedValues();

  return (
    <Modal
      title={
        <div className="flex items-center space-x-3">
          <div className="flex items-center justify-center w-10 h-10 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-lg">
            <CalendarOutlined className="text-white text-lg" />
          </div>
          <div>
            <div className="font-semibold text-lg">Gestión de Antigüedad y Vacaciones</div>
            <div className="text-sm text-gray-500 font-normal">{user?.nombre}</div>
          </div>
        </div>
      }
      open={visible}
      onCancel={onClose}
      footer={null}
      destroyOnClose
      width={800}
      className="vacation-modal"
    >
      <div className="space-y-6">
        {/* Información del empleado */}
        <Alert
          message={
            <div className="flex items-center space-x-2">
              <UserOutlined />
              <span className="font-medium">Información del Empleado</span>
            </div>
          }
          description={
            <div className="mt-2 space-y-1">
              <div><strong>Email:</strong> {user?.email}</div>
              <div><strong>Días disponibles actuales:</strong> {user?.diasVacacionesDisponibles || 0} días</div>
            </div>
          }
          type="info"
          showIcon={false}
          className="border-l-4 border-l-blue-500"
        />

        <Form form={form} onFinish={handleSubmit} layout="vertical">
          <Card title="Configuración de Fecha de Ingreso" className="mb-6">
            <Row gutter={24}>
              <Col span={12}>
                <Form.Item
                  name="fechaIngreso"
                  label="Fecha de Ingreso"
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
                        // Solo actualizar dias disponibles si está vacío o es 0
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
              </Col>
              <Col span={12}>
                <Form.Item
                  name="diasDisponibles"
                  label="Días Disponibles Actuales"
                  rules={[{ required: true, message: 'Ingresa los días disponibles' }]}
                  help="Días que el empleado tiene disponibles actualmente"
                >
                  <InputNumber 
                    min={0} 
                    style={{ width: '100%' }} 
                    size="large"
                    placeholder="Ej: 14"
                  />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          {/* Información calculada */}
          {currentValues?.fechaIngreso && (
            <Card 
              title={
                <div className="flex items-center space-x-2">
                  <TrophyOutlined className="text-orange-500" />
                  <span>Cálculos Automáticos</span>
                </div>
              } 
              className="mb-6 bg-gradient-to-r from-orange-50 to-yellow-50 border-orange-200"
            >
              <Row gutter={[24, 16]}>
                <Col xs={24} sm={8}>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-blue-600 mb-1">
                      {calculatedValues.antiguedad.años}
                    </div>
                    <div className="text-sm text-gray-600 mb-2">Años</div>
                    <div className="text-xs text-gray-500">
                      {calculatedValues.antiguedad.meses} meses, {calculatedValues.antiguedad.dias} días
                    </div>
                  </div>
                </Col>
                <Col xs={24} sm={8}>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-600 mb-1">
                      {calculatedValues.diasCorresponden}
                    </div>
                    <div className="text-sm text-gray-600 mb-2">Días por Ley</div>
                    <div className="text-xs text-gray-500">
                      Según LFT
                    </div>
                  </div>
                </Col>
                <Col xs={24} sm={8}>
                  <div className="text-center">
                    <div className={`text-2xl font-bold mb-1 ${calculatedValues.diasVencidos > 0 ? 'text-red-600' : 'text-gray-400'}`}>
                      {calculatedValues.diasVencidos}
                    </div>
                    <div className="text-sm text-gray-600 mb-2">Días Vencidos</div>
                    <div className="text-xs text-gray-500">
                      {calculatedValues.diasVencidos > 0 ? 'Requiere atención' : 'Todo al día'}
                    </div>
                  </div>
                </Col>
              </Row>

              <Divider className="my-4" />

              <Descriptions column={1} size="small" className="bg-white rounded p-4">
                <Descriptions.Item 
                  label={
                    <span className="flex items-center space-x-2">
                      <ClockCircleOutlined />
                      <span>Resumen de Vacaciones</span>
                    </span>
                  }
                >
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span>Días que corresponden por ley:</span>
                      <span className="font-medium">{calculatedValues.diasCorresponden} días</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Días disponibles actuales:</span>
                      <span className="font-medium">{calculatedValues.diasDisponibles} días</span>
                    </div>
                    <div className="flex justify-between border-t pt-2">
                      <span>Días vencidos:</span>
                      <span className={`font-bold ${calculatedValues.diasVencidos > 0 ? 'text-red-600' : 'text-green-600'}`}>
                        {calculatedValues.diasVencidos} días
                      </span>
                    </div>
                    {calculatedValues.diasVencidos > 0 && (
                      <Alert
                        message="Atención: Días Vencidos Detectados"
                        description={`Este empleado tiene ${calculatedValues.diasVencidos} días de vacaciones vencidos que deben ser gestionados según la legislación laboral.`}
                        type="warning"
                        size="small"
                        showIcon
                        className="mt-2"
                      />
                    )}
                  </div>
                </Descriptions.Item>
              </Descriptions>
            </Card>
          )}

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