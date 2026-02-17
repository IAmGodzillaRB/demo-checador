// src/components/pages/VacationManagement.tsx (MODIFICADO - con modal de creación)
import React, { useState } from 'react';
import {
    Card,
    Form,
    Input,
    Button,
    Modal,
    Table,
    Space,
    Typography,
    Tag,
    Alert,
    Row,
    Col,
    DatePicker,
    Statistic,
    List,
    Popconfirm,
    Tabs,
    Select
} from 'antd';
import {
    CalendarOutlined,
    ClockCircleOutlined,
    ExclamationCircleOutlined,
    PlusOutlined,
    EyeOutlined,
    EditOutlined,
    DeleteOutlined,
    HistoryOutlined,
    CheckCircleOutlined,
    WarningOutlined,
    UserOutlined,
    SettingOutlined,
    FilterOutlined,
    CalculatorOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';
import { useVacationManagement } from '../../hooks/useVacationManagement';
import UserAvatar from '../../components/cards/UserAvatar';
import UserSearch from '../../components/common/UserSearch';
import EditSeniorityModal from '../../components/modals/forms/EditSeniorityModal';
import VacationBalanceManager from '../../components/vacation/VacationBalanceManager';
import AdjustBalanceModal from '../../components/modals/AdjustBalanceModal';
import CreateBalanceModal from '../../components/modals/CreateBalanceModal';

const { TextArea } = Input;
const { Text } = Typography;
const { RangePicker } = DatePicker;
const { TabPane } = Tabs;
const { Option } = Select;

const VacationManagement: React.FC = () => {
    const {
        allUsers,
        loading: usersLoading,
        updateUserLocally,
        currentUser
        updateUser,
    } = useUsersManagement();

    const {
        loading: vacationLoading,
        balancesLoading,
        vacationBalances,
        addVacationRecord,
        deleteVacationRecord,
        ajustarSaldoVacaciones,
        procesarVencimientos,
        getUserBalances,
        getUserActiveBalance,
        getDiasDisponiblesActuales,
        getDiasVencidosTotal,
        requiresBalanceCreation,
        calcularAntiguedad,
        calcularDiasVacaciones,
        calcularVacacionesTomadas,
        calcularFechaVencimientoVacaciones,
        getUltimoRegistroVacaciones,
        getUserVacationRecords,
        calculateVacationStats,
        filterUsers,
        loadVacationBalances,
        createUserBalance,
        validateBalanceCreation,
        canTakeVacation
    } = useVacationManagement();

    // Estados principales
    const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
    const [modalType, setModalType] = useState<'add-vacation' | 'view-history' | 'manage-balance' | 'create-balance'>('add-vacation');
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [isSeniorityModalVisible, setIsSeniorityModalVisible] = useState(false);
    const [isAdjustBalanceModalVisible, setIsAdjustBalanceModalVisible] = useState(false);
    const [userForSeniority, setUserForSeniority] = useState<UserWithPuesto | null>(null);
    const [selectedBalance, setSelectedBalance] = useState<any>(null);
    const [filtroVacaciones, setFiltroVacaciones] = useState<'todos' | 'vencen_pronto' | 'disponibles' | 'sin_tomar'>('todos');
    const [searchTerm, setSearchTerm] = useState<string>('');

    // Forms
    const [vacationForm] = Form.useForm();

    // Estadísticas calculadas
    const vacationStats = calculateVacationStats(allUsers);

    // Handlers
    const handleAddVacation = async (values: any) => {
        if (!selectedUser) return;

        try {
            const [fechaInicio, fechaFin] = values.fechas;
            const diasTomados = fechaFin.diff(fechaInicio, 'days') + 1;

            // Verificar con la nueva función de validación
            const validation = canTakeVacation(selectedUser.id, diasTomados);
            if (!validation.canTake) {
                Modal.error({
                    title: 'No se pueden tomar las vacaciones',
                    content: (
                        <ul>
                            {validation.reasons.map((reason, index) => (
                                <li key={index}>{reason}</li>
                            ))}
                        </ul>
                    )
                });
                return;
            }

            const newRecord = {
                userId: selectedUser.id,
                fechaInicio: fechaInicio.toDate(),
                fechaFin: fechaFin.toDate(),
                diasTomados,
                tipo: 'vacaciones' as const,
                observaciones: values.observaciones || '',
                status: 'aprobado' as const
            };

            await addVacationRecord(newRecord);
            setIsModalVisible(false);
            vacationForm.resetFields();
            setSelectedUser(null);
        } catch (error) {
            console.error('Error in handleAddVacation:', error);
        }
    };

    const handleEditSeniority = (user: UserWithPuesto) => {
        setUserForSeniority(user);
        setIsSeniorityModalVisible(true);
    };

    const handleSenioritySuccess = async (updatedUser: UserWithPuesto) => {
        updateUserLocally(updatedUser);
    };

    const handleDeleteVacationRecord = async (recordId: string) => {
        try {
            await deleteVacationRecord(recordId);
        } catch (error) {
            console.error('Error deleting record:', error);
        }
    };

    const handleAdjustBalance = (user: UserWithPuesto) => {
        const activeBalance = getUserActiveBalance(user.id);
        if (!activeBalance) {
            Modal.info({
                title: 'Sin balance activo',
                content: 'Este empleado no tiene un balance de vacaciones activo.'
            });
            return;
        }
        setSelectedUser(user);
        setSelectedBalance(activeBalance);
        setIsAdjustBalanceModalVisible(true);
    };

    const handleAdjustBalanceSuccess = async (ajuste: any) => {
        if (!selectedBalance?.id) return;
        await ajustarSaldoVacaciones(selectedBalance.id, ajuste, currentUser?.id || '');
        setIsAdjustBalanceModalVisible(false);
        setSelectedBalance(null);
        setSelectedUser(null);
    };

    // NUEVO: Handler para crear balance
    const handleCreateBalance = (user: UserWithPuesto) => {
        const validation = validateBalanceCreation(user.id);
        if (!validation.canCreate) {
            Modal.warning({
                title: 'No se puede crear balance',
                content: (
                    <ul>
                        {validation.reasons.map((reason, index) => (
                            <li key={index}>{reason}</li>
                        ))}
                    </ul>
                )
            });
            return;
        }

        setSelectedUser(user);
        setModalType('create-balance');
        setIsModalVisible(true);
    };

    // NUEVO: Handler para guardar balance creado
    const handleCreateBalanceSuccess = async (balanceData: any) => {
        try {
            await createUserBalance(balanceData);
            setIsModalVisible(false);
            setSelectedUser(null);
        } catch (error) {
            console.error('Error creating balance:', error);
        }
    };

    const handleProcessExpiredVacations = async () => {
        try {
            await procesarVencimientos();
        } catch (error) {
            console.error('Error processing expirations:', error);
        }
    };
 const handleUpdateUser = async (userId: string, updates: Partial<UserWithPuesto>) => {
        try {
            await updateUser(userId, updates);
            // updateUserLocally ya se debería llamar internamente en updateUser
            return Promise.resolve();
        } catch (error) {
            console.error('Error updating user:', error);
            throw error;
        }
    };
    // Columnas actualizadas para la tabla principal
    const vacationColumns = [
        {
            title: 'Empleado',
            key: 'empleado',
            width: 320,
            fixed: 'left' as const,
            render: (record: UserWithPuesto) => (
                <div className="flex items-center space-x-3">
                    <UserAvatar
                        photoUrl={record.photoUrl}
                        nombre={record.nombre}
                        size={40}
                    />
                    <div>
                        <div className="font-medium">{record.nombre}</div>
                        <div className="text-sm text-gray-500">{record.email}</div>
                        {requiresBalanceCreation(record.id) && (
                            <Tag size="small" color="orange">Sin balance activo</Tag>
                        )}
                    </div>
                </div>
            ),
        },
        {
            title: 'Antigüedad',
            key: 'antiguedad',
            width: 150,
            render: (record: UserWithPuesto) => {
                const antiguedad = calcularAntiguedad(record.fechaIngreso);
                const { años, meses, dias } = antiguedad;

                return (
                    <div>
                        <Text type="secondary" className="text-xs">
                            {años} año{años !== 1 ? 's' : ''}, {meses} mes{meses !== 1 ? 'es' : ''}, {dias} día{dias !== 1 ? 's' : ''}
                        </Text>
                    </div>
                );
            },
        },
        {
            title: 'Vacaciones',
            children: [
                {
                    title: 'Corresponden',
                    key: 'vacaciones_corresponden',
                    width: 100,
                    render: (record: UserWithPuesto) => {
                        const diasCorresponden = calcularDiasVacaciones(record.fechaIngreso);
                        return (
                            <Tag color="blue" className="text-center">
                                {diasCorresponden} días
                            </Tag>
                        );
                    },
                },
                {
                    title: 'Disponibles',
                    key: 'vacaciones_disponibles',
                    width: 100,
                    render: (record: UserWithPuesto) => {
                        const disponibles = getDiasDisponiblesActuales(record.id);
                        return (
                            <Tag color={disponibles > 0 ? 'green' : disponibles === 0 ? 'gold' : 'red'}>
                                {disponibles} días
                            </Tag>
                        );
                    },
                },
                {
                    title: 'Tomadas',
                    key: 'vacaciones_tomadas',
                    width: 100,
                    render: (record: UserWithPuesto) => {
                        const diasTomadas = calcularVacacionesTomadas(record.id);
                        return (
                            <Tag color={diasTomadas > 0 ? 'orange' : 'default'}>
                                {diasTomadas} días
                            </Tag>
                        );
                    },
                },
                {
                    title: 'Vencidas',
                    key: 'vacaciones_vencidas',
                    width: 100,
                    render: (record: UserWithPuesto) => {
                        const vencidos = getDiasVencidosTotal(record.id);
                        return (
                            <Tag color={vencidos > 0 ? 'red' : 'success'}>
                                {vencidos} días
                            </Tag>
                        );
                    },
                },
            ],
        },
        {
            title: 'Fecha Vencimiento',
            key: 'fecha_vencimiento',
            width: 130,
            render: (record: UserWithPuesto) => {
                const activeBalance = getUserActiveBalance(record.id);
                if (activeBalance) {
                    const diasParaVencer = dayjs(activeBalance.fechaVencimiento).diff(dayjs(), 'days');
                    return (
                        <div>
                            <div className="text-sm">{dayjs(activeBalance.fechaVencimiento).format('DD/MM/YYYY')}</div>
                            <Text type="secondary" className="text-xs">
                                {diasParaVencer > 0 ? `${diasParaVencer} días` : 'Vencidas'}
                            </Text>
                        </div>
                    );
                }
                // Fallback al cálculo tradicional
                const fechaVencimiento = calcularFechaVencimientoVacaciones(record.fechaIngreso);
                const diasParaVencer = dayjs(fechaVencimiento).diff(dayjs(), 'days');
                return (
                    <div>
                        <div className="text-sm">{dayjs(fechaVencimiento).format('DD/MM/YYYY')}</div>
                        <Text type="secondary" className="text-xs">
                            {diasParaVencer > 0 ? `${diasParaVencer} días` : 'Vencidas'}
                        </Text>
                    </div>
                );
            },
        },
        {
            title: 'Último Período',
            key: 'ultimo_periodo',
            width: 150,
            render: (record: UserWithPuesto) => {
                const ultimoRegistro = getUltimoRegistroVacaciones(record.id);
                return ultimoRegistro ? (
                    <div>
                        <div>{dayjs(ultimoRegistro.fechaInicio).format('DD/MM/YYYY')}</div>
                        <Text type="secondary" className="text-xs">
                            {ultimoRegistro.diasTomados} días
                        </Text>
                    </div>
                ) : (
                    <Tag color="default">Sin registro</Tag>
                );
            },
        },
        {
            title: 'Estado',
            key: 'estado_vacaciones',
            width: 120,
            render: (record: UserWithPuesto) => {
                const disponibles = getDiasDisponiblesActuales(record.id);
                const activeBalance = getUserActiveBalance(record.id);
                
                if (!activeBalance) {
                    return <Tag color="orange">Sin balance</Tag>;
                }

                const diasParaVencer = dayjs(activeBalance.fechaVencimiento).diff(dayjs(), 'days');

                if (disponibles === 0) {
                    return <Tag color="gold">Completas</Tag>;
                }
                if (diasParaVencer <= 30 && disponibles > 0) {
                    return <Tag color="red">Vencen Pronto</Tag>;
                }
                if (disponibles > 0) {
                    return <Tag color="green">Disponibles</Tag>;
                }
                return <Tag color="default">N/A</Tag>;
            },
        },
        {
            title: 'Acciones',
            key: 'actions',
            width: 400,
            fixed: 'right' as const,
            render: (record: UserWithPuesto) => {
                const hasBalance = !requiresBalanceCreation(record.id);
                const disponibles = getDiasDisponiblesActuales(record.id);

                return (
                    <Space size="small" wrap>
                        {!hasBalance ? (
                            <Button
                                size="small"
                                type="primary"
                                icon={<CalculatorOutlined />}
                                onClick={() => handleCreateBalance(record)}
                                title="Crear balance de vacaciones"
                            >
                                Crear Balance
                            </Button>
                        ) : (
                            <>
                                <Button
                                    size="small"
                                    icon={<PlusOutlined />}
                                    onClick={() => {
                                        setSelectedUser(record);
                                        setModalType('add-vacation');
                                        setIsModalVisible(true);
                                    }}
                                    title="Registrar vacaciones"
                                    disabled={disponibles === 0}
                                >
                                    Registrar
                                </Button>
                                <Button
                                    size="small"
                                    icon={<EditOutlined />}
                                    onClick={() => handleAdjustBalance(record)}
                                    title="Ajustar saldo"
                                    type="primary"
                                    ghost
                                >
                                    Ajustar
                                </Button>
                            </>
                        )}
                        
                        <Button
                            size="small"
                            icon={<EyeOutlined />}
                            onClick={() => {
                                setSelectedUser(record);
                                setModalType('view-history');
                                setIsModalVisible(true);
                            }}
                            title="Ver historial"
                        >
                            Historial
                        </Button>
                        
                        <Button
                            size="small"
                            icon={<SettingOutlined />}
                            onClick={() => {
                                setSelectedUser(record);
                                setModalType('manage-balance');
                                setIsModalVisible(true);
                            }}
                            title="Gestionar balances"
                        >
                            Balances
                        </Button>
                        
                        <Button
                            size="small"
                            icon={<EditOutlined />}
                            onClick={() => handleEditSeniority(record)}
                            title="Editar antigüedad"
                        >
                            Antigüedad
                        </Button>
                    </Space>
                );
            },
        },
    ];

    // Filtrar usuarios
    const getFilteredUsers = () => {
        let filtered = filterUsers(allUsers, filtroVacaciones);
        if (searchTerm.trim()) {
            const searchTermLower = searchTerm.toLowerCase().trim();
            filtered = filtered.filter(user =>
                user.nombre.toLowerCase().includes(searchTermLower) ||
                user.email.toLowerCase().includes(searchTermLower) ||
                user.puesto?.toLowerCase().includes(searchTermLower)
            );
        }
        return filtered;
    };

    const handleSearchChange = (term: string) => {
        setSearchTerm(term);
    };

    // Columnas para el historial de vacaciones
    const historyColumns = [
        {
            title: 'Período',
            dataIndex: 'fechaInicio',
            key: 'periodo',
            render: (fechaInicio: Date, record: any) => (
                <div>
                    <div>{dayjs(fechaInicio).format('DD/MM/YYYY')}</div>
                    <Text type="secondary" className="text-xs">
                        al {dayjs(record.fechaFin).format('DD/MM/YYYY')}
                    </Text>
                </div>
            ),
        },
        {
            title: 'Días',
            dataIndex: 'diasTomados',
            key: 'diasTomados',
            render: (dias: number) => <Tag color="orange">{dias} días</Tag>,
        },
        {
            title: 'Estado',
            dataIndex: 'status',
            key: 'status',
            render: (status: string) => {
                const colors = {
                    aprobado: 'green',
                    pendiente: 'orange',
                    rechazado: 'red'
                };
                return <Tag color={colors[status as keyof typeof colors]}>{status.toUpperCase()}</Tag>;
            },
        },
        {
            title: 'Observaciones',
            dataIndex: 'observaciones',
            key: 'observaciones',
            render: (obs: string) => obs || <Text type="secondary">Sin observaciones</Text>,
        },
        {
            title: 'Acciones',
            key: 'actions',
            render: (record: any) => (
                <Popconfirm
                    title="¿Eliminar registro?"
                    description="Esta acción no se puede deshacer"
                    onConfirm={() => handleDeleteVacationRecord(record.id)}
                    okText="Eliminar"
                    cancelText="Cancelar"
                    okType="danger"
                >
                    <Button size="small" icon={<DeleteOutlined />} danger>
                        Eliminar
                    </Button>
                </Popconfirm>
            ),
        },
    ];

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center">
                <Text strong className="text-lg">Gestión de Vacaciones</Text>
                <Button
                    type="primary"
                    icon={<ClockCircleOutlined />}
                    onClick={handleProcessExpiredVacations}
                    loading={balancesLoading}
                >
                    Procesar Vencimientos
                </Button>
            </div>

            {/* Estadísticas completadas */}
            <Row gutter={[16, 16]}>
                <Col xs={24} sm={12} md={6}>
                    <Card size="small">
                        <Statistic
                            title="Vacaciones Disponibles"
                            value={vacationStats.totalVacacionesDisponibles}
                            prefix={<CalendarOutlined />}
                            suffix="días"
                            valueStyle={{ color: '#52c41a' }}
                        />
                    </Card>
                </Col>
                <Col xs={24} sm={12} md={6}>
                    <Card size="small">
                        <Statistic
                            title="Vacaciones Tomadas"
                            value={vacationStats.totalVacacionesTomadas}
                            prefix={<CheckCircleOutlined />}
                            suffix="días"
                            valueStyle={{ color: '#1890ff' }}
                        />
                    </Card>
                </Col>
                <Col xs={24} sm={12} md={6}>
                    <Card size="small">
                        <Statistic
                            title="Vencen Pronto"
                            value={vacationStats.empleadosConVacacionesVenciendo}
                            prefix={<WarningOutlined />}
                            suffix="empleados"
                            valueStyle={{ color: '#fa8c16' }}
                        />
                    </Card>
                </Col>
                <Col xs={24} sm={12} md={6}>
                    <Card size="small">
                        <Statistic
                            title="Vacaciones Vencidas"
                            value={vacationStats.totalVacacionesVencidas}
                            prefix={<ExclamationCircleOutlined />}
                            suffix="días"
                            valueStyle={{ color: '#ff4d4f' }}
                        />
                    </Card>
                </Col>
            </Row>

            {/* Filtros y búsqueda */}
            <Card size="small">
                <div className="flex flex-wrap gap-4 items-center">
                    <div className="flex-1 min-w-[300px]">
                        <UserSearch 
                            onSearch={handleSearchChange}
                            placeholder="Buscar empleados..."
                        />
                    </div>
                    <Select
                        value={filtroVacaciones}
                        onChange={setFiltroVacaciones}
                        style={{ width: 200 }}
                        prefix={<FilterOutlined />}
                    >
                        <Option value="todos">Todos los empleados</Option>
                        <Option value="vencen_pronto">Vencen en 30 días</Option>
                        <Option value="disponibles">Con días disponibles</Option>
                        <Option value="sin_tomar">Sin tomar vacaciones</Option>
                    </Select>
                </div>
            </Card>

            {/* Tabla principal */}
            <Card>
                <Table
                    columns={vacationColumns}
                    dataSource={getFilteredUsers()}
                    rowKey="id"
                    loading={usersLoading || vacationLoading}
                    scroll={{ x: 1800 }}
                    pagination={{
                        pageSize: 10,
                        showSizeChanger: true,
                        showQuickJumper: true,
                        showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} empleados`,
                    }}
                />
            </Card>

            {/* Modales */}
            <Modal
                title={
                    modalType === 'add-vacation' ? 'Registrar Vacaciones' :
                    modalType === 'view-history' ? 'Historial de Vacaciones' :
                    modalType === 'manage-balance' ? 'Gestionar Balances' :
                    'Crear Balance de Vacaciones'
                }
                open={isModalVisible}
                onCancel={() => {
                    setIsModalVisible(false);
                    setSelectedUser(null);
                    vacationForm.resetFields();
                }}
                footer={modalType === 'add-vacation' ? undefined : null}
                width={modalType === 'manage-balance' ? 1200 : modalType === 'create-balance' ? 800 : 800}
                destroyOnClose
            >
                {modalType === 'add-vacation' && selectedUser && (
                    <Form form={vacationForm} onFinish={handleAddVacation} layout="vertical">
                        <Alert
                            message={`Días disponibles: ${getDiasDisponiblesActuales(selectedUser.id)} días`}
                            type="info"
                            showIcon
                            className="mb-4"
                        />

                        <Form.Item
                            name="fechas"
                            label="Período de Vacaciones"
                            rules={[{ required: true, message: 'Selecciona las fechas' }]}
                        >
                            <RangePicker
                                style={{ width: '100%' }}
                                placeholder={['Fecha inicio', 'Fecha fin']}
                                disabledDate={(current) => current && current < dayjs().startOf('day')}
                            />
                        </Form.Item>

                        <Form.Item
                            name="observaciones"
                            label="Observaciones (opcional)"
                        >
                            <TextArea rows={3} placeholder="Comentarios adicionales..." />
                        </Form.Item>

                        <div className="flex justify-end space-x-2">
                            <Button onClick={() => setIsModalVisible(false)}>
                                Cancelar
                            </Button>
                            <Button type="primary" htmlType="submit" loading={vacationLoading}>
                                Registrar Vacaciones
                            </Button>
                        </div>
                    </Form>
                )}

                {modalType === 'view-history' && selectedUser && (
                    <div className="space-y-4">
                        <Alert
                            message={`Historial de vacaciones de ${selectedUser.nombre}`}
                            type="info"
                            showIcon
                        />
                        <Table
                            columns={historyColumns}
                            dataSource={getUserVacationRecords(selectedUser.id)}
                            rowKey="id"
                            size="small"
                            pagination={false}
                        />
                    </div>
                )}

                {modalType === 'manage-balance' && selectedUser && (
                    <VacationBalanceManager
                        user={selectedUser}
                        balances={getUserBalances(selectedUser.id)}
                        onAdjustBalance={async (balanceId, ajuste) => {
                            await ajustarSaldoVacaciones(balanceId, ajuste, currentUser?.id || '');
                        }}
                        loading={balancesLoading}
                    />
                )}

                {/* NUEVO: Modal para crear balance */}
                {modalType === 'create-balance' && selectedUser && (
                    <CreateBalanceModal
                        visible={isModalVisible}
                        user={selectedUser}
                        onClose={() => {
                            setIsModalVisible(false);
                            setSelectedUser(null);
                        }}
                        onSave={handleCreateBalanceSuccess}
                        calcularDiasVacaciones={calcularDiasVacaciones}
                        calcularAntiguedad={calcularAntiguedad}
                    />
                )}
            </Modal>

            {/* Modal de edición de antigüedad */}
            <EditSeniorityModal
                visible={isSeniorityModalVisible}
                user={userForSeniority}
                onClose={() => {
                    setIsSeniorityModalVisible(false);
                    setUserForSeniority(null);
                }}
                onSuccess={handleSenioritySuccess}
            />

            {/* Modal de ajuste de balance */}
            <AdjustBalanceModal
                visible={isAdjustBalanceModalVisible}
                balance={selectedBalance}
                userName={selectedUser?.nombre}
                onClose={() => {
                    setIsAdjustBalanceModalVisible(false);
                    setSelectedBalance(null);
                    setSelectedUser(null);
                }}
                onSuccess={handleAdjustBalanceSuccess}
            />
        </div>
    );
};

export default VacationManagement;