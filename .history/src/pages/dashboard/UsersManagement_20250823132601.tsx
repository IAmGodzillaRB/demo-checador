// src/pages/UsersManagement.tsx - Versión Actualizada

import React, { useCallback, useState } from 'react';
import { Table, Input, Button, Tag, Tabs, Popconfirm, Modal, Space } from 'antd';
import {
  EditOutlined,
  DeleteOutlined,
  PlusOutlined,
  CheckCircleOutlined,
  StopOutlined,
  MailOutlined,
  UserOutlined,
  SearchOutlined,
  ApartmentOutlined,
} from '@ant-design/icons';

import UserModal from '../../components/modals/UserModal';
import PhotoUploadModal from '../../components/modals/PhotoUploadModal';
import UserAvatar from '../../components/cards/UserAvatar';

import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';
import { UserRole } from '../../types/User';

const { TabPane } = Tabs;

const UsersManagement: React.FC = () => {
  const {
    sortedActiveUsers,
    sortedDisabledUsers,
    loading,
    modalLoading,
    activeTab,
    tablePageSize,
    selectedUserForPhoto,
    isDeleteConfirmModalOpen,

    setActiveTab,
    setTablePageSize,
    handleSearch,
    handleAddUser,
    handleEditUser,
    handleDisable,
    handleEnable,
    handleSendResetEmail,
    handleDelete,
    handleConfirmDelete,
    handleCloseDeleteModal,
    openPhotoModal,
    closePhotoModal,
    handleUploadPhoto,
  } = useUsersManagement();

  const [openEditModal, setOpenEditModal] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [formData, setFormData] = useState<any>(null);
  const [_photoFile, setPhotoFile] = useState<File | null>(null);

  // Función para obtener el color del rol
  const getRoleColor = (role: UserRole): string => {
    const colors = {
      administrador: 'red',
      jefe: 'gold',
      recursos_humanos: 'blue',
      editor: 'orange',
      usuario: 'green',
      usuario_campo: 'purple',
      admin: 'red', // Para compatibilidad
    };
    return colors[role] || 'default';
  };

  // Función para obtener el nombre del rol en español
  const getRoleDisplayName = (role: UserRole): string => {
    const names = {
      administrador: 'Administrador',
      jefe: 'Jefe',
      recursos_humanos: 'Recursos Humanos',
      editor: 'Editor',
      usuario: 'Usuario',
      usuario_campo: 'Usuario de Campo',
      admin: 'Admin', // Para compatibilidad
    };
    return names[role] || role;
  };

  // Abrir modal para agregar usuario
  const handleOpenAddUserModal = useCallback(() => {
    setFormData({
      id: '',
      nombre: '',
      email: '',
      roles: [],
      photoUrl: null,
    });
    setPhotoFile(null);
    setIsEditMode(false);
    setOpenEditModal(true);
  }, []);

  // Abrir modal para editar usuario
  const handleOpenEditUserModal = useCallback((user: UserWithPuesto) => {
    setFormData({
      id: user.id,
      nombre: user.nombre,
      email: user.email || '',
      roles: user.roles || [],
      photoUrl: user.photoUrl ?? null,
    });
    setPhotoFile(null);
    setIsEditMode(true);
    setOpenEditModal(true);
  }, []);

  // Función para manejar click en avatar
  const handleAvatarClick = useCallback((record: UserWithPuesto) => {
    openPhotoModal(record);
  }, [openPhotoModal]);

  // Navegar a gestión de jerarquía
  const navigateToHierarchy = () => {
    // Implementar navegación según tu router
    // navigate('/hierarchy');
    console.log('Navegar a gestión de jerarquía');
  };

  // Columnas de la tabla - SIMPLIFICADAS Y ACTUALIZADAS
  const columns = [
    {
      title: 'Usuario',
      dataIndex: 'nombre',
      key: 'nombre',
      render: (nombre: string, record: UserWithPuesto) => (
        <div className="flex items-center">
          <div onClick={(e) => e.stopPropagation()}>
            <UserAvatar
              photoUrl={record.photoUrl}
              nombre={nombre}
              size={40}
              onClick={() => handleAvatarClick(record)}
            />
          </div>
          <div className="ml-3">
            <div className="font-medium text-gray-900">{nombre}</div>
            <div className="text-sm text-gray-500">{record.email}</div>
          </div>
        </div>
      ),
    },
    {
      title: 'Roles',
      dataIndex: 'roles',
      key: 'roles',
      render: (roles: UserRole[]) => (
        <div className="flex flex-wrap gap-1">
          {roles && roles.length > 0 ? (
            roles.map((role) => (
              <Tag
                key={role}
                color={getRoleColor(role)}
              >
                {getRoleDisplayName(role)}
              </Tag>
            ))
          ) : (
            <Tag color="default">Sin rol</Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Estado',
      dataIndex: 'disabled',
      key: 'estado',
      render: (disabled: boolean, record: UserWithPuesto) => (
        <div className="flex flex-col gap-1">
          <Tag color={disabled ? 'red' : 'green'}>
            {disabled ? 'Inactivo' : 'Activo'}
          </Tag>
          {record.esJefe && (
            <Tag color="gold">JEFE</Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Acciones',
      key: 'acciones',
      render: (record: UserWithPuesto) => (
        <Space size="small">
          <Button
            type="text"
            icon={<EditOutlined />}
            onClick={(e) => {
              e.stopPropagation();
              handleOpenEditUserModal(record);
            }}
            disabled={modalLoading}
            title="Editar usuario"
          />
          <Button
            type="text"
            icon={<MailOutlined />}
            onClick={(e) => {
              e.stopPropagation();
              handleSendResetEmail(record.email);
            }}
            disabled={modalLoading}
            title="Enviar email de reset"
          />
          {activeTab === 'active' ? (
            <Popconfirm
              title="¿Inhabilitar usuario?"
              description="Esto impedirá su acceso."
              onConfirm={() => handleDisable(record.id)}
              okText="Sí"
              cancelText="No"
            >
              <Button 
                type="text" 
                icon={<StopOutlined />} 
                danger 
                disabled={modalLoading}
                onClick={(e) => e.stopPropagation()}
                title="Inhabilitar usuario"
              />
            </Popconfirm>
          ) : (
            <>
              <Popconfirm
                title="¿Habilitar usuario?"
                description="Esto permitirá su acceso nuevamente."
                onConfirm={() => handleEnable(record.id)}
                okText="Sí"
                cancelText="No"
              >
                <Button
                  type="text"
                  icon={<CheckCircleOutlined />}
                  style={{ color: '#52c41a' }}
                  disabled={modalLoading}
                  onClick={(e) => e.stopPropagation()}
                  title="Habilitar usuario"
                />
              </Popconfirm>
              <Popconfirm
                title="¿Eliminar usuario permanentemente?"
                description="Esta acción es irreversible."
                onConfirm={() => handleDelete(record.id)}
                okText="Sí"
                cancelText="No"
              >
                <Button 
                  type="text" 
                  icon={<DeleteOutlined />} 
                  danger 
                  disabled={modalLoading}
                  onClick={(e) => e.stopPropagation()}
                  title="Eliminar usuario"
                />
              </Popconfirm>
            </>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div className="flex flex-col h-full min-h-screen bg-gray-50">
      <div className="w-full px-6 py-8 flex flex-col flex-1 bg-white shadow-sm rounded-lg">
        <div className="mb-6">
          {/* Encabezado */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6">
            <div className="flex items-center space-x-4">
              <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-indigo-500 to-blue-600 rounded-xl shadow-lg">
                <UserOutlined className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-slate-800">Gestión de Usuarios</h1>
                <p className="text-slate-600 mt-1">Administra usuarios, roles y permisos del sistema</p>
              </div>
            </div>
            <div className="flex gap-2 mt-4 sm:mt-0">
              <Button
                icon={<ApartmentOutlined />}
                onClick={navigateToHierarchy}
                className="hidden sm:flex"
              >
                Gestionar Jerarquía
              </Button>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={handleOpenAddUserModal}
                className="bg-gradient-to-r from-indigo-500 to-blue-600 hover:from-indigo-600 hover:to-blue-700 border-0"
              >
                Nuevo usuario
              </Button>
            </div>
          </div>

          {/* Búsqueda y Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <Input
              prefix={<SearchOutlined className="text-gray-400" />}
              placeholder="Buscar por nombre o email..."
              onChange={(e) => handleSearch(e.target.value)}
              allowClear
              className="w-full sm:w-80 rounded-lg border-gray-300"
              size="large"
            />
            <Tabs 
              activeKey={activeTab} 
              onChange={(key) => setActiveTab(key as any)}
              className="min-w-0"
            >
              <TabPane 
                key="active" 
                tab={
                  <span className="flex items-center gap-2">
                    <CheckCircleOutlined className="text-green-500" /> 
                    Activos ({sortedActiveUsers.length})
                  </span>
                } 
              />
              <TabPane 
                key="disabled" 
                tab={
                  <span className="flex items-center gap-2">
                    <StopOutlined className="text-red-500" /> 
                    Inactivos ({sortedDisabledUsers.length})
                  </span>
                } 
              />
            </Tabs>
          </div>

          {/* Tabla */}
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <Table
              columns={columns}
              dataSource={activeTab === 'active' ? sortedActiveUsers : sortedDisabledUsers}
              rowKey="id"
              pagination={{
                pageSize: tablePageSize,
                showSizeChanger: true,
                pageSizeOptions: ['10', '20', '50'],
                onShowSizeChange: (_, size) => setTablePageSize(size),
                showTotal: (total, range) => 
                  `${range[0]}-${range[1]} de ${total} usuarios`,
              }}
              loading={loading}
              className="min-w-[600px]"
              rowClassName="hover:bg-gray-50 transition-colors cursor-pointer"
              onRow={(record) => ({
                onClick: () => {
                  // Opcional: click en fila para ver detalles
                  console.log('Usuario seleccionado:', record.nombre);
                }
              })}
            />
          </div>
        </div>

        {/* Modales */}
        <UserModal
          open={openEditModal}
          onClose={() => {
            setOpenEditModal(false);
            setFormData(null);
            setPhotoFile(null);
            setIsEditMode(false);
          }}
          onSubmit={isEditMode ? handleEditUser : handleAddUser}
          formData={formData}
          isEditMode={isEditMode}
          loading={modalLoading}
          setPhotoFile={setPhotoFile}
        />

        <PhotoUploadModal
          open={!!selectedUserForPhoto}
          onClose={closePhotoModal}
          currentPhotoUrl={selectedUserForPhoto?.photoUrl || null}
          nombre={selectedUserForPhoto?.nombre || ''}
          userId={selectedUserForPhoto?.id || ''}
          onUpload={(file) => handleUploadPhoto(selectedUserForPhoto!, file)}
          onDelete={() => { }}
          loading={modalLoading}
        />

        <Modal
          title="Confirmar eliminación"
          open={isDeleteConfirmModalOpen}
          onOk={handleConfirmDelete}
          onCancel={handleCloseDeleteModal}
          okText="Eliminar"
          cancelText="Cancelar"
          okButtonProps={{ danger: true, loading: modalLoading }}
          cancelButtonProps={{ disabled: modalLoading }}
        >
          <p className="text-red-600 font-medium">Esta acción es irreversible.</p>
          <p>¿Estás seguro de que deseas eliminar permanentemente este usuario?</p>
        </Modal>
      </div>
    </div>
  );
};

export default UsersManagement;