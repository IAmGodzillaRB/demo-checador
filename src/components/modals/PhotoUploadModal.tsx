import React, { useState } from 'react';
import { Modal, Upload, Button, notification } from 'antd';
import { UploadOutlined, DeleteOutlined, SaveOutlined } from '@ant-design/icons';
import UserAvatar from '../cards/UserAvatar';
import { deleteUserPhoto } from '../../services/storageService';

interface PhotoUploadModalProps {
  open: boolean;
  onClose: () => void;
  currentPhotoUrl?: string | null;
  nombre?: string;
  userId?: string;
  onUpload: (file: File | null) => void;
  onDelete?: () => void;
  loading: boolean;
}

const PhotoUploadModal: React.FC<PhotoUploadModalProps> = ({
  open,
  onClose,
  currentPhotoUrl,
  nombre,
  userId,
  onUpload,
  onDelete,
  loading,
}) => {
  const [file, setFile] = useState<File | null>(null);

  const handleUpload = () => {
    if (file) {
      console.log('Iniciando subida de archivo:', file.name);
      onUpload(file);
      setFile(null);
      onClose();
    } else {
      notification.error({
        message: 'Error',
        description: 'Por favor, selecciona una foto.',
      });
    }
  };

  const handleDelete = async () => {
    if (!userId) {
      notification.error({
        message: 'Error',
        description: 'No se proporcionó un ID de usuario.',
      });
      return;
    }
    
    try {
      console.log('Eliminando foto para usuario:', userId);
      await deleteUserPhoto(userId);
      onUpload(null);
      if (onDelete) onDelete();
      notification.success({
        message: 'Éxito',
        description: 'Foto de perfil eliminada correctamente.',
      });
      setFile(null);
      onClose();
    } catch (error: any) {
      console.error('Error al eliminar foto:', error);
      notification.error({
        message: 'Error al eliminar foto',
        description: error.message || 'Error desconocido',
      });
    }
  };

  const handleFileSelect = (file: File) => {
    console.log('Archivo seleccionado:', file.name, file.type, file.size);
    
    // Validaciones adicionales
    const validTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      notification.error({
        message: 'Error',
        description: 'Solo se permiten archivos JPG, JPEG y PNG.',
      });
      return false;
    }
    
    if (file.size > 5 * 1024 * 1024) {
      notification.error({
        message: 'Error',
        description: 'La imagen no debe superar los 5 MB.',
      });
      return false;
    }
    
    setFile(file);
    return false; // Evitar la subida automática
  };

  return (
    <Modal
      title="Foto de Perfil"
      open={open}
      onCancel={() => {
        setFile(null);
        onClose();
      }}
      footer={null}
      centered
    >
      <div className="flex flex-col items-center">
        <UserAvatar
          photoUrl={file ? URL.createObjectURL(file) : currentPhotoUrl}
          nombre={nombre}
          size={128}
          shape="circle"
          className="mb-4"
        />
        <div className="flex gap-4">
          <Upload
            accept="image/jpeg,image/png,image/jpg"
            beforeUpload={handleFileSelect}
            fileList={[]}
            showUploadList={false}
            onRemove={() => setFile(null)}
          >
            <Button
              icon={<UploadOutlined />}
              disabled={loading}
            >
              Seleccionar Foto
            </Button>
          </Upload>
          
          {file && (
            <Button
              icon={<SaveOutlined />}
              onClick={handleUpload}
              disabled={loading}
              type="primary"
            >
              Guardar
            </Button>
          )}
          
          {currentPhotoUrl && (
            <Button
              icon={<DeleteOutlined />}
              onClick={handleDelete}
              disabled={loading}
              danger
            >
              Eliminar
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default PhotoUploadModal;