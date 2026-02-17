import React, { useEffect, useState } from 'react';
import { Modal, List, Avatar, Spin } from 'antd';
import { db, collection, getDocs } from '../../services/firebaseConfig';
import { UserOutlined } from '@ant-design/icons';

interface ModalUsuariosActivosProps {
  open: boolean;
  onClose: () => void;
  tipo: 'activos' | 'inactivos';
}

interface Usuario {
  id: string;
  nombre: string;
  email: string;
  photoUrl?: string | null;
  disabled?: boolean;
}

const ModalUsuariosActivos: React.FC<ModalUsuariosActivosProps> = ({ open, onClose, tipo }) => {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    getDocs(collection(db, 'usuarios')).then(snap => {
      const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Usuario[];
      const filtrados = data.filter(u => tipo === 'activos' ? u.disabled === false : u.disabled !== false);
      setUsuarios(filtrados.sort((a, b) => a.nombre.localeCompare(b.nombre)));
      setLoading(false);
    });
  }, [open, tipo]);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      title={tipo === 'activos' ? 'Colaboradores activos' : 'Colaboradores inactivos'}
      width={400}
      centered
      styles={{
        content: { borderRadius: '16px', border: '1px solid #E5E7EB', boxShadow: 'none' },
        header: { borderBottom: '1px solid #E5E7EB' },
      }}
    >
      {loading ? (
        <div className="flex justify-center items-center py-8"><Spin /></div>
      ) : (
        <List
          dataSource={usuarios}
          renderItem={user => (
            <List.Item className="px-1">
              <List.Item.Meta
                avatar={<Avatar src={user.photoUrl || undefined} icon={<UserOutlined />} className="border border-gray-200 bg-white" />}
                title={<span className="text-sm font-medium text-gray-900">{user.nombre}</span>}
                description={<span className="text-xs text-gray-500">{user.email}</span>}
              />
            </List.Item>
          )}
          locale={{ emptyText: 'No hay usuarios para mostrar.' }}
        />
      )}
    </Modal>
  );
};

export default ModalUsuariosActivos;