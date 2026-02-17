import React, { useMemo, useState } from 'react';
import { Modal, DatePicker, Radio, Form, Select } from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { User } from '../types/User';

interface ExportAsistenciasModalProps {
  visible: boolean;
  onCancel: () => void;
  onExport: (options: {
    fechaInicio: Dayjs;
    fechaFin: Dayjs;
    usuarios: 'todos' | 'conRegistros' | 'soloUsuario';
    userId?: string;
  }) => void;
  loading?: boolean;
  users: User[];
}

const ExportAsistenciasModal: React.FC<ExportAsistenciasModalProps> = ({
  visible,
  onCancel,
  onExport,
  loading = false,
  users,
}) => {
  const [form] = Form.useForm();
  const [usuarios, setUsuarios] = useState<'todos' | 'conRegistros' | 'soloUsuario'>('todos');
  const [selectedUserId, setSelectedUserId] = useState<string | undefined>(undefined);

  const userOptions = useMemo(() => {
    return (users ?? []).map((u) => ({ value: u.id, label: u.nombre }));
  }, [users]);

  const handleOk = () => {
    form
      .validateFields()
      .then((values) => {
        onExport({
          fechaInicio: values.rango[0],
          fechaFin: values.rango[1],
          usuarios,
          userId: usuarios === 'soloUsuario' ? selectedUserId : undefined,
        });
      })
      .catch(() => {});
  };

  return (
    <Modal
      title="Exportar asistencias a Excel"
      visible={visible}
      onCancel={onCancel}
      onOk={handleOk}
      okText="Exportar"
      cancelText="Cancelar"
      confirmLoading={loading}
    >
      <Form form={form} layout="vertical" initialValues={{ rango: [dayjs().startOf('month'), dayjs()] }}>
        <Form.Item
          label="Rango de fechas"
          name="rango"
          rules={[{ required: true, message: 'Selecciona un rango de fechas' }]}
        >
          <DatePicker.RangePicker
            format="DD/MM/YYYY"
            allowClear={false}
            style={{ width: '100%' }}
          />
        </Form.Item>
        <Form.Item label="Usuarios a exportar">
          <Radio.Group
            value={usuarios}
            onChange={(e) => {
              const next = e.target.value as 'todos' | 'conRegistros' | 'soloUsuario';
              setUsuarios(next);
              if (next !== 'soloUsuario') setSelectedUserId(undefined);
            }}
          >
            <Radio value="todos">Todos los usuarios</Radio>
            <Radio value="conRegistros">Solo usuarios con registros en el rango</Radio>
            <Radio value="soloUsuario">Solo un usuario</Radio>
          </Radio.Group>
        </Form.Item>

        {usuarios === 'soloUsuario' && (
          <Form.Item
            label="Usuario"
            required
            validateStatus={!selectedUserId ? 'error' : undefined}
            help={!selectedUserId ? 'Selecciona un usuario' : undefined}
          >
            <Select
              showSearch
              placeholder="Selecciona un usuario"
              options={userOptions}
              value={selectedUserId}
              onChange={(v) => setSelectedUserId(v)}
              filterOption={(input, option) =>
                String(option?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
            />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
};

export default ExportAsistenciasModal;