// ComentarioModal.tsx
import { Modal, Input } from 'antd';
import { useState } from 'react';

interface ComentarioModalProps {
  visible: boolean;
  onCancel: () => void;
  onSave: (recordId: string, comment: string) => Promise<void>;
  recordId: string; // Add recordId prop to pass the ID to the modal
  initialComment?: string;
}

const ComentarioModal: React.FC<ComentarioModalProps> = ({
  visible,
  onCancel,
  onSave,
  recordId,
  initialComment = '',
}) => {
  const [comment, setComment] = useState(initialComment);

  const handleOk = async () => {
    try {
      await onSave(recordId, comment); // Call onSave with recordId and comment
      setComment(''); // Reset comment after saving
      onCancel(); // Close modal
    } catch (error) {
      console.error('Error saving comment:', error);
    }
  };

  return (
    <Modal
      title="Agregar Comentario"
      open={visible}
      onOk={handleOk}
      onCancel={() => {
        setComment(initialComment);
        onCancel();
      }}
      okText="Guardar"
      cancelText="Cancelar"
    >
      <Input.TextArea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Escribe un comentario"
        rows={4}
      />
    </Modal>
  );
};

export default ComentarioModal;