```tsx
import React from 'react';
import { Form, Button, Modal, DatePicker, InputNumber, Descriptions, Input } from 'antd';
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
        fechaIngresoTexto: user.fechaIngreso ? dayjs(user.fechaIngreso).format('DD/MM/YYYY') : '',
        fechaIngreso: user.fechaIngreso ? dayjs(user.fechaIngreso) : null,
        diasDisponibles: user.diasVacacionesDisponibles ?? (user.fechaIngreso ? calcularDiasVacaciones(user.fechaIngreso) : 0),
      });
    }
  }, [user, form, calcularDiasVacaciones]);

  const handleSubmit = (values: any) => {
    if (!user) return;
    const fechaIngreso = values.fechaIngreso ? values.fechaIngreso.toDate() : dayjs(values.fechaIngresoTexto, 'DD/MM/YYYY').toDate();
    const updatedUser = {
      ...user,
      fechaIngreso,
      diasVacacionesDisponibles: values.diasDisponibles,
    };
    onSuccess(updatedUser);
  };

  // Validar y parsear la fecha ingresada manualmente
  const validateFechaIngreso = (_: any, value: string) => {
    if (!value) {
      return Promise.reject(new Error('Ingresa la fecha de ingreso'));
    }
    if (!dayjs(value, 'DD/MM/YYYY', true).isValid()) {
      return Promise.reject(new Error('Formato de fecha inválido. Usa DD/MM/YYYY (ej. 20/08/2024)'));
    }
    return Promise.resolve();
  };

  return (
    <Modal
      title="Asignar/Editar Fecha de Ingreso y Vacaciones"
      open={visible}
      onCancel={onClose}
      footer={null}
      destroyOnClose
    >
      <Form form={form} onFinish={handleSubmit} layout="vertical">
        <Form.Item
          name="fechaIngresoTexto"
          label="Fecha de Ingreso (DD/MM/YYYY)"
          rules={[{ validator: validateFechaIngreso }]}
        >
          <Input
            placeholder="Ej. 20/08/2024"
            onChange={(e) => {
              const value = e.target.value;
              if (dayjs(value, 'DD/MM/YYYY', true).isValid()) {
                const fecha = dayjs(value, 'DD/MM/YYYY');
                form.setFieldsValue({
                  fechaIngreso: fecha,
                  diasDisponibles: form.getFieldValue('diasDisponibles') ?? calcularDiasVacaciones(fecha),
                });
              }
            }}
          />
        </Form.Item>

        <Form.Item
          name="fechaIngreso"
          label="O selecciona la fecha de ingreso"
          rules={[{ required: false }]}
        >
          <DatePicker
            style={{ width: '100%' }}
            format="DD/MM/YYYY"
            onChange={(date) => {
              if (date) {
                const diasCorresponden = calcularDiasVacaciones(date);
                form.setFieldsValue({
                  fechaIngresoTexto: date.format('DD/MM/YYYY'),
                  diasDisponibles: form.getFieldValue('diasDisponibles') ?? diasCorresponden,
                });
              }
            }}
          />
        </Form.Item>

        <Form.Item shouldUpdate noStyle>
          {({ getFieldValue }) => {
            const fechaTexto = getFieldValue('fechaIngresoTexto');
            const diasDisponibles = getFieldValue('diasDisponibles') || 0;
            const fecha = dayjs(fechaTexto, 'DD/MM/YYYY', true);
            if (!fechaTexto || !fecha.isValid()) return null;
            const { años, meses, dias } = calcularAntiguedad(fecha);
            const diasCorresponden = calcularDiasVacaciones(fecha);
            const diasVencidos = calcularDiasVencidos(fecha, diasDisponibles);
            return (
              <Descriptions column={1} size="small" bordered>
                <Descriptions.Item label="Antigüedad Calculada">
                  {años} año{años !== 1 ? 's' : ''}, {meses} mes{meses !== 1 ? 'es' : ''}, {dias} día{dias !== 1 ? 's' : ''}
                </Descriptions.Item>
                <Descriptions.Item label="Días que Corresponden (según LFT)">
                  {diasCorresponden} días
                </Descriptions.Item>
                <Descriptions.Item label="Días Vencidos">
                  {diasVencidos} días
                </Descriptions.Item>
              </Descriptions>
            );
          }}
        </Form.Item>

        <Form.Item
          name="diasDisponibles"
          label="Días Disponibles Actuales (editable para ajuste inicial)"
          rules={[{ required: true, message: 'Ingresa los días disponibles' }]}
        >
          <InputNumber min={0} style={{ width: '100%' }} />
        </Form.Item>

        <div className="flex justify-end space-x-2">
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="primary" htmlType="submit">
            Guardar
          </Button>
        </div>
      </Form>
    </Modal>
  );
};

export default EditSeniorityModal;