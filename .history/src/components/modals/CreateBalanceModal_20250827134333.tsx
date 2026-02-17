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
  Divider,
  Card
} from 'antd';
import { CalculatorOutlined, EditOutlined, SaveOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { UserWithPuesto } from '../../hooks/useUsers';
import { VacationBalance } from '../../types/Vacaciones';

const { Text } = Typography;

interface CreateBalanceModalProps {
  visible: boolean;
  user: UserWithPuesto | null;
  onClose: () => void;
  onSave: (balanceData: Omit<VacationBalance, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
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
}

const CreateBalanceModal: React.FC<CreateBalanceModalProps> = ({
  visible,
  user,
  onClose,
  onSave,
  calcularDiasVacaciones,
  calcularAntiguedad
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [calculatedData, setCalculatedData] = useState<BalanceCalculation | null>(null);
  const [editMode, setEditMode] = useState(false);

  // Función para calcular fechas del período basado en fecha de ingreso
  const calcularPeriodoVacacional = (fechaIngreso: Date): BalanceCalculation => {
    const ingreso = dayjs(fechaIngreso);
    const hoy = dayjs();
    
    // Calcular el año de antigüedad actual
    const añosCompletos = hoy.diff(ingreso, 'year');
    const currentYear = añosCompletos + 1; // El período actual (1er año, 2do año, etc.)
    
    // Calcular fechas del período actual
    const inicioAniversario = ingreso.add(añosCompletos, 'year');
    const finAniversario = ingreso.add(añosCompletos + 1, 'year').subtract(1, 'day');
    const vencimiento = finAniversario.add(1, 'year'); // Las vacaciones vencen un año después
    
    return {
      year: currentYear,
      diasCorresponden: calcularDiasVacaciones(fechaIngreso),
      fechaInicioPeriodo: inicioAniversario.toDate(),
      fechaFinPeriodo: finAniversario.toDate(),
      fechaVencimiento: vencimiento.toDate(),
      antiguedad: calcularAntiguedad(fechaIngreso)
    };
  };

  // Calcular automáticamente cuando se abre el modal
  useEffect(() => {
    if (user && visible) {
      const calculated = calcularPeriodoVacacional(user.fechaIngreso);
      setCalculatedData(calculated);
      
      // Establecer valores iniciales en el formulario
      form.setFieldsValue({
        year: calculated.year,
        diasCorresponden: calculated.diasCorresponden,
        diasDisponibles: calculated.diasCorresponden, // Inicialmente disponibles = corresponden
        fechaInicioPeriodo: dayjs(calculated.fechaInicioPeriodo),
        fechaFinPeriodo: dayjs(calculated.fechaFinPeriodo),
        fechaVencimiento: dayjs(calculated.fechaVencimiento)
      });
      
      setEditMode(false);
    }
  }, [user, visible, form, calcularDiasVacaciones, calcularAntiguedad]);

  // Validar datos antes de guardar
  const validateBalanceData = (data: any): string[] => {
    const errors: string[] = [];
    
    if (data.diasCorresponden < 0 || data.diasCorresponden > 50) {
      errors.push('Los días que corresponden debe estar entre 0 y 50');
    }
    
    if (data.diasDisponibles < 0 || data.diasDisponibles > data.diasCorresponden + 10) {
      errors.push('Los días disponibles no pueden ser negativos o exceder significativamente los que corresponden');
    }
    
    if (!data.fechaInicioPeriodo || !data.fechaFinPeriodo || !data.fechaVencimiento) {
      errors.push('Todas las fechas son obligatorias');
    }
    
    if (data.fechaInicioPeriodo && data.fechaFinPeriodo && 
        dayjs(data.fechaFinPeriodo).isBefore(dayjs(data.fechaInicioPeriodo))) {
      errors.push('La fecha fin del período debe ser posterior a la fecha inicio');
    }
    
    if (data.fechaVencimiento && data.fechaFinPeriodo && 
        dayjs(data.fechaVencimiento).isBefore(dayjs(data.fechaFinPeriodo))) {
      errors.push('La fecha de vencimiento debe ser posterior al fin del período');
    }
    
    return errors;
  };

  const handleSave = async () => {
    try {
      const formData = await form.validateFields();
      const errors = validateBalanceData(formData);
      
      if (errors.length > 0) {
        Modal.error({
          title: 'Errores de validación',
          content: (
            <ul>
              {errors.map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
          )
        });
        return;
      }

      setLoading(true);

      const balanceData: Omit<VacationBalance, 'id' | 'createdAt' | 'updatedAt'> = {
        userId: user!.id,
        year: formData.year,
        fechaInicioPeriodo: formData.fechaInicioPeriodo.toDate(),
        fechaFinPeriodo: formData.fechaFinPeriodo.toDate(),
        fechaVencimiento: formData.fechaVencimiento.toDate(),
        diasCorresponden: formData.diasCorresponden,
        diasDisponibles: formData.diasDisponibles,
        diasTomados: 0,
        diasVencidos: 0,
        status: 'activo'
      };

      await onSave(balanceData);
      handleClose();
    } catch (error) {
      console.error('Error saving balance:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    form.resetFields();
    setCalculatedData(null);
    setEditMode(false);
    onClose();
  };

  if (!user || !calculatedData) return null;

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
      width={800}
      footer={[
        <Button key="cancel" onClick={handleClose} disabled={loading}>
          Cancelar
        </Button>,
        <Button
          key="edit"
          icon={<EditOutlined />}
          onClick={() => setEditMode(!editMode)}
          disabled={loading}
        >
          {editMode ? 'Ver Calculado' : 'Editar'}
        </Button>,
        <Button
          key="save"
          type="primary"
          icon={<SaveOutlined />}
          onClick={handleSave}
          loading={loading}
        >
          Crear Balance
        </Button>
      ]}
      destroyOnClose
    >
      <div className="space-y-4">
        {/* Información del empleado */}
        <Alert
          message="Información del Empleado"
          description={
            <Descriptions size="small" column={2}>
              <Descriptions.Item label="Fecha de Ingreso">
                {dayjs(user.fechaIngreso).format('DD/MM/YYYY')}
              </Descriptions.Item>
              <Descriptions.Item label="Antigüedad">
                {calculatedData.antiguedad.años} años, {calculatedData.antiguedad.meses} meses, {calculatedData.antiguedad.dias} días
              </Descriptions.Item>
            </Descriptions>
          }
          type="info"
          showIcon
          className="mb-4"
        />

        {/* Cálculos automáticos vs editables */}
        {!editMode ? (
          <Card title="Cálculo Automático" size="small">
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label="Período de Vacaciones">
                Año {calculatedData.year}
              </Descriptions.Item>
              <Descriptions.Item label="Días que Corresponden">
                <Text strong>{calculatedData.diasCorresponden} días</Text>
              </Descriptions.Item>
              <Descriptions.Item label="Inicio del Período">
                {dayjs(calculatedData.fechaInicioPeriodo).format('DD/MM/YYYY')}
              </Descriptions.Item>
              <Descriptions.Item label="Fin del Período">
                {dayjs(calculatedData.fechaFinPeriodo).format('DD/MM/YYYY')}
              </Descriptions.Item>
              <Descriptions.Item label="Fecha de Vencimiento">
                {dayjs(calculatedData.fechaVencimiento).format('DD/MM/YYYY')}
              </Descriptions.Item>
            </Descriptions>
            
            <Alert
              message="Los valores fueron calculados automáticamente basándose en la fecha de ingreso y políticas de la empresa"
              type="success"
              showIcon
              className="mt-3"
            />
          </Card>
        ) : (
          <Card title="Editar Balance" size="small">
            <Alert
              message="Modo de Edición Activado"
              description="Puedes modificar los valores calculados automáticamente si es necesario"
              type="warning"
              showIcon
              className="mb-4"
            />
            
            <Form form={form} layout="vertical">
              <Form.Item
                name="year"
                label="Período de Vacaciones (Año)"
                rules={[{ required: true, message: 'El año es obligatorio' }]}
              >
                <InputNumber min={1} max={50} style={{ width: '100%' }} />
              </Form.Item>

              <Form.Item
                name="diasCorresponden"
                label="Días que Corresponden"
                rules={[
                  { required: true, message: 'Los días son obligatorios' },
                  { type: 'number', min: 0, max: 50, message: 'Debe estar entre 0 y 50 días' }
                ]}
              >
                <InputNumber min={0} max={50} style={{ width: '100%' }} />
              </Form.Item>

              <Form.Item
                name="diasDisponibles"
                label="Días Disponibles Iniciales"
                rules={[
                  { required: true, message: 'Los días disponibles son obligatorios' },
                  { type: 'number', min: 0, message: 'No puede ser negativo' }
                ]}
                tooltip="Normalmente igual a los días que corresponden, pero se puede ajustar si hay circunstancias especiales"
              >
                <InputNumber min={0} max={60} style={{ width: '100%' }} />
              </Form.Item>

              <Form.Item
                name="fechaInicioPeriodo"
                label="Fecha Inicio del Período"
                rules={[{ required: true, message: 'La fecha inicio es obligatoria' }]}
              >
                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
              </Form.Item>

              <Form.Item
                name="fechaFinPeriodo"
                label="Fecha Fin del Período"
                rules={[{ required: true, message: 'La fecha fin es obligatoria' }]}
              >
                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
              </Form.Item>

              <Form.Item
                name="fechaVencimiento"
                label="Fecha de Vencimiento"
                rules={[{ required: true, message: 'La fecha de vencimiento es obligatoria' }]}
                tooltip="Fecha límite para usar las vacaciones, típicamente un año después del fin del período"
              >
                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
              </Form.Item>
            </Form>
          </Card>
        )}

        <Divider />

        {/* Información adicional */}
        <Alert
          message="Importante"
          description="Una vez creado el balance, se activará automáticamente y comenzará a rastrear las vacaciones tomadas por el empleado."
          type="info"
          showIcon
        />
      </div>
    </Modal>
  );
};

export default CreateBalanceModal;