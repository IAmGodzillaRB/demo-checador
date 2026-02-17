// src/components/modals/CreateBalanceModal.tsx (CORREGIDO - Error de campos undefined)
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
import { ensureDate } from '../../utils/dateUtils';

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

    // Calcular período: vacaciones vencen 1 año después de adquirirse
    const calcularPeriodoVacacional = (fechaBase: Date): BalanceCalculation => {
        const ingreso = dayjs(fechaBase);
        const hoy = dayjs();

        const añosCompletos = hoy.diff(ingreso, 'year');
        const fechaAdquisicion = ingreso.add(añosCompletos, 'year');
        const currentYear = añosCompletos + 1;

        const inicioPeriodo = fechaAdquisicion;
        const finPeriodo = fechaAdquisicion.add(1, 'year').subtract(1, 'day');
        const fechaVencimiento = fechaAdquisicion.add(1, 'year');

        return {
            year: currentYear,
            diasCorresponden: calcularDiasVacaciones(fechaBase),
            fechaInicioPeriodo: inicioPeriodo.toDate(),
            fechaFinPeriodo: finPeriodo.toDate(),
            fechaVencimiento: fechaVencimiento.toDate(),
            antiguedad: calcularAntiguedad(fechaBase),
            fechaIngreso: fechaBase
        };
    };

    // Recalcular cuando cambie la fecha
    useEffect(() => {
        if (user && visible) {
            const fechaIngresoValida = ensureDate(user.fechaIngreso);
            const fechaBase = useCustomDate && fechaIngresoCustom
                ? fechaIngresoCustom.toDate()
                : fechaIngresoValida;

            const calculated = calcularPeriodoVacacional(fechaBase);
            setCalculatedData(calculated);

            // CORREGIDO: Establecer valores en el formulario con validación
            form.setFieldsValue({
                fechaIngreso: useCustomDate && fechaIngresoCustom ? fechaIngresoCustom : dayjs(fechaIngresoValida),
                year: calculated.year || 1, // Asegurar que no sea undefined
                diasCorresponden: calculated.diasCorresponden || 0,
                diasDisponibles: calculated.diasCorresponden || 0,
                fechaInicioPeriodo: dayjs(calculated.fechaInicioPeriodo),
                fechaFinPeriodo: dayjs(calculated.fechaFinPeriodo),
                fechaVencimiento: dayjs(calculated.fechaVencimiento)
            });

            setEditMode(false);
            setCurrentStep(0);
        }
    }, [user, visible, useCustomDate, fechaIngresoCustom]);

    const handleFechaIngresoChange = (date: dayjs.Dayjs | null) => {
        if (!date || !user) return;
        setFechaIngresoCustom(date);

        const calculated = calcularPeriodoVacacional(date.toDate());
        setCalculatedData(calculated);

        // CORREGIDO: Asegurar valores válidos
        form.setFieldsValue({
            year: calculated.year || 1,
            diasCorresponden: calculated.diasCorresponden || 0,
            diasDisponibles: calculated.diasCorresponden || 0,
            fechaInicioPeriodo: dayjs(calculated.fechaInicioPeriodo),
            fechaFinPeriodo: dayjs(calculated.fechaFinPeriodo),
            fechaVencimiento: dayjs(calculated.fechaVencimiento)
        });
    };

    // CORREGIDO: Función de validación mejorada
    const validateBalanceData = (formData: any): string[] => {
        const errors: string[] = [];

        // CORREGIDO: Obtener valores con fallbacks seguros
        const year = formData.year ?? calculatedData?.year ?? 1;
        const diasCorresponden = formData.diasCorresponden ?? calculatedData?.diasCorresponden ?? 0;
        const diasDisponibles = formData.diasDisponibles ?? calculatedData?.diasCorresponden ?? 0;

        // Validar year
        if (!year || year < 1 || year > 50) {
            errors.push('El año del período debe estar entre 1 y 50');
        }

        // Validar días
        if (diasCorresponden == null || diasCorresponden < 0 || diasCorresponden > 50) {
            errors.push('Los días que corresponden deben estar entre 0 y 50');
        }

        if (diasDisponibles == null || diasDisponibles < 0) {
            errors.push('Los días disponibles no pueden ser negativos');
        }

        if (diasDisponibles > diasCorresponden + 5) {
            errors.push('Los días disponibles no deben exceder significativamente los que corresponden');
        }

        // CORREGIDO: Validar fechas - obtener valores con fallbacks
        const fechaInicio = formData.fechaInicioPeriodo ?? (calculatedData ? dayjs(calculatedData.fechaInicioPeriodo) : null);
        const fechaFin = formData.fechaFinPeriodo ?? (calculatedData ? dayjs(calculatedData.fechaFinPeriodo) : null);
        const fechaVencimiento = formData.fechaVencimiento ?? (calculatedData ? dayjs(calculatedData.fechaVencimiento) : null);

        // CORREGIDO: Función de validación de fechas mejorada
        const isValidDate = (date: any): boolean => {
            if (!date) return false;
            
            try {
                // Si ya es un objeto dayjs válido
                if (dayjs.isDayjs(date)) {
                    return date.isValid();
                }
                
                // Si es un objeto Date
                if (date instanceof Date) {
                    return !isNaN(date.getTime());
                }
                
                // Si es un string o timestamp, intentar convertir
                const converted = dayjs(date);
                return converted.isValid();
            } catch (error) {
                return false;
            }
        };

        // Validar existencia y validez de fechas
        if (!isValidDate(fechaInicio)) {
            errors.push('La fecha de inicio del período es obligatoria y debe ser válida');
        }
        if (!isValidDate(fechaFin)) {
            errors.push('La fecha de fin del período es obligatoria y debe ser válida');
        }
        if (!isValidDate(fechaVencimiento)) {
            errors.push('La fecha de vencimiento es obligatoria y debe ser válida');
        }

        // Comparaciones de fechas solo si son válidas
        if (isValidDate(fechaInicio) && isValidDate(fechaFin)) {
            const inicio = dayjs.isDayjs(fechaInicio) ? fechaInicio : dayjs(fechaInicio);
            const fin = dayjs.isDayjs(fechaFin) ? fechaFin : dayjs(fechaFin);

            if (inicio.isValid() && fin.isValid() && fin.isBefore(inicio)) {
                errors.push('La fecha fin del período debe ser posterior a la fecha inicio');
            }
        }

        if (isValidDate(fechaVencimiento) && isValidDate(fechaFin)) {
            const vencimiento = dayjs.isDayjs(fechaVencimiento) ? fechaVencimiento : dayjs(fechaVencimiento);
            const fin = dayjs.isDayjs(fechaFin) ? fechaFin : dayjs(fechaFin);

            if (vencimiento.isValid() && fin.isValid() && vencimiento.isBefore(fin)) {
                errors.push('La fecha de vencimiento debe ser posterior al fin del período');
            }
        }

        return errors;
    };

    const handleSave = async () => {
        try {
            // CORREGIDO: Validar campos del formulario antes de enviar
            const formData = await form.validateFields();
            
            // Debug: verificar que todos los campos necesarios estén presentes
            console.log('Datos del formulario:', formData);
            console.log('Datos calculados:', calculatedData);

            // CORREGIDO: Crear objeto con valores seguros usando los mismos fallbacks que la validación
            const safeFormData = {
                year: formData.year ?? calculatedData?.year ?? 1,
                diasCorresponden: formData.diasCorresponden ?? calculatedData?.diasCorresponden ?? 0,
                diasDisponibles: formData.diasDisponibles ?? calculatedData?.diasCorresponden ?? 0,
                fechaInicioPeriodo: formData.fechaInicioPeriodo ?? (calculatedData ? dayjs(calculatedData.fechaInicioPeriodo) : null),
                fechaFinPeriodo: formData.fechaFinPeriodo ?? (calculatedData ? dayjs(calculatedData.fechaFinPeriodo) : null),
                fechaVencimiento: formData.fechaVencimiento ?? (calculatedData ? dayjs(calculatedData.fechaVencimiento) : null)
            };

            // Validar con los datos procesados
            const errors = validateBalanceData(safeFormData);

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

            // Actualizar fecha de ingreso si es necesario
            if (useCustomDate && fechaIngresoCustom && onUpdateUser) {
                const nuevaFecha = fechaIngresoCustom.toDate();
                if (!dayjs(nuevaFecha).isSame(dayjs(user!.fechaIngreso), 'day')) {
                    await onUpdateUser(user!.id, { fechaIngreso: nuevaFecha });
                }
            }

            // CORREGIDO: Crear balance usando los datos validados y seguros
            const safeDate = (d: any): Date => {
                if (d?.toDate) return d.toDate();
                if (d instanceof Date) return d;
                return dayjs(d).toDate();
            };

            const balanceData: Omit<VacationBalance, 'id' | 'createdAt' | 'updatedAt'> = {
                userId: user!.id,
                year: safeFormData.year,
                fechaInicioPeriodo: safeDate(safeFormData.fechaInicioPeriodo),
                fechaFinPeriodo: safeDate(safeFormData.fechaFinPeriodo),
                fechaVencimiento: safeDate(safeFormData.fechaVencimiento),
                diasCorresponden: safeFormData.diasCorresponden,
                diasDisponibles: safeFormData.diasDisponibles,
                diasTomados: 0,
                diasVencidos: 0,
                status: 'activo'
            };

            // Debug final antes de enviar
            console.log('Balance a crear:', balanceData);

            await onSave(balanceData);
            handleClose();
        } catch (error: any) {
            console.error('Error completo al guardar balance:', error);
            if (error.name !== 'Error') {
                Modal.error({
                    title: 'Error',
                    content: `No se pudo crear el balance: ${error.message || 'Error desconocido'}`
                });
            }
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
                                            {dayjs(ensureDate(user.fechaIngreso)).format('DD/MM/YYYY')}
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
                                            value={fechaIngresoCustom}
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
                                                rules={[
                                                    { required: true, message: 'El año es obligatorio' },
                                                    { type: 'number', min: 1, max: 50, message: 'Debe estar entre 1 y 50' }
                                                ]}
                                                initialValue={calculatedData.year}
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
                                                initialValue={calculatedData.diasCorresponden}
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
                                                initialValue={calculatedData.diasCorresponden}
                                            >
                                                <InputNumber min={0} max={60} style={{ width: '100%' }} />
                                            </Form.Item>
                                        </Col>

                                        <Col xs={24} md={12}>
                                            <Form.Item
                                                name="fechaInicioPeriodo"
                                                label="Fecha Inicio del Período"
                                                rules={[{ required: true, message: 'La fecha inicio es obligatoria' }]}
                                                initialValue={dayjs(calculatedData.fechaInicioPeriodo)}
                                            >
                                                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
                                            </Form.Item>
                                        </Col>

                                        <Col xs={24} md={12}>
                                            <Form.Item
                                                name="fechaFinPeriodo"
                                                label="Fecha Fin del Período"
                                                rules={[{ required: true, message: 'La fecha fin es obligatoria' }]}
                                                initialValue={dayjs(calculatedData.fechaFinPeriodo)}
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
                                                initialValue={dayjs(calculatedData.fechaVencimiento)}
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
                                    Año {form.getFieldValue('year') || calculatedData.year}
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
                                    showIcon`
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