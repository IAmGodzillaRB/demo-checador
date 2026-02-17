// src/pages/UsersManagement.tsx - Versión Actualizada

import React, { useCallback, useState, useMemo } from 'react';
import { Table, Input, Button, Tag, Tabs, Modal, Space, DatePicker } from 'antd';
import {
  EditOutlined,
  DeleteOutlined,
  PlusOutlined,
  CheckCircleOutlined,
  StopOutlined,
  CalendarOutlined,
  MailOutlined,
  UserOutlined,
  SearchOutlined,
  ApartmentOutlined,
} from '@ant-design/icons';

import UserModal from '../../components/modals/UserModal';
import PhotoUploadModal from '../../components/modals/PhotoUploadModal';
import UserAvatar from '../../components/cards/UserAvatar';

import dayjs from 'dayjs';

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
    updateUser,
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

  const [isBajaModalOpen, setIsBajaModalOpen] = useState(false);
  const [bajaUser, setBajaUser] = useState<UserWithPuesto | null>(null);
  const [bajaFecha, setBajaFecha] = useState<any>(dayjs().startOf('day'));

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
      direc_general: 'cyan',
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
      direc_general: 'Director General',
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

  const formatDisabledAt = (value: any): string => {
    if (!value) return '-';
    try {
      if (typeof value === 'object' && typeof value.toDate === 'function') {
        return dayjs(value.toDate()).format('DD/MM/YYYY HH:mm');
      }
      return dayjs(value as any).format('DD/MM/YYYY HH:mm');
    } catch {
      return '-';
    }
  };

  const getDisabledAtAsDayjs = (value: any) => {
    if (!value) return null;
    try {
      if (typeof value === 'object' && typeof value.toDate === 'function') {
        return dayjs(value.toDate());
      }
      return dayjs(value as any);
    } catch {
      return null;
    }
  };

  const openBajaModal = (user: UserWithPuesto) => {
    setBajaUser(user);
    setBajaFecha(getDisabledAtAsDayjs((user as any).disabledAt) ?? dayjs().startOf('day'));
    setIsBajaModalOpen(true);
  };

  // Columnas de la tabla - SIMPLIFICADAS Y ACTUALIZADAS
  const baseColumns: any[] = [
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
            <Button
              type="text"
              icon={<StopOutlined />}
              danger
              disabled={modalLoading}
              onClick={(e) => {
                e.stopPropagation();
                openBajaModal(record);
              }}
              title="Inhabilitar usuario"
            />
          ) : (
            <>
              <Button
                type="text"
                icon={<CalendarOutlined />}
                disabled={modalLoading}
                onClick={(e) => {
                  e.stopPropagation();
                  openBajaModal(record);
                }}
                title="Editar fecha de baja"
              />
              <Button
                type="text"
                icon={<CheckCircleOutlined />}
                style={{ color: '#52c41a' }}
                disabled={modalLoading}
                onClick={(e) => {
                  e.stopPropagation();
                  handleEnable(record.id);
                }}
                title="Habilitar usuario"
              />
              <Button
                type="text"
                icon={<DeleteOutlined />}
                danger
                disabled={modalLoading}
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(record.id);
                }}
                title="Eliminar usuario"
              />
            </>
          )}
        </Space>
      ),
    },
  ];

  const columns = useMemo(() => {
    if (activeTab !== 'disabled') return baseColumns;
    const fechaBajaColumn = {
      title: 'Fecha de baja',
      key: 'disabledAt',
      dataIndex: 'disabledAt',
      render: (_: any, record: UserWithPuesto) => (
        <span className="text-sm text-gray-700">{formatDisabledAt((record as any).disabledAt)}</span>
      ),
    };

    const next = baseColumns.slice();
    next.splice(3, 0, fechaBajaColumn);
    return next;
  }, [activeTab, baseColumns]);

  return (
    <div className="flex flex-col h-full min-h-screen bg-gray-50">
      <div className="w-full px-2 lg:px-4 py-2 lg:py-4 flex flex-col flex-1">
        <div className="bg-white rounded-2xl border border-gray-200 p-4 lg:p-6">
          <div className="mb-6">
            {/* Encabezado */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div className="flex items-center space-x-4">
                <div className="flex items-center justify-center w-12 h-12 bg-blue-50 border border-blue-100 rounded-xl">
                  <UserOutlined className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <h1 className="text-lg lg:text-xl font-semibold text-gray-900">Gestión de Usuarios</h1>
                  <p className="text-gray-600 mt-1">Administra usuarios, roles y permisos del sistema</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button icon={<ApartmentOutlined />} onClick={navigateToHierarchy} className="hidden sm:flex btn-secondary">
                  Gestionar Jerarquía
                </Button>
                <Button type="primary" icon={<PlusOutlined />} onClick={handleOpenAddUserModal} className="btn-primary">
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
                className="w-full sm:w-80 input"
                size="large"
              />
              <Tabs activeKey={activeTab} onChange={(key) => setActiveTab(key as any)} className="min-w-0">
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
            <div className="custom-table">
              <Table
                columns={columns}
                dataSource={activeTab === 'active' ? sortedActiveUsers : sortedDisabledUsers}
                rowKey="id"
                pagination={{
                  pageSize: tablePageSize,
                  showSizeChanger: true,
                  pageSizeOptions: ['10', '20', '50'],
                  onShowSizeChange: (_, size) => setTablePageSize(size),
                  showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} usuarios`,
                  className: 'custom-pagination',
                }}
                loading={loading}
                className="min-w-[600px]"
                rowClassName="hover:bg-gray-50 transition-colors cursor-pointer"
                onRow={(record) => ({
                  onClick: () => {
                    console.log('Usuario seleccionado:', record.nombre);
                  },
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

          <Modal
            title={bajaUser?.disabled ? `Editar fecha de baja - ${bajaUser?.nombre}` : `Dar de baja - ${bajaUser?.nombre}`}
            open={isBajaModalOpen}
            okText="Guardar"
            cancelText="Cancelar"
            okButtonProps={{ loading: modalLoading }}
            cancelButtonProps={{ disabled: modalLoading }}
            onCancel={() => {
              setIsBajaModalOpen(false);
              setBajaUser(null);
            }}
            onOk={async () => {
              if (!bajaUser) return;
              const fecha = bajaFecha ? dayjs(bajaFecha).toDate() : null;
              if (bajaUser.disabled) {
                await updateUser(bajaUser.id, { disabledAt: fecha });
                setIsBajaModalOpen(false);
                setBajaUser(null);
                return;
              }

              await handleDisable(bajaUser.id, fecha);
              setIsBajaModalOpen(false);
              setBajaUser(null);
            }}
          >
            <div className="space-y-3">
              <div className="text-sm text-gray-600">Selecciona la fecha de baja que se guardará en el usuario.</div>
              <DatePicker
                style={{ width: '100%' }}
                value={bajaFecha}
                onChange={(v) => setBajaFecha(v ? v.startOf('day') : null)}
                format="DD/MM/YYYY"
                disabled={modalLoading}
              />
            </div>
          </Modal>
        </div>
      </div>
    </div>
  );
};

export default UsersManagement;