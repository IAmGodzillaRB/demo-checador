// src/pages/UsersManagement.tsx

import React, { useCallback, useState } from 'react';
import { Table, Input, Button, Tag, Tabs, Popconfirm, Modal } from 'antd';
import {
  EditOutlined,
  DeleteOutlined,
  EnvironmentOutlined,
  PlusOutlined,
  CheckCircleOutlined,
  StopOutlined,
  ClockCircleOutlined,
  MailOutlined,
  GiftOutlined,
  UserOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';

import UserModal from '../../components/modals/UserModal';
import UserLocationHorarioModal from '../../components/modals/UserLocationHorarioModal';
import PhotoUploadModal from '../../components/modals/PhotoUploadModal';
import UserAvatar from '../../components/cards/UserAvatar';

import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';

const { TabPane } = Tabs;

const UsersManagement: React.FC = () => {
  const {
    sortedActiveUsers,
    sortedDisabledUsers,
    ubicaciones,
    puestos,
    loading,
    modalLoading,
    activeTab,
    tablePageSize,
    selectedUserForHorarios, // 🔥 Estados separados
    selectedUserForPhoto,    // 🔥 Estados separados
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
    openUserLocationHorarioModal,
    closeUserLocationHorarioModal,
    openPhotoModal,
    closePhotoModal,
    handleUploadPhoto,
  } = useUsersManagement();

  const [openEditModal, setOpenEditModal] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [formData, setFormData] = useState<any>(null);
  const [_photoFile, setPhotoFile] = useState<File | null>(null); // Para subir foto en UserModal

  // Abrir modal para agregar usuario
  const handleOpenAddUserModal = useCallback(() => {
    setFormData({
      id: '',
      nombre: '',
      email: '',
      roles: [],
      photoUrl: null,
      fechaNacimiento: null,
      idPuesto: undefined,
      ignorarRetardo: false,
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
      fechaNacimiento: user.fechaNacimiento
        ? dayjs(
          typeof user.fechaNacimiento === 'string'
            ? user.fechaNacimiento
            : user.fechaNacimiento.toDate()
        )
        : undefined,
      idPuesto: user.idPuesto || undefined,
      ignorarRetardo: user.ignorarRetardo || false,
    });
    setPhotoFile(null);
    setIsEditMode(true);
    setOpenEditModal(true);
  }, []);

  // Función para manejar click en avatar
  const handleAvatarClick = useCallback((record: UserWithPuesto) => {
    openPhotoModal(record);
  }, [openPhotoModal]);

  // Columnas de la tabla
  const columns = [
    {
      title: 'Nombre',
      dataIndex: 'nombre',
      key: 'nombre',
      render: (nombre: string, record: UserWithPuesto) => (
        <div className="flex items-center">
          <div onClick={(e) => e.stopPropagation()}>
            <UserAvatar
              photoUrl={record.photoUrl}
              nombre={nombre}
              size={32}
              onClick={() => handleAvatarClick(record)}
            />
          </div>
          <span className="ml-2">{nombre}</span>
        </div>
      ),
    },
    {
      title: 'Puesto',
      dataIndex: 'idPuesto',
      key: 'puesto',
      render: (_: any, record: UserWithPuesto) => {
        const puesto = puestos.find((p) => p.id === record.idPuesto);
        return puesto ? (
          <span>{puesto.nombrePuesto}</span>
        ) : (
          <span className="text-gray-400">Sin puesto</span>
        );
      },
    },
    {
      title: 'Email',
      dataIndex: 'email',
      key: 'email',
    },
    {
      title: 'Roles',
      dataIndex: 'roles',
      key: 'roles',
      render: (roles: string[]) => (
        <>
          {roles && roles.length > 0 ? (
            roles.map((r) => (
              <Tag
                key={r}
                color={
                  r === 'admin'
                    ? 'blue'
                    : r === 'editor'
                      ? 'orange'
                      : r === 'usuario_campo'
                        ? 'purple'
                        : 'green'
                }
              >
                {r === 'usuario_campo' ? 'Usuario de campo' : r}
              </Tag>
            ))
          ) : (
            <Tag color="default">Sin rol</Tag>
          )}
        </>
      ),
    },
    {
      title: 'Cumpleaños',
      dataIndex: 'fechaNacimiento',
      key: 'cumple',
      render: (fechaNacimiento: string | undefined) => {
        if (!fechaNacimiento) return <span className="text-gray-400">Sin registrar</span>;
        const cumple = dayjs(fechaNacimiento);
        const esEsteMes = cumple.month() === dayjs().month();
        return (
          <span className={`flex items-center gap-1 ${esEsteMes ? 'text-pink-600' : 'text-blue-700'}`}>
            <GiftOutlined />
            {cumple.format('DD MMMM')}
            {esEsteMes && (
              <span className="ml-1 text-xs bg-pink-100 text-pink-600 rounded px-2 py-0.5 animate-pulse">
                ¡Este mes!
              </span>
            )}
          </span>
        );
      },
    },
    {
      title: 'Ubicaciones',
      dataIndex: 'ubicacionesAsignadas',
      key: 'ubicaciones',
      render: (ids: string[], record: UserWithPuesto) => {
        const ubicacionesAsignadas = ubicaciones.filter((u) => ids.includes(u.id));
        return (
          <div className="flex gap-1 flex-wrap">
            {ubicacionesAsignadas.slice(0, 2).map((u) => (
              <Tag key={u.id} color="blue" icon={<EnvironmentOutlined />}>
                {u.nombre}
              </Tag>
            ))}
            {ubicacionesAsignadas.length > 2 && (
              <Tag color="default">+{ubicacionesAsignadas.length - 2}</Tag>
            )}
            <Button
              type="link"
              icon={<EnvironmentOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                openUserLocationHorarioModal(record);
              }}
              disabled={modalLoading}
            />
          </div>
        );
      },
    },
    {
      title: 'Acciones',
      key: 'acciones',
      render: (record: UserWithPuesto) => (
        <div className="flex space-x-2">
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={(e) => {
              e.stopPropagation();
              handleOpenEditUserModal(record);
            }}
            disabled={modalLoading}
          />
          <Button
            type="link"
            icon={<ClockCircleOutlined />}
            onClick={(e) => {
              e.stopPropagation();
              openUserLocationHorarioModal(record);
            }}
            disabled={modalLoading}
          />
          <Button
            type="link"
            icon={<MailOutlined />}
            onClick={(e) => {
              e.stopPropagation();
              handleSendResetEmail(record.email);
            }}
            disabled={modalLoading}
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
                type="link" 
                icon={<StopOutlined />} 
                danger 
                disabled={modalLoading}
                onClick={(e) => e.stopPropagation()}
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
                  type="link"
                  icon={<CheckCircleOutlined />}
                  style={{ color: '#52c41a' }}
                  disabled={modalLoading}
                  onClick={(e) => e.stopPropagation()}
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
                  type="link" 
                  icon={<DeleteOutlined />} 
                  danger 
                  disabled={modalLoading}
                  onClick={(e) => e.stopPropagation()}
                />
              </Popconfirm>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col h-full min-h-screen bg-gray-100">
      <div className="w-full px-6 py-8 flex flex-col flex-1 bg-white shadow-lg rounded-lg">
        <div className="mb-6">
          {/* Encabezado */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4">
            <div className="flex items-center space-x-4">
              <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-indigo-500 to-blue-600 rounded-xl shadow-lg">
                <UserOutlined className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-slate-800">Gestión de Usuarios</h1>
                <p className="text-slate-600 mt-1">Administra, edita y consulta los usuarios del sistema</p>
              </div>
            </div>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleOpenAddUserModal}
              className="bg-gradient-to-r from-indigo-500 to-blue-600 hover:from-indigo-600 hover:to-blue-700 border-0"
            >
              Nuevo usuario
            </Button>
          </div>

          {/* Búsqueda y Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <Input
              prefix={<SearchOutlined className="text-gray-400" />}
              placeholder="Buscar por nombre o email..."
              onChange={(e) => handleSearch(e.target.value)}
              allowClear
              className="w-full sm:w-72 rounded-lg border-gray-300"
            />
            <Tabs activeKey={activeTab} onChange={(key) => setActiveTab(key as any)}>
              <TabPane key="active" tab={<><CheckCircleOutlined className="text-green-500" /> Activos</>} />
              <TabPane key="disabled" tab={<><StopOutlined className="text-red-500" /> Inactivos</>} />
            </Tabs>
          </div>

          {/* Tabla */}
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <Table
              columns={columns}
              dataSource={activeTab === 'active' ? sortedActiveUsers : sortedDisabledUsers}
              rowKey="id"
              pagination={{
                pageSize: tablePageSize,
                showSizeChanger: true,
                pageSizeOptions: ['10', '20', '50'],
                onShowSizeChange: (_, size) => setTablePageSize(size),
              }}
              loading={loading}
              size="small"
              className="min-w-[700px] text-sm"
              rowClassName="hover:bg-gray-50 transition-colors"
            />
          </div>

          {/* Botón flotante */}
          <button
            onClick={handleOpenAddUserModal}
            className="fixed bottom-8 right-8 z-50 w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-700 shadow-lg flex items-center justify-center text-white text-2xl transition-all focus:outline-none focus:ring-4 focus:ring-blue-300"
            aria-label="Agregar usuario"
          >
            <PlusOutlined />
          </button>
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
          puestos={puestos}
        />

        {/* 🔥 Modal de horarios con estado separado */}
        <UserLocationHorarioModal
          open={!!selectedUserForHorarios}
          onClose={closeUserLocationHorarioModal}
          selectedUser={selectedUserForHorarios}
          ubicaciones={ubicaciones}
          fetchUsers={() => { }}
        />

        {/* 🔥 Modal de foto con estado separado */}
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