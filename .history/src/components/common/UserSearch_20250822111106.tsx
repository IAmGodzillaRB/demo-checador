// src/components/common/UserSearch.tsx
import React from 'react';
import { Input } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { UserWithPuesto } from '../../hooks/useUsers';

interface UserSearchProps {
  users: UserWithPuesto[];
  onSearch: (searchTerm: string) => void;
  placeholder?: string;
  style?: React.CSSProperties;
  className?: string;
  disabled?: boolean;
}

const UserSearch: React.FC<UserSearchProps> = ({
  users,
  onSearch,
  placeholder = "Buscar empleado por nombre, email o puesto...",
  style,
  className,
  disabled = false
}) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onSearch(e.target.value);
  };

  return (
    <Input
      placeholder={placeholder}
      prefix={<SearchOutlined className="text-gray-400" />}
      onChange={handleChange}
      allowClear
      disabled={disabled}
      style={style}
      className={className}
    />
  );
};

export default UserSearch;