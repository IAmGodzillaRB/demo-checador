// src/components/modals/CreateBalanceModal.tsx - VERSIÓN COMPLETA CON MÚLTIPLES PERÍODOS
import React, { useState, useEffect } from 'react';
import {
    Modal,
    Form,
    InputNumber,
    DatePicker,
    Button,
    Alert,
    Descriptions,
    Space,
    Typography,
    Card,
    Steps,
    Row,
    Col,
    Tooltip,
    Switch,
    Table,
    Tag,
    Divider,
    Statistic,
    Progress
} from 'antd';
import {
    CalculatorOutlined,
    EditOutlined,
    SaveOutlined,
    ClockCircleOutlined,
    InfoCircleOutlined,
    WarningOutlined,
    CheckCircleOutlined,
    ExclamationCircleOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { UserWithPuesto } from '../../hooks/useUsers';
import { VacationBalance } from '../../types/Vacaciones';
import { ensureDate } from '../../utils/dateUtils';

const { Text, Title } = Typography;

interface CreateBalanceModalProps {
    visible: boolean;
    user: UserWithPuesto | null;
    onClose: () => void;
    onSave: (balanceData: Omit<VacationBalance, 'id' | 'createdAt' | 'updatedAt'>[]) => Promise<void>;
    onUpdateUser?: (userId: string, updates: Partial<UserWithPuesto>) => Promise<void>;
    calcularDiasVacaciones: (fechaIngreso: any) => number;
    calcularAntiguedad: (fechaIngreso: any) => { años: number; meses: number; dias: number };
}

interface PeriodoVacacional {
    year: number;
    diasCorresponden: number;
    fechaInicioPeriodo: Date;
    fechaFinPeriodo: Date;
    fechaVencimiento: Date;
    antiguedad: { años: number; meses: number; dias: number };
    fechaIngreso: Date;
    status: 'activo' | 'vencido' | 'proximo_vencer';
    diasDisponibles: number;
    diasVencidos: number;
    diasParaVencer: number;
    fechaAdquisicion: Date;
}

interface ResumenVacaciones {
    totalHistorico: number;
    totalActivos: number;
    totalVencidos: number;
    proximosVencer: number;
    proximaFechaVencimiento: Date | null;
    periodos: PeriodoVacacional[];
}

const CreateBalanceModal: React.FC<CreateBalanceModalProps> = ({
    visible,
    user,
    onClose,
    onSave,
    onUpdateUser,
    calcularDiasVacaciones,
    calcularAntiguedad
}) => {
    const [form] = Form.useForm();
    const [loading, setLoading] = useState(false);
    const [resumenVacaciones, setResumenVacaciones] = useState<ResumenVacaciones | null>(null);
    const [currentStep, setCurrentStep] = useState(0);
    const [editMode, setEditMode] = useState(false);
    const [fechaIngresoCustom, setFechaIngresoCustom] = useState<dayjs.Dayjs | null>(null);
    const [useCustomDate, setUseCustomDate] = useState(false);
    const [selectedPeriods, setSelectedPeriods] = useState<number[]>([]);

    // Calcular todos los períodos de vacaciones
    const calcularTodosLosPeriodos = (fechaBase: Date): ResumenVacaciones => {
        const ingreso = dayjs(fechaBase);
        const hoy = dayjs();
        
        const añosCompletos = Math.floor(hoy.diff(ingreso, 'year', true));
        const periodos: PeriodoVacacional[] = [];
        
        let totalHistorico = 0;
        let totalActivos = 0;
        let totalVencidos = 0;
        let proximosVencer = 0;
        let proximaFechaVencimiento: Date | null = null;

        // Calcular cada período anual
        for (let año = 1; año <= añosCompletos; año++) {
            const fechaAdquisicion = ingreso.add(año, 'year'); // Cuando se adquieren (al cumplir años)
            const fechaVencimiento = fechaAdquisicion.add(1, 'year'); // Vencen 1 año después
            const fechaFinPeriodo = fechaVencimiento.subtract(1, 'day');
            
            // Calcular días basado en la antigüedad al momento de adquisición
            const fechaParaCalculo = fechaAdquisicion.toDate();
            const diasCorresponden = calcularDiasVacaciones(fechaParaCalculo);
            
            // Determinar status
            const yaVencio = hoy.isAfter(fechaVencimiento);
            const proximoAVencer = !yaVencio && hoy.isAfter(fechaVencimiento.subtract(30, 'days'));
            const diasParaVencer = yaVencio ? 0 : Math.max(0, fechaVencimiento.diff(hoy, 'days'));
            
            let status: 'activo' | 'vencido' | 'proximo_vencer';
            let diasDisponibles = 0;
            let diasVencidos = 0;

            if (yaVencio) {
                status = 'vencido';
                diasVencidos = diasCorresponden;
                totalVencidos += diasCorresponden;
            } else if (proximoAVencer) {
                status = 'proximo_vencer';
                diasDisponibles = diasCorresponden;
                proximosVencer += diasCorresponden;
                totalActivos += diasCorresponden;
            } else {
                status = 'activo';
                diasDisponibles = diasCorresponden;
                totalActivos += diasCorresponden;
            }

            totalHistorico += diasCorresponden;

            // Actualizar próxima fecha de vencimiento
            if (!yaVencio && (!proximaFechaVencimiento || fechaVencimiento.toDate() < proximaFechaVencimiento)) {
                proximaFechaVencimiento = fechaVencimiento.toDate();
            }

            periodos.push({
                year: año,
                diasCorresponden,
                fechaInicioPeriodo: fechaAdquisicion.toDate(),
                fechaFinPeriodo: fechaFinPeriodo.toDate(),
                fechaVencimiento: fechaVencimiento.toDate(),
                antiguedad: calcularAntiguedad(fechaParaCalculo),
                fechaIngreso: fechaBase,
                status,
                diasDisponibles,
                diasVencidos,
                diasParaVencer,
                fechaAdquisicion: fechaAdquisicion.toDate()
            });
        }

        return {
            totalHistorico,
            totalActivos,
            totalVencidos,
            proximosVencer,
            proximaFechaVencimiento,
            periodos: periodos.reverse() // Mostrar más recientes primero
        };
    };

    // Recalcular cuando cambie la fecha
    useEffect(() => {
        if (user && visible) {
            const fechaIngresoValida = ensureDate(user.fechaIngreso);
            const fechaBase = useCustomDate && fechaIngresoCustom
                ? fechaIngresoCustom.toDate()
                : fechaIngresoValida;

            const resumen = calcularTodosLosPeriodos(fechaBase);
            setResumenVacaciones(resumen);
            
            // Seleccionar automáticamente períodos activos y próximos a vencer
            const periodosACrear = resumen.periodos
                .filter(p => p.status === 'activo' || p.status === 'proximo_vencer')
                .map(p => p.year);
            
            setSelectedPeriods(periodosACrear);
            setEditMode(false);
            setCurrentStep(0);
        }
    }, [user, visible, useCustomDate, fechaIngresoCustom]);

    const handleFechaIngresoChange = (date: dayjs.Dayjs | null) => {
        if (!date || !user) return;
        setFechaIngresoCustom(date);

        const resumen = calcularTodosLosPeriodos(date.toDate());
        setResumenVacaciones(resumen);
        
        // Actualizar selección
        const periodosACrear = resumen.periodos
            .filter(p => p.status === 'activo' || p.status === 'proximo_vencer')
            .map(p => p.year);
        
        setSelectedPeriods(periodosACrear);
    };

    const handleSave = async () => {
        try {
            if (!resumenVacaciones || selectedPeriods.length === 0) {
                Modal.error({
                    title: 'Error',
                    content: 'Debe seleccionar al menos un período para crear'
                });
                return;
            }

            setLoading(true);

            // Actualizar fecha de ingreso si es necesario
            if (useCustomDate && fechaIngresoCustom && onUpdateUser) {
                const nuevaFecha = fechaIngresoCustom.toDate();
                if (!dayjs(nuevaFecha).isSame(dayjs(user!.fechaIngreso), 'day')) {
                    await onUpdateUser(user!.id, { fechaIngreso: nuevaFecha });
                }
            }

            // Crear balances para los períodos seleccionados
            const balancesToCreate: Omit<VacationBalance, 'id' | 'createdAt' | 'updatedAt'>[] = resumenVacaciones.periodos
                .filter(periodo => selectedPeriods.includes(periodo.year))
                .map(periodo => ({
                    userId: user!.id,
                    year: periodo.year,
                    fechaInicioPeriodo: periodo.fechaInicioPeriodo,
                    fechaFinPeriodo: periodo.fechaFinPeriodo,
                    fechaVencimiento: periodo.fechaVencimiento,
                    diasCorresponden: periodo.diasCorresponden,
                    diasDisponibles: periodo.diasDisponibles,
                    diasTomados: 0,
                    diasVencidos: periodo.diasVencidos,
                    status: (periodo.status === 'vencido' ? 'vencido' : 'activo') as 'activo' | 'vencido' | 'usado'
                }));

            console.log('Balances a crear:', balancesToCreate);

            await onSave(balancesToCreate);
            handleClose();
        } catch (error: any) {
            console.error('Error al guardar balances:', error);
            Modal.error({
                title: 'Error',
                content: `No se pudieron crear los balances: ${error.message || 'Error desconocido'}`
            });
        } finally {
            setLoading(false);
        }
    };

    const handleClose = () => {
        form.resetFields();
        setResumenVacaciones(null);
        setEditMode(false);
        setCurrentStep(0);
        setUseCustomDate(false);
        setFechaIngresoCustom(null);
        setSelectedPeriods([]);
        onClose();
    };

    const handleNext = () => {
        setCurrentStep(prev => Math.min(prev + 1, 2));
    };

    const handlePrev = () => {
        setCurrentStep(prev => Math.max(prev - 1, 0));
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'activo': return 'green';
            case 'proximo_vencer': return 'orange';
            case 'vencido': return 'red';
            default: return 'default';
        }
    };

    const getStatusText = (status: string) => {
        switch (status) {
            case 'activo': return 'Activo';
            case 'proximo_vencer': return 'Próximo a vencer';
            case 'vencido': return 'Vencido';
            default: return status;
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'activo': return <CheckCircleOutlined />;
            case 'proximo_vencer': return <WarningOutlined />;
            case 'vencido': return <ExclamationCircleOutlined />;
            default: return null;
        }
    };

    if (!user || !resumenVacaciones) return null;

    const steps = [
        {
            title: 'Antigüedad',
            description: 'Verificar fecha de ingreso',
            icon: <ClockCircleOutlined />
        },
        {
            title: 'Períodos',
            description: 'Revisar todos los períodos',
            icon: <CalculatorOutlined />
        },
        {
            title: 'Confirmación',
            description: 'Crear balances',
            icon: <SaveOutlined />
        }
    ];

    const columns = [
        {
            title: 'Período',
            dataIndex: 'year',
            key: 'year',
            render: (year: number) => <Text strong>Año {year}</Text>
        },
        {
            title: 'Status',
            dataIndex: 'status',
            key: 'status',
            render: (status: string) => (
                <Tag color={getStatusColor(status)} icon={getStatusIcon(status)}>
                    {getStatusText(status)}
                </Tag>
            )
        },
        {
            title: 'Días',
            dataIndex: 'diasCorresponden',
            key: 'diasCorresponden',
            render: (dias: number) => <Text strong>{dias} días</Text>
        },
        {
            title: 'Adquiridos',
            dataIndex: 'fechaAdquisicion',
            key: 'fechaAdquisicion',
            render: (fecha: Date) => dayjs(fecha).format('DD/MM/YYYY')
        },
        {
            title: 'Vencen',
            dataIndex: 'fechaVencimiento',
            key: 'fechaVencimiento',
            render: (fecha: Date, record: PeriodoVacacional) => (
                <div>
                    <div>{dayjs(fecha).format('DD/MM/YYYY')}</div>
                    {record.status !== 'vencido' && (
                        <Text type="secondary" className="text-xs">
                            {record.diasParaVencer} días restantes
                        </Text>
                    )}
                </div>
            )
        },
        {
            title: 'Disponibles',
            dataIndex: 'diasDisponibles',
            key: 'diasDisponibles',
            render: (dias: number, record: PeriodoVacacional) => (
                <Text className={record.status === 'vencido' ? 'text-red-500' : 'text-green-600'}>
                    {dias} días
                </Text>
            )
        }
    ];

    return (
        <Modal
            title={
                <Space>
                    <CalculatorOutlined />
                    <span>Gestionar Vacaciones - {user.nombre}</span>
                </Space>
            }
            open={visible}
            onCancel={handleClose}
            width={1200}
            footer={null}
            destroyOnClose
        >
            <div className="space-y-6">
                <Steps current={currentStep} items={steps} />

                {/* Paso 1: Gestión de Antigüedad */}
                {currentStep === 0 && (
                    <Card title="Paso 1: Verificar Antigüedad y Fecha de Ingreso">
                        <div className="space-y-6">
                            <Row gutter={[24, 24]}>
                                <Col xs={24} lg={12}>
                                    <Alert
                                        message="Información Actual del Empleado"
                                        description={
                                            <Descriptions size="small" column={1}>
                                                <Descriptions.Item label="Fecha de Ingreso">
                                                    {dayjs(ensureDate(user.fechaIngreso)).format('DD/MM/YYYY')}
                                                </Descriptions.Item>
                                                <Descriptions.Item label="Antigüedad Total">
                                                    {calcularAntiguedad(ensureDate(user.fechaIngreso)).años} años, {calcularAntiguedad(ensureDate(user.fechaIngreso)).meses} meses, {calcularAntiguedad(ensureDate(user.fechaIngreso)).dias} días
                                                </Descriptions.Item>
                                            </Descriptions>
                                        }
                                        type="info"
                                        showIcon
                                    />
                                </Col>

                                <Col xs={24} lg={12}>
                                    <Card size="small" className="bg-blue-50">
                                        <Title level={5}>Resumen de Vacaciones</Title>
                                        <Row gutter={16}>
                                            <Col span={12}>
                                                <Statistic
                                                    title="Total Histórico"
                                                    value={resumenVacaciones.totalHistorico}
                                                    suffix="días"
                                                    valueStyle={{ color: '#1890ff' }}
                                                />
                                            </Col>
                                            <Col span={12}>
                                                <Statistic
                                                    title="Activos"
                                                    value={resumenVacaciones.totalActivos}
                                                    suffix="días"
                                                    valueStyle={{ color: '#52c41a' }}
                                                />
                                            </Col>
                                        </Row>
                                        <Row gutter={16} className="mt-4">
                                            <Col span={12}>
                                                <Statistic
                                                    title="Vencidos"
                                                    value={resumenVacaciones.totalVencidos}
                                                    suffix="días"
                                                    valueStyle={{ color: '#ff4d4f' }}
                                                />
                                            </Col>
                                            <Col span={12}>
                                                <Statistic
                                                    title="Próximos a Vencer"
                                                    value={resumenVacaciones.proximosVencer}
                                                    suffix="días"
                                                    valueStyle={{ color: '#fa8c16' }}
                                                />
                                            </Col>
                                        </Row>
                                    </Card>
                                </Col>
                            </Row>

                            <div className="flex items-center space-x-4 p-4 bg-gray-50 rounded-lg">
                                <Switch
                                    checked={useCustomDate}
                                    onChange={setUseCustomDate}
                                />
                                <Text>Modificar fecha de ingreso para este cálculo</Text>
                                <Tooltip title="Al activar esta opción, podrás ajustar la fecha de ingreso y se actualizará en el sistema">
                                    <InfoCircleOutlined className="text-gray-500" />
                                </Tooltip>
                            </div>

                            {useCustomDate && (
                                <Form form={form} layout="vertical">
                                    <Form.Item
                                        name="fechaIngreso"
                                        label="Nueva Fecha de Ingreso"
                                        rules={[{ required: true, message: 'La fecha de ingreso es obligatoria' }]}
                                    >
                                        <DatePicker
                                            style={{ width: '100%' }}
                                            format="DD/MM/YYYY"
                                            placeholder="Seleccionar fecha de ingreso"
                                            disabledDate={(current) => current && current > dayjs()}
                                            onChange={handleFechaIngresoChange}
                                            value={fechaIngresoCustom}
                                        />
                                    </Form.Item>
                                </Form>
                            )}

                            {resumenVacaciones.proximaFechaVencimiento && (
                                <Alert
                                    message="¡Atención! Vacaciones próximas a vencer"
                                    description={`Tienes vacaciones que vencen el ${dayjs(resumenVacaciones.proximaFechaVencimiento).format('DD/MM/YYYY')}`}
                                    type="warning"
                                    showIcon
                                />
                            )}

                            <div className="flex justify-end space-x-2">
                                <Button onClick={handleClose}>Cancelar</Button>
                                <Button type="primary" onClick={handleNext}>
                                    Revisar Períodos
                                </Button>
                            </div>
                        </div>
                    </Card>
                )}

                {/* Paso 2: Revisión de Todos los Períodos */}
                {currentStep === 1 && (
                    <Card title="Paso 2: Revisar Todos los Períodos de Vacaciones">
                        <div className="space-y-6">
                            <Alert
                                message="Historial Completo de Vacaciones"
                                description={`Se muestran todos los períodos desde el ingreso del empleado. Los períodos marcados se crearán en el sistema.`}
                                type="info"
                                showIcon
                            />

                            <Table
                                dataSource={resumenVacaciones.periodos}
                                columns={columns}
                                rowKey="year"
                                pagination={false}
                                size="middle"
                                rowSelection={{
                                    selectedRowKeys: selectedPeriods,
                                    onChange: (selectedKeys) => setSelectedPeriods(selectedKeys as number[]),
                                    getCheckboxProps: (record) => ({
                                        disabled: false, // Permitir seleccionar cualquier período
                                        name: `periodo-${record.year}`,
                                    }),
                                }}
                                rowClassName={(record) => {
                                    switch (record.status) {
                                        case 'vencido': return 'bg-red-50';
                                        case 'proximo_vencer': return 'bg-orange-50';
                                        case 'activo': return 'bg-green-50';
                                        default: return '';
                                    }
                                }}
                            />

                            <Divider />

                            <Card size="small" className="bg-gray-50">
                                <Title level={5}>Políticas de Vacaciones</Title>
                                <div className="grid grid-cols-2 gap-4 text-sm">
                                    <div>
                                        <Text strong>1 año:</Text> 12 días (vencen después de 1 año)
                                    </div>
                                    <div>
                                        <Text strong>2 años:</Text> 14 días (vencen después de 1 año)
                                    </div>
                                    <div>
                                        <Text strong>3 años:</Text> 16 días (vencen después de 1 año)
                                    </div>
                                    <div>
                                        <Text strong>4 años:</Text> 18 días (vencen después de 1 año)
                                    </div>
                                    <div>
                                        <Text strong>5-9 años:</Text> 20 días (vencen después de 1 año)
                                    </div>
                                    <div>
                                        <Text strong>10+ años:</Text> 22+ días (vencen después de 1 año)
                                    </div>
                                </div>
                            </Card>

                            <div className="flex justify-between">
                                <Button onClick={handlePrev}>Anterior</Button>
                                <Button 
                                    type="primary" 
                                    onClick={handleNext}
                                    disabled={selectedPeriods.length === 0}
                                >
                                    Confirmar Selección ({selectedPeriods.length} períodos)
                                </Button>
                            </div>
                        </div>
                    </Card>
                )}

                {/* Paso 3: Confirmación */}
                {currentStep === 2 && (
                    <Card title="Paso 3: Confirmar Creación de Balances">
                        <div className="space-y-6">
                            <Alert
                                message={`Se crearán ${selectedPeriods.length} balance(s) de vacaciones`}
                                type="success"
                                showIcon
                            />

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {resumenVacaciones.periodos
                                    .filter(periodo => selectedPeriods.includes(periodo.year))
                                    .map(periodo => (
                                        <Card
                                            key={periodo.year}
                                            size="small"
                                            title={`Período ${periodo.year} - ${getStatusText(periodo.status)}`}
                                            extra={<Tag color={getStatusColor(periodo.status)}>{periodo.diasCorresponden} días</Tag>}
                                            className={periodo.status === 'vencido' ? 'border-red-300' : 
                                                      periodo.status === 'proximo_vencer' ? 'border-orange-300' : 
                                                      'border-green-300'}
                                        >
                                            <Descriptions size="small" column={1}>
                                                <Descriptions.Item label="Adquirido">
                                                    {dayjs(periodo.fechaAdquisicion).format('DD/MM/YYYY')}
                                                </Descriptions.Item>
                                                <Descriptions.Item label="Vence">
                                                    {dayjs(periodo.fechaVencimiento).format('DD/MM/YYYY')}
                                                </Descriptions.Item>
                                                <Descriptions.Item label="Días Disponibles">
                                                    <Text strong className={periodo.status === 'vencido' ? 'text-red-500' : 'text-green-600'}>
                                                        {periodo.diasDisponibles}
                                                    </Text>
                                                </Descriptions.Item>
                                                {periodo.status === 'vencido' && (
                                                    <Descriptions.Item label="Días Vencidos">
                                                        <Text className="text-red-500">{periodo.diasVencidos}</Text>
                                                    </Descriptions.Item>
                                                )}
                                                {periodo.status !== 'vencido' && (
                                                    <Descriptions.Item label="Días para vencer">
                                                        <Text>{periodo.diasParaVencer} días</Text>
                                                    </Descriptions.Item>
                                                )}
                                            </Descriptions>
                                        </Card>
                                    ))}
                            </div>

                            {useCustomDate && fechaIngresoCustom && (
                                <Alert
                                    message="Actualización de Fecha de Ingreso"
                                    description={`La fecha de ingreso del empleado será actualizada a ${fechaIngresoCustom.format('DD/MM/YYYY')}`}
                                    type="warning"
                                    showIcon
                                />
                            )}

                            <Alert
                                message="Importante"
                                description="Los balances creados se activarán automáticamente y comenzarán a rastrear las vacaciones del empleado. Los períodos vencidos se crearán con estado 'vencido' para mantener el historial."
                                type="info"
                                showIcon
                            />

                            <div className="flex justify-between">
                                <Button onClick={handlePrev}>Anterior</Button>
                                <Space>
                                    <Button onClick={handleClose}>Cancelar</Button>
                                    <Button
                                        type="primary"
                                        icon={<SaveOutlined />}
                                        onClick={handleSave}
                                        loading={loading}
                                        size="large"
                                    >
                                        Crear {selectedPeriods.length} Balance(s)
                                    </Button>
                                </Space>
                            </div>
                        </div>
                    </Card>
                )}
            </div>
        </Modal>
    );
};

export default CreateBalanceModal;