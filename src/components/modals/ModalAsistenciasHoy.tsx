import React, { useEffect, useState } from 'react';
import { Modal, List, Avatar, Spin, Tabs } from 'antd';
import { db, collection, getDocs, query, where } from '../../services/firebaseConfig';
import { UserOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';

interface Usuario {
  id: string;
  nombre: string;
  email: string;
  photoUrl?: string | null;
  disabled?: boolean;
}

const ModalAsistenciasHoy: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const [, setUsuarios] = useState<Usuario[]>([]);
  const [asistieron, setAsistieron] = useState<Usuario[]>([]);
  const [noAsistieron, setNoAsistieron] = useState<Usuario[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    Promise.all([
      getDocs(collection(db, 'usuarios')),
      (async () => {
        const hoy = dayjs().startOf('day').toDate();
        const manana = dayjs().add(1, 'day').startOf('day').toDate();
        const asistenciasQuery = query(
          collection(db, 'registros_asistencia'),
          where('timestamp', '>=', hoy),
          where('timestamp', '<', manana)
        );
        return getDocs(asistenciasQuery);
      })(),
    ]).then(([usuariosSnap, asistenciasSnap]) => {
      const usuariosData = usuariosSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Usuario[];
      const userIdsAsistieron = new Set(
        asistenciasSnap.docs.map(doc => doc.data().userId)
      );
      const asistieronArr = usuariosData.filter(u => userIdsAsistieron.has(u.id)).sort((a, b) => a.nombre.localeCompare(b.nombre));
      const noAsistieronArr = usuariosData.filter(u => !userIdsAsistieron.has(u.id)).sort((a, b) => a.nombre.localeCompare(b.nombre));
      setUsuarios(usuariosData);
      setAsistieron(asistieronArr);
      setNoAsistieron(noAsistieronArr);
      setLoading(false);
    });
  }, [open]);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      title="Asistencias de hoy"
      width={500}
      centered
      styles={{
        content: { borderRadius: '16px', border: '1px solid #E5E7EB', boxShadow: 'none' },
        header: { borderBottom: '1px solid #E5E7EB' },
      }}
    >
      {loading ? (
        <div className="flex justify-center items-center py-8"><Spin /></div>
      ) : (
        <Tabs defaultActiveKey="asistieron" items={[
          {
            key: 'asistieron',
            label: `Asistieron (${asistieron.length})`,
            children: (
              <List
                dataSource={asistieron}
                renderItem={user => (
                  <List.Item className="px-1">
                    <List.Item.Meta
                      avatar={<Avatar src={user.photoUrl || undefined} icon={<UserOutlined />} className="border border-gray-200 bg-white" />}
                      title={<span className="text-sm font-medium text-gray-900">{user.nombre}</span>}
                      description={<span className="text-xs text-gray-500">{user.email}</span>}
                    />
                  </List.Item>
                )}
                locale={{ emptyText: 'Nadie asistió hoy.' }}
              />
            ),
          },
          {
            key: 'noasistieron',
            label: `No asistieron (${noAsistieron.length})`,
            children: (
              <List
                dataSource={noAsistieron}
                renderItem={user => (
                  <List.Item className="px-1">
                    <List.Item.Meta
                      avatar={<Avatar src={user.photoUrl || undefined} icon={<UserOutlined />} className="border border-gray-200 bg-white" />}
                      title={<span className="text-sm font-medium text-gray-900">{user.nombre}</span>}
                      description={<span className="text-xs text-gray-500">{user.email}</span>}
                    />
                  </List.Item>
                )}
                locale={{ emptyText: 'Todos asistieron hoy.' }}
              />
            ),
          },
        ]} />
      )}
    </Modal>
  );
};

export default ModalAsistenciasHoy;