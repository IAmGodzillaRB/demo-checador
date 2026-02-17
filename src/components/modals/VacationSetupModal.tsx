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

// ✅ Calcular días de vacaciones según antigüedad (LFT)
const getVacationDaysBySeniority = (years: number): number => {
  if (years >= 1 && years <= 5) {
    return 10 + 2 * years; // 12, 14, 16, 18, 20
  }
  const extraPeriods = Math.floor((years - 1) / 5);
  return Math.min(12 + 2 * extraPeriods, 32); // Máx. 32 días
};

// ✅ Calcular fecha de vencimiento: 6 meses después del aniversario del año cumplido
const getExpirationDate = (hireDate: dayjs.Dayjs): dayjs.Dayjs => {
  const today = dayjs();
  const completedYears = today.diff(hireDate, 'year'); // años cumplidos
  const nextAnniversary = hireDate.add(completedYears + 1, 'year');
  return nextAnniversary.add(6, 'month'); // vence 6 meses después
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

  // Cuando el modal se abre o cambia la fecha
  useEffect(() => {
    if (visible && user?.fechaIngreso) {
      const raw = (user as any).fechaIngreso;
      const asDate: Date = raw?.toDate ? raw.toDate() : raw;
      const fechaIngreso = dayjs(asDate);
      form.setFieldsValue({ fechaIngreso });
      handleCalculation(fechaIngreso);
    }
  }, [visible, user]);

  const handleCalculation = (fechaIngreso: dayjs.Dayjs) => {
    const today = dayjs();
    const years = today.diff(fechaIngreso, 'year');
    const months = today.diff(fechaIngreso, 'month') % 12;
    const days = today.diff(fechaIngreso.add(years, 'year').add(months, 'month'), 'day');

    setAntiquity(`${years} año${years !== 1 ? 's' : ''}, ${months} mes${months !== 1 ? 'es' : ''}, ${days} día${days !== 1 ? 's' : ''}`);

    const vacationDays = getVacationDaysBySeniority(years);
    setCalculatedVacationDays(vacationDays);

    const expDate = getExpirationDate(fechaIngreso);
    setExpirationDate(expDate);

    // Rellenar el formulario
    form.setFieldsValue({
      diasVacaciones: user?.diasVacacionesAsignados ?? vacationDays,
    });
  };

  const onValuesChange = (changedValues: any) => {
    if (changedValues.fechaIngreso) {
      handleCalculation(changedValues.fechaIngreso);
    }
  };

  const onFinish = (values: any) => {
    if (!user) return;

    const fiInput = values.fechaIngreso;
    const fiDate: Date = (fiInput && typeof fiInput.toDate === 'function') ? fiInput.toDate() : fiInput;

    const updatedUser = {
      ...user,
      fechaIngreso: fiDate,
      diasVacacionesAsignados: Number(values.diasVacaciones),
      ultimaActualizacionVacaciones: new Date(),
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
          description="Este formulario permite asignar la fecha de ingreso y configurar los días de vacaciones. Se aplica la Ley Federal del Trabajo (LFT) con 'Vacaciones Dignas': mínimo 12 días desde el primer año."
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
            <Text type="secondary">Días según LFT:</Text>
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
            <Text type="secondary">Días asignados:</Text>
            <div>
              <Tag color="green" style={{ fontSize: 16 }}>
                {form.getFieldValue('diasVacaciones') || '-'} días
              </Tag>
            </div>
          </Col>
        </Row>

        <Divider>Ajuste Manual</Divider>

        <Form.Item
          name="diasVacaciones"
          label="Días de vacaciones asignados"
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