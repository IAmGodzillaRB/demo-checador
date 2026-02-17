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
    notification,
    DatePicker,
    Statistic,
    List,
    Popconfirm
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
    UserOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';
import { useVacationManagement } from '../../hooks/useVacationManagement';
import UserAvatar from '../../components/cards/UserAvatar';
import UserSearch from '../../components/common/UserSearch';
import EditSeniorityModal from '../../components/modals/forms/EditSeniorityModal';
import { Timestamp } from 'firebase/firestore';

const { TextArea } = Input;
const { Text } = Typography;
const { RangePicker } = DatePicker;

const VacationManagement: React.FC = () => {
    const { allUsers, loading: usersLoading, loadAllUsers } = useUsersManagement();
    const {
        vacationRecords,
        loading: vacationLoading,
        addVacationRecord,
        updateVacationRecord,
        deleteVacationRecord,
        calcularAntiguedad,
        calcularDiasVacaciones,
        calcularVacacionesTomadas,
        calcularFechaVencimientoVacaciones,
        getUltimoRegistroVacaciones,
        getUserVacationRecords,
        calculateVacationStats,
        filterUsers
    } = useVacationManagement();

    // Estados principales
    const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
    const [modalType, setModalType] = useState<'add-vacation' | 'view-history'>('add-vacation');
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [isSeniorityModalVisible, setIsSeniorityModalVisible] = useState(false);
    const [userForSeniority, setUserForSeniority] = useState<UserWithPuesto | null>(null);
    const [filtroVacaciones, setFiltroVacaciones] = useState<'todos' | 'vencen_pronto' | 'disponibles' | 'sin_tomar'>('todos');
    const [searchTerm, setSearchTerm] = useState<string>('');

    // Forms
    const [vacationForm] = Form.useForm();

    // Estadísticas calculadas
    const vacationStats = calculateVacationStats(allUsers);

    // Handlers para modales y acciones
    const handleAddVacation = async (values: any) => {
        if (!selectedUser) return;

        try {
            const [fechaInicio, fechaFin] = values.fechas;
            const diasTomados = fechaFin.diff(fechaInicio, 'days') + 1;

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

    const handleSenioritySuccess = async () => {
        await loadAllUsers();
    };

    const handleDeleteVacationRecord = async (recordId: string) => {
        try {
            await deleteVacationRecord(recordId);
        } catch (error) {
            console.error('Error deleting record:', error);
        }
    };

    const toDate = (timestamp: Date | Timestamp | undefined): Date | undefined => {
        if (!timestamp) return undefined;
        if (timestamp instanceof Date) return timestamp;
        if ('toDate' in timestamp) return timestamp.toDate(); // Es un Timestamp de Firebase
        return undefined;
    };

    // Columnas para la tabla principal
    const vacationColumns = [
        {
            title: 'Empleado',
            key: 'empleado',
            width: 250,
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
                console.log('Usuario:', record.nombre);
                console.log('fechaIngreso original:', record.fechaIngreso);
                console.log('Tipo:', typeof record.fechaIngreso, record.fechaIngreso?.constructor?.name);

                const antiguedad = calcularAntiguedad(record.fechaIngreso);
                console.log('Antigüedad calculada:', antiguedad);

                const { años, meses, dias } = antiguedad;
                const parts = [];
                if (años > 0) parts.push(`${años}a`);
                if (meses > 0) parts.push(`${meses}m`);
                if (dias > 0 || parts.length === 0) parts.push(`${dias}d`);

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
                // Calcular los días del año anterior (antigüedad - 1) que ya debieron vencer
                const antiguedad = calcularAntiguedad(record.fechaIngreso);
                const aniosCompletos = antiguedad.años; // Ej: 2 años

                // Si tiene al menos 1 año completo, revisamos si el año pasado venció
                if (aniosCompletos >= 1) {
                    // Fecha de ingreso
                    const fechaIngreso = dayjs(
                        record.fechaIngreso?.seconds
                            ? record.fechaIngreso.seconds * 1000
                            : record.fechaIngreso
                    );

                    // Primer aniversario: 20/08/2024
                    const primerAniversario = fechaIngreso.add(1, 'year');
                    // Fecha de vencimiento del primer periodo: 20/08/2025
                    const fechaVencimientoPrimerPeriodo = primerAniversario.add(1, 'year');
                    const hoy = dayjs();

                    // ¿Ya venció el periodo del primer año?
                    const yaVencioPrimerPeriodo = fechaVencimientoPrimerPeriodo.isBefore(hoy);

                    // ¿Cuántos días correspondían en el primer año?
                    const diasPrimerAnio = 12;

                    // ¿Cuántos días se tomaron en el primer año?
                    const vacacionesPrimerAnio = vacationRecords.filter(r =>
                        r.userId === record.id &&
                        r.status === 'aprobado' &&
                        dayjs(r.fechaInicio).isAfter(fechaIngreso) &&
                        dayjs(r.fechaInicio).isBefore(primerAniversario)
                    ).reduce((sum, r) => sum + r.diasTomados, 0);

                    const disponiblesPrimerAnio = diasPrimerAnio - vacacionesPrimerAnio;

                    // Si ya venció y aún quedaban días no usados
                    if (yaVencioPrimerPeriodo && disponiblesPrimerAnio > 0) {
                        return (
                            <Tag color="error" className="text-center">
                                {disponiblesPrimerAnio} días perdidos
                            </Tag>
                        );
                    }
                }

                return <Tag color="success">0 días</Tag>;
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
            width: 250,
            fixed: 'right' as const,
            render: (record: UserWithPuesto) => (
                <Space size="small">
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

    // Filtrar usuarios según el filtro seleccionado y término de búsqueda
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
                <Text strong className="text-lg">Gestión de Vacaciones</Text>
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

            {/* Tabla principal */}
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
                    scroll={{ x: 1600 }}
                    pagination={{
                        pageSize: 10,
                        showSizeChanger: true,
                        showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} empleados`
                    }}
                />
            </Card>

            {/* Modal agregar vacaciones */}
            <Modal
                title={
                    <span>
                        <PlusOutlined /> Registrar Vacaciones - {selectedUser?.nombre}
                    </span>
                }
                open={isModalVisible && modalType === 'add-vacation'}
                onCancel={() => {
                    setIsModalVisible(false);
                    setSelectedUser(null);
                }}
                footer={null}
                width={600}
            >
                <Form form={vacationForm} onFinish={handleAddVacation} layout="vertical">
                    {selectedUser && (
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
                    )}

                    <Form.Item
                        name="fechas"
                        label="Período de Vacaciones"
                        rules={[{ required: true, message: 'Selecciona el período de vacaciones' }]}
                    >
                        <RangePicker
                            placeholder={['Fecha inicio', 'Fecha fin']}
                            format="DD/MM/YYYY"
                            className="w-full"
                        />
                    </Form.Item>

                    <Form.Item
                        name="observaciones"
                        label="Observaciones (Opcional)"
                    >
                        <TextArea
                            rows={3}
                            placeholder="Observaciones adicionales sobre las vacaciones..."
                        />
                    </Form.Item>

                    <div className="flex justify-end space-x-2">
                        <Button onClick={() => {
                            setIsModalVisible(false);
                            setSelectedUser(null);
                        }}>
                            Cancelar
                        </Button>
                        <Button type="primary" htmlType="submit" loading={vacationLoading}>
                            Registrar Vacaciones
                        </Button>
                    </div>
                </Form>
            </Modal>

            {/* Modal historial */}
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