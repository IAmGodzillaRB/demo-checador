import React from 'react';
import { Modal, Form, Input, InputNumber } from 'antd';
import { Ubicacion } from '../../types/Ubicacion';

interface EditUbicacionModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: any) => void;
  loading?: boolean;
  ubicacion?: Ubicacion | null;
}

const EditUbicacionModal: React.FC<EditUbicacionModalProps> = ({ open, onClose, onSubmit, loading = false, ubicacion }) => {
  const [form] = Form.useForm();

  React.useEffect(() => {
    if (ubicacion) {
      form.setFieldsValue({
        nombre: ubicacion.nombre,
        latitud: ubicacion.latitud,
        longitud: ubicacion.longitud,
        radio: ubicacion.radio,
        toleranciaDefaultMinutos: ubicacion.toleranciaDefaultMinutos,
      });
    } else {
      form.resetFields();
    }
  }, [ubicacion, form]);

  return (
    <Modal
      open={open}
      onCancel={() => {
        onClose();
        form.resetFields();
      }}
      title={ubicacion ? 'Editar Ubicación' : 'Agregar Ubicación'}
      okText={ubicacion ? 'Actualizar' : 'Crear'}
      onOk={() => form.submit()}
      confirmLoading={loading}
      destroyOnClose
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={onSubmit}
        initialValues={{ radio: 10, toleranciaDefaultMinutos: 11 }}
      >
        <Form.Item
          label="Nombre"
          name="nombre"
          rules={[{ required: true, message: 'Por favor ingresa el nombre de la ubicación' }]}
        >
          <Input placeholder="Nombre de la ubicación" />
        </Form.Item>
        <Form.Item
          label="Latitud"
          name="latitud"
          rules={[{ required: true, message: 'Por favor ingresa la latitud' }]}
        >
          <InputNumber style={{ width: '100%' }} placeholder="Latitud" />
        </Form.Item>
        <Form.Item
          label="Longitud"
          name="longitud"
          rules={[{ required: true, message: 'Por favor ingresa la longitud' }]}
        >
          <InputNumber style={{ width: '100%' }} placeholder="Longitud" />
        </Form.Item>
        <Form.Item
          label="Radio (metros)"
          name="radio"
          rules={[{ required: true, message: 'Por favor ingresa el radio en metros' }]}
        >
          <InputNumber style={{ width: '100%' }} min={1} placeholder="Radio en metros" />
        </Form.Item>
        <Form.Item
          label="Tolerancia general (minutos)"
          name="toleranciaDefaultMinutos"
          tooltip="Minutos de tolerancia después de la hora de entrada. Ej: si pones 11, hasta 10 minutos con 59 segundos NO es retardo; a los 11 minutos ya se considera retardo. Si se deja vacío, se usará el valor por defecto 11."
        >
          <InputNumber style={{ width: '100%' }} min={0} placeholder="Ej. 11" />
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default EditUbicacionModal;