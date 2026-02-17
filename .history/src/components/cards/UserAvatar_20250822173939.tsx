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
  const [imgError, setImgError] = useState(false);
  const avatarAlt = alt || `${nombre || 'Usuario'} avatar`;

  const getInitial = () => {
    if (!nombre || typeof nombre !== 'string') return 'U';
    return nombre.trim().charAt(0).toUpperCase();
  };

  return (
    <Avatar
      size={size}
      shape={shape}
      className={className}
      style={{
        backgroundColor: '#66b2ff',
        cursor: onClick ? 'pointer' : 'default',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: typeof size === 'number' ? size * 0.45 : 14,
        fontWeight: 'bold',
        lineHeight: 1,
        overflow: 'hidden', // ✅ Clave: recorta imagen si se sale
      }}
      onClick={onClick}
      alt={avatarAlt}
    >
      {photoUrl && !imgError ? (
        <img
          src={photoUrl}
          alt={avatarAlt}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover', // ✅ Esto evita que se deforme
            borderRadius: shape === 'circle' ? '50%' : undefined,
          }}
          onError={() => setImgError(true)}
        />
      ) : (
        getInitial()
      )}
    </Avatar>
  );
};

export default memo(UserAvatar);