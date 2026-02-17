import React, { useEffect, useMemo, useState } from 'react';
import { Button, Form, Input, Modal, Switch, Table, Tag, Space, Popconfirm, message } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, db } from '../../services/firebaseConfig';
import type { ColumnsType } from 'antd/es/table';
import { Empresa } from '../../types/Empresa';

interface EmpresaFormValues {
  nombre: string;
  rfc?: string;
  telefono?: string;
  emailContacto?: string;
  direccion?: string;
  activa: boolean;
}

const EmpresasPage: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(false);
  const [items, setItems] = useState<Empresa[]>([]);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editing, setEditing] = useState<Empresa | null>(null);
  const [form] = Form.useForm<EmpresaFormValues>();
  const [submitLoading, setSubmitLoading] = useState<boolean>(false);

  const fetchEmpresas = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'empresas'));
      const data: Empresa[] = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Empresa, 'id'>) }));
      setItems(data.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')));
    } catch (e) {
      message.error('Error cargando empresas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmpresas();
  }, []);

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ activa: true });
    setModalOpen(true);
  };

  const openEdit = (empresa: Empresa) => {
    setEditing(empresa);
    form.setFieldsValue({
      nombre: empresa.nombre || '',
      rfc: empresa.rfc || '',
      telefono: empresa.telefono || '',
      emailContacto: empresa.emailContacto || '',
      direccion: empresa.direccion || '',
      activa: empresa.activa ?? true,
    });
    setModalOpen(true);
  };

  const handleDelete = async (empresa: Empresa) => {
    try {
      await deleteDoc(doc(db, 'empresas', empresa.id));
      message.success('Empresa eliminada');
      fetchEmpresas();
    } catch {
      message.error('No se pudo eliminar');
    }
  };

  const onSubmit = async () => {
    setSubmitLoading(true);
    try {
      const values = await form.validateFields();
      const rawPayload: Partial<Empresa> = {
        nombre: values.nombre,
        rfc: values.rfc?.trim() || undefined,
        telefono: values.telefono?.trim() || undefined,
        emailContacto: values.emailContacto?.trim() || undefined,
        direccion: values.direccion?.trim() || undefined,
        activa: values.activa,
        actualizadaEn: new Date(),
      };

      // Quitar claves con undefined (Firestore no las permite)
      const payload = Object.fromEntries(
        Object.entries(rawPayload).filter(([, v]) => v !== undefined)
      ) as Partial<Empresa>;

      if (editing) {
        await updateDoc(doc(db, 'empresas', editing.id), payload);
        message.success('Empresa actualizada');
      } else {
        await addDoc(
          collection(db, 'empresas'),
          Object.fromEntries(
            Object.entries({ ...payload, creadaEn: new Date() }).filter(([, v]) => v !== undefined)
          )
        );
        message.success('Empresa creada');
      }

      setModalOpen(false);
      setEditing(null);
      form.resetFields();
      fetchEmpresas();
    } catch (e: any) {
      // Si es error de validación de antd, no duplicar mensajes
      if (e && e.errorFields) {
        message.warning('Revisa los campos del formulario.');
      } else {
        const errMsg = e?.message || 'No se pudo guardar la empresa';
        message.error(errMsg);
        console.error('Error guardando empresa:', e);
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  const columns: ColumnsType<Empresa> = useMemo(
    () => [
      {
        title: 'Nombre',
        dataIndex: 'nombre',
        key: 'nombre',
        render: (text: string) => <span className="font-medium">{text}</span>,
      },
      {
        title: 'RFC',
        dataIndex: 'rfc',
        key: 'rfc',
      },
      {
        title: 'Contacto',
        key: 'contacto',
        render: (_, record) => (
          <div>
            {record.telefono && <div>{record.telefono}</div>}
            {record.emailContacto && <div className="text-gray-500">{record.emailContacto}</div>}
          </div>
        ),
      },
      {
        title: 'Estado',
        dataIndex: 'activa',
        key: 'activa',
        render: (activa?: boolean) => (
          activa ? <Tag color="green">Activa</Tag> : <Tag color="red">Inactiva</Tag>
        ),
      },
      {
        title: 'Acciones',
        key: 'acciones',
        render: (_, record) => (
          <Space>
            <Button size="small" onClick={() => openEdit(record)}>Editar</Button>
            <Popconfirm title="¿Eliminar empresa?" onConfirm={() => handleDelete(record)} okText="Eliminar" cancelText="Cancelar">
              <Button size="small" danger>Eliminar</Button>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    []
  );

  return (
    <div className="w-full">
      <div className="bg-white rounded-xl shadow p-4 mb-3 flex items-center justify-between">
        <h2 className="m-0 text-lg font-semibold">Empresas</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          Nueva empresa
        </Button>
      </div>

      <div className="bg-white rounded-xl shadow p-4">
        <Table
          rowKey="id"
          loading={loading}
          dataSource={items}
          columns={columns}
          pagination={{ pageSize: 10 }}
        />
      </div>

      <Modal
        title={editing ? 'Editar empresa' : 'Nueva empresa'}
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditing(null); }}
        onOk={onSubmit}
        okText={editing ? 'Guardar' : 'Crear'}
        confirmLoading={submitLoading}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="nombre" label="Nombre" rules={[{ required: true, message: 'Nombre requerido' }]}> 
            <Input placeholder="Nombre de la empresa" />
          </Form.Item>
          <Form.Item name="rfc" label="RFC">
            <Input placeholder="RFC" />
          </Form.Item>
          <Form.Item name="telefono" label="Teléfono">
            <Input placeholder="Teléfono" />
          </Form.Item>
          <Form.Item name="emailContacto" label="Email de contacto" rules={[{ type: 'email', message: 'Email inválido' }]}> 
            <Input placeholder="correo@empresa.com" />
          </Form.Item>
          <Form.Item name="direccion" label="Dirección">
            <Input.TextArea placeholder="Dirección fiscal o comercial" rows={3} />
          </Form.Item>
          <Form.Item name="activa" label="Activa" valuePropName="checked" initialValue={true}>
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default EmpresasPage;
