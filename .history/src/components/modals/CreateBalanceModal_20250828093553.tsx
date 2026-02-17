// src/components/modals/CreateBalanceModal.tsx (MEJORADO)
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
    Divider,
    Card,
    Steps,
    Row,
    Col,
    Tooltip,
    Switch
} from 'antd';
import {
    CalculatorOutlined,
    EditOutlined,
    SaveOutlined,
    ClockCircleOutlined,
    InfoCircleOutlined,
    CalendarOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { UserWithPuesto } from '../../hooks/useUsers';
import { VacationBalance } from '../../types/Vacaciones';
import { convertToDate } from '../../utils/dateUtils';

const { Text, Title } = Typography;
const { Step } = Steps;

interface CreateBalanceModalProps {
    visible: boolean;
    user: UserWithPuesto | null;
    onClose: () => void;
    onSave: (balanceData: Omit<VacationBalance, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
    onUpdateUser?: (userId: string, updates: Partial<UserWithPuesto>) => Promise<void>;
    calcularDiasVacaciones: (fechaIngreso: any) => number;
    calcularAntiguedad: (fechaIngreso: any) => { años: number; meses: number; dias: number };
}

interface BalanceCalculation {
    year: number;
    diasCorresponden: number;
    fechaInicioPeriodo: Date;
    fechaFinPeriodo: Date;
    fechaVencimiento: Date;
    antiguedad: { años: number; meses: number; dias: number };
    fechaIngreso: Date;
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
    const [calculatedData, setCalculatedData] = useState<BalanceCalculation | null>(null);
    const [currentStep, setCurrentStep] = useState(0);
    const [editMode, setEditMode] = useState(false);
    const [fechaIngresoCustom, setFechaIngresoCustom] = useState<dayjs.Dayjs | null>(null);
    const [useCustomDate, setUseCustomDate] = useState(false);

    // Función para calcular el período vacacional y toda la información necesaria
    const calcularPeriodoVacacional = (fechaIngreso: Date, customDate?: Date): BalanceCalculation => {
        const fechaBase = customDate || fechaIngreso;
        const ingreso = dayjs(fechaBase);
        const hoy = dayjs();

        // Calcular el año de antigüedad actual
        const añosCompletos = hoy.diff(ingreso, 'year');
        const currentYear = añosCompletos + 1;

        // Calcular fechas del período actual
        const inicioAniversario = ingreso.add(añosCompletos, 'year'); // 20/08/2025
        const finAniversario = inicioAniversario.add(1, 'year').subtract(1, 'day'); // 19/08/2026
        const fechaVencimiento = inicioAniversario.add(1, 'year'); // 20/08/2026 ✅

        return {
            year: currentYear,
            diasCorresponden: calcularDiasVacaciones(fechaBase),
            fechaInicioPeriodo: inicioAniversario.toDate(),
            fechaFinPeriodo: finAniversario.toDate(),
            fechaVencimiento: finAniversario.toDate(),
            antiguedad: calcularAntiguedad(fechaBase),
            fechaIngreso: fechaBase
        };
    };

    // Recalcular cuando cambie la fecha de ingreso personalizada
    useEffect(() => {
        if (user && visible) {
            const fechaIngresoValida: Date = convertToDate(user.fechaIngreso) ?? new Date();

            const fechaBase = useCustomDate && fechaIngresoCustom
                ? fechaIngresoCustom.toDate()
                : fechaIngresoValida;

            const calculated = calcularPeriodoVacacional(fechaBase); // ← ahora recibe Date
            setCalculatedData(calculated);

            // Establecer valores en el formulario
            form.setFieldsValue({
                fechaIngreso: useCustomDate && fechaIngresoCustom ?
                    fechaIngresoCustom :
                    dayjs(user.fechaIngreso),
                year: calculated.year,
                diasCorresponden: calculated.diasCorresponden,
                diasDisponibles: calculated.diasCorresponden,
                fechaInicioPeriodo: dayjs(calculated.fechaInicioPeriodo),
                fechaFinPeriodo: dayjs(calculated.fechaFinPeriodo),
                fechaVencimiento: dayjs(calculated.fechaVencimiento)
            });

            setEditMode(false);
            setCurrentStep(0);
        }
    }, [user, visible, form, useCustomDate, fechaIngresoCustom]);

    // Manejar cambio de fecha de ingreso
    const handleFechaIngresoChange = (date: dayjs.Dayjs | null) => {
        if (!date || !user) return;

        setFechaIngresoCustom(date);

        // ✅ Aseguramos que sea Date
        const fechaBase: Date = date.toDate(); // dayjs().toDate() siempre devuelve Date

        const calculated = calcularPeriodoVacacional(fechaBase);
        setCalculatedData(calculated);

        // Actualizar formulario
        form.setFieldsValue({
            year: calculated.year,
            diasCorresponden: calculated.diasCorresponden,
            diasDisponibles: calculated.diasCorresponden,
            fechaInicioPeriodo: dayjs(calculated.fechaInicioPeriodo),
            fechaFinPeriodo: dayjs(calculated.fechaFinPeriodo),
            fechaVencimiento: dayjs(calculated.fechaVencimiento)
        });
    };

    // Validar datos antes de guardar
    const validateBalanceData = (data: any): string[] => {
        const errors: string[] = [];

        if (data.diasCorresponden < 0 || data.diasCorresponden > 50) {
            errors.push('Los días que corresponden debe estar entre 0 y 50');
        }

        if (data.diasDisponibles < 0 || data.diasDisponibles > data.diasCorresponden + 10) {
            errors.push('Los días disponibles no pueden ser negativos o exceder significativamente los que corresponden');
        }

        if (!data.fechaInicioPeriodo || !data.fechaFinPeriodo || !data.fechaVencimiento) {
            errors.push('Todas las fechas son obligatorias');
        }

        if (data.fechaInicioPeriodo && data.fechaFinPeriodo &&
            dayjs(data.fechaFinPeriodo).isBefore(dayjs(data.fechaInicioPeriodo))) {
            errors.push('La fecha fin del período debe ser posterior a la fecha inicio');
        }

        if (data.fechaVencimiento && data.fechaFinPeriodo &&
            dayjs(data.fechaVencimiento).isBefore(dayjs(data.fechaFinPeriodo))) {
            errors.push('La fecha de vencimiento debe ser posterior al fin del período');
        }

        return errors;
    };

    // Guardar balance y actualizar usuario si es necesario
    const handleSave = async () => {
        try {
            const formData = await form.validateFields();
            const errors = validateBalanceData(formData);

            if (errors.length > 0) {
                Modal.error({
                    title: 'Errores de validación',
                    content: (
                        <ul>
                            {errors.map((error, index) => (
                                <li key={index}>{error}</li>
                            ))}
                        </ul>
                    )
                });
                return;
            }

            setLoading(true);

            // Si se cambió la fecha de ingreso, actualizar el usuario primero
            if (useCustomDate && fechaIngresoCustom && onUpdateUser) {
                const nuevaFechaIngreso = fechaIngresoCustom.toDate();
                if (!dayjs(nuevaFechaIngreso).isSame(dayjs(user!.fechaIngreso), 'day')) {
                    await onUpdateUser(user!.id, {
                        fechaIngreso: nuevaFechaIngreso
                    });
                }
            }

            // Crear el balance
            const balanceData: Omit<VacationBalance, 'id' | 'createdAt' | 'updatedAt'> = {
                userId: user!.id,
                year: formData.year,
                fechaInicioPeriodo: formData.fechaInicioPeriodo.toDate(),
                fechaFinPeriodo: formData.fechaFinPeriodo.toDate(),
                fechaVencimiento: formData.fechaVencimiento.toDate(),
                diasCorresponden: formData.diasCorresponden,
                diasDisponibles: formData.diasDisponibles,
                diasTomados: 0,
                diasVencidos: 0,
                status: 'activo'
            };

            await onSave(balanceData);
            handleClose();
        } catch (error) {
            console.error('Error saving balance:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleClose = () => {
        form.resetFields();
        setCalculatedData(null);
        setEditMode(false);
        setCurrentStep(0);
        setUseCustomDate(false);
        setFechaIngresoCustom(null);
        onClose();
    };

    const handleNext = () => {
        setCurrentStep(prev => Math.min(prev + 1, 2));
    };

    const handlePrev = () => {
        setCurrentStep(prev => Math.max(prev - 1, 0));
    };

    if (!user || !calculatedData) return null;

    const steps = [
        {
            title: 'Antigüedad',
            description: 'Verificar fecha de ingreso',
            icon: <ClockCircleOutlined />
        },
        {
            title: 'Cálculo',
            description: 'Revisar días calculados',
            icon: <CalculatorOutlined />
        },
        {
            title: 'Confirmación',
            description: 'Crear balance',
            icon: <SaveOutlined />
        }
    ];

    return (
        <Modal
            title={
                <Space>
                    <CalculatorOutlined />
                    <span>Crear Balance de Vacaciones - {user.nombre}</span>
                </Space>
            }
            open={visible}
            onCancel={handleClose}
            width={900}
            footer={null}
            destroyOnClose
        >
            <div className="space-y-6">
                {/* Steps */}
                <Steps current={currentStep} items={steps} />

                {/* Paso 1: Gestión de Antigüedad */}
                {currentStep === 0 && (
                    <Card title="Paso 1: Verificar Antigüedad">
                        <div className="space-y-4">
                            <Alert
                                message="Información Actual del Empleado"
                                description={
                                    <Descriptions size="small" column={2}>
                                        <Descriptions.Item label="Fecha de Ingreso Registrada">
                                            {dayjs(user.fechaIngreso).format('DD/MM/YYYY')}
                                        </Descriptions.Item>
                                        <Descriptions.Item label="Antigüedad Actual">
                                            {calculatedData.antiguedad.años} años, {calculatedData.antiguedad.meses} meses, {calculatedData.antiguedad.dias} días
                                        </Descriptions.Item>
                                    </Descriptions>
                                }
                                type="info"
                                showIcon
                            />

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
                                        />
                                    </Form.Item>
                                </Form>
                            )}

                            <Card size="small" className="bg-blue-50">
                                <Title level={5}>Cálculo de Vacaciones por Antigüedad</Title>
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

                            <div className="flex justify-end space-x-2">
                                <Button onClick={handleClose}>Cancelar</Button>
                                <Button type="primary" onClick={handleNext}>
                                    Continuar
                                </Button>
                            </div>
                        </div>
                    </Card>
                )}

                {/* Paso 2: Revisión de Cálculos */}
                {currentStep === 1 && (
                    <Card title="Paso 2: Revisar Cálculos Automáticos">
                        <div className="space-y-4">
                            <Alert
                                message="Cálculos Basados en la Antigüedad"
                                description={`Empleado con ${calculatedData.antiguedad.años} años de antigüedad`}
                                type="success"
                                showIcon
                            />

                            {!editMode ? (
                                <div className="space-y-4">
                                    <Descriptions bordered column={1}>
                                        <Descriptions.Item label="Período de Vacaciones">
                                            <Text strong>Año {calculatedData.year}</Text>
                                        </Descriptions.Item>
                                        <Descriptions.Item label="Días que Corresponden">
                                            <Text strong className="text-blue-600">{calculatedData.diasCorresponden} días</Text>
                                        </Descriptions.Item>
                                        <Descriptions.Item label="Inicio del Período">
                                            {dayjs(calculatedData.fechaInicioPeriodo).format('DD/MM/YYYY')}
                                        </Descriptions.Item>
                                        <Descriptions.Item label="Fin del Período">
                                            {dayjs(calculatedData.fechaFinPeriodo).format('DD/MM/YYYY')}
                                        </Descriptions.Item>
                                        <Descriptions.Item label="Fecha de Vencimiento">
                                            <Text className="text-red-600">
                                                {dayjs(calculatedData.fechaVencimiento).format('DD/MM/YYYY')}
                                            </Text>
                                        </Descriptions.Item>
                                    </Descriptions>

                                    <Alert
                                        message="Importante: Política de Vencimiento"
                                        description="Las vacaciones se adquieren al cumplir cada año de servicio y deben usarse dentro del año siguiente. Por ejemplo, si cumples 1 año el 23 de agosto de 2025, tienes hasta el 23 de agosto de 2026 para tomar esas vacaciones."
                                        type="warning"
                                        showIcon
                                    />

                                    <div className="flex items-center space-x-2">
                                        <Button
                                            icon={<EditOutlined />}
                                            onClick={() => setEditMode(true)}
                                        >
                                            Editar Valores Manualmente
                                        </Button>
                                        <Text type="secondary" className="text-xs">
                                            (Solo si hay circunstancias especiales)
                                        </Text>
                                    </div>
                                </div>
                            ) : (
                                <Form form={form} layout="vertical">
                                    <Alert
                                        message="Modo de Edición Activado"
                                        description="Modifica solo si hay circunstancias especiales que justifiquen cambios en los valores calculados"
                                        type="warning"
                                        showIcon
                                        className="mb-4"
                                    />

                                    <Row gutter={[16, 16]}>
                                        <Col xs={24} md={12}>
                                            <Form.Item
                                                name="year"
                                                label="Período de Vacaciones (Año)"
                                                rules={[{ required: true, message: 'El año es obligatorio' }]}
                                            >
                                                <InputNumber min={1} max={50} style={{ width: '100%' }} />
                                            </Form.Item>
                                        </Col>

                                        <Col xs={24} md={12}>
                                            <Form.Item
                                                name="diasCorresponden"
                                                label="Días que Corresponden"
                                                rules={[
                                                    { required: true, message: 'Los días son obligatorios' },
                                                    { type: 'number', min: 0, max: 50, message: 'Debe estar entre 0 y 50 días' }
                                                ]}
                                            >
                                                <InputNumber min={0} max={50} style={{ width: '100%' }} />
                                            </Form.Item>
                                        </Col>

                                        <Col xs={24} md={12}>
                                            <Form.Item
                                                name="diasDisponibles"
                                                label="Días Disponibles Iniciales"
                                                rules={[
                                                    { required: true, message: 'Los días disponibles son obligatorios' },
                                                    { type: 'number', min: 0, message: 'No puede ser negativo' }
                                                ]}
                                                tooltip="Normalmente igual a los días que corresponden"
                                            >
                                                <InputNumber min={0} max={60} style={{ width: '100%' }} />
                                            </Form.Item>
                                        </Col>

                                        <Col xs={24} md={12}>
                                            <Form.Item
                                                name="fechaInicioPeriodo"
                                                label="Fecha Inicio del Período"
                                                rules={[{ required: true, message: 'La fecha inicio es obligatoria' }]}
                                            >
                                                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
                                            </Form.Item>
                                        </Col>

                                        <Col xs={24} md={12}>
                                            <Form.Item
                                                name="fechaFinPeriodo"
                                                label="Fecha Fin del Período"
                                                rules={[{ required: true, message: 'La fecha fin es obligatoria' }]}
                                            >
                                                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
                                            </Form.Item>
                                        </Col>

                                        <Col xs={24} md={12}>
                                            <Form.Item
                                                name="fechaVencimiento"
                                                label="Fecha de Vencimiento"
                                                rules={[{ required: true, message: 'La fecha de vencimiento es obligatoria' }]}
                                                tooltip="Fecha límite para usar las vacaciones"
                                            >
                                                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
                                            </Form.Item>
                                        </Col>
                                    </Row>

                                    <Button
                                        type="dashed"
                                        onClick={() => setEditMode(false)}
                                    >
                                        Volver a Valores Calculados
                                    </Button>
                                </Form>
                            )}

                            <div className="flex justify-between">
                                <Button onClick={handlePrev}>Anterior</Button>
                                <Button type="primary" onClick={handleNext}>
                                    Continuar
                                </Button>
                            </div>
                        </div>
                    </Card>
                )}

                {/* Paso 3: Confirmación */}
                {currentStep === 2 && (
                    <Card title="Paso 3: Confirmar Creación del Balance">
                        <div className="space-y-4">
                            <Alert
                                message="Resumen del Balance a Crear"
                                type="success"
                                showIcon
                            />

                            <Descriptions bordered column={2}>
                                <Descriptions.Item label="Empleado">
                                    {user.nombre}
                                </Descriptions.Item>
                                <Descriptions.Item label="Período">
                                    Año {calculatedData.year}
                                </Descriptions.Item>
                                <Descriptions.Item label="Días que Corresponden">
                                    <Text strong className="text-blue-600">
                                        {form.getFieldValue('diasCorresponden') || calculatedData.diasCorresponden} días
                                    </Text>
                                </Descriptions.Item>
                                <Descriptions.Item label="Días Disponibles Iniciales">
                                    <Text strong className="text-green-600">
                                        {form.getFieldValue('diasDisponibles') || calculatedData.diasCorresponden} días
                                    </Text>
                                </Descriptions.Item>
                                <Descriptions.Item label="Período Vigente">
                                    {dayjs(form.getFieldValue('fechaInicioPeriodo') || calculatedData.fechaInicioPeriodo).format('DD/MM/YYYY')} - {dayjs(form.getFieldValue('fechaFinPeriodo') || calculatedData.fechaFinPeriodo).format('DD/MM/YYYY')}
                                </Descriptions.Item>
                                <Descriptions.Item label="Vencimiento">
                                    <Text className="text-red-600">
                                        {dayjs(form.getFieldValue('fechaVencimiento') || calculatedData.fechaVencimiento).format('DD/MM/YYYY')}
                                    </Text>
                                </Descriptions.Item>
                            </Descriptions>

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
                                description="Una vez creado el balance, se activará automáticamente y comenzará a rastrear las vacaciones tomadas por el empleado."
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
                                    >
                                        Crear Balance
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