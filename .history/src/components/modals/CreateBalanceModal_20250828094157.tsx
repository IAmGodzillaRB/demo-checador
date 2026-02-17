// src/components/modals/CreateBalanceModal.tsx
import React, { useState, useEffect } from 'react';
import {
  Modal,
  Form,
  InputNumber,
  DatePicker,
  Button,
  Alert,
  Descriptions,
  Space,
  Typography,
  Card,
  Steps,
  Row,
  Col,
  Tooltip,
  Switch,
} from 'antd';
import {
  CalculatorOutlined,
  EditOutlined,
  SaveOutlined,
  ClockCircleOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { UserWithPuesto } from '../../hooks/useUsers';
import { VacationBalance } from '../../types/Vacaciones';
import { ensureDate } from '../../utils/dateUtils';

const { Text, Title } = Typography;
const { Step } = Steps;

interface CreateBalanceModalProps {
  visible: boolean;
  user: UserWithPuesto | null;
  onClose: () => void;
  onSave: (balanceData: Omit<VacationBalance, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateUser?: (userId: string, updates: Partial<UserWithPuesto>) => Promise<void>;
  calcularDiasVacaciones: (fechaIngreso: any) => number;
  calcularAntiguedad: (fechaIngreso: any) => { años: number; meses: number; dias: number };
}

interface BalanceCalculation {
  year: number;
  diasCorresponden: number;
  fechaInicioPeriodo: Date;
  fechaFinPeriodo: Date;
  fechaVencimiento: Date;
  antiguedad: { años: number; meses: number; dias: number };
  fechaIngreso: Date;
}

const CreateBalanceModal: React.FC<CreateBalanceModalProps> = ({
  visible,
  user,
  onClose,
  onSave,
  onUpdateUser,
  calcularDiasVacaciones,
  calcularAntiguedad,
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [calculatedData, setCalculatedData] = useState<BalanceCalculation | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [editMode, setEditMode] = useState(false);
  const [fechaIngresoCustom, setFechaIngresoCustom] = useState<dayjs.Dayjs | null>(null);
  const [useCustomDate, setUseCustomDate] = useState(false);

  // ✅ Calcular el período correcto: vacaciones vencen 1 año después de adquirirse
  const calcularPeriodoVacacional = (fechaBase: Date): BalanceCalculation => {
    const ingreso = dayjs(fechaBase);
    const hoy = dayjs();

    const añosCompletos = hoy.diff(ingreso, 'year'); // años cumplidos
    const fechaAdquisicion = ingreso.add(añosCompletos, 'year'); // fecha en que se adquieren
    const currentYear = añosCompletos + 1;

    const inicioPeriodo = fechaAdquisicion;
    const finPeriodo = fechaAdquisicion.add(1, 'year').subtract(1, 'day'); // último día del año de uso
    const fechaVencimiento = fechaAdquisicion.add(1, 'year'); // ✅ vence exactamente 1 año después

    return {
      year: currentYear,
      diasCorresponden: calcularDiasVacaciones(fechaBase),
      fechaInicioPeriodo: inicioPeriodo.toDate(),
      fechaFinPeriodo: finPeriodo.toDate(),
      fechaVencimiento: fechaVencimiento.toDate(),
      antiguedad: calcularAntiguedad(fechaBase),
      fechaIngreso: fechaBase,
    };
  };

  // Recalcular cuando cambie la fecha
  useEffect(() => {
    if (user && visible) {
      const fechaIngresoValida = ensureDate(user.fechaIngreso);
      const fechaBase = useCustomDate && fechaIngresoCustom 
        ? fechaIngresoCustom.toDate() 
        : fechaIngresoValida;

      const calculated = calcularPeriodoVacacional(fechaBase);
      setCalculatedData(calculated);

      form.setFieldsValue({
        fechaIngreso: useCustomDate && fechaIngresoCustom ? fechaIngresoCustom : dayjs(fechaIngresoValida),
        year: calculated.year,
        diasCorresponden: calculated.diasCorresponden,
        diasDisponibles: calculated.diasCorresponden,
        fechaInicioPeriodo: dayjs(calculated.fechaInicioPeriodo),
        fechaFinPeriodo: dayjs(calculated.fechaFinPeriodo),
        fechaVencimiento: dayjs(calculated.fechaVencimiento),
      });

      setEditMode(false);
      setCurrentStep(0);
    }
  }, [user, visible, useCustomDate, fechaIngresoCustom]);

  const handleFechaIngresoChange = (date: dayjs.Dayjs | null) => {
    if (!date || !user) return;
    setFechaIngresoCustom(date);

    const calculated = calcularPeriodoVacacional(date.toDate());
    setCalculatedData(calculated);

    form.setFieldsValue({
      year: calculated.year,
      diasCorresponden: calculated.diasCorresponden,
      diasDisponibles: calculated.diasCorresponden,
      fechaInicioPeriodo: dayjs(calculated.fechaInicioPeriodo),
      fechaFinPeriodo: dayjs(calculated.fechaFinPeriodo),
      fechaVencimiento: dayjs(calculated.fechaVencimiento),
    });
  };

  // ✅ Validar con fechas convertidas
  const validateBalanceData = (data: any): string[] => {
    const errors: string[] = [];

    if (data.diasCorresponden == null || data.diasCorresponden < 0 || data.diasCorresponden > 50) {
      errors.push('Los días que corresponden deben estar entre 0 y 50');
    }

    if (data.diasDisponibles == null || data.diasDisponibles < 0 || data.diasDisponibles > data.diasCorresponden + 10) {
      errors.push('Los días disponibles no pueden ser negativos o exceder los que corresponden');
    }

    const isValidDate = (d: any) => d instanceof Date && !isNaN(d.getTime());

    if (!isValidDate(data.fechaInicioPeriodo)) {
      errors.push('La fecha de inicio del período es obligatoria');
    }
    if (!isValidDate(data.fechaFinPeriodo)) {
      errors.push('La fecha de fin del período es obligatoria');
    }
    if (!isValidDate(data.fechaVencimiento)) {
      errors.push('La fecha de vencimiento es obligatoria');
    }

    if (isValidDate(data.fechaInicioPeriodo) && isValidDate(data.fechaFinPeriodo)) {
      if (data.fechaFinPeriodo < data.fechaInicioPeriodo) {
        errors.push('La fecha fin debe ser posterior o igual a la fecha inicio');
      }
    }

    if (isValidDate(data.fechaVencimiento) && isValidDate(data.fechaFinPeriodo)) {
      if (data.fechaVencimiento < data.fechaFinPeriodo) {
        errors.push('La fecha de vencimiento debe ser igual o posterior al fin del período');
      }
    }

    return errors;
  };

  const handleSave = async () => {
    try {
      const formData = await form.validateFields();

      // ✅ Convertir dayjs → Date
      const processedData = {
        ...formData,
        fechaInicioPeriodo: formData.fechaInicioPeriodo?.toDate?.(),
        fechaFinPeriodo: formData.fechaFinPeriodo?.toDate?.(),
        fechaVencimiento: formData.fechaVencimiento?.toDate?.(),
      };

      const errors = validateBalanceData(processedData);

      if (errors.length > 0) {
        Modal.error({
          title: 'Errores de validación',
          content: (
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              {errors.map((error, index) => (
                <li key={index} style={{ marginBottom: '4px' }}>{error}</li>
              ))}
            </ul>
          ),
        });
        return;
      }

      setLoading(true);

      if (useCustomDate && fechaIngresoCustom && onUpdateUser) {
        const nuevaFecha = fechaIngresoCustom.toDate();
        if (!dayjs(nuevaFecha).isSame(dayjs(user!.fechaIngreso), 'day')) {
          await onUpdateUser(user!.id, { fechaIngreso: nuevaFecha });
        }
      }

      const balanceData: Omit<VacationBalance, 'id' | 'createdAt' | 'updatedAt'> = {
        userId: user!.id,
        year: processedData.year,
        fechaInicioPeriodo: processedData.fechaInicioPeriodo,
        fechaFinPeriodo: processedData.fechaFinPeriodo,
        fechaVencimiento: processedData.fechaVencimiento,
        diasCorresponden: processedData.diasCorresponden,
        diasDisponibles: processedData.diasDisponibles,
        diasTomados: 0,
        diasVencidos: 0,
        status: 'activo',
      };

      await onSave(balanceData);
      handleClose();
    } catch (error: any) {
      console.error('Error al guardar balance:', error);
      Modal.error({
        title: 'Error',
        content: 'No se pudo crear el balance.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    form.resetFields();
    setCalculatedData(null);
    setEditMode(false);
    setCurrentStep(0);
    setUseCustomDate(false);
    setFechaIngresoCustom(null);
    onClose();
  };

  const handleNext = () => setCurrentStep(prev => Math.min(prev + 1, 2));
  const handlePrev = () => setCurrentStep(prev => Math.max(prev - 1, 0));

  if (!user || !calculatedData) return null;

  const steps = [
    { title: 'Antigüedad', description: 'Verificar fecha', icon: <ClockCircleOutlined /> },
    { title: 'Cálculo', description: 'Revisar días', icon: <CalculatorOutlined /> },
    { title: 'Confirmar', description: 'Crear balance', icon: <SaveOutlined /> },
  ];

  return (
    <Modal
      title={
        <Space>
          <CalculatorOutlined />
          <span>Crear Balance de Vacaciones - {user.nombre}</span>
        </Space>
      }
      open={visible}
      onCancel={handleClose}
      width={900}
      footer={null}
      destroyOnClose
    >
      <div className="space-y-6">
        <Steps current={currentStep} items={steps} />

        {/* Paso 1 */}
        {currentStep === 0 && (
          <Card title="Paso 1: Verificar Antigüedad">
            <div className="space-y-4">
              <Alert
                message="Información del Empleado"
                description={
                  <Descriptions size="small" column={2}>
                    <Descriptions.Item label="Fecha Ingreso">
                      {dayjs(ensureDate(user.fechaIngreso)).format('DD/MM/YYYY')}
                    </Descriptions.Item>
                    <Descriptions.Item label="Antigüedad">
                      {calculatedData.antiguedad.años} años
                    </Descriptions.Item>
                  </Descriptions>
                }
                type="info"
                showIcon
              />

              <div className="flex items-center space-x-4 p-4 bg-gray-50 rounded-lg">
                <Switch checked={useCustomDate} onChange={setUseCustomDate} />
                <Text>Modificar fecha de ingreso</Text>
                <Tooltip title="Se actualizará en el sistema">
                  <InfoCircleOutlined className="text-gray-500" />
                </Tooltip>
              </div>

              {useCustomDate && (
                <Form layout="vertical">
                  <Form.Item
                    name="fechaIngreso"
                    label="Nueva Fecha de Ingreso"
                    rules={[{ required: true, message: 'Requerida' }]}
                  >
                    <DatePicker
                      style={{ width: '100%' }}
                      format="DD/MM/YYYY"
                      placeholder="Seleccionar fecha"
                      disabledDate={(current) => current && current > dayjs()}
                      onChange={handleFechaIngresoChange}
                      value={fechaIngresoCustom}
                    />
                  </Form.Item>
                </Form>
              )}

              <Card size="small" className="bg-blue-50">
                <Title level={5}>Política de Vacaciones</Title>
                <div className="text-sm">
                  Se adquieren al cumplir cada año. Deben usarse dentro del año siguiente.
                </div>
              </Card>

              <div className="flex justify-end space-x-2">
                <Button onClick={handleClose}>Cancelar</Button>
                <Button type="primary" onClick={handleNext}>Continuar</Button>
              </div>
            </div>
          </Card>
        )}

        {/* Paso 2 */}
        {currentStep === 1 && (
          <Card title="Paso 2: Revisar Cálculos">
            <div className="space-y-4">
              <Alert
                message="Cálculos Automáticos"
                description={`Empleado con ${calculatedData.antiguedad.años} años`}
                type="success"
                showIcon
              />

              {!editMode ? (
                <div className="space-y-4">
                  <Descriptions bordered>
                    <Descriptions.Item label="Año">Año {calculatedData.year}</Descriptions.Item>
                    <Descriptions.Item label="Días">
                      <Text strong className="text-blue-600">{calculatedData.diasCorresponden} días</Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Inicio">{dayjs(calculatedData.fechaInicioPeriodo).format('DD/MM/YYYY')}</Descriptions.Item>
                    <Descriptions.Item label="Fin">{dayjs(calculatedData.fechaFinPeriodo).format('DD/MM/YYYY')}</Descriptions.Item>
                    <Descriptions.Item label="Vence">
                      <Text className="text-red-600">{dayjs(calculatedData.fechaVencimiento).format('DD/MM/YYYY')}</Text>
                    </Descriptions.Item>
                  </Descriptions>

                  <Alert
                    message="Importante"
                    description="Las vacaciones vencen 1 año después de ser adquiridas. Ej: si cumples 1 año el 20/08/2025, debes usarlas antes del 20/08/2026."
                    type="warning"
                    showIcon
                  />

                  <Button icon={<EditOutlined />} onClick={() => setEditMode(true)}>
                    Editar Manualmente
                  </Button>
                </div>
              ) : (
                <Form form={form} layout="vertical">
                  <Alert message="Modo Edición" type="warning" showIcon className="mb-4" />
                  <Row gutter={16}>
                    <Col xs={24} md={12}>
                      <Form.Item name="year" label="Año" rules={[{ required: true }]}>
                        <InputNumber min={1} max={50} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="diasCorresponden" label="Días" rules={[{ required: true }]}>
                        <InputNumber min={0} max={50} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="diasDisponibles" label="Días disponibles" rules={[{ required: true }]}>
                        <InputNumber min={0} max={60} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="fechaInicioPeriodo" label="Inicio" rules={[{ required: true }]}>
                        <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="fechaFinPeriodo" label="Fin" rules={[{ required: true }]}>
                        <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="fechaVencimiento" label="Vencimiento" rules={[{ required: true }]}>
                        <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Button type="dashed" onClick={() => setEditMode(false)}>Volver a cálculos</Button>
                </Form>
              )}

              <div className="flex justify-between">
                <Button onClick={handlePrev}>Anterior</Button>
                <Button type="primary" onClick={handleNext}>Continuar</Button>
              </div>
            </div>
          </Card>
        )}

        {/* Paso 3 */}
        {currentStep === 2 && (
          <Card title="Paso 3: Confirmar">
            <div className="space-y-4">
              <Alert message="Resumen del Balance" type="success" showIcon />
              <Descriptions bordered column={2}>
                <Descriptions.Item label="Empleado">{user.nombre}</Descriptions.Item>
                <Descriptions.Item label="Año">Año {calculatedData.year}</Descriptions.Item>
                <Descriptions.Item label="Días">
                  {form.getFieldValue('diasCorresponden') || calculatedData.diasCorresponden}
                </Descriptions.Item>
                <Descriptions.Item label="Disponibles">
                  {form.getFieldValue('diasDisponibles') || calculatedData.diasCorresponden}
                </Descriptions.Item>
                <Descriptions.Item label="Período">
                  {dayjs(form.getFieldValue('fechaInicioPeriodo') || calculatedData.fechaInicioPeriodo).format('DD/MM/YYYY')} -{' '}
                  {dayjs(form.getFieldValue('fechaFinPeriodo') || calculatedData.fechaFinPeriodo).format('DD/MM/YYYY')}
                </Descriptions.Item>
                <Descriptions.Item label="Vence">
                  {dayjs(form.getFieldValue('fechaVencimiento') || calculatedData.fechaVencimiento).format('DD/MM/YYYY')}
                </Descriptions.Item>
              </Descriptions>

              {useCustomDate && fechaIngresoCustom && (
                <Alert
                  message="Actualizar Fecha"
                  description={`La fecha de ingreso cambiará a ${fechaIngresoCustom.format('DD/MM/YYYY')}`}
                  type="warning"
                  showIcon
                />
              )}

              <div className="flex justify-between">
                <Button onClick={handlePrev}>Anterior</Button>
                <Space>
                  <Button onClick={handleClose}>Cancelar</Button>
                  <Button
                    type="primary"
                    icon={<SaveOutlined />}
                    onClick={handleSave}
                    loading={loading}
                  >
                    Crear Balance
                  </Button>
                </Space>
              </div>
            </div>
          </Card>
        )}
      </div>
    </Modal>
  );
};

export default CreateBalanceModal;