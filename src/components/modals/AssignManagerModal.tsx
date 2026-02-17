// src/components/modals/AssignManagerModal.tsx
import { Modal, Form, Select, Alert, Button } from 'antd';
import { UserWithPuesto } from '../../hooks/useUsers';
import UserAvatar from '../cards/UserAvatar';

interface AssignManagerModalProps {
  user: UserWithPuesto;
  users: UserWithPuesto[];
  puestos: any[];
  visible: boolean;
  loading: boolean;
  onClose: () => void;
  onAssign: (managerId: string | null) => void;
}

export const AssignManagerModal: React.FC<AssignManagerModalProps> = ({
  user,
  users,
  puestos,
  visible,
  loading,
  onClose,
  onAssign,
}) => {
  const [form] = Form.useForm();

  const canBeManager = (managerId: string) => {
    if (managerId === user.id) return false;
    let currentId = managerId;
    while (currentId) {
      const manager = users.find(u => u.id === currentId)?.jefeDirectoId;
      if (manager === user.id) return false;
      currentId = manager || '';
    }
    return true;
  };

  return (
    <Modal
      title={`Asignar Jefe - ${user.nombre}`}
      open={visible}
      onCancel={onClose}
      footer={null}
      width={600}
    >
      <Form form={form} layout="vertical" onFinish={(v) => onAssign(v.managerId)}>
        <Alert
          message="Información del Empleado"
          description={
            <div className="mt-2 space-y-1">
              <div><strong>Email:</strong> {user.email}</div>
              <div><strong>Puesto:</strong> {puestos.find(p => p.id === user.idPuesto)?.nombrePuesto || '–'}</div>
            </div>
          }
          type="info"
          showIcon
          className="mb-4"
        />

        <Form.Item name="managerId" label="Nuevo Jefe Directo">
          <Select
            placeholder="Selecciona un jefe o deja vacío para remover"
            allowClear
            showSearch
            filterOption={(input, option: any) =>
              option.children.props.children[1].props.children.toLowerCase().includes(input.toLowerCase())
            }
          >
            {users
              .filter(u => canBeManager(u.id))
              .map(u => {
                const puesto = puestos.find(p => p.id === u.idPuesto);
                return (
                  <Select.Option key={u.id} value={u.id}>
                    <div className="flex items-center space-x-2">
                      <UserAvatar photoUrl={u.photoUrl} nombre={u.nombre} size={24} />
                      <div>
                        <span>{u.nombre}</span>
                        <br />
                        <small>{puesto?.nombrePuesto || 'Sin puesto'}</small>
                      </div>
                    </div>
                  </Select.Option>
                );
              })}
          </Select>
        </Form.Item>

        <div className="text-right">
          <Button onClick={onClose} className="mr-2">Cancelar</Button>
          <Button type="primary" htmlType="submit" loading={loading}>
            Asignar
          </Button>
        </div>
      </Form>
    </Modal>
  );
};