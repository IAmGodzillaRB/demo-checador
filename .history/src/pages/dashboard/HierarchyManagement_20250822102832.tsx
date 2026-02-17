import React, { useState, useEffect } from 'react';
import {
  Card,
  Form,
  Select,
  Input,
  Button,
  Modal,
  Table,
  Space,
  Typography,
  Tag,
  Alert,
  Divider,
  Row,
  Col,
  Tabs,
  notification,
  Popconfirm,
  Badge,
  DatePicker,
  Statistic,
  Tree,
  List,
  Empty
} from 'antd';
import {
  UserOutlined,
  TeamOutlined,
  EditOutlined,

  BranchesOutlined,
  InfoCircleOutlined,
  UserAddOutlined,
  SettingOutlined,
  ApartmentOutlined,
  EnvironmentOutlined,
  ClockCircleOutlined,
  GiftOutlined,
  CalendarOutlined,
  MailOutlined,
  IdcardOutlined,
  TrophyOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  UsergroupAddOutlined,
  BarChartOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useUsersManagement, UserWithPuesto, Puesto } from '../../hooks/useUsers';
import { db, doc, updateDoc } from '../../services/firebaseConfig';
import UserLocationHorarioModal from '../../components/modals/UserLocationHorarioModal';
import PhotoUploadModal from '../../components/modals/PhotoUploadModal';
import UserAvatar from '../../components/cards/UserAvatar';
import VacationManagement from './VacationManagement';

const { Title, Text } = Typography;
const { Option } = Select;
const { TabPane } = Tabs;

const EnhancedHierarchyManagement: React.FC = () => {
  const {
    allUsers,
    puestos,
    ubicaciones,
    loading,
    modalLoading,
    fetchUsers,
    clearCacheAndReload,
    selectedUserForHorarios,
    selectedUserForPhoto,
    openUserLocationHorarioModal,
    closeUserLocationHorarioModal,
    openPhotoModal,
    closePhotoModal,
    handleUploadPhoto,
  } = useUsersManagement();

  const [activeTab, setActiveTab] = useState('employee-info');
  const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'assign' | 'bulk' | 'position' | 'edit-employee'>('assign');
  const [form] = Form.useForm();
  const [bulkForm] = Form.useForm();
  const [employeeForm] = Form.useForm();
  const [hierarchyLoading, setHierarchyLoading] = useState(false);

  // Estadísticas de jerarquía
  const [hierarchyStats, setHierarchyStats] = useState({
    totalUsers: 0,
    usersWithoutManager: 0,
    usersWithAuxiliar: 0,
    orphanedPositions: 0,
    upcomingBirthdays: 0,
    activeUsers: 0,
    managerCount: 0
  });

  // Calcular estadísticas cuando cambien los usuarios
  useEffect(() => {
    calculateHierarchyStats();
  }, [allUsers]);

  const calculateHierarchyStats = () => {
    const totalUsers = allUsers.length;
    const usersWithoutManager = allUsers.filter(u => !u.jefeDirectoId).length;
    const managerIds = new Set(allUsers.filter(u => u.jefeDirectoId).map(u => u.jefeDirectoId));
    const usersWithAuxiliar = managerIds.size;
    const orphanedPositions = puestos.filter(p => !allUsers.some(u => u.idPuesto === p.id)).length;
    const activeUsers = allUsers.filter(u => !u.disabled).length;
    const managerCount = allUsers.filter(u => u.esJefe).length;

    // Cumpleaños próximos (este mes)
    const currentMonth = dayjs().month();
    const upcomingBirthdays = allUsers.filter(u => {
      if (!u.fechaNacimiento) return false;
      const birthMonth = dayjs(
        (u.fechaNacimiento && typeof u.fechaNacimiento === 'object' && 'toDate' in u.fechaNacimiento)
          ? u.fechaNacimiento.toDate()
          : u.fechaNacimiento
      ).month();
      return birthMonth === currentMonth;
    }).length;

    setHierarchyStats({
      totalUsers,
      usersWithoutManager,
      usersWithAuxiliar,
      orphanedPositions,
      upcomingBirthdays,
      activeUsers,
      managerCount
    });
  };

  const getUserByPosition = (positionId: string) => {
    return allUsers.find(user => user.idPuesto === positionId);
  };

  const getAuxiliar = (userId: string) => {
    return allUsers.filter(user => user.jefeDirectoId === userId);
  };

  const getPositionName = (position: Puesto) => {
    return position.nombrePuesto || 'Sin nombre';
  };

  const canBeManager = (managerId: string, auxiliarId: string): boolean => {
    if (managerId === auxiliarId) return false;
    const checkCycle = (currentUserId: string): boolean => {
      const manager = allUsers.find(u => u.id === currentUserId)?.jefeDirectoId;
      if (!manager) return false;
      if (manager === auxiliarId) return true;
      return checkCycle(manager);
    };
    return !checkCycle(managerId);
  };

  const updateUserInFirebase = async (userId: string, updates: Partial<UserWithPuesto>) => {
    try {
      await updateDoc(doc(db, 'usuarios', userId), {
        ...updates,
        updatedAt: new Date()
      });
      return true;
    } catch (error) {
      console.error('Error al actualizar en Firebase:', error);
      throw new Error('Error al actualizar en Firebase');
    }
  };

  const handleAssignManager = async (values: any) => {
    if (!selectedUser) return;
    setHierarchyLoading(true);
    try {
      if (values.jefeDirectoId && !canBeManager(values.jefeDirectoId, selectedUser.id)) {
        notification.error({
          message: 'Error de validación',
          description: 'Esta asignación crearía un ciclo en la jerarquía'
        });
        setHierarchyLoading(false);
        return;
      }

      await updateUserInFirebase(selectedUser.id, {
        jefeDirectoId: values.jefeDirectoId || null
      });

      if (values.jefeDirectoId) {
        const manager = allUsers.find(u => u.id === values.jefeDirectoId);
        if (manager && !manager.esJefe) {
          await updateUserInFirebase(values.jefeDirectoId, { esJefe: true });
        }
      }

      notification.success({
        message: 'Jefe asignado correctamente',
        description: `${selectedUser.nombre} ahora reporta a ${values.jefeDirectoId ? allUsers.find(u => u.id === values.jefeDirectoId)?.nombre : 'nadie'}`
      });

      setIsModalVisible(false);
      form.resetFields();

      await clearCacheAndReload();

    } catch (error) {
      notification.error({
        message: 'Error al asignar jefe',
        description: 'No se pudo actualizar la información en Firebase'
      });
    } finally {
      setHierarchyLoading(false);
    }
  };

  const handleUpdateEmployee = async (values: any) => {
    if (!selectedUser) return;
    setHierarchyLoading(true);
    try {
      const updates: Partial<UserWithPuesto> = {
        idPuesto: values.idPuesto,
        fechaNacimiento: values.fechaNacimiento ? values.fechaNacimiento.toDate() : null,
        ignorarRetardo: values.ignorarRetardo || false,
        esJefe: values.esJefe || false,
      };

      await updateUserInFirebase(selectedUser.id, updates);

      notification.success({
        message: 'Información actualizada',
        description: `Los datos laborales de ${selectedUser.nombre} han sido actualizados`
      });

      setIsModalVisible(false);
      employeeForm.resetFields();

      await clearCacheAndReload();

    } catch (error) {
      notification.error({
        message: 'Error al actualizar',
        description: 'No se pudo actualizar la información del empleado'
      });
    } finally {
      setHierarchyLoading(false);
    }
  };

  const handleBulkAssign = async (values: any) => {
    setHierarchyLoading(true);
    try {
      const { selectedUsers, managerId } = values;
      for (const userId of selectedUsers) {
        await updateUserInFirebase(userId, {
          jefeDirectoId: managerId
        });
      }
      await updateUserInFirebase(managerId, { esJefe: true });

      notification.success({
        message: 'Asignación masiva completada',
        description: `${selectedUsers.length} empleados asignados a ${allUsers.find(u => u.id === managerId)?.nombre}`
      });

      setIsModalVisible(false);
      bulkForm.resetFields();

      await clearCacheAndReload();

    } catch (error) {
      notification.error({
        message: 'Error en asignación masiva',
        description: 'No se pudo completar la operación'
      });
    } finally {
      setHierarchyLoading(false);
    }
  };

  const removeManager = async (userId: string) => {
    try {
      await updateUserInFirebase(userId, {
        jefeDirectoId: null
      });
      const user = allUsers.find(u => u.id === userId);
      notification.success({
        message: 'Jefe removido',
        description: `${user?.nombre} ya no tiene jefe directo asignado`
      });

      await clearCacheAndReload();

    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo remover el jefe'
      });
    }
  };

  const getRoleBadgeColor = (roles: string[]) => {
    if (roles.includes('admin')) return 'red';
    if (roles.includes('editor')) return 'orange';
    if (roles.includes('usuario_campo')) return 'purple';
    if (roles.includes('usuario')) return 'green';
    return 'default';
  };

  const navigateToUsers = () => {
    console.log('Navegar a gestión de usuarios');
  };

  // Generar árbol de jerarquía
  const generateHierarchyTree = () => {
    const rootUsers = allUsers.filter(user => !user.jefeDirectoId);
    const buildTree = (users: UserWithPuesto[]): any[] => {
      return users.map(user => {
        const auxiliar = getAuxiliar(user.id);
        const position = puestos.find(p => p.id === user.idPuesto);
        return {
          key: user.id,
          title: (
            <div className="flex items-center space-x-2 p-2">
              <UserAvatar photoUrl={user.photoUrl} nombre={user.nombre} size={32} />
              <div>
                <div className="font-medium">{user.nombre}</div>
                <div className="text-xs text-gray-500">
                  {position ? getPositionName(position) : 'Sin puesto'}
                </div>
                {user.esJefe && <Tag color="gold">JEFE</Tag>}
              </div>
            </div>
          ),
          children: auxiliar.length > 0 ? buildTree(auxiliar) : []
        };
      });
    };
    return buildTree(rootUsers);
  };

  // Columnas para información completa del empleado
  const employeeColumns = [
    {
      title: 'Empleado',
      key: 'empleado',
      width: 280,
      render: (record: UserWithPuesto) => (
        <div className="flex items-center space-x-3">
          <div onClick={(e) => e.stopPropagation()}>
            <UserAvatar
              photoUrl={record.photoUrl}
              nombre={record.nombre}
              size={45}
              onClick={() => openPhotoModal(record)}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-medium text-gray-900 truncate">{record.nombre}</div>
            <div className="text-sm text-gray-500 truncate">{record.email}</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {record.roles.map(role => (
                <Tag key={role} color={getRoleBadgeColor(record.roles)}>
                  {role === 'usuario_campo' ? 'Campo' : role}
                </Tag>
              ))}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: 'Puesto',
      key: 'puesto',
      width: 180,
      render: (record: UserWithPuesto) => {
        const position = puestos.find(p => p.id === record.idPuesto);
        return (
          <div>
            <Tag color="blue" className="mb-1">
              {position ? getPositionName(position) : 'Sin puesto'}
            </Tag>
          </div>
        );
      },
    },
    {
      title: 'Jefe Directo',
      key: 'jefeDirecto',
      width: 220,
      render: (record: UserWithPuesto) => {
        console.log('Empleado:', record.nombre, 'jefeDirectoId:', record.jefeDirectoId);

        if (!record.jefeDirectoId) {
          return <Tag color="orange">Sin jefe</Tag>;
        }

        const manager = allUsers.find(u => u.id === record.jefeDirectoId);

        if (!manager) {
          console.warn('❌ Jefe no encontrado para ID:', record.jefeDirectoId);
          return <Tag color="red">Jefe no encontrado</Tag>;
        }

        return (
          <div className="flex items-center space-x-2">
            <UserAvatar
              photoUrl={manager.photoUrl}
              nombre={manager.nombre}
              size={28}
            />
            <div>
              <div className="font-medium text-sm">{manager.nombre}</div>
              <div className="text-xs text-gray-500">
                {puestos.find(p => p.id === manager.idPuesto)
                  ? getPositionName(puestos.find(p => p.id === manager.idPuesto)!)
                  : 'Sin puesto'}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      title: 'Auxiliar',
      key: 'auxiliar',
      width: 180,
      render: (record: UserWithPuesto) => {
        const auxiliar = allUsers.filter(u => u.jefeDirectoId === record.id);
        return auxiliar.length > 0 ? (
          <div className="space-y-1">
            {auxiliar.slice(0, 2).map((aux) => (
              <div key={aux.id} className="flex items-center space-x-2 text-sm">
                <UserAvatar photoUrl={aux.photoUrl} nombre={aux.nombre} size={20} />
                <span>{aux.nombre}</span>
              </div>
            ))}
            {auxiliar.length > 2 && (
              <Tag color="default">+{auxiliar.length - 2}</Tag>
            )}
          </div>
        ) : (
          <Tag color="blue">Ninguno</Tag>
        );
      },
    },
    {
      title: 'Información Personal',
      key: 'info_personal',
      width: 180,
      render: (record: UserWithPuesto) => {
        const fechaNac = record.fechaNacimiento
          ? (typeof record.fechaNacimiento === 'object' && 'toDate' in record.fechaNacimiento)
            ? dayjs(record.fechaNacimiento.toDate())
            : dayjs(record.fechaNacimiento)
          : null;

        const esHoy = fechaNac?.format('MM-DD') === dayjs().format('MM-DD');

        return (
          <div className="space-y-1">
            {fechaNac && (
              <div className="flex items-center gap-1 text-sm">
                <GiftOutlined className="text-pink-500" />
                <span>
                  {fechaNac.format('DD/MM')}
                  {esHoy && (
                    <span className="ml-1 text-xs bg-pink-100 text-pink-600 rounded px-1">¡Hoy!</span>
                  )}
                </span>
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: 'Ubicaciones',
      key: 'ubicaciones',
      width: 200,
      render: (record: UserWithPuesto) => {
        const ubicacionesAsignadas = ubicaciones.filter((u) =>
          record.ubicacionesAsignadas?.includes(u.id)
        );
        return (
          <div className="space-y-1">
            {ubicacionesAsignadas.slice(0, 2).map((u) => (
              <Tag key={u.id} color="cyan" icon={<EnvironmentOutlined />}>
                {u.nombre}
              </Tag>
            ))}
            {ubicacionesAsignadas.length > 2 && (
              <Tag color="default">+{ubicacionesAsignadas.length - 2}</Tag>
            )}
            {ubicacionesAsignadas.length === 0 && (
              <Tag color="orange">Sin ubicaciones</Tag>
            )}
          </div>
        );
      },
    },
    {
      title: 'Estado',
      key: 'estado',
      width: 120,
      render: (record: UserWithPuesto) => (
        <div className="space-y-1">
          <Tag color={record.disabled ? 'red' : 'green'}>
            {record.disabled ? 'Inactivo' : 'Activo'}
          </Tag>
          {record.ignorarRetardo && (
            <Tag color="blue">Sin retardo</Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Acciones',
      key: 'actions',
      width: 200,
      render: (record: UserWithPuesto) => (
        <Space size="small" wrap>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => {
              setSelectedUser(record);
              setModalType('assign');
              form.setFieldsValue({ jefeDirectoId: record.jefeDirectoId });
              setIsModalVisible(true);
            }}
            title="Asignar jefe"
          >
            Jefe
          </Button>
          <Button
            size="small"
            icon={<IdcardOutlined />}
            onClick={() => {
              setSelectedUser(record);
              setModalType('edit-employee');
              employeeForm.setFieldsValue({
                idPuesto: record.idPuesto,
                fechaNacimiento: record.fechaNacimiento
                  ? dayjs(
                    typeof record.fechaNacimiento === 'object' && 'toDate' in record.fechaNacimiento
                      ? record.fechaNacimiento.toDate()
                      : record.fechaNacimiento
                  )
                  : null,
                ignorarRetardo: record.ignorarRetardo || false,
                esJefe: record.esJefe || false,
              });
              setIsModalVisible(true);
            }}
            title="Editar información"
          >
            Info
          </Button>
          <Button
            size="small"
            icon={<ClockCircleOutlined />}
            onClick={() => openUserLocationHorarioModal(record)}
            title="Gestionar horarios"
          >
            Horarios
          </Button>
          {record.jefeDirectoId && (
            <Popconfirm
              title="¿Remover jefe directo?"
              onConfirm={() => removeManager(record.id)}
              okText="Sí"
              cancelText="No"
            >
              <Button size="small" danger>
                Remover
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const positionColumns = [
    {
      title: 'Puesto',
      key: 'puesto',
      render: (record: Puesto) => (
        <div>
          <Text strong>{getPositionName(record)}</Text>
          <br />
          <Text type="secondary" className="text-xs">ID: {record.id}</Text>
        </div>
      ),
    },
    {
      title: 'Usuario Asignado',
      key: 'usuario',
      render: (record: Puesto) => {
        const user = getUserByPosition(record.id);
        return user ? (
          <div className="flex items-center space-x-2">
            <UserAvatar
              photoUrl={user.photoUrl}
              nombre={user.nombre}
              size={24}
            />
            <div>
              <Text>{user.nombre}</Text>
              <br />
              <Text type="secondary" className="text-xs">{user.email}</Text>
            </div>
          </div>
        ) : (
          <Tag color="red">Vacante</Tag>
        );
      },
    },
    {
      title: 'Estado',
      key: 'estado',
      render: (record: Puesto) => {
        const user = getUserByPosition(record.id);
        return user ? (
          <Tag color="green">Ocupado</Tag>
        ) : (
          <Tag color="orange">Disponible</Tag>
        );
      },
    },
  ];

  const usersWithoutManager = allUsers.filter(u => !u.jefeDirectoId);
  const activeUsers = allUsers.filter(u => !u.disabled);
  const upcomingBirthdaysUsers = allUsers.filter(u => {
    if (!u.fechaNacimiento) return false;
    const fechaNacimiento = (u.fechaNacimiento && typeof u.fechaNacimiento === 'object' && 'toDate' in u.fechaNacimiento)
      ? u.fechaNacimiento.toDate()
      : u.fechaNacimiento;
    const birthMonth = dayjs(fechaNacimiento).month();
    return birthMonth === dayjs().month();
  });

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-full mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-4">
              <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-xl shadow-lg">
                <ApartmentOutlined className="text-white text-xl" />
              </div>
              <div>
                <Title level={2} className="mb-0">Gestión de Jerarquía Organizacional</Title>
                <Text type="secondary">Administra la estructura jerárquica, puestos y información laboral</Text>
              </div>
            </div>
            <Space>
              <Button
                type="primary"
                icon={<UsergroupAddOutlined />}
                onClick={() => {
                  setModalType('bulk');
                  setIsModalVisible(true);
                }}
              >
                Asignación Masiva
              </Button>
              <Button
                icon={<UserOutlined />}
                onClick={navigateToUsers}
              >
                Gestión de Usuarios
              </Button>
            </Space>
          </div>
          {/* Estadísticas principales */}
          <Row gutter={16} className="mb-6">
            <Col xs={24} sm={12} md={6}>
              <Card size="small">
                <Statistic
                  title="Total Empleados"
                  value={hierarchyStats.totalUsers}
                  prefix={<TeamOutlined />}
                  valueStyle={{ color: '#1890ff' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card size="small">
                <Statistic
                  title="Sin Jefe Directo"
                  value={hierarchyStats.usersWithoutManager}
                  prefix={<WarningOutlined />}
                  valueStyle={{ color: hierarchyStats.usersWithoutManager > 0 ? '#ff4d4f' : '#52c41a' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card size="small">
                <Statistic
                  title="Jefes Activos"
                  value={hierarchyStats.managerCount}
                  prefix={<TrophyOutlined />}
                  valueStyle={{ color: '#faad14' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card size="small">
                <Statistic
                  title="Cumpleaños del Mes"
                  value={hierarchyStats.upcomingBirthdays}
                  prefix={<GiftOutlined />}
                  valueStyle={{ color: '#eb2f96' }}
                />
              </Card>
            </Col>
          </Row>
          {/* Alertas */}
          {hierarchyStats.usersWithoutManager > 0 && (
            <Alert
              message={`${hierarchyStats.usersWithoutManager} empleados sin jefe directo`}
              description="Algunos empleados no tienen un jefe directo asignado"
              type="warning"
              showIcon
              closable
              className="mb-4"
            />
          )}
          {hierarchyStats.upcomingBirthdays > 0 && (
            <Alert
              message={`${hierarchyStats.upcomingBirthdays} cumpleaños este mes`}
              description="No olvides felicitar a tus compañeros"
              type="info"
              showIcon
              closable
              className="mb-4"
            />
          )}
        </div>

        {/* Tabs principales */}
        <Card>
          <Tabs activeKey={activeTab} onChange={setActiveTab} size="large">
            <TabPane
              tab={
                <span>
                  <UserOutlined />
                  Información de Empleados
                </span>
              }
              key="employee-info"
            >
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <Text strong className="text-lg">Lista Completa de Empleados</Text>
                  <Text type="secondary">
                    {activeUsers.length} activos de {hierarchyStats.totalUsers} total
                  </Text>
                </div>
                <Table
                  columns={employeeColumns}
                  dataSource={allUsers}
                  rowKey="id"
                  loading={loading}
                  scroll={{ x: 1400 }}
                  pagination={{
                    pageSize: 10,
                    showSizeChanger: true,
                    showQuickJumper: true,
                    showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} empleados`
                  }}
                  size="small"
                />
              </div>
            </TabPane>

            <TabPane
              tab={
                <span>
                  <BranchesOutlined />
                  Jerarquía Organizacional
                </span>
              }
              key="hierarchy"
            >
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <Text strong className="text-lg">Estructura Jerárquica</Text>
                  <Text type="secondary">
                    {hierarchyStats.usersWithAuxiliar} jefes con auxiliares
                  </Text>
                </div>
                {generateHierarchyTree().length > 0 ? (
                  <Card>
                    <Tree
                      showLine
                      showIcon={false}
                      defaultExpandAll
                      treeData={generateHierarchyTree()}
                      className="hierarchy-tree"
                    />
                  </Card>
                ) : (
                  <Empty
                    description="No hay estructura jerárquica definida"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                )}
                {usersWithoutManager.length > 0 && (
                  <Card title="Empleados sin Jefe Directo" className="mt-4">
                    <List
                      dataSource={usersWithoutManager}
                      renderItem={(user) => (
                        <List.Item
                          actions={[
                            <Button
                              key="assign"
                              size="small"
                              type="link"
                              onClick={() => {
                                setSelectedUser(user);
                                setModalType('assign');
                                form.setFieldsValue({ jefeDirectoId: user.jefeDirectoId });
                                setIsModalVisible(true);
                              }}
                            >
                              Asignar Jefe
                            </Button>
                          ]}
                        >
                          <List.Item.Meta
                            avatar={<UserAvatar photoUrl={user.photoUrl} nombre={user.nombre} size={32} />}
                            title={user.nombre}
                            description={
                              <div>
                                <Text type="secondary">{user.email}</Text>
                                <br />
                                <Tag color="blue">
                                  {puestos.find(p => p.id === user.idPuesto)
                                    ? getPositionName(puestos.find(p => p.id === user.idPuesto)!)
                                    : 'Sin puesto'}
                                </Tag>
                              </div>
                            }
                          />
                        </List.Item>
                      )}
                    />
                  </Card>
                )}
              </div>
            </TabPane>

            <TabPane
              tab={
                <span>
                  <SettingOutlined />
                  Gestión de Puestos
                </span>
              }
              key="positions"
            >
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <Text strong className="text-lg">Puestos de Trabajo</Text>
                  <Text type="secondary">
                    {hierarchyStats.orphanedPositions} puestos vacantes
                  </Text>
                </div>
                <Table
                  columns={positionColumns}
                  dataSource={puestos}
                  rowKey="id"
                  loading={loading}
                  pagination={{
                    pageSize: 15,
                    showSizeChanger: true
                  }}
                />
                {hierarchyStats.orphanedPositions > 0 && (
                  <Alert
                    message={`${hierarchyStats.orphanedPositions} puestos disponibles`}
                    description="Hay puestos sin empleado asignado"
                    type="info"
                    showIcon
                  />
                )}
              </div>
            </TabPane>

            <TabPane
              tab={
                <span>
                  <GiftOutlined />
                  Cumpleaños {upcomingBirthdaysUsers.length > 0 && (
                    <Badge count={upcomingBirthdaysUsers.length} size="small" />
                  )}
                </span>
              }
              key="birthdays"
            >
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <Text strong className="text-lg">Cumpleaños del Mes</Text>
                  <Text type="secondary">
                    {dayjs().format('MMMM YYYY')}
                  </Text>
                </div>
                {upcomingBirthdaysUsers.length > 0 ? (
                  <List
                    dataSource={upcomingBirthdaysUsers}
                    renderItem={(user) => {
                      const fechaNacimiento = user.fechaNacimiento && typeof user.fechaNacimiento === 'object' && 'toDate' in user.fechaNacimiento
                        ? user.fechaNacimiento.toDate()
                        : user.fechaNacimiento;
                      const isToday = dayjs(fechaNacimiento).format('MM-DD') === dayjs().format('MM-DD');
                      return (
                        <List.Item>
                          <List.Item.Meta
                            avatar={
                              <Badge dot={isToday} color="pink">
                                <UserAvatar photoUrl={user.photoUrl} nombre={user.nombre} size={40} />
                              </Badge>
                            }
                            title={
                              <div className="flex items-center space-x-2">
                                <span>{user.nombre}</span>
                                {isToday && <Tag color="pink">¡HOY!</Tag>}
                              </div>
                            }
                            description={
                              <div>
                                <div className="flex items-center space-x-4">
                                  <span>
                                    <CalendarOutlined className="mr-1" />
                                    {dayjs(fechaNacimiento).format('DD/MM/YYYY')}
                                  </span>
                                  <span>
                                    <MailOutlined className="mr-1" />
                                    {user.email}
                                  </span>
                                </div>
                                <div className="mt-1">
                                  <Tag color="blue">
                                    {puestos.find(p => p.id === user.idPuesto)
                                      ? getPositionName(puestos.find(p => p.id === user.idPuesto)!)
                                      : 'Sin puesto'}
                                  </Tag>
                                </div>
                              </div>
                            }
                          />
                        </List.Item>
                      );
                    }}
                  />
                ) : (
                  <Empty
                    description="No hay cumpleaños este mes"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                )}
              </div>
            </TabPane>
            <TabPane
              tab={
                <span>
                  <CalendarOutlined />
                  Vacaciones y Antigüedad
                  {/* Badge opcional si quieres mostrar empleados con vacaciones venciendo */}
                  {/* {vacacionesVenciendo > 0 && (
        <Badge count={vacacionesVenciendo} size="small" />
      )} */}
                </span>
              }
              key="vacations"
            >
              <VacationManagement />
            </TabPane>

// ESTRUCTURA COMPLETA DE TABS:
            <Tabs activeKey={activeTab} onChange={setActiveTab} size="large">
              <TabPane
                tab={<span><UserOutlined />Información de Empleados</span>}
                key="employee-info"
              >
                {/* Tu código actual */}
              </TabPane>

              <TabPane
                tab={<span><BranchesOutlined />Jerarquía Organizacional</span>}
                key="hierarchy"
              >
                {/* Tu código actual */}
              </TabPane>

              <TabPane
                tab={<span><SettingOutlined />Gestión de Puestos</span>}
                key="positions"
              >
                {/* Tu código actual */}
              </TabPane>

              <TabPane
                tab={<span><GiftOutlined />Cumpleaños {upcomingBirthdaysUsers.length > 0 && (<Badge count={upcomingBirthdaysUsers.length} size="small" />)}</span>}
                key="birthdays"
              >
                {/* Tu código actual */}
              </TabPane>

              {/* ⭐ NUEVO TAB DE VACACIONES */}
              <TabPane
                tab={
                  <span>
                    <CalendarOutlined />
                    Vacaciones y Antigüedad
                  </span>
                }
                key="vacations"
              >
                <VacationManagement />
              </TabPane>
              <TabPane
                tab={
                  <span>
                    <BarChartOutlined />
                    Estadísticas
                  </span>
                }
                key="stats"
              >
                <div className="space-y-6">
                  <div className="flex justify-between items-center">
                    <Text strong className="text-lg">Métricas del Equipo</Text>
                  </div>
                  <Row gutter={[16, 16]}>
                    <Col xs={24} sm={12} lg={8}>
                      <Card>
                        <Statistic
                          title="Total de Empleados"
                          value={hierarchyStats.totalUsers}
                          prefix={<TeamOutlined />}
                          suffix="personas"
                        />
                      </Card>
                    </Col>
                    <Col xs={24} sm={12} lg={8}>
                      <Card>
                        <Statistic
                          title="Empleados Activos"
                          value={hierarchyStats.activeUsers}
                          prefix={<CheckCircleOutlined />}
                          suffix="activos"
                          valueStyle={{ color: '#52c41a' }}
                        />
                      </Card>
                    </Col>
                    <Col xs={24} sm={12} lg={8}>
                      <Card>
                        <Statistic
                          title="Empleados Inactivos"
                          value={hierarchyStats.totalUsers - hierarchyStats.activeUsers}
                          prefix={<WarningOutlined />}
                          suffix="inactivos"
                          valueStyle={{ color: '#ff4d4f' }}
                        />
                      </Card>
                    </Col>
                    <Col xs={24} sm={12} lg={8}>
                      <Card>
                        <Statistic
                          title="Jefes con Auxiliares"
                          value={hierarchyStats.usersWithAuxiliar}
                          prefix={<TrophyOutlined />}
                          suffix="jefes"
                          valueStyle={{ color: '#faad14' }}
                        />
                      </Card>
                    </Col>
                    <Col xs={24} sm={12} lg={8}>
                      <Card>
                        <Statistic
                          title="Sin Jefe Directo"
                          value={hierarchyStats.usersWithoutManager}
                          prefix={<InfoCircleOutlined />}
                          suffix="empleados"
                          valueStyle={{ color: hierarchyStats.usersWithoutManager > 0 ? '#ff4d4f' : '#52c41a' }}
                        />
                      </Card>
                    </Col>
                    <Col xs={24} sm={12} lg={8}>
                      <Card>
                        <Statistic
                          title="Puestos Vacantes"
                          value={hierarchyStats.orphanedPositions}
                          prefix={<SettingOutlined />}
                          suffix="puestos"
                          valueStyle={{ color: '#1890ff' }}
                        />
                      </Card>
                    </Col>
                  </Row>
                  <Divider />
                  <Card title="Resumen por Roles">
                    <Row gutter={[16, 16]}>
                      {['admin', 'editor', 'usuario_campo', 'usuario'].map(role => {
                        const count = allUsers.filter(user => user.roles.includes(role)).length;
                        return (
                          <Col xs={24} sm={12} md={6} key={role}>
                            <Card size="small">
                              <Statistic
                                title={role === 'usuario_campo' ? 'Campo' : role}
                                value={count}
                                valueStyle={{
                                  color: getRoleBadgeColor([role]) === 'red' ? '#ff4d4f' :
                                    getRoleBadgeColor([role]) === 'orange' ? '#fa8c16' :
                                      getRoleBadgeColor([role]) === 'purple' ? '#722ed1' :
                                        '#52c41a'
                                }}
                              />
                            </Card>
                          </Col>
                        );
                      })}
                    </Row>
                  </Card>
                  <Card title="Ubicaciones Asignadas">
                    <List
                      dataSource={ubicaciones}
                      renderItem={(ubicacion) => {
                        const assignedCount = allUsers.filter(user =>
                          user.ubicacionesAsignadas?.includes(ubicacion.id)
                        ).length;
                        return (
                          <List.Item>
                            <List.Item.Meta
                              avatar={<EnvironmentOutlined style={{ fontSize: '24px', color: '#1890ff' }} />}
                              title={ubicacion.nombre}
                              description={`${assignedCount} empleados asignados`}
                            />
                            <div>
                              <Text strong>{assignedCount}</Text>
                              <Text type="secondary"> empleados</Text>
                            </div>
                          </List.Item>
                        );
                      }}
                    />
                  </Card>
                </div>
              </TabPane>
            </Tabs>
        </Card>

        {/* Modales */}
        <Modal
          title={
            <span>
              <UserAddOutlined /> Asignar Jefe - {selectedUser?.nombre}
            </span>
          }
          open={isModalVisible && modalType === 'assign'}
          onCancel={() => setIsModalVisible(false)}
          footer={null}
          width={600}
        >
          <Form form={form} onFinish={handleAssignManager} layout="vertical">
            <Alert
              message="Información del empleado"
              description={
                <div className="mt-2 space-y-2">
                  <div>
                    <Text strong>Email: </Text>
                    <Text>{selectedUser?.email}</Text>
                  </div>
                  <div>
                    <Text strong>Roles: </Text>
                    {selectedUser?.roles.map(role => (
                      <Tag key={role} color={getRoleBadgeColor(selectedUser.roles)}>
                        {role}
                      </Tag>
                    ))}
                  </div>
                  <div>
                    <Text strong>Puesto actual: </Text>
                    <Tag color="blue">
                      {puestos.find(p => p.id === selectedUser?.idPuesto)
                        ? getPositionName(puestos.find(p => p.id === selectedUser?.idPuesto)!)
                        : 'Sin puesto'}
                    </Tag>
                  </div>
                </div>
              }
              type="info"
              showIcon
              className="mb-4"
            />
            <Form.Item
              name="jefeDirectoId"
              label="Seleccionar Nuevo Jefe Directo"
              help="Deja vacío para remover el jefe actual"
            >
              <Select
                placeholder="Selecciona un jefe directo"
                allowClear
                showSearch
                filterOption={(input, option: any) =>
                  option?.children.props?.children[1]?.props?.children[0]?.props?.children?.toLowerCase().includes(input.toLowerCase())
                }
              >
                {allUsers
                  .filter(user => selectedUser && canBeManager(user.id, selectedUser.id))
                  .map(user => {
                    const position = puestos.find(p => p.id === user.idPuesto);
                    return (
                      <Option key={user.id} value={user.id}>
                        <div className="flex items-center space-x-2">
                          <UserAvatar photoUrl={user.photoUrl} nombre={user.nombre} size={24} />
                          <div>
                            <div>{user.nombre}</div>
                            <Text type="secondary" className="text-xs">
                              {position ? getPositionName(position) : 'Sin puesto'}
                            </Text>
                          </div>
                        </div>
                      </Option>
                    );
                  })}
              </Select>
            </Form.Item>
            <div className="flex justify-end space-x-2">
              <Button onClick={() => setIsModalVisible(false)}>
                Cancelar
              </Button>
              <Button type="primary" htmlType="submit" loading={hierarchyLoading}>
                Asignar Jefe
              </Button>
            </div>
          </Form>
        </Modal>

        <Modal
          title={
            <span>
              <IdcardOutlined /> Información Laboral - {selectedUser?.nombre}
            </span>
          }
          open={isModalVisible && modalType === 'edit-employee'}
          onCancel={() => setIsModalVisible(false)}
          footer={null}
          width={600}
        >
          <Form form={employeeForm} onFinish={handleUpdateEmployee} layout="vertical">
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="idPuesto" label="Puesto">
                  <Select placeholder="Seleccionar puesto" allowClear>
                    {puestos.map(puesto => (
                      <Option key={puesto.id} value={puesto.id}>
                        {getPositionName(puesto)}
                      </Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="fechaNacimiento" label="Fecha de Nacimiento">
                  <DatePicker placeholder="Seleccionar fecha" format="DD/MM/YYYY" className="w-full" />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="telefono" label="Teléfono">
                  <Input placeholder="Número de teléfono" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="direccion" label="Dirección">
                  <Input placeholder="Dirección completa" />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item>
                  <Select placeholder="Configuraciones especiales">
                    <Option value={false}>Retardo normal</Option>
                    <Option value={true}>Ignorar retardos</Option>
                  </Select>
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="esJefe" label="Rol Jerárquico">
                  <Select placeholder="Rol en la jerarquía">
                    <Option value={false}>Empleado</Option>
                    <Option value={true}>Jefe</Option>
                  </Select>
                </Form.Item>
              </Col>
            </Row>
            <div className="flex justify-end space-x-2">
              <Button onClick={() => setIsModalVisible(false)}>
                Cancelar
              </Button>
              <Button type="primary" htmlType="submit" loading={hierarchyLoading}>
                Actualizar Información
              </Button>
            </div>
          </Form>
        </Modal>

        <Modal
          title={
            <span>
              <TeamOutlined /> Asignación Masiva de Jefe
            </span>
          }
          open={isModalVisible && modalType === 'bulk'}
          onCancel={() => setIsModalVisible(false)}
          footer={null}
          width={700}
        >
          <Form form={bulkForm} onFinish={handleBulkAssign} layout="vertical">
            <Alert
              message="Asignación Masiva"
              description="Selecciona múltiples empleados y asígnales el mismo jefe directo"
              type="info"
              showIcon
              className="mb-4"
            />
            <Form.Item
              name="selectedUsers"
              label="Seleccionar Empleados"
              rules={[{ required: true, message: 'Selecciona al menos un empleado' }]}
            >
              <Select
                mode="multiple"
                placeholder="Selecciona empleados"
                showSearch
                filterOption={(input, option: any) =>
                  option?.children?.props?.children[1]?.props?.children?.props?.children?.toLowerCase().includes(input.toLowerCase())
                }
              >
                {allUsers.map(user => (
                  <Option key={user.id} value={user.id}>
                    <div className="flex items-center space-x-2">
                      <UserAvatar photoUrl={user.photoUrl} nombre={user.nombre} size={20} />
                      <div>
                        <span>{user.nombre}</span>
                        <Text type="secondary" className="ml-2">
                          ({puestos.find(p => p.id === user.idPuesto)
                            ? getPositionName(puestos.find(p => p.id === user.idPuesto)!)
                            : 'Sin puesto'})
                        </Text>
                      </div>
                    </div>
                  </Option>
                ))}
              </Select>
            </Form.Item>
            <Form.Item
              name="managerId"
              label="Nuevo Jefe Directo"
              rules={[{ required: true, message: 'Selecciona un jefe' }]}
            >
              <Select
                placeholder="Selecciona el jefe directo"
                showSearch
                filterOption={(input, option: any) =>
                  option?.children?.props?.children[1]?.props?.children[0]?.props?.children?.toLowerCase().includes(input.toLowerCase())
                }
              >
                {allUsers.map(user => {
                  const position = puestos.find(p => p.id === user.idPuesto);
                  return (
                    <Option key={user.id} value={user.id}>
                      <div className="flex items-center space-x-2">
                        <UserAvatar photoUrl={user.photoUrl} nombre={user.nombre} size={24} />
                        <div>
                          <div>{user.nombre}</div>
                          <Text type="secondary" className="text-xs">
                            {position ? getPositionName(position) : 'Sin puesto'}
                          </Text>
                        </div>
                      </div>
                    </Option>
                  );
                })}
              </Select>
            </Form.Item>
            <div className="flex justify-end space-x-2">
              <Button onClick={() => setIsModalVisible(false)}>
                Cancelar
              </Button>
              <Button type="primary" htmlType="submit" loading={hierarchyLoading}>
                Asignar Masivamente
              </Button>
            </div>
          </Form>
        </Modal>

        {/* Modal de horarios */}
        <UserLocationHorarioModal
          open={!!selectedUserForHorarios}
          selectedUser={selectedUserForHorarios}
          onClose={closeUserLocationHorarioModal}
          ubicaciones={ubicaciones}
          fetchUsers={fetchUsers}
        />

        {/* Modal de foto */}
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
      </div>
    </div>
  );
};

export default EnhancedHierarchyManagement;