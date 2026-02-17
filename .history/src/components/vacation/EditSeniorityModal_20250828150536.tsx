import React from 'react';
import { Form, Modal, DatePicker, InputNumber, Descriptions, Button, Alert } from 'antd';
import dayjs from 'dayjs';
import { UserWithPuesto } from '../../hooks/useUsers';

const { Item: FormItem } = Form;
const { Item: DescItem } = Descriptions;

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
    if (user && visible) {
      const fecha = user.fechaIngreso ? dayjs(user.fechaIngreso) : null;
      const diasCorresponden = fecha ? calcularDiasVacaciones(fecha) : 0;
      const diasDisponibles = user.diasVacacionesDisponibles ?? diasCorresponden;

      form.setFieldsValue({
        fechaIngreso: fecha,
        diasDisponibles,
      });
    }
  }, [user, visible, form, calcularDiasVacaciones]);

  const handleFinish = (values: any) => {
    if (!user) return;

    const fechaIngreso = values.fechaIngreso.toDate();
    const diasDisponibles = values.diasDisponibles;

    const updatedUser = {
      ...user,
      fechaIngreso,
      diasVacacionesDisponibles: diasDisponibles,
    };

    onSuccess(updatedUser);
  };

  return (
    <Modal
      title={
        <span>
          📅 Asignar/Editar Fecha de Ingreso y Vacaciones
        </span>
      }
      open={visible}
      onCancel={onClose}
      footer={null}
      width={600}
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={handleFinish}>
        {user && (
          <Alert
            message="Empleado"
            description={`${user.nombre} - ${user.email}`}
            type="info"
            showIcon
            className="mb-4"
          />
        )}

        <FormItem
          name="fechaIngreso"
          label="Fecha de Ingreso"
          rules={[{ required: true, message: 'Selecciona la fecha de ingreso' }]}
        >
          <DatePicker
            format="DD/MM/YYYY"
            placeholder="Selecciona la fecha de ingreso"
            style={{ width: '100%' }}
            onChange={(date) => {
              if (date) {
                const diasCorresponden = calcularDiasVacaciones(date);
                const diasDisponibles = form.getFieldValue('diasDisponibles') ?? diasCorresponden;
                form.setFieldsValue({ diasDisponibles });
              }
            }}
          />
        </FormItem>

        <FormItem noStyle dependencies={['fechaIngreso']}>
          {({ getFieldValue }) => {
            const fechaIngreso = getFieldValue('fechaIngreso');
            if (!fechaIngreso) return null;

            const { años, meses, dias } = calcularAntiguedad(fechaIngreso);
            const diasCorresponden = calcularDiasVacaciones(fechaIngreso);
            const diasDisponibles = getFieldValue('diasDisponibles') || 0;
            const diasVencidos = calcularDiasVencidos(fechaIngreso, diasDisponibles);

            return (
              <Descriptions size="small" bordered column={1} className="mb-4">
                <DescItem label="Antigüedad Calculada">
                  {años} año{años !== 1 ? 's' : ''}, {meses} mes{meses !== 1 ? 'es' : ''}, {dias} día{dias !== 1 ? 's' : ''}
                </DescItem>
                <DescItem label="Días que Corresponden (LFT)">
                  {diasCorresponden} días
                </DescItem>
                <DescItem label="Días Vencidos" style={{ color: diasVencidos > 0 ? '#ff4d4f' : 'inherit' }}>
                  <strong>{diasVencidos} días</strong>
                </DescItem>
              </Descriptions>
            );
          }}
        </FormItem>

        <FormItem
          name="diasDisponibles"
          label="Días Disponibles Actuales"
          rules={[{ required: true, message: 'Ingresa los días disponibles' }]}
          extra="Este valor puede ajustarse manualmente si hay vacaciones tomadas o vencidas."
        >
          <InputNumber
            min={0}
            placeholder="Ej. 14"
            style={{ width: '100%' }}
          />
        </FormItem>

        <div className="flex justify-end gap-2 mt-6">
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="primary" htmlType="submit">
            Guardar Cambios
          </Button>
        </div>
      </Form>
    </Modal>
  );
};

export default EditSeniorityModal;