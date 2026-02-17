// src/components/modals/UserModal.tsx

import React, { useState, useEffect } from 'react';
import { Modal, Form, Input, Select, Button, notification, DatePicker, Checkbox } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import PhotoUploadModal from './PhotoUploadModal';
import UserAvatar from '../cards/UserAvatar';

interface UserModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: any) => Promise<void>;
  formData: {
    id?: string;
    nombre: string;
    email: string;
    roles: string[];
    photoUrl?: string | null;
    fechaNacimiento?: string | null;
    idPuesto?: string;
    ignorarRetardo?: boolean;
  } | null;
  isEditMode: boolean;
  loading: boolean;
  setPhotoFile: (file: File | null) => void;
  puestos: { id: string; nombrePuesto: string }[];
}

const UserModal: React.FC<UserModalProps> = ({
  open,
  onClose,
  onSubmit,
  formData,
  isEditMode,
  loading,
  setPhotoFile,
  puestos,
}) => {
  const [form] = Form.useForm();
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [tempPhotoUrl, setTempPhotoUrl] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  // Inicializar formulario cuando se abre
  useEffect(() => {
    if (open) {
      if (formData) {
        form.setFieldsValue({
          nombre: formData.nombre || '',
          email: formData.email || '',
          roles: formData.roles || [],
          fechaNacimiento: formData.fechaNacimiento ? dayjs(formData.fechaNacimiento) : undefined,
          idPuesto: formData.idPuesto || undefined,
          ignorarRetardo: formData.ignorarRetardo || false,
          // NO seteamos photoFile aquí porque no hay archivo al cargar
        });
        setTempPhotoUrl(formData.photoUrl || null);
      } else {
        form.resetFields();
      }
      setHasChanges(false);
    } else {
      setPhotoFile(null);
      setTempPhotoUrl(null);
    }
  }, [open, formData, form, setPhotoFile]);


  // Detectar cambios
  const onValuesChange = () => {
    setHasChanges(true);
  };

  // Manejar envío
  const handleSubmit = async (values: any) => {
    try {
      const fechaNacimiento = values.fechaNacimiento ? values.fechaNacimiento.format('YYYY-MM-DD') : undefined;

      // Detectar si hay cambio explícito en la foto
      const photoFile = form.getFieldValue('photoFile');

      // Construir objeto de envío
      const submitData: any = {
        ...values,
        fechaNacimiento,
        id: formData?.id,
        idPuesto: values.idPuesto || undefined,
        ignorarRetardo: values.ignorarRetardo || false,
        roles: values.roles || [],
      };

      // Solo incluir photoFile si hay cambio (subida o eliminación)
      if (photoFile !== undefined) {
        submitData.photoFile = photoFile; // Puede ser File o null
      }

      await onSubmit(submitData);

      onClose();
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo guardar el usuario.',
      });
    }
  };


  // Manejar cierre con confirmación si hay cambios
  const handleCancel = () => {
    if (hasChanges) {
      Modal.confirm({
        title: '¿Salir sin guardar?',
        content: 'Tienes cambios sin guardar. ¿Estás seguro de que deseas salir?',
        okText: 'Sí, salir',
        cancelText: 'Cancelar',
        onOk: () => {
          form.resetFields();
          setPhotoFile(null);
          setTempPhotoUrl(null);
          onClose();
        },
      });
    } else {
      form.resetFields();
      setPhotoFile(null);
      setTempPhotoUrl(null);
      onClose();
    }
  };

  return (
    <>
      <Modal
        title={isEditMode ? 'Editar Usuario' : 'Agregar Usuario'}
        open={open}
        onCancel={handleCancel}
        footer={null}
        centered
        width={400}
        maskClosable={false}
        closable={!loading}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          onValuesChange={onValuesChange}
        >
          <Form.Item
            label="Nombre"
            name="nombre"
            rules={[{ required: true, message: 'Ingresa el nombre' }]}
          >
            <Input placeholder="Nombre" />
          </Form.Item>

          <Form.Item
            label="Email"
            name="email"
            rules={[{ required: true, type: 'email', message: 'Email inválido' }]}
          >
            <Input placeholder="Correo electrónico" disabled={isEditMode && !!formData?.id} />
          </Form.Item>

          <Form.Item
            label="Roles"
            name="roles"
            rules={[{ required: true, message: 'Selecciona al menos un rol' }]}
          >
            <Select mode="multiple" placeholder="Selecciona roles" allowClear>
              <Select.Option value="admin">Admin</Select.Option>
              <Select.Option value="editor">Editor</Select.Option>
              <Select.Option value="usuario">Usuario</Select.Option>
              <Select.Option value="usuario_campo">Usuario de campo</Select.Option>
            </Select>
          </Form.Item>

          <Form.Item label="Puesto" name="idPuesto">
            <Select
              showSearch
              allowClear
              placeholder="Selecciona un puesto"
              optionFilterProp="label"
              filterOption={(input, option) =>
                (option?.label as string).toLowerCase().includes(input.toLowerCase())
              }
            >
              {puestos
                .slice()
                .sort((a, b) => a.nombrePuesto.localeCompare(b.nombrePuesto))
                .map((p) => (
                  <Select.Option
                    key={p.id}
                    value={p.id}
                    label={p.nombrePuesto} // ✅ Clave: define el texto de búsqueda
                  >
                    {p.nombrePuesto}
                  </Select.Option>
                ))}
            </Select>
          </Form.Item>

          <Form.Item label="Fecha de nacimiento" name="fechaNacimiento">
            <DatePicker
              format="DD/MM/YYYY"
              style={{ width: '100%' }}
              placeholder="Selecciona fecha"
              allowClear
            />
          </Form.Item>

          <Form.Item label="Foto de Perfil" name="photoFile">
            <Button
              onClick={() => setIsPhotoModalOpen(true)}
              icon={<UploadOutlined />}
            >
              {tempPhotoUrl ? 'Cambiar Foto' : 'Subir Foto'}
            </Button>
            {tempPhotoUrl && (
              <div className="mt-2">
                <UserAvatar photoUrl={tempPhotoUrl} nombre={formData?.nombre} size={64} />
              </div>
            )}
          </Form.Item>

          <Form.Item name="ignorarRetardo" valuePropName="checked" style={{ marginBottom: 12 }}>
            <Checkbox>Ignorar retardo para este usuario</Checkbox>
          </Form.Item>

          <Form.Item>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button type="default" danger onClick={handleCancel} disabled={loading}>
                Cancelar
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                disabled={loading}
              >
                {isEditMode ? 'Actualizar' : 'Guardar'}
              </Button>
            </div>
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal de subida de foto */}
      <PhotoUploadModal
        open={isPhotoModalOpen}
        onClose={() => setIsPhotoModalOpen(false)}
        currentPhotoUrl={tempPhotoUrl}
        nombre={formData?.nombre || ''}
        userId={formData?.id || ''}
        onUpload={(file) => {
          form.setFieldsValue({ photoFile: file });
          setPhotoFile(file);
          if (file) {
            const tempUrl = URL.createObjectURL(file);
            setTempPhotoUrl(tempUrl);
          }
          setIsPhotoModalOpen(false);
          setHasChanges(true);
        }}
        onDelete={() => {
          form.setFieldsValue({ photoFile: null });
          setPhotoFile(null);
          setTempPhotoUrl(null);
          setIsPhotoModalOpen(false);
          setHasChanges(true);
        }}
        loading={loading}
      />
    </>
  );
};

export default UserModal;