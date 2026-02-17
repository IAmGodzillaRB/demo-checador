// src/components/cards/UserAvatar.tsx

import React, { memo } from 'react';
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
  const getInitial = () => {
    if (!nombre || typeof nombre !== 'string') return 'U';
    return nombre.trim().charAt(0).toUpperCase();
  };

  // Convertir size a número si es objeto
  const resolvedSize = typeof size === 'object' ? size.lg : size;

  return (
    <Avatar
      src={photoUrl}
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
        overflow: 'hidden', // Clave: recorta si sobresale
      }}
      onClick={onClick}
      alt={alt}
    >
      {/* Mostrar imagen con object-fit: cover */}
      {photoUrl && (
        <img
          src={photoUrl}
          alt={alt || `${nombre || 'Usuario'} avatar`}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover', // ✅ Esto evita que se deforme
            borderRadius: shape === 'circle' ? '50%' : undefined,
            position: 'absolute',
            top: 0,
            left: 0,
          }}
        />
      )}
      {!photoUrl && getInitial()}
    </Avatar>
  );
};

export default memo(UserAvatar);