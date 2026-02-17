// src/components/modals/UserModal.tsx - Actualizado

import React, { useState, useEffect } from 'react';
import { Modal, Form, Input, Select, Button, notification } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import PhotoUploadModal from './PhotoUploadModal';
import UserAvatar from '../cards/UserAvatar';
import { UserRole } from '../../types/User';

interface UserModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: any) => Promise<void>;
  formData: {
    id?: string;
    nombre: string;
    email: string;
    roles: UserRole[];
    photoUrl?: string | null;
  } | null;
  isEditMode: boolean;
  loading: boolean;
  setPhotoFile: (file: File | null) => void;
}

const UserModal: React.FC<UserModalProps> = ({
  open,
  onClose,
  onSubmit,
  formData,
  isEditMode,
  loading,
  setPhotoFile,
}) => {
  const [form] = Form.useForm();
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [tempPhotoUrl, setTempPhotoUrl] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  // Opciones de roles con descripciones
  const roleOptions = [
    {
      value: 'administrador' as UserRole,
      label: 'Administrador',
      description: 'Acceso completo al sistema'
    },
    {
      value: 'recursos_humanos' as UserRole,
      label: 'Recursos Humanos',
      description: 'Gestiona configuración, asistencias y aprueba permisos'
    },
    {
      value: 'direc_general' as UserRole,
      label: 'Director General',
      description: 'Acceso solo a ausencias semanales'
    },
    {
      value: 'jefe' as UserRole,
      label: 'Jefe',
      description: 'Puede verificar asistencia, aprobar y solicitar permisos'
    },
    {
      value: 'usuario' as UserRole,
      label: 'Usuario',
      description: 'Empleado regular - verifica asistencia, solicita permisos y ve historial'
    },
    {
      value: 'usuario_campo' as UserRole,
      label: 'Usuario de Campo',
      description: 'Verifica asistencia de campo, solicita permisos y ve historial'
    },
    {
      value: 'editor' as UserRole,
      label: 'Editor',
      description: 'Rol con permisos limitados'
    }
  ];

  // Inicializar formulario cuando se abre
  useEffect(() => {
    if (open) {
      if (formData) {
        form.setFieldsValue({
          nombre: formData.nombre || '',
          email: formData.email || '',
          roles: formData.roles || [],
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
      // Detectar si hay cambio explícito en la foto
      const photoFile = form.getFieldValue('photoFile');

      // Construir objeto de envío
      const submitData: any = {
        ...values,
        id: formData?.id,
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
        width={500}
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
            <Input placeholder="Nombre completo" />
          </Form.Item>

          <Form.Item
            label="Email"
            name="email"
            rules={[{ required: true, type: 'email', message: 'Email inválido' }]}
          >
            <Input 
              placeholder="Correo electrónico" 
              disabled={isEditMode && !!formData?.id} 
            />
          </Form.Item>

          <Form.Item
            label="Roles"
            name="roles"
            rules={[{ required: true, message: 'Selecciona al menos un rol' }]}
          >
            <Select 
              mode="multiple" 
              placeholder="Selecciona roles" 
              allowClear
              showSearch
              filterOption={(input, option) =>
                (option?.label as string).toLowerCase().includes(input.toLowerCase()) ||
                (option?.description as string).toLowerCase().includes(input.toLowerCase())
              }
            >
              {roleOptions.map(role => (
                <Select.Option 
                  key={role.value} 
                  value={role.value}
                  label={role.label}
                  description={role.description}
                >
                  <div>
                    <div className="font-medium">{role.label}</div>
                    <div className="text-xs text-gray-500">{role.description}</div>
                  </div>
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item label="Foto de Perfil" name="photoFile">
            <div className="flex items-center gap-3">
              <Button
                onClick={() => setIsPhotoModalOpen(true)}
                icon={<UploadOutlined />}
              >
                {tempPhotoUrl ? 'Cambiar Foto' : 'Subir Foto'}
              </Button>
              {tempPhotoUrl && (
                <UserAvatar 
                  photoUrl={tempPhotoUrl} 
                  nombre={formData?.nombre || ''} 
                  size={48} 
                />
              )}
            </div>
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