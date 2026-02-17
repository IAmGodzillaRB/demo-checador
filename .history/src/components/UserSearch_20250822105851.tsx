// src/components/common/UserSearch.tsx
import React, { useState, useMemo } from 'react';
import { Select, Empty, Avatar } from 'antd';
import { SearchOutlined, UserOutlined } from '@ant-design/icons';
import { UserWithPuesto } from '../hooks/useUsersManagement';

const { Option } = Select;

interface UserSearchProps {
  users: UserWithPuesto[];
  onUserSelect?: (user: UserWithPuesto | null) => void;
  placeholder?: string;
  allowClear?: boolean;
  style?: React.CSSProperties;
  className?: string;
  disabled?: boolean;
  loading?: boolean;
}

const UserSearch: React.FC<UserSearchProps> = ({
  users,
  onUserSelect,
  placeholder = "Buscar empleado por nombre o email...",
  allowClear = true,
  style,
  className,
  disabled = false,
  loading = false
}) => {
  const [searchValue, setSearchValue] = useState<string>('');

  // Filtrar usuarios basado en la búsqueda
  const filteredUsers = useMemo(() => {
    if (!searchValue.trim()) return users;
    
    const searchTerm = searchValue.toLowerCase().trim();
    return users.filter(user => 
      user.nombre.toLowerCase().includes(searchTerm) ||
      user.email.toLowerCase().includes(searchTerm) ||
      user.puesto?.toLowerCase().includes(searchTerm)
    );
  }, [users, searchValue]);

  const handleSearch = (value: string) => {
    setSearchValue(value);
  };

  const handleSelect = (userId: string) => {
    const selectedUser = users.find(user => user.id === userId);
    onUserSelect?.(selectedUser || null);
  };

  const handleClear = () => {
    setSearchValue('');
    onUserSelect?.(null);
  };

  return (
    <Select
      showSearch
      placeholder={placeholder}
      optionFilterProp="children"
      onSearch={handleSearch}
      onSelect={handleSelect}
      onClear={handleClear}
      allowClear={allowClear}
      loading={loading}
      disabled={disabled}
      style={style}
      className={className}
      filterOption={false}
      notFoundContent={
        searchValue ? (
          <Empty 
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="No se encontraron empleados"
          />
        ) : (
          <div className="text-center p-2 text-gray-500">
            <SearchOutlined /> Escribe para buscar empleados
          </div>
        )
      }
    >
      {filteredUsers.map(user => (
        <Option key={user.id} value={user.id}>
          <div className="flex items-center space-x-3">
            <Avatar
              src={user.photoUrl}
              icon={<UserOutlined />}
              size="small"
            />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-gray-900 truncate">
                {user.nombre}
              </div>
              <div className="text-xs text-gray-500 truncate">
                {user.email} {user.puesto && `• ${user.puesto}`}
              </div>
            </div>
          </div>
        </Option>
      ))}
    </Select>
  );
};

export default UserSearch;