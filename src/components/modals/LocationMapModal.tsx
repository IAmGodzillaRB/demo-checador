import React from 'react';
import { Modal, Button } from 'antd';
import { EnvironmentOutlined } from '@ant-design/icons';
import { Ubicacion } from '../../types/Ubicacion';

interface LocationMapModalProps {
  open: boolean;
  onClose: () => void;
  ubicacion: Ubicacion | null;
}

const LocationMapModal: React.FC<LocationMapModalProps> = ({ open, onClose, ubicacion }) => {
  const center = ubicacion
    ? `${ubicacion.latitud},${ubicacion.longitud}`
    : '17.072036983980418,-96.75978056140424';

  const mapUrl = `https://www.google.com/maps?q=${center}&z=16&output=embed`;

  return (
    <Modal
      title={
        <div className="text-xl font-semibold text-blue-800 flex items-center gap-2">
          <EnvironmentOutlined style={{ color: '#1890ff', fontSize: 24 }} />
          {ubicacion ? `Ubicación: ${ubicacion.nombre}` : 'Mapa'}
        </div>
      }
      open={open}
      onCancel={onClose}
      footer={
        <div className="flex justify-end">
          <Button type="primary" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      }
      width={Math.min(window.innerWidth - 32, 900)}
      className="rounded-lg"
      styles={{ body: { padding: '1.5rem', background: '#f6f9fb' } }}
      zIndex={1001}
      transitionName="zoom"
      destroyOnClose
    >
      <div
        className="w-full rounded-lg shadow-lg border border-blue-100"
        style={{
          height: 400,
          background: '#eaf1fb',
          overflow: 'hidden',
        }}
      >
        <iframe
          title="Google Maps"
          width="100%"
          height="100%"
          frameBorder="0"
          style={{ border: 0 }}
          src={mapUrl}
          allowFullScreen
        />
      </div>
    </Modal>
  );
};

export default LocationMapModal;