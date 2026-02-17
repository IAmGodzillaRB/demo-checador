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
  alt?: string; // Para accesibilidad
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
  // Generar inicial si no hay foto
  const getInitial = () => {
    if (!nombre || typeof nombre !== 'string') return 'U';
    return nombre.trim().charAt(0).toUpperCase();
  };

  const avatarAlt = alt || `${nombre || 'Usuario'} avatar`;

  return (
    <Avatar
      src={photoUrl || undefined}
      size={size}
      shape={shape}
      className={className}
      style={{
        backgroundColor: '#66b2ff',
        cursor: onClick ? 'pointer' : 'default',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={onClick}
      alt={avatarAlt}
    >
      {!photoUrl && getInitial()}
    </Avatar>
  );
};

// ✅ Evita re-renders si las props no cambian
export default memo(UserAvatar);