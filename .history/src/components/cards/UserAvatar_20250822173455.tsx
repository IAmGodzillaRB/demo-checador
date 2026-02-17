// src/components/cards/UserAvatar.tsx

import React, { memo, useState } from 'react';
import { Avatar } from 'antd';

interface UserAvatarProps {
  photoUrl?: string | null;
  nombre?: string;
  email?: string;
  size?: number | { xs: number; lg: number };
  shape?: 'circle' | 'square';
  className?: string;
  onClick?: () => void;
  alt?: string;
}

const UserAvatar: React.FC<UserAvatarProps> = ({
  photoUrl,
  nombre,
  size = 32,
  shape = 'circle',
  className,
  onClick,
  alt,
}) => {
  const [imageError, setImageError] = useState(false);
  const [loading, setLoading] = useState(true);

  const getInitial = () => {
    if (!nombre || typeof nombre !== 'string') return 'U';
    return nombre.trim().charAt(0).toUpperCase();
  };

  const avatarAlt = alt || `${nombre || 'Usuario'} avatar`;

  // Convertir size a número si es objeto
  const resolvedSize = typeof size === 'object' ? size.lg : size;

  return (
    <Avatar
      src={
        photoUrl && !imageError
          ? {
              src: photoUrl,
              // Usamos onLoad y onError manualmente
            }
          : undefined
      }
      size={size}
      shape={shape}
      className={className}
      style={{
        backgroundColor: '#66b2ff',
        cursor: onClick ? 'pointer' : 'default',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: resolvedSize * 0.45,
        fontWeight: 'bold',
        lineHeight: 1,
        position: 'relative',
        overflow: 'hidden',
      }}
      onLoad={() => setLoading(false)}
      onError={() => {
        setImageError(true);
        setLoading(false);
      }}
      onClick={onClick}
      alt={avatarAlt}
    >
      {/* Mostrar imagen solo si no hay error */}
      {photoUrl && !imageError && !loading ? (
        <img
          src={photoUrl}
          alt={avatarAlt}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover', // ✅ Clave: recorta y centra la imagen
            position: 'absolute',
            top: 0,
            left: 0,
            borderRadius: shape === 'circle' ? '50%' : undefined,
          }}
          onError={() => setImageError(true)}
        />
      ) : (
        getInitial()
      )}
    </Avatar>
  );
};

export default memo(UserAvatar);