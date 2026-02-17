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
  notification,
  Popconfirm,
  DatePicker,
  Statistic,
  Tooltip,
  Tabs,
} from 'antd';
import {
  TeamOutlined,
  EditOutlined,
  BranchesOutlined,
  UserAddOutlined,
  ApartmentOutlined,
  ClockCircleOutlined,
  GiftOutlined,
  IdcardOutlined,
  FileTextOutlined,
  WarningOutlined,
  UsergroupAddOutlined,
  PhoneOutlined,
  HomeOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { useUsersManagement, UserWithPuesto, Puesto } from '../../hooks/useUsers';
import { auth, db, doc, updateDoc, collection, getDocs, getDoc } from '../../services/firebaseConfig';
import UserLocationHorarioModal from '../../components/modals/UserLocationHorarioModal';
import PhotoUploadModal from '../../components/modals/PhotoUploadModal';
import UserAvatar from '../../components/cards/UserAvatar';
import UserSearch from '../../components/common/UserSearch';
import { Empresa } from '../../types/Empresa';
import SolicitudVacacionesPermisosForm from '../../components/vacation/SolicitudVacacionesPermisosForm';

const { Title, Text } = Typography;
const { Option } = Select;

// Opciones de Áreas/Direcciones
const AREA_DIRECCION_OPCIONES: string[] = [
  'MARKETING',
  'CAPITAL HUMANO',
  'FACTURACIÓN',
  'NÓMINA Y AFILIACIÓN',
  'CONTABILIDAD COMERCIAL',
  'CONTABILIDAD MUNICIPAL',
  'COWORKING E INMOBILIARIA',
  'ADMINISTRACIÓN',
  'INVENTARIOS',
  'SISTEMAS',
  'DIRECCIÓN GENERAL',
  'DIRECCIÓN MUNICIPAL',
  'DIRECCIÓN DE SERVICIOS EMPRESARIALES',
  'DIRECCIÓN FINANCIERA',
];

const EmployeeControlPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    allUsers,
    puestos,
    ubicaciones,
    loading,
    modalLoading,
    fetchUsers,
    clearCacheAndReload,
    updateUser,
    selectedUserForHorarios,
    selectedUserForPhoto,
    openUserLocationHorarioModal,
    closeUserLocationHorarioModal,
    openPhotoModal,
    closePhotoModal,
    handleUploadPhoto,
  } = useUsersManagement();

  const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'assign' | 'bulk' | 'position' | 'edit-employee'>('assign');
  const [form] = Form.useForm();
  const [bulkForm] = Form.useForm();
  const [employeeForm] = Form.useForm();
  const [hierarchyLoading, setHierarchyLoading] = useState(false);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [loadingEmpresas, setLoadingEmpresas] = useState(false);
  // Asignación masiva de empresa
  const [bulkCompanyForm] = Form.useForm();
  const [isBulkCompanyModalVisible, setIsBulkCompanyModalVisible] = useState(false);
  const [bulkCompanyLoading, setBulkCompanyLoading] = useState(false);
  // Asignación masiva de Área/Dirección
  const [bulkAreaForm] = Form.useForm();
  const [isBulkAreaModalVisible, setIsBulkAreaModalVisible] = useState(false);
  const [bulkAreaLoading, setBulkAreaLoading] = useState(false);
  // Estado para el buscador de empleados
  const [searchTerm, setSearchTerm] = useState('');
  const [isEmployeeEditMode, setIsEmployeeEditMode] = useState(false);
  const [isRRHHOAdmin, setIsRRHHOAdmin] = useState(false);
  const [isCreateSolicitudVisible, setIsCreateSolicitudVisible] = useState(false);
  const [selectedUserForSolicitud, setSelectedUserForSolicitud] = useState<UserWithPuesto | null>(null);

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

  // Cargar empresas para selector de compañía
  useEffect(() => {
    const cargarEmpresas = async () => {
      setLoadingEmpresas(true);
      try {
        const snap = await getDocs(collection(db, 'empresas'));
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Empresa[];
        setEmpresas(list);
      } catch (e) {
        console.error('Error cargando empresas:', e);
      } finally {
        setLoadingEmpresas(false);
      }
    };
    cargarEmpresas();
  }, []);

  useEffect(() => {
    fetchUsers();
    const loadMyRole = async () => {
      try {
        const uid = auth.currentUser?.uid;
        if (!uid) {
          setIsRRHHOAdmin(false);
          return;
        }
        const snap = await getDoc(doc(db, 'usuarios', uid));
        const data: any = snap.exists() ? snap.data() : null;
        const rawRoles = data?.roles;
        const roles = Array.isArray(rawRoles) ? rawRoles : (rawRoles ? [rawRoles] : []);
        const norm = roles.map((r: any) => (r || '').toString().toLowerCase());
        const esRRHH = norm.some((r: string) => r.includes('rrhh') || r.includes('recursos_humanos') || r.includes('recursos humanos'));
        const esAdmin = norm.some((r: string) => r === 'admin' || r === 'administrador' || r === 'administracion' || r === 'administración');
        setIsRRHHOAdmin(esRRHH || esAdmin);
      } catch {
        setIsRRHHOAdmin(false);
      }
    };
    loadMyRole();
  }, []);

  // Asignación masiva de empresa (sobrescribe a todos los seleccionados)
  const handleBulkAssignCompany = async (values: any) => {
    const { selectedUsers, empresaId } = values as { selectedUsers: string[]; empresaId?: string | null };
    if (!selectedUsers || selectedUsers.length === 0) {
      notification.error({ message: 'Selecciona empleados', description: 'Debes seleccionar al menos un empleado' });
      return;
    }
    setBulkCompanyLoading(true);
    try {
      const selectedEmpresa = empresaId ? empresas.find(e => e.id === empresaId) : null;
      for (const userId of selectedUsers) {
        const updates: Partial<UserWithPuesto> = {};
        (updates as any).empresaId = empresaId ?? null;
        if (empresaId) {
          (updates as any).empresaNombre = selectedEmpresa?.nombre;
          if ((updates as any).empresaNombre === undefined) {
            delete (updates as any).empresaNombre;
          }
        } else {
          (updates as any).empresaNombre = null;
        }
        await updateUserInFirebase(userId, updates);
      }

      notification.success({
        message: 'Asignación masiva de empresa completada',
        description: `${selectedUsers.length} empleados actualizados${empresaId ? ` a "${empresas.find(e => e.id === empresaId)?.nombre || empresaId}"` : ' sin empresa'}`
      });

      setIsBulkCompanyModalVisible(false);
      bulkCompanyForm.resetFields();
      await clearCacheAndReload();
    } catch (error) {
      console.error('Error en asignación masiva de empresa:', error);
      notification.error({ message: 'Error', description: 'No se pudo completar la asignación masiva de empresa' });
    } finally {
      setBulkCompanyLoading(false);
    }
  };

  // Asignación masiva de Área/Dirección
  const handleBulkAssignAreaDireccion = async (values: any) => {
    const { selectedUsers, areaDireccion } = values as { selectedUsers: string[]; areaDireccion?: string | null };
    if (!selectedUsers || selectedUsers.length === 0) {
      notification.error({ message: 'Selecciona empleados', description: 'Debes seleccionar al menos un empleado' });
      return;
    }
    setBulkAreaLoading(true);
    try {
      for (const userId of selectedUsers) {
        const updates: Partial<UserWithPuesto> = {};
        (updates as any).areaDireccion = areaDireccion ?? null;
        await updateUserInFirebase(userId, updates);
      }

      notification.success({
        message: 'Asignación masiva de área/dirección completada',
        description: `${selectedUsers.length} empleados actualizados${areaDireccion ? ` a "${areaDireccion}"` : ' sin área/dirección'}`
      });

      setIsBulkAreaModalVisible(false);
      bulkAreaForm.resetFields();
      await clearCacheAndReload();
    } catch (error) {
      console.error('Error en asignación masiva de área/dirección:', error);
      notification.error({ message: 'Error', description: 'No se pudo completar la asignación masiva de área/dirección' });
    } finally {
      setBulkAreaLoading(false);
    }
  };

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

    console.log('📊 Estadísticas actualizadas:', {
      totalUsers,
      usersWithoutManager,
      usersWithAuxiliar,
      orphanedPositions,
      upcomingBirthdays,
      activeUsers,
      managerCount
    });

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

      await updateUser(selectedUser.id, {
        jefeDirectoId: values.jefeDirectoId || null,
      });

      if (values.jefeDirectoId) {
        const manager = allUsers.find(u => u.id === values.jefeDirectoId);
        if (manager && !manager.esJefe) {
          await updateUser(values.jefeDirectoId, { esJefe: true });
        }
      }

      notification.success({
        message: 'Jefe asignado correctamente',
        description: `${selectedUser.nombre} ahora reporta a ${values.jefeDirectoId ? allUsers.find(u => u.id === values.jefeDirectoId)?.nombre : 'nadie'}`
      });

      setIsModalVisible(false);
      form.resetFields();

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
      const selectedEmpresa = empresas.find(e => e.id === values.empresaId);
      const updates: Partial<UserWithPuesto> = {};

      if (values.idPuesto !== undefined) {
        (updates as any).idPuesto = values.idPuesto;
      }

      if (values.areaDireccion !== undefined) {
        (updates as any).areaDireccion = values.areaDireccion || null;
      }

      if (values.fechaNacimiento !== undefined) {
        (updates as any).fechaNacimiento = values.fechaNacimiento ? values.fechaNacimiento.toDate() : null;
      }

      if (values.ignorarRetardo !== undefined) {
        (updates as any).ignorarRetardo = !!values.ignorarRetardo;
      }

      if (values.esJefe !== undefined) {
        (updates as any).esJefe = !!values.esJefe;
      }

      // Asignación de empresa: sincronizar id y nombre denormalizado
      if (values.empresaId !== undefined) {
        const empresaId = values.empresaId || null; // permite null para limpiar
        (updates as any).empresaId = empresaId as any;
        (updates as any).empresaNombre = selectedEmpresa ? selectedEmpresa.nombre : (empresaId === null ? null as any : undefined);
        // Si empresaNombre queda undefined, no lo incluimos
        if ((updates as any).empresaNombre === undefined) {
          delete (updates as any).empresaNombre;
        }
      }

      // Número de colaborador (simple)
      if (values.numeroColaboradorActual !== undefined) {
        (updates as any).numeroColaboradorActual = values.numeroColaboradorActual || null;
      }

      await updateUser(selectedUser.id, updates);

      notification.success({
        message: 'Información actualizada',
        description: `Los datos laborales de ${selectedUser.nombre} han sido actualizados`
      });

      setIsModalVisible(false);
      employeeForm.resetFields();

    } catch (error) {
      console.error('Error en handleUpdateEmployee:', error);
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
      await updateUser(userId, { jefeDirectoId: null });
      const user = allUsers.find(u => u.id === userId);
      notification.success({
        message: 'Jefe removido',
        description: `${user?.nombre} ya no tiene jefe directo asignado`
      });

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

  // Columnas para información completa del empleado
  const employeeColumns = [
    {
      title: 'Número',
      key: 'numeroColaboradorActual',
      width: 100,
      align: 'center' as const,
      render: (record: UserWithPuesto) => (
        <span>{(record as any).numeroColaboradorActual || '-'}</span>
      ),
    },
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
      ellipsis: true as const,
      render: (record: UserWithPuesto) => {
        const position = puestos.find(p => p.id === record.idPuesto);
        return (
          <div>
            <Tooltip title={position ? getPositionName(position) : 'Sin puesto'}>
              <Tag
                color="blue"
                className="mb-1"
                style={{
                  maxWidth: 160,
                  display: 'inline-block',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  verticalAlign: 'bottom',
                }}
              >
                {position ? getPositionName(position) : 'Sin puesto'}
              </Tag>
            </Tooltip>
          </div>
        );
      },
    },
    {
      title: 'Área / Dirección',
      key: 'areaDireccion',
      width: 220,
      ellipsis: true as const,
      render: (record: UserWithPuesto) => {
        const area = (record as any).areaDireccion as string | undefined;
        return area ? (
          <Tooltip title={area}>
            <Tag
              color="purple"
              style={{
                maxWidth: 200,
                display: 'inline-block',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                verticalAlign: 'bottom',
              }}
            >
              {area}
            </Tag>
          </Tooltip>
        ) : (
          <Tag color="default">Sin área</Tag>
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
      title: 'Empresa',
      key: 'empresa',
      width: 200,
      ellipsis: true as const,
      render: (record: UserWithPuesto) => {
        const empresaId = (record as any).empresaId as string | undefined | null;
        const empresaNombre = (record as any).empresaNombre as string | undefined;
        const empresa = empresaNombre
          || (empresaId ? empresas.find(e => e.id === empresaId)?.nombre : undefined)
          || (empresaId ?? undefined);
        return (
          <div className="space-y-1">
            {empresa ? (
              <Tooltip title={empresa}>
                <Tag
                  color="cyan"
                  style={{
                    maxWidth: 180,
                    display: 'inline-block',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    verticalAlign: 'bottom',
                  }}
                >
                  {empresa}
                </Tag>
              </Tooltip>
            ) : (
              <Tag color="orange">Sin empresa</Tag>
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
          {isRRHHOAdmin && (
            <Button
              size="small"
              onClick={() => {
                setSelectedUserForSolicitud(record);
                setIsCreateSolicitudVisible(true);
              }}
              title="Crear solicitud (RRHH)"
            >
              Crear solicitud
            </Button>
          )}
          <Button
            size="small"
            icon={<FileTextOutlined />}
            onClick={() => navigate(`/dashboard/employee-control/${record.id}/documentos`)}
            title="Documentos"
          >
            Docs
          </Button>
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
              setIsEmployeeEditMode(false);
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
                empresaId: (record as any).empresaId || undefined,
                numeroColaboradorActual: (record as any).numeroColaboradorActual || undefined,
                areaDireccion: (record as any).areaDireccion || undefined,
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

  // Función para filtrar usuarios basado en el término de búsqueda
  const filterUsers = (users: UserWithPuesto[], searchTerm: string): UserWithPuesto[] => {
    if (!searchTerm.trim()) return users;
    
    const term = searchTerm.toLowerCase().trim();
    return users.filter(user => {
      const position = puestos.find(p => p.id === user.idPuesto);
      const positionName = position ? getPositionName(position) : '';
      const areaDireccion = (user as any).areaDireccion as string | undefined;
      const empresaNombre = (user as any).empresaNombre as string | undefined;
      const numeroColaborador = (user as any).numeroColaboradorActual || '';
      
      return (
        user.nombre.toLowerCase().includes(term) ||
        (user.email && user.email.toLowerCase().includes(term)) ||
        positionName.toLowerCase().includes(term) ||
        (areaDireccion || '').toLowerCase().includes(term) ||
        (empresaNombre || '').toLowerCase().includes(term) ||
        numeroColaborador.toString().toLowerCase().includes(term) ||
        user.roles.some(role => role.toLowerCase().includes(term))
      );
    });
  };

  const activeUsers = allUsers.filter(u => !u.disabled);

  // Aplicar filtro de búsqueda a los usuarios
  const filteredUsers = filterUsers(activeUsers, searchTerm);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-full mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center shadow-md">
                <TeamOutlined className="text-2xl text-white" />
              </div>
              <div>
                <Title level={3} className="!mb-0 text-slate-900">Control de Empleados</Title>
                <Text type="secondary">Gestión centralizada de colaboradores</Text>
              </div>
            </div>
          </div>
          <Row gutter={[16, 16]}>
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
                  prefix={<TeamOutlined />}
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

        {/* Información de Empleados */}
        <Card>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <Text strong className="text-lg">Lista Completa de Empleados</Text>
                <br />
                <Text type="secondary">
                  {searchTerm ? `${filteredUsers.length} encontrados` : `${activeUsers.length} activos`} de {hierarchyStats.totalUsers} total
                </Text>
              </div>
              <Space>
                <Button
                  onClick={() => {
                    setModalType('bulk');
                    setIsModalVisible(true);
                  }}
                  icon={<UsergroupAddOutlined />}
                >
                  Asignación Masiva Jefe
                </Button>
                <Button
                  type="primary"
                  onClick={() => setIsBulkCompanyModalVisible(true)}
                  icon={<ApartmentOutlined />}
                >
                  Asignación Masiva Empresa
                </Button>
                <Button
                  onClick={() => setIsBulkAreaModalVisible(true)}
                  icon={<BranchesOutlined />}
                >
                  Asignación Masiva Área/Dirección
                </Button>
              </Space>
            </div>
            
            {/* Buscador de empleados */}
            <div className="mb-4">
              <UserSearch
                users={allUsers}
                onSearch={setSearchTerm}
                placeholder="Buscar empleado por nombre, email, puesto, área, empresa o número..."
                className="max-w-md"
              />
            </div>

            <Table
              columns={employeeColumns}
              dataSource={filteredUsers}
              rowKey="id"
              loading={loading}
              scroll={{ x: 1600 }}
              tableLayout="fixed"
              pagination={{
                pageSize: 10,
                showSizeChanger: true,
                showQuickJumper: true,
                showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} empleados`
              }}
              size="small"
            />
          </div>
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
                {activeUsers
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
              <BranchesOutlined /> Asignación Masiva de Área/Dirección
            </span>
          }
          open={isBulkAreaModalVisible}
          onCancel={() => setIsBulkAreaModalVisible(false)}
          footer={null}
          width={700}
        >
          <Form form={bulkAreaForm} onFinish={handleBulkAssignAreaDireccion} layout="vertical">
            <Alert
              message="Asignación Masiva de Área/Dirección"
              description="Selecciona empleados y el Área/Dirección a asignar. Puedes dejar vacío para limpiar la asignación."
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
                  option?.children?.props?.children?.[1]?.props?.children?.toLowerCase?.().includes(input.toLowerCase())
                }
              >
                {activeUsers.map(user => (
                  <Select.Option key={user.id} value={user.id}>
                    <div className="flex items-center space-x-2">
                      <UserAvatar photoUrl={user.photoUrl} nombre={user.nombre} size={20} />
                      <div>
                        <span>{user.nombre}</span>
                        <Text type="secondary" className="ml-2">{user.email}</Text>
                      </div>
                    </div>
                  </Select.Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item name="areaDireccion" label="Área/Dirección (opcional)">
              <Select
                placeholder="Seleccionar Área/Dirección"
                allowClear
                showSearch
                filterOption={(input, option) =>
                  (typeof option?.children === 'string' ? (option.children as string) : '')
                    .toLowerCase()
                    .includes(input.toLowerCase())
                }
              >
                {AREA_DIRECCION_OPCIONES.map(area => (
                  <Option key={area} value={area}>{area}</Option>
                ))}
              </Select>
            </Form.Item>

            <div className="flex justify-end space-x-2">
              <Button onClick={() => setIsBulkAreaModalVisible(false)}>
                Cancelar
              </Button>
              <Button type="primary" htmlType="submit" loading={bulkAreaLoading}>
                Asignar Área/Dirección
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
          width={760}
          centered
          destroyOnClose
          maskClosable
          footer={null}
        >
          {/* Header con avatar y resumen */}
          <div className="flex items-center gap-3 mb-3">
            <UserAvatar photoUrl={selectedUser?.photoUrl} nombre={selectedUser?.nombre || ''} size={42} />
            <div className="leading-tight">
              <div className="font-medium">{selectedUser?.nombre}</div>
              <div className="text-xs text-gray-500">
                {(() => {
                  const position = puestos.find(p => p.id === selectedUser?.idPuesto);
                  return position ? getPositionName(position) : 'Sin puesto';
                })()}
                {' · '}
                {(() => {
                  const empId = (selectedUser as any)?.empresaId as string | undefined | null;
                  const empNombre = (selectedUser as any)?.empresaNombre as string | undefined;
                  return empNombre || (empId ? (empresas.find(e => e.id === empId)?.nombre || empId) : 'Sin empresa');
                })()}
              </div>
            </div>
          </div>

          <Form form={employeeForm} onFinish={handleUpdateEmployee} layout="vertical" size="middle">
            <Tabs
              defaultActiveKey="info"
              items={[
                {
                  key: 'info',
                  label: 'Información',
                  children: (
                    <>
                      <Divider orientation="left">Datos laborales</Divider>
                      <Row gutter={16}>
                        <Col span={12}>
                          <Form.Item name="empresaId" label="Empresa" tooltip="Empresa donde labora el colaborador">
                            <Select
                              placeholder="Seleccionar empresa"
                              allowClear
                              loading={loadingEmpresas}
                              showSearch
                              filterOption={(input, option) =>
                                (typeof option?.children === 'string'
                                  ? (option.children as string)
                                  : '')
                                  .toLowerCase()
                                  .includes(input.toLowerCase())
                              }
                              disabled={!isEmployeeEditMode}
                            >
                              {empresas.map(emp => (
                                <Select.Option key={emp.id} value={emp.id}>{emp.nombre}</Select.Option>
                              ))}
                            </Select>
                          </Form.Item>
                        </Col>
                        <Col span={12}>
                          <Form.Item name="idPuesto" label="Puesto" tooltip="Puesto actual del colaborador">
                            <Select
                              placeholder="Seleccionar puesto"
                              allowClear
                              showSearch
                              optionFilterProp="children"
                              disabled={!isEmployeeEditMode}
                            >
                              {puestos.map(puesto => (
                                <Option key={puesto.id} value={puesto.id}>
                                  {getPositionName(puesto)}
                                </Option>
                              ))}
                            </Select>
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={16}>
                        <Col span={24}>
                          <Form.Item name="areaDireccion" label="Área / Dirección" tooltip="Dirección o área a la que pertenece">
                            <Select
                              placeholder="Seleccionar área/dirección"
                              allowClear
                              showSearch
                              optionFilterProp="children"
                              disabled={!isEmployeeEditMode}
                            >
                              {AREA_DIRECCION_OPCIONES.map((area: string) => (
                                <Option key={area} value={area}>{area}</Option>
                              ))}
                            </Select>
                          </Form.Item>
                        </Col>
                      </Row>

                      <Divider orientation="left">Número de colaborador</Divider>
                      <Row gutter={16}>
                        <Col span={12}>
                          <Form.Item
                            name="numeroColaboradorActual"
                            label="Número actual"
                            extra="Si no aplica, deja este campo vacío"
                            tooltip="Identificador interno del colaborador"
                          >
                            <Input placeholder="Ej. 12345" allowClear disabled={!isEmployeeEditMode} />
                          </Form.Item>
                        </Col>
                        <Col span={12}>
                          <Form.Item name="esJefe" label="Rol Jerárquico" tooltip="Define si el colaborador es jefe">
                            <Select placeholder="Rol en la jerarquía" allowClear disabled={!isEmployeeEditMode}>
                              <Option value={false}>Empleado</Option>
                              <Option value={true}>Jefe</Option>
                            </Select>
                          </Form.Item>
                        </Col>
                      </Row>

                      <Divider orientation="left">Contacto</Divider>
                      <Row gutter={16}>
                        <Col span={12}>
                          <Form.Item name="telefono" label="Teléfono" tooltip="Teléfono de contacto">
                            <Input
                              placeholder="Número de teléfono"
                              allowClear
                              prefix={<PhoneOutlined />}
                              disabled={!isEmployeeEditMode}
                            />
                          </Form.Item>
                        </Col>
                        <Col span={12}>
                          <Form.Item name="direccion" label="Dirección" tooltip="Dirección del colaborador">
                            <Input
                              placeholder="Dirección completa"
                              allowClear
                              prefix={<HomeOutlined />}
                              disabled={!isEmployeeEditMode}
                            />
                          </Form.Item>
                        </Col>
                      </Row>

                      <Divider orientation="left">Configuración</Divider>
                      <Row gutter={16}>
                        <Col span={12}>
                          <Form.Item name="fechaNacimiento" label="Fecha de Nacimiento" tooltip="Usada para reportes y cumpleaños">
                            <DatePicker
                              placeholder="Seleccionar fecha"
                              format="DD/MM/YYYY"
                              className="w-full"
                              disabled={!isEmployeeEditMode}
                            />
                          </Form.Item>
                        </Col>
                        <Col span={12}>
                          <Form.Item name="ignorarRetardo" label="Configuraciones especiales" tooltip="Permite ignorar retardos en asistencia">
                            <Select placeholder="Retardo" allowClear disabled={!isEmployeeEditMode}>
                              <Option value={false}>Retardo normal</Option>
                              <Option value={true}>Ignorar retardos</Option>
                            </Select>
                          </Form.Item>
                        </Col>
                      </Row>
                    </>
                  ),
                },
              ]}
            />

            <div className="mt-4 flex justify-end gap-2">
              {!isEmployeeEditMode ? (
                <>
                  <Button onClick={() => setIsModalVisible(false)}>Cerrar</Button>
                  <Button
                    type="primary"
                    onClick={() => setIsEmployeeEditMode(true)}
                    disabled={!selectedUser}
                  >
                    Editar
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    onClick={() => {
                      if (selectedUser) {
                        employeeForm.setFieldsValue({
                          idPuesto: selectedUser.idPuesto,
                          fechaNacimiento: selectedUser.fechaNacimiento
                            ? dayjs(
                                typeof selectedUser.fechaNacimiento === 'object' &&
                                'toDate' in selectedUser.fechaNacimiento
                                  ? selectedUser.fechaNacimiento.toDate()
                                  : selectedUser.fechaNacimiento
                              )
                            : null,
                          ignorarRetardo: selectedUser.ignorarRetardo || false,
                          esJefe: selectedUser.esJefe || false,
                          empresaId: (selectedUser as any).empresaId || undefined,
                          numeroColaboradorActual: (selectedUser as any).numeroColaboradorActual || undefined,
                          areaDireccion: (selectedUser as any).areaDireccion || undefined,
                          telefono: (selectedUser as any).telefono || undefined,
                          direccion: (selectedUser as any).direccion || undefined,
                        });
                      }
                      setIsEmployeeEditMode(false);
                    }}
                    disabled={hierarchyLoading}
                  >
                    Cancelar cambios
                  </Button>
                  <Button
                    type="primary"
                    loading={hierarchyLoading}
                    onClick={() => employeeForm.submit()}
                  >
                    Guardar
                  </Button>
                </>
              )}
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
                {activeUsers.map(user => (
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
                {activeUsers.map(user => {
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

        <Modal
          title={
            <span>
              <ApartmentOutlined /> Asignación Masiva de Empresa
            </span>
          }
          open={isBulkCompanyModalVisible}
          onCancel={() => setIsBulkCompanyModalVisible(false)}
          footer={null}
          width={700}
       >
          <Form form={bulkCompanyForm} onFinish={handleBulkAssignCompany} layout="vertical">
            <Alert
              message="Asignación Masiva de Empresa"
              description="Selecciona empleados y la empresa a asignar. Puedes dejar la empresa vacía para limpiar la asignación."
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
                  option?.children?.props?.children?.[1]?.props?.children?.toLowerCase?.().includes(input.toLowerCase())
                }
              >
                {activeUsers.map(user => (
                  <Select.Option key={user.id} value={user.id}>
                    <div className="flex items-center space-x-2">
                      <UserAvatar photoUrl={user.photoUrl} nombre={user.nombre} size={20} />
                      <div>
                        <span>{user.nombre}</span>
                        <Text type="secondary" className="ml-2">{user.email}</Text>
                      </div>
                    </div>
                  </Select.Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item name="empresaId" label="Empresa (opcional)">
              <Select
                placeholder="Seleccionar empresa"
                allowClear
                loading={loadingEmpresas}
                showSearch
                filterOption={(input, option) =>
                  (typeof option?.children === 'string' ? (option.children as string) : '')
                    .toLowerCase()
                    .includes(input.toLowerCase())
                }
              >
                {empresas.map(emp => (
                  <Option key={emp.id} value={emp.id}>{emp.nombre}</Option>
                ))}
              </Select>
            </Form.Item>

            <div className="flex justify-end space-x-2">
              <Button onClick={() => setIsBulkCompanyModalVisible(false)}>
                Cancelar
              </Button>
              <Button type="primary" htmlType="submit" loading={bulkCompanyLoading}>
                Asignar Empresa
              </Button>
            </div>
          </Form>
        </Modal>

        {/* Modal de horarios */}
        <UserLocationHorarioModal
          open={!!selectedUserForHorarios}
          onClose={closeUserLocationHorarioModal}
          selectedUser={selectedUserForHorarios as any}
          ubicaciones={ubicaciones as any}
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

        <SolicitudVacacionesPermisosForm
          visible={isCreateSolicitudVisible}
          onClose={() => {
            setIsCreateSolicitudVisible(false);
            setSelectedUserForSolicitud(null);
          }}
          onSuccess={() => {
            setIsCreateSolicitudVisible(false);
            setSelectedUserForSolicitud(null);
          }}
          usuarioNombre={selectedUserForSolicitud?.nombre || ''}
          empleadoId={selectedUserForSolicitud?.id}
          empleadoNombre={selectedUserForSolicitud?.nombre}
          modoRRHH
        />
      </div>
    </div>
  );
};

export default EmployeeControlPage;