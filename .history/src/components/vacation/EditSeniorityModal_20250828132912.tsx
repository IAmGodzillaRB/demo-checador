import React from 'react';
import { Form, Button, Modal, DatePicker, InputNumber, Descriptions } from 'antd';
import dayjs from 'dayjs';
import { UserWithPuesto } from '../../hooks/useUsers';

interface UserWithPuestoExtended extends UserWithPuesto {
  diasVacacionesDisponibles?: number;
}

interface EditSeniorityModalProps {
  visible: boolean;
  user: UserWithPuestoExtended | null;
  onClose: () => void;
  onSuccess: (updatedUser: UserWithPuestoExtended) => void;
  calcularAntiguedad: (fechaIngreso: string | Date) => { años: number; meses: number; dias: number };
  calcularDiasVacaciones: (fechaIngreso: string | Date) => number;
}

const EditSeniorityModal: React.FC<EditSeniorityModalProps> = ({
  visible,
  user,
  onClose,
  onSuccess,
  calcularAntiguedad,
  calcularDiasVacaciones,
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
    const updatedUser = {
      ...user,
      fechaIngreso: values.fechaIngreso.toDate(),
      diasVacacionesDisponibles: values.diasDisponibles,
    };
    onSuccess(updatedUser);
  };

  return (
    <Modal
      title="Asignar/Editar Fecha de Ingreso y Vacaciones"
      visible={visible}
      onCancel={onClose}
      footer={null}
      destroyOnClose
    >
      <Form form={form} onFinish={handleSubmit} layout="vertical">
        <Form.Item
          name="fechaIngreso"
          label="Fecha de Ingreso"
          rules={[{ required: true, message: 'Selecciona la fecha de ingreso' }]}
        >
          <DatePicker
            style={{ width: '100%' }}
            onChange={(date) => {
              if (date) {
                const diasCorresponden = calcularDiasVacaciones(date);
                form.setFieldsValue({ diasDisponibles: form.getFieldValue('diasDisponibles') ?? diasCorresponden });
              }
            }}
          />
        </Form.Item>

        <Form.Item shouldUpdate noStyle>
          {({ getFieldValue }) => {
            const fecha = getFieldValue('fechaIngreso');
            if (!fecha) return null;
            const { años, meses, dias } = calcularAntiguedad(fecha);
            const diasCorresponden = calcularDiasVacaciones(fecha);
            return (
              <Descriptions column={1} size="small" bordered>
                <Descriptions.Item label="Antigüedad Calculada">
                  {años} año{años !== 1 ? 's' : ''}, {meses} mes{meses !== 1 ? 'es' : ''}, {dias} día{dias !== 1 ? 's' : ''}
                </Descriptions.Item>
                <Descriptions.Item label="Días que Corresponden (según LFT)">
                  {diasCorresponden} días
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