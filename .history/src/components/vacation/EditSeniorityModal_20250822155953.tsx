// src/components/modals/EditSeniorityModal.tsx
import React from 'react';
import { Modal, Form, DatePicker, Button, Alert, notification } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { UserWithPuesto, useUsersManagement } from '../../../hooks/useUsers';
import { db, updateDoc, doc } from '../../../services/firebaseConfig';

interface EditSeniorityModalProps {
  visible: boolean;
  user: UserWithPuesto | null;
  onClose: () => void;
  onSuccess?: (updatedUser: UserWithPuesto) => void; // ✅ Cambiado: recibe el usuario
}

const EditSeniorityModal: React.FC<EditSeniorityModalProps> = ({
  visible,
  user,
  onClose,
  onSuccess
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = React.useState(false);

  // ✅ Importar updateUserLocally del hook
  const { updateUserLocally } = useUsersManagement();

  React.useEffect(() => {
    if (user && visible) {
      form.setFieldsValue({
        fechaIngreso: user.fechaIngreso
          ? dayjs(
              typeof user.fechaIngreso === 'object' && 'toDate' in user.fechaIngreso
                ? user.fechaIngreso.toDate()
                : user.fechaIngreso
            )
          : null
      });
    }
  }, [user, visible, form]);

  const handleSubmit = async (values: any) => {
    if (!user) return;

    setLoading(true);
    try {
      const nuevaFechaIngreso = values.fechaIngreso.toDate();

      // 🔥 Actualizar en Firebase
      await updateDoc(doc(db, 'usuarios', user.id), {
        fechaIngreso: nuevaFechaIngreso,
        updatedAt: new Date()
      });

      // ✅ Crear usuario actualizado
      const updatedUser: UserWithPuesto = {
        ...user,
        fechaIngreso: nuevaFechaIngreso, // ✅ Fecha actualizada
      };

      // ✅ Actualizar en el estado local (inmediato)
      updateUserLocally(updatedUser);

      // ✅ Notificar al componente padre
      onSuccess?.(updatedUser);

      notification.success({
        message: 'Fecha de ingreso actualizada',
        description: `La antigüedad de ${user.nombre} ha sido actualizada correctamente`
      });

      onClose();
      form.resetFields();

    } catch (error) {
      console.error('Error updating seniority:', error);
      notification.error({
        message: 'Error',
        description: 'No se pudo actualizar la fecha de ingreso'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    form.resetFields();
    onClose();
  };

  return (
    <Modal
      title={
        <span>
          <EditOutlined /> Editar Antigüedad - {user?.nombre}
        </span>
      }
      open={visible}
      onCancel={handleCancel}
      footer={null}
      width={500}
      destroyOnClose
    >
      <Form form={form} onFinish={handleSubmit} layout="vertical">
        <Alert
          message="Actualizar Fecha de Ingreso"
          description="Cambiar la fecha de ingreso afectará el cálculo de días de vacaciones correspondientes para este empleado"
          type="warning"
          showIcon
          className="mb-4"
        />

        <Form.Item
          name="fechaIngreso"
          label="Fecha de Ingreso"
          rules={[
            { required: true, message: 'Selecciona la fecha de ingreso' },
            {
              validator: (_, value) => {
                if (value && value.isAfter(dayjs())) {
                  return Promise.reject(new Error('La fecha de ingreso no puede ser futura'));
                }
                return Promise.resolve();
              }
            }
          ]}
        >
          <DatePicker
            placeholder="Selecciona la fecha de ingreso"
            format="DD/MM/YYYY"
            className="w-full"
            disabledDate={(current) => current && current > dayjs().endOf('day')}
          />
        </Form.Item>

        <div className="flex justify-end space-x-2 mt-6">
          <Button onClick={handleCancel}>
            Cancelar
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            loading={loading}
            disabled={!user}
          >
            Actualizar Antigüedad
          </Button>
        </div>
      </Form>
    </Modal>
  );
};

export default EditSeniorityModal;