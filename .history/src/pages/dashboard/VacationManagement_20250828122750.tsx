// components/modals/VacationSetupModal.tsx
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Form,
  DatePicker,
  Input,
  Typography,
  Row,
  Col,
  Alert,
  Tag,
  Divider,
} from 'antd';
import dayjs from 'dayjs';
import { UserWithPuesto } from '../../hooks/useUsers';

const { Text } = Typography;

// Reglas de vacaciones según LFT
const getVacationDaysBySeniority = (years: number): number => {
  if (years >= 1 && years <= 5) {
    return 10 + 2 * years; // 12, 14, 16, 18, 20
  }
  // A partir del año 6: +2 cada 5 años
  const extraPeriods = Math.floor((years - 1) / 5);
  return Math.min(12 + 2 * extraPeriods, 32); // Máximo 32 días
};

// Calcular fecha de vencimiento: 6 meses después del cumplimiento del año
const getExpirationDate = (hireDate: dayjs.Dayjs): dayjs.Dayjs => {
  const today = dayjs();
  const currentYear = today.diff(hireDate, 'year', true);
  const completedYears = Math.floor(currentYear);
  const nextAnniversary = hireDate.add(completedYears + 1, 'year');
  return nextAnniversary.add(6, 'month'); // Vence 6 meses después
};

interface VacationSetupModalProps {
  visible: boolean;
  user: UserWithPuesto | null;
  onClose: () => void;
  onSuccess: (updatedUser: UserWithPuesto) => void;
}

const VacationSetupModal: React.FC<VacationSetupModalProps> = ({
  visible,
  user,
  onClose,
  onSuccess,
}) => {
  const [form] = Form.useForm();
  const [calculatedVacationDays, setCalculatedVacationDays] = useState<number | null>(null);
  const [expirationDate, setExpirationDate] = useState<dayjs.Dayjs | null>(null);
  const [antiquity, setAntiquity] = useState<string>('');

  useEffect(() => {
    if (visible && user?.fechaIngreso) {
      const fechaIngreso = dayjs(user.fechaIngreso);
      form.setFieldsValue({ fechaIngreso });

      const today = dayjs();
      const years = today.diff(fechaIngreso, 'year');
      const months = today.diff(fechaIngreso, 'month') % 12;
      const days = today.diff(fechaIngreso.add(years, 'year').add(months, 'month'), 'day');

      setAntiquity(`${years} año${years !== 1 ? 's' : ''}, ${months} mes${months !== 1 ? 'es' : ''}, ${days} día${days !== 1 ? 's' : ''}`);

      const vacationDays = getVacationDaysBySeniority(years);
      setCalculatedVacationDays(vacationDays);

      const expDate = getExpirationDate(fechaIngreso);
      setExpirationDate(expDate);

      // Rellenar el formulario con valores actuales o calculados
      form.setFieldsValue({
        fechaIngreso,
        diasVacaciones: user.diasVacacionesAsignados ?? vacationDays, // Permitir ajuste manual
      });
    }
  }, [visible, user, form]);

  const handleCalculation = (fechaIngreso: dayjs.Dayjs) => {
    const today = dayjs();
    const years = today.diff(fechaIngreso, 'year');
    const vacationDays = getVacationDaysBySeniority(years);
    setCalculatedVacationDays(vacationDays);

    const expDate = getExpirationDate(fechaIngreso);
    setExpirationDate(expDate);

    const months = today.diff(fechaIngreso, 'month') % 12;
    const days = today.diff(fechaIngreso.add(years, 'year').add(months, 'month'), 'day');
    setAntiquity(`${years} año${years !== 1 ? 's' : ''}, ${months} mes${months !== 1 ? 'es' : ''}, ${days} día${days !== 1 ? 's' : ''}`);
  };

  const onValuesChange = (changedValues: any) => {
    if (changedValues.fechaIngreso) {
      handleCalculation(changedValues.fechaIngreso);
    }
  };

  const onFinish = (values: any) => {
    if (!user) return;

    const updatedUser = {
      ...user,
      fechaIngreso: values.fechaIngreso.toISOString(),
      diasVacacionesAsignados: values.diasVacaciones,
      ultimaActualizacionVacaciones: dayjs().toISOString(),
    };

    onSuccess(updatedUser);
  };

  return (
    <Modal
      title="Configuración de Vacaciones"
      open={visible}
      onCancel={onClose}
      onOk={() => form.submit()}
      width={700}
      destroyOnClose
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        onValuesChange={onValuesChange}
      >
        <Alert
          message="Importante"
          description="Este formulario permite asignar la fecha de ingreso y configurar los días de vacaciones. Se aplica la LFT con 'Vacaciones Dignas' (mínimo 12 días desde el primer año)."
          type="info"
          showIcon
          className="mb-4"
        />

        <Form.Item
          name="fechaIngreso"
          label="Fecha de Ingreso"
          rules={[{ required: true, message: 'La fecha de ingreso es obligatoria' }]}
        >
          <DatePicker
            style={{ width: '100%' }}
            format="DD/MM/YYYY"
            placeholder="Selecciona la fecha de ingreso"
          />
        </Form.Item>

        <Divider>Resumen de Vacaciones</Divider>

        <Row gutter={16}>
          <Col span={12}>
            <Text type="secondary">Antigüedad:</Text>
            <div>
              <Text strong>{antiquity || '-'}</Text>
            </div>
          </Col>
          <Col span={12}>
            <Text type="secondary">Vacaciones calculadas (LFT):</Text>
            <div>
              <Tag color="blue" style={{ fontSize: 16 }}>
                {calculatedVacationDays ?? '-'} días
              </Tag>
            </div>
          </Col>
        </Row>

        <Row gutter={16} style={{ marginTop: 16 }}>
          <Col span={12}>
            <Text type="secondary">Fecha de vencimiento:</Text>
            <div>
              <Text strong>
                {expirationDate ? expirationDate.format('DD/MM/YYYY') : '-'}
              </Text>
            </div>
          </Col>
          <Col span={12}>
            <Text type="secondary">Prima vacacional (25%):</Text>
            <div>
              <Text strong>
                ${(calculatedVacationDays && user?.salarioDiario
                  ? (calculatedVacationDays * user.salarioDiario * 0.25).toFixed(2)
                  : '0.00')}
              </Text>
            </div>
          </Col>
        </Row>

        <Divider>Días de Vacaciones</Divider>

        <Form.Item
          name="diasVacaciones"
          label="Días asignados (puedes ajustar)"
          rules={[{ required: true, message: 'Ingresa los días de vacaciones' }]}
        >
          <Input
            type="number"
            min="0"
            max="32"
            placeholder="Días de vacaciones"
            suffix="días"
          />
        </Form.Item>

        <Alert
          message="Nota"
          description="Puedes ajustar manualmente los días si el empleado ya tomó vacaciones o por políticas internas. El cálculo automático es una referencia según la LFT."
          type="warning"
          showIcon
          style={{ marginTop: 16 }}
        />
      </Form>
    </Modal>
  );
};

export default VacationSetupModal;