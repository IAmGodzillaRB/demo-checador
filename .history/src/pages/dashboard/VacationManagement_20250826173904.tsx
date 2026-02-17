// src/components/pages/VacationManagement.tsx
import React, { useState, useEffect } from 'react';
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
    InputNumber,
    Select,
    Divider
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
    ReloadOutlined,
    CalculatorOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';
import { useVacationManagement } from '../../hooks/useVacationManagement';
import UserAvatar from '../../components/cards/UserAvatar';
import UserSearch from '../../components/common/UserSearch';
import EditSeniorityModal from '../../components/modals/forms/EditSeniorityModal';

const { TextArea } = Input;
const { Text, Title } = Typography;
const { RangePicker } = DatePicker;
const { Option } = Select;

const VacationManagement: React.FC = () => {
    const {
        allUsers,
        loading: usersLoading,
        updateUserLocally
    } = useUsersManagement();
    
    const {
        loading: vacationLoading,
        addVacationRecord,
        deleteVacationRecord,
        calcularAntiguedad,
        calcularDiasVacaciones,
        calcularVacacionesTomadas,
        calcularFechaVencimientoVacaciones,
        getUltimoRegistroVacaciones,
        getUserVacationRecords,
        calculateVacationStats,
        filterUsers,
        getDiasVencidos,
        renovarVacacionesAnuales, // Nueva función que agregaremos
        verificarRenovacionesAutomaticas
    } = useVacationManagement();

    // Estados principales
    const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
    const [modalType, setModalType] = useState<'add-vacation' | 'view-history'>('add-vacation');
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [isSeniorityModalVisible, setIsSeniorityModalVisible] = useState(false);
    const [userForSeniority, setUserForSeniority] = useState<UserWithPuesto | null>(null);
    const [filtroVacaciones, setFiltroVacaciones] = useState<'todos' | 'vencen_pronto' | 'disponibles' | 'sin_tomar'>('todos');
    const [searchTerm, setSearchTerm] = useState<string>('');

    // Estados para el modal mejorado
    const [diasCalculados, setDiasCalculados] = useState<number>(0);
    const [diasFinales, setDiasFinales] = useState<number>(0);
    const [tipoAsignacion, setTipoAsignacion] = useState<'automatico' | 'manual'>('automatico');

    // Forms
    const [vacationForm] = Form.useForm();

    // Estadísticas calculadas
    const vacationStats = calculateVacationStats(allUsers);

    // Ejecutar verificación automática al cargar
    useEffect(() => {
        verificarRenovacionesAutomaticas();
    }, []);

    // Handlers para modales y acciones
    const handleAddVacation = async (values: any) => {
        if (!selectedUser) return;

        try {
            const [fechaInicio, fechaFin] = values.fechas;
            const diasTomados = fechaFin.diff(fechaInicio, 'days') + 1;
            
            // Usar días finales (editados o calculados)
            const diasFinalesAAsignar = values.diasFinales || diasTomados;

            const newRecord = {
                userId: selectedUser.id,
                fechaInicio: fechaInicio.toDate(),
                fechaFin: fechaFin.toDate(),
                diasTomados: diasFinalesAAsignar, // Usar días editables
                tipo: 'vacaciones' as const,
                observaciones: values.observaciones || '',
                status: values.status || 'aprobado' as const,
                diasOriginales: diasTomados, // Guardar cálculo original
                editadoManualmente: tipoAsignacion === 'manual'
            };

            await addVacationRecord(newRecord);

            setIsModalVisible(false);
            vacationForm.resetFields();
            setSelectedUser(null);
            resetModalStates();
        } catch (error) {
            console.error('Error in handleAddVacation:', error);
        }
    };

    const resetModalStates = () => {
        setDiasCalculados(0);
        setDiasFinales(0);
        setTipoAsignacion('automatico');
    };

    const handleModalOpen = (user: UserWithPuesto, type: 'add-vacation' | 'view-history') => {
        setSelectedUser(user);
        setModalType(type);
        setIsModalVisible(true);

        if (type === 'add-vacation') {
            // Calcular días automáticamente
            const calculados = calcularDiasVacaciones(user.fechaIngreso);
            const tomados = calcularVacacionesTomadas(user.id);
            const disponibles = calculados - tomados;
            
            setDiasCalculados(calculados);
            setDiasFinales(disponibles > 0 ? disponibles : calculados);
            
            // Pre-llenar el formulario
            vacationForm.setFieldsValue({
                diasCalculados: calculados,
                diasDisponibles: disponibles,
                diasFinales: disponibles > 0 ? disponibles : calculados,
                status: 'aprobado'
            });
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

    const handleRenovacionManual = async () => {
        try {
            await renovarVacacionesAnuales();
        } catch (error) {
            console.error('Error en renovación manual:', error);
        }
    };

    // Función para recalcular días cuando cambian las fechas
    const handleFechasChange = (dates: any) => {
        if (dates && dates.length === 2 && selectedUser) {
            const [inicio, fin] = dates;
            const diasCalculadosAutomatico = fin.diff(inicio, 'days') + 1;
            
            if (tipoAsignacion === 'automatico') {
                setDiasFinales(diasCalculadosAutomatico);
                vacationForm.setFieldsValue({
                    diasFinales: diasCalculadosAutomatico
                });
            }
        }
    };

    // Columnas para la tabla principal (sin cambios)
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
                    title: 'Disponibles',
                    key: 'vacaciones_disponibles',
                    width: 100,
                    render: (record: UserWithPuesto) => {
                        const corresponden = calcularDiasVacaciones(record.fechaIngreso);
                        const tomadas = calcularVacacionesTomadas(record.id);
                        const disponibles = corresponden - tomadas;
                        return (
                            <Tag color={disponibles > 0 ? 'green' : disponibles === 0 ? 'gold' : 'red'}>
                                {disponibles} días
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
            title: 'Vacaciones Vencidas',
            key: 'vacaciones_vencidas',
            width: 150,
            render: (record: UserWithPuesto) => {
                const vencidos = getDiasVencidos(record.fechaIngreso, record.id);
                return vencidos > 0 ? (
                    <Tag color="error" className="text-center">
                        {vencidos} días perdidos
                    </Tag>
                ) : (
                    <Tag color="success">0 días</Tag>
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
                const corresponden = calcularDiasVacaciones(record.fechaIngreso);
                const tomadas = calcularVacacionesTomadas(record.id);
                const disponibles = corresponden - tomadas;
                const fechaVencimiento = calcularFechaVencimientoVacaciones(record.fechaIngreso);
                const diasParaVencer = dayjs(fechaVencimiento).diff(dayjs(), 'days');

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
            width: 280,
            fixed: 'right' as const,
            render: (record: UserWithPuesto) => (
                <Space size="small">
                    <Button
                        size="small"
                        icon={<PlusOutlined />}
                        type="primary"
                        onClick={() => handleModalOpen(record, 'add-vacation')}
                        title="Asignar vacaciones"
                    >
                        Asignar
                    </Button>
                    <Button
                        size="small"
                        icon={<EyeOutlined />}
                        onClick={() => handleModalOpen(record, 'view-history')}
                        title="Ver historial"
                    >
                        Historial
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
            ),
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

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center">
                <Title level={3}>Gestión de Vacaciones</Title>
                <Button
                    icon={<ReloadOutlined />}
                    onClick={handleRenovacionManual}
                    loading={vacationLoading}
                >
                    Procesar Renovaciones
                </Button>
            </div>

            {/* Estadísticas */}
            <Row gutter={[16, 16]}>
                <Col xs={24} sm={12} md={8}>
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
                <Col xs={24} sm={12} md={8}>
                    <Card size="small">
                        <Statistic
                            title="Vacaciones Tomadas"
                            value={vacationStats.totalVacacionesTomadas}
                            prefix={<ClockCircleOutlined />}
                            suffix="días"
                            valueStyle={{ color: '#1890ff' }}
                        />
                    </Card>
                </Col>
                <Col xs={24} sm={12} md={8}>
                    <Card size="small">
                        <Statistic
                            title="Empleados con Vacaciones Pendientes"
                            value={vacationStats.vacacionesPendientes}
                            prefix={<ExclamationCircleOutlined />}
                            suffix="empleados"
                            valueStyle={{ color: '#faad14' }}
                        />
                    </Card>
                </Col>
            </Row>

            {/* Alertas */}
            {vacationStats.empleadosConVacacionesVenciendo > 0 && (
                <Alert
                    message={`${vacationStats.empleadosConVacacionesVenciendo} empleados con vacaciones por vencer`}
                    description="Hay empleados con vacaciones que vencen en los próximos 30 días"
                    type="warning"
                    showIcon
                    closable
                />
            )}

            {/* Filtros rápidos */}
            <Card title="Filtros Rápidos" size="small">
                <Space wrap>
                    <Button
                        type={filtroVacaciones === 'vencen_pronto' ? 'primary' : 'default'}
                        onClick={() => setFiltroVacaciones('vencen_pronto')}
                        icon={<WarningOutlined />}
                    >
                        Vencen Pronto
                    </Button>
                    <Button
                        type={filtroVacaciones === 'disponibles' ? 'primary' : 'default'}
                        onClick={() => setFiltroVacaciones('disponibles')}
                        icon={<CheckCircleOutlined />}
                    >
                        Con Días Disponibles
                    </Button>
                    <Button
                        type={filtroVacaciones === 'sin_tomar' ? 'primary' : 'default'}
                        onClick={() => setFiltroVacaciones('sin_tomar')}
                        icon={<UserOutlined />}
                    >
                        Sin Vacaciones Este Año
                    </Button>
                    <Button
                        type={filtroVacaciones === 'todos' ? 'primary' : 'default'}
                        onClick={() => setFiltroVacaciones('todos')}
                    >
                        Todos
                    </Button>
                </Space>
            </Card>

            {/* Tabla */}
            <Card
                title={
                    <div className="flex justify-between items-center">
                        <span>Estado de Vacaciones por Empleado</span>
                        <UserSearch
                            users={allUsers}
                            onSearch={handleSearchChange}
                            placeholder="Buscar empleado por nombre, email o puesto..."
                            style={{ width: 350 }}
                        />
                    </div>
                }
            >
                <Table
                    columns={vacationColumns}
                    dataSource={getFilteredUsers()}
                    rowKey="id"
                    loading={usersLoading || vacationLoading}
                    scroll={{ x: 1800 }}
                    pagination={{
                        pageSize: 10,
                        showSizeChanger: true,
                        showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} empleados`
                    }}
                />
            </Card>

            {/* Modal mejorado para asignar vacaciones */}
            <Modal
                title={
                    <span>
                        <PlusOutlined /> Asignar Vacaciones - {selectedUser?.nombre}
                    </span>
                }
                open={isModalVisible && modalType === 'add-vacation'}
                onCancel={() => {
                    setIsModalVisible(false);
                    setSelectedUser(null);
                    resetModalStates();
                }}
                footer={null}
                width={700}
            >
                <Form form={vacationForm} onFinish={handleAddVacation} layout="vertical">
                    {selectedUser && (
                        <>
                            {/* Información del empleado */}
                            <Alert
                                message="Información del empleado"
                                description={
                                    <div className="mt-2 space-y-2">
                                        <div>
                                            <Text strong>Días que corresponden: </Text>
                                            <Tag color="blue">{calcularDiasVacaciones(selectedUser.fechaIngreso)} días</Tag>
                                        </div>
                                        <div>
                                            <Text strong>Días tomados este año: </Text>
                                            <Tag color="orange">{calcularVacacionesTomadas(selectedUser.id)} días</Tag>
                                        </div>
                                        <div>
                                            <Text strong>Días disponibles: </Text>
                                            <Tag color="green">
                                                {calcularDiasVacaciones(selectedUser.fechaIngreso) - calcularVacacionesTomadas(selectedUser.id)} días
                                            </Tag>
                                        </div>
                                    </div>
                                }
                                type="info"
                                showIcon
                                className="mb-4"
                            />

                            {/* Período de vacaciones */}
                            <Form.Item
                                name="fechas"
                                label="Período de Vacaciones"
                                rules={[{ required: true, message: 'Selecciona el período de vacaciones' }]}
                            >
                                <RangePicker
                                    placeholder={['Fecha inicio', 'Fecha fin']}
                                    format="DD/MM/YYYY"
                                    className="w-full"
                                    onChange={handleFechasChange}
                                />
                            </Form.Item>

                            <Divider orientation="left">
                                <CalculatorOutlined /> Cálculo de Días
                            </Divider>

                            {/* Tipo de asignación */}
                            <Form.Item
                                name="tipoAsignacion"
                                label="Modo de Cálculo"
                                initialValue="automatico"
                            >
                                <Select
                                    onChange={(value) => setTipoAsignacion(value)}
                                >
                                    <Option value="automatico">Automático (por fechas)</Option>
                                    <Option value="manual">Manual (editable)</Option>
                                </Select>
                            </Form.Item>

                            <Row gutter={16}>
                                <Col span={12}>
                                    <Form.Item
                                        name="diasCalculados"
                                        label="Días Calculados (Solo lectura)"
                                    >
                                        <InputNumber
                                            disabled
                                            style={{ width: '100%' }}
                                        />
                                    </Form.Item>
                                </Col>
                                <Col span={12}>
                                    <Form.Item
                                        name="diasFinales"
                                        label="Días a Asignar (Editable)"
                                        rules={[
                                            { required: true, message: 'Ingresa los días a asignar' },
                                            { type: 'number', min: 0, max: 365, message: 'Entre 0 y 365 días' }
                                        ]}
                                    >
                                        <InputNumber
                                            min={0}
                                            max={365}
                                            style={{ width: '100%' }}
                                            onChange={(value) => setDiasFinales(value || 0)}
                                        />
                                    </Form.Item>
                                </Col>
                            </Row>

                            {/* Estado */}
                            <Form.Item
                                name="status"
                                label="Estado"
                                rules={[{ required: true, message: 'Selecciona el estado' }]}
                                initialValue="aprobado"
                            >
                                <Select>
                                    <Option value="aprobado">Aprobado</Option>
                                    <Option value="pendiente">Pendiente</Option>
                                    <Option value="rechazado">Rechazado</Option>
                                </Select>
                            </Form.Item>

                            {/* Observaciones */}
                            <Form.Item
                                name="observaciones"
                                label="Observaciones (Opcional)"
                            >
                                <TextArea
                                    rows={3}
                                    placeholder="Observaciones adicionales sobre las vacaciones..."
                                />
                            </Form.Item>

                            {/* Botones */}
                            <div className="flex justify-end space-x-2">
                                <Button onClick={() => {
                                    setIsModalVisible(false);
                                    setSelectedUser(null);
                                    resetModalStates();
                                }}>
                                    Cancelar
                                </Button>
                                <Button type="primary" htmlType="submit" loading={vacationLoading}>
                                    Asignar Vacaciones
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </Modal>

            {/* Modal historial (sin cambios) */}
            <Modal
                title={
                    <span>
                        <HistoryOutlined /> Historial de Vacaciones - {selectedUser?.nombre}
                    </span>
                }
                open={isModalVisible && modalType === 'view-history'}
                onCancel={() => {
                    setIsModalVisible(false);
                    setSelectedUser(null);
                }}
                footer={null}
                width={800}
            >
                {selectedUser && (
                    <div className="space-y-4">
                        <Card size="small">
                            <Row gutter={16}>
                                <Col span={8}>
                                    <Statistic
                                        title="Antigüedad"
                                        value={calcularAntiguedad(selectedUser.fechaIngreso).años}
                                        suffix="años"
                                    />
                                </Col>
                                <Col span={8}>
                                    <Statistic
                                        title="Días Corresponden"
                                        value={calcularDiasVacaciones(selectedUser.fechaIngreso)}
                                        suffix="días"
                                    />
                                </Col>
                                <Col span={8}>
                                    <Statistic
                                        title="Días Disponibles"
                                        value={calcularDiasVacaciones(selectedUser.fechaIngreso) - calcularVacacionesTomadas(selectedUser.id)}
                                        suffix="días"
                                    />
                                </Col>
                            </Row>
                        </Card>

                        <List
                            header={<div>Registros de Vacaciones</div>}
                            dataSource={getUserVacationRecords(selectedUser.id)}
                            renderItem={(record) => (
                                <List.Item
                                    actions={[
                                        <Button key="edit" size="small" icon={<EditOutlined />}>
                                            Editar
                                        </Button>,
                                        <Popconfirm
                                            key="delete"
                                            title="¿Eliminar este registro?"
                                            description="Esta acción no se puede deshacer"
                                            onConfirm={() => handleDeleteVacationRecord(record.id!)}
                                            okText="Sí, eliminar"
                                            cancelText="Cancelar"
                                        >
                                            <Button size="small" danger icon={<DeleteOutlined />}>
                                                Eliminar
                                            </Button>
                                        </Popconfirm>
                                    ]}
                                >
                                    <List.Item.Meta
                                        avatar={<CalendarOutlined style={{ fontSize: 20, color: '#1890ff' }} />}
                                        title={
                                            <div className="flex items-center space-x-2">
                                                <span>{dayjs(record.fechaInicio).format('DD/MM/YYYY')} - {dayjs(record.fechaFin).format('DD/MM/YYYY')}</span>
                                                <Tag color="blue">{record.diasTomados} días</Tag>
                                                <Tag color={
                                                    record.status === 'aprobado' ? 'green' :
                                                        record.status === 'pendiente' ? 'orange' : 'red'
                                                }>
                                                    {record.status.toUpperCase()}
                                                </Tag>
                                                {record.editadoManualmente && (
                                                    <Tag color="purple">EDITADO</Tag>
                                                )}
                                            </div>
                                        }
                                        description={
                                            <div>
                                                {record.observaciones && (
                                                    <Text type="secondary">{record.observaciones}</Text>
                                                )}
                                                <br />
                                                <Text type="secondary" className="text-xs">
                                                    Registrado: {dayjs(record.createdAt).format('DD/MM/YYYY HH:mm')}
                                                </Text>
                                            </div>
                                        }
                                    />
                                </List.Item>
                            )}
                        />
                    </div>
                )}
            </Modal>

            {/* Modal editar antigüedad */}
            <EditSeniorityModal
                visible={isSeniorityModalVisible}
                user={userForSeniority}
                onClose={() => {
                    setIsSeniorityModalVisible(false);
                    setUserForSeniority(null);
                }}
                onSuccess={handleSenioritySuccess}
            />
        </div>
    );
};

export default VacationManagement;