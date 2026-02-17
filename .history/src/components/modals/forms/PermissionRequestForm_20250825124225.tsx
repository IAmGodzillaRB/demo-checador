// components/forms/PermissionRequestForm.tsx
import React, { useState, useEffect } from 'react';
import {
  Form,
  Input,
  Select,
  DatePicker,
  Button,
  Upload,
  notification,
  Card,
  Typography,
  Space,
  Tag,
  Timeline,
  Divider,
  Checkbox,
  Alert,
  Progress,
} from 'antd';
import {
  UploadOutlined,
  SaveOutlined,
  SendOutlined,
  UserOutlined,
  WarningOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import moment from 'moment';
import { auth } from '../../../services/firebaseConfig';
import { PermisosService } from '../../../services/PermisosService';
import { JerarquiaService } from '../../../services/JerarquiaService';
import { NotificacionesService } from '../../../services/NotificacionesService';
import {
  SolicitudPermiso,
  TipoPermiso,
  CONFIGURACION_PERMISOS,
  ConfiguracionPermiso,
} from '../../../types/solicitudPermiso';
import { useUsersManagement } from '../../../hooks/useUsers';
import { useVacationEligibility } from '../../../hooks/useVacationEligibility';
import { VacationUsage } from '../../../types/Vacaciones';

const { TextArea } = Input;
const { Text, Title } = Typography;
const { Option } = Select;

interface PermissionRequestFormProps {
  searchTerm?: string;
  solicitudEditar?: SolicitudPermiso;
  onSuccess?: () => void;
}

const PermissionRequestForm: React.FC<PermissionRequestFormProps> = ({
  searchTerm = '',
  solicitudEditar,
  onSuccess,
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [fileList, setFileList] = useState<any[]>([]);
  const [tipoSeleccionado, setTipoSeleccionado] = useState<TipoPermiso | undefined>();
  const [flujoPreview, setFlujoPreview] = useState<any[]>([]);
  const [usoVacaciones, setUsoVacaciones] = useState<VacationUsage | null>(null);
  
  // Estados para vacaciones
  const [usarVencidos, setUsarVencidos] = useState(false);
  const [solicitarAdelanto, setSolicitarAdelanto] = useState(false);
  const [showUsarVencidos, setShowUsarVencidos] = useState(false);
  const [showSolicitarAdelanto, setShowSolicitarAdelanto] = useState(false);

  const { sortedActiveUsers } = useUsersManagement();
  const { 
    diasDisponibles, 
    diasVencidos, 
    diasProximoPeriodo,
    maxAdelantoPosible,
    calcularUso, 
    loading: vacationLoading 
  } = useVacationEligibility();

  const permisosService = new PermisosService(new JerarquiaService(), new NotificacionesService());
  const storage = getStorage();

  useEffect(() => {
    if (solicitudEditar) {
      form.setFieldsValue({
        tipo: solicitudEditar.tipo,
        fechaInicio: moment(
          solicitudEditar.fechaInicio instanceof Date
            ? solicitudEditar.fechaInicio
            : solicitudEditar.fechaInicio.toDate()
        ),
        fechaFin: moment(
          solicitudEditar.fechaFin instanceof Date
            ? solicitudEditar.fechaFin
            : solicitudEditar.fechaFin.toDate()
        ),
        motivo: solicitudEditar.motivo,
      });
      setTipoSeleccionado(solicitudEditar.tipo);
      
      // Si es edición y tiene metadata, aplicar configuración
      if (solicitudEditar.metadata) {
        setUsarVencidos(solicitudEditar.metadata.usarDiasVencidos || false);
        setSolicitarAdelanto(solicitudEditar.metadata.solicitarAdelanto || false);
      }
    }
  }, [solicitudEditar, form]);

  useEffect(() => {
    if (tipoSeleccionado) {
      cargarFlujoAprobacion();
    }
  }, [tipoSeleccionado]);

  const cargarFlujoAprobacion = async () => {
    try {
      const userId = auth.currentUser?.uid;
      if (!userId || !tipoSeleccionado) return;

      const config = CONFIGURACION_PERMISOS[tipoSeleccionado];
      const flujo: any[] = [];

      // Jefe directo
      const jefeId = await new JerarquiaService().determinarJefeEfectivo({ id: userId } as any);
      if (jefeId && jefeId !== userId) {
        const jefe = sortedActiveUsers.find((u) => u.id === jefeId);
        flujo.push({
          nivel: 1,
          nombre: jefe?.nombre || 'Jefe directo',
          tipo: 'JEFE_DIRECTO',
          plazo: `${config.plazoAprobacionDias} días`,
        });
      }

      // RRHH
      if (config.requiereAprobacionRRHH) {
        flujo.push({
          nivel: flujo.length + 1,
          nombre: 'Recursos Humanos',
          tipo: 'RRHH',
          plazo: `${config.plazoAprobacionDias + 2} días`,
        });
      }

      // Dirección (Adelantos siempre requieren aprobación de dirección)
      if (config.requiereAprobacionDireccion || (tipoSeleccionado === 'VACACIONES' && solicitarAdelanto)) {
        flujo.push({
          nivel: flujo.length + 1,
          nombre: 'Dirección General',
          tipo: 'DIRECCION',
          plazo: `${config.plazoAprobacionDias + 5} días`,
        });
      }

      setFlujoPreview(flujo);
    } catch (error) {
      console.error('Error al cargar flujo:', error);
    }
  };

  // Recalcular flujo cuando cambia la opción de adelanto
  useEffect(() => {
    if (tipoSeleccionado === 'VACACIONES') {
      cargarFlujoAprobacion();
    }
  }, [solicitarAdelanto]);

  const handleSubmit = async (values: any, esBorrador = false) => {
    const userId = auth.currentUser?.uid;
    if (!userId) throw new Error('Usuario no autenticado');

    const fechaInicio = values.fechaInicio.toDate();
    const fechaFin = values.fechaFin.toDate();
    const diasSolicitados = moment(fechaFin).diff(moment(fechaInicio), 'days') + 1;

    // Validaciones especiales para vacaciones
    if (!esBorrador && values.tipo === 'VACACIONES') {
      const uso = calcularUso(diasSolicitados);
      setUsoVacaciones(uso);

      if (!uso.puedeSolicitar) {
        notification.error({
          message: 'Vacaciones insuficientes',
          description: `Solo puedes solicitar hasta ${uso.maximoConAdelanto} días (incluyendo adelanto).`
        });
        return;
      }

      if (uso.necesitaVencidos && !usarVencidos) {
        notification.warning({
          message: 'Confirmación requerida',
          description: 'Debes aceptar usar días vencidos para completar esta solicitud.'
        });
        return;
      }

      if (uso.necesitaAdelanto && !solicitarAdelanto) {
        notification.warning({
          message: 'Confirmación requerida',
          description: 'Debes aceptar el adelanto de vacaciones para completar esta solicitud.'
        });
        return;
      }
    }

    setLoading(true);
    try {
      const documentos: string[] = [];
      for (const file of fileList) {
        if (file.originFileObj) {
          const storageRef = ref(storage, `permissions/documents/${file.name}-${Date.now()}`);
          await uploadBytes(storageRef, file.originFileObj);
          const url = await getDownloadURL(storageRef);
          documentos.push(url);
        } else if (file.url) {
          documentos.push(file.url);
        }
      }

      await permisosService.crearSolicitud(
        userId,
        values.tipo,
        fechaInicio,
        fechaFin,
        values.motivo,
        documentos.length ? documentos : undefined,
        {
          esBorrador,
          metadata: {
            usarDiasVencidos: usarVencidos,
            solicitarAdelanto: solicitarAdelanto,
            diasSolicitados,
            diasDisponibles,
            diasVencidos,
            usoVacaciones: usoVacaciones ?? undefined,
          }
        }
      );

      let mensaje = esBorrador ? 'Borrador guardado' : 'Solicitud enviada';
      let descripcion = 'Solicitud procesada correctamente';

      if (usarVencidos && solicitarAdelanto) {
        descripcion = 'Solicitud enviada usando días vencidos y adelanto del próximo período';
      } else if (usarVencidos) {
        descripcion = 'Solicitud enviada usando días vencidos';
      } else if (solicitarAdelanto) {
        descripcion = 'Solicitud enviada con adelanto del próximo período';
      }

      notification.success({
        message: mensaje,
        description: descripcion
      });

      onSuccess?.();
      form.resetFields();
      setFileList([]);
      setTipoSeleccionado(undefined);
      setFlujoPreview([]);
      setUsoVacaciones(null);
      setUsarVencidos(false);
      setSolicitarAdelanto(false);
      setShowUsarVencidos(false);
      setShowSolicitarAdelanto(false);
    } catch (error) {
      notification.error({
        message: 'Error',
        description: String(error)
      });
    } finally {
      setLoading(false);
    }
  };

  const renderVacationUsageCard = () => {
    if (tipoSeleccionado !== 'VACACIONES' || vacationLoading || !usoVacaciones) {
      return null;
    }

    const progressData = [
      { 
        label: 'Disponibles', 
        value: usoVacaciones.disponiblesUsados, 
        total: diasDisponibles, 
        color: '#52c41a' 
      },
      { 
        label: 'Vencidos', 
        value: usoVacaciones.vencidosUsados, 
        total: diasVencidos, 
        color: '#faad14' 
      },
      { 
        label: 'Adelanto', 
        value: usoVacaciones.adelantoSolicitado, 
        total: maxAdelantoPosible, 
        color: '#1890ff' 
      }
    ];

    return (
      <Card size="small" className="mb-4">
        <div className="space-y-4">
          {/* Resumen de disponibilidad */}
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <Text type="secondary" className="text-xs">Disponibles</Text>
              <div className="text-lg font-medium text-green-600">{diasDisponibles}</div>
            </div>
            <div>
              <Text type="secondary" className="text-xs">Vencidos</Text>
              <div className="text-lg font-medium text-orange-500">{diasVencidos}</div>
            </div>
            <div>
              <Text type="secondary" className="text-xs">Max. Adelanto</Text>
              <div className="text-lg font-medium text-blue-500">{maxAdelantoPosible}</div>
            </div>
          </div>

          <Divider dashed />

          {/* Detalle del uso */}
          <div className="bg-blue-50 p-3 rounded border border-blue-200">
            <Text strong className="text-blue-800">Uso de vacaciones:</Text>
            <div className="mt-3 space-y-3">
              {progressData.map((item, index) => (
                item.value > 0 && (
                  <div key={index}>
                    <div className="flex justify-between text-sm mb-1">
                      <Text>{item.label} usados:</Text>
                      <Text strong>{item.value} días</Text>
                    </div>
                    <Progress 
                      percent={(item.value / Math.max(item.total, 1)) * 100}
                      strokeColor={item.color}
                      size="small"
                      format={() => `${item.value}/${item.total}`}
                    />
                  </div>
                )
              ))}
              
              <div className="flex justify-between font-medium text-base border-t pt-2">
                <Text strong>Total solicitado:</Text>
                <Text strong>{usoVacaciones.totalUsados} días</Text>
              </div>
            </div>
          </div>

          {/* Confirmaciones */}
          {showUsarVencidos && (
            <div className="p-3 bg-orange-50 rounded border border-orange-200">
              <div className="flex items-start space-x-2">
                <Checkbox
                  checked={usarVencidos}
                  onChange={(e) => setUsarVencidos(e.target.checked)}
                >
                  <Text>Usar <strong>{usoVacaciones.vencidosUsados}</strong> días vencidos</Text>
                </Checkbox>
              </div>
              <Text type="secondary" className="text-xs block mt-1">
                Estos días están próximos a vencer o ya vencieron
              </Text>
            </div>
          )}

          {showSolicitarAdelanto && (
            <div className="p-3 bg-yellow-50 rounded border border-yellow-200">
              <div className="flex items-start space-x-2">
                <Checkbox
                  checked={solicitarAdelanto}
                  onChange={(e) => setSolicitarAdelanto(e.target.checked)}
                >
                  <Text>Solicitar adelanto de <strong>{usoVacaciones.adelantoSolicitado}</strong> días</Text>
                </Checkbox>
              </div>
              <Text type="secondary" className="text-xs block mt-1">
                Se descontarán de tus {diasProximoPeriodo} días del próximo período
              </Text>
              {solicitarAdelanto && (
                <Alert
                  message="Requerirá aprobación de Dirección"
                  type="info"
                  size="small"
                  icon={<InfoCircleOutlined />}
                  className="mt-2"
                />
              )}
            </div>
          )}

          {/* Resumen después del adelanto */}
          {solicitarAdelanto && (
            <div className="p-2 bg-gray-50 rounded text-xs">
              <Text type="secondary">
                Después de este adelanto tendrás <strong>{usoVacaciones.detalleUso.proximoPeriodoDisponible}</strong> días 
                disponibles el próximo período (de {diasProximoPeriodo} días que corresponden).
              </Text>
            </div>
          )}
        </div>
      </Card>
    );
  };

  const renderConfiguracionTipo = (config: ConfiguracionPermiso) => (
    <Card size="small" className="mb-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div>
          <Text type="secondary">Días máximos:</Text>
          <br />
          <Text>{config.diasMaximos || 'Sin límite'}</Text>
        </div>
        <div>
          <Text type="secondary">Documentos:</Text>
          <br />
          <Tag color={config.requiereDocumentos ? 'red' : 'green'}>
            {config.requiereDocumentos ? 'Requeridos' : 'Opcionales'}
          </Tag>
        </div>
        <div>
          <Text type="secondary">Aprobación RRHH:</Text>
          <br />
          <Tag color={config.requiereAprobacionRRHH ? 'orange' : 'gray'}>
            {config.requiereAprobacionRRHH ? 'Requerida' : 'No requerida'}
          </Tag>
        </div>
        <div>
          <Text type="secondary">Tiempo de respuesta:</Text>
          <br />
          <Text>{config.plazoAprobacionDias} días hábiles</Text>
        </div>
      </div>
    </Card>
  );

  const renderFlujoPreview = () => {
    if (flujoPreview.length === 0) return null;

    return (
      <Card size="small" title="Flujo de Aprobación" className="mb-4">
        <Timeline>
          {flujoPreview.map((paso, index) => (
            <Timeline.Item 
              key={index} 
              dot={<UserOutlined />}
              color={paso.tipo === 'DIRECCION' && solicitarAdelanto ? 'red' : 'blue'}
            >
              <div>
                <Text strong>{paso.nombre}</Text>
                {paso.tipo === 'DIRECCION' && solicitarAdelanto && (
                  <Tag color="red" className="ml-2" size="small">ADELANTO</Tag>
                )}
                <br />
                <Text type="secondary" className="text-xs">
                  {paso.tipo.replace('_', ' ')} • Plazo: {paso.plazo}
                </Text>
              </div>
            </Timeline.Item>
          ))}
        </Timeline>
      </Card>
    );
  };

  const tiposFiltrados = Object.values(CONFIGURACION_PERMISOS).filter((config) =>
    config.tipo.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div>
      <Title level={4}>
        {solicitudEditar ? 'Editar Solicitud' : 'Nueva Solicitud de Permiso'}
      </Title>

      <Form
        form={form}
        layout="vertical"
        onFinish={(values) => handleSubmit(values, false)}
        onValuesChange={(changedValues) => {
          if (changedValues.tipo) {
            setTipoSeleccionado(changedValues.tipo);
            setUsarVencidos(false);
            setSolicitarAdelanto(false);
            setShowUsarVencidos(false);
            setShowSolicitarAdelanto(false);
            setUsoVacaciones(null);
          }
          
          if (changedValues.fechaInicio || changedValues.fechaFin) {
            const fechaInicio = form.getFieldValue('fechaInicio');
            const fechaFin = form.getFieldValue('fechaFin');
            
            if (fechaInicio && fechaFin && tipoSeleccionado === 'VACACIONES') {
              const dias = fechaFin.diff(fechaInicio, 'days') + 1;
              const uso = calcularUso(dias);
              setUsoVacaciones(uso);
              setShowUsarVencidos(uso.necesitaVencidos && diasVencidos > 0);
              setShowSolicitarAdelanto(uso.necesitaAdelanto && maxAdelantoPosible > 0);
            }
          }
        }}
      >
        <Form.Item
          name="tipo"
          label="Tipo de Permiso"
          rules={[{ required: true, message: 'Seleccione un tipo de permiso' }]}
        >
          <Select placeholder="Selecciona el tipo de permiso" showSearch filterOption>
            {tiposFiltrados.map((config) => (
              <Option key={config.tipo} value={config.tipo}>
                {config.tipo.replace('_', ' ')}
              </Option>
            ))}
          </Select>
        </Form.Item>

        {tipoSeleccionado && renderConfiguracionTipo(CONFIGURACION_PERMISOS[tipoSeleccionado])}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Form.Item name="fechaInicio" label="Fecha de Inicio" rules={[{ required: true }]}>
            <DatePicker 
              format="YYYY-MM-DD" 
              disabledDate={(current) => current && current < moment().startOf('day')} 
              className="w-full" 
            />
          </Form.Item>
          <Form.Item name="fechaFin" label="Fecha de Fin" rules={[{ required: true }]}>
            <DatePicker 
              format="YYYY-MM-DD" 
              disabledDate={(current) => {
                const fechaInicio = form.getFieldValue('fechaInicio');
                return current && (current < moment().startOf('day') || (fechaInicio && current < fechaInicio));
              }} 
              className="w-full" 
            />
          </Form.Item>
        </div>

        {renderVacationUsageCard()}

        <Form.Item name="motivo" label="Motivo" rules={[{ required: true }]}>
          <TextArea rows={4} placeholder="Describe el motivo..." showCount maxLength={500} />
        </Form.Item>

        <Form.Item name="documentos" label="Documentos">
          <Upload
            fileList={fileList}
            beforeUpload={(file) => {
              setFileList([...fileList, file]);
              return false;
            }}
            onRemove={(file) => {
              setFileList(fileList.filter((f) => f.uid !== file.uid));
            }}
            multiple
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
          >
            <Button icon={<UploadOutlined />}>Subir Documento</Button>
          </Upload>
        </Form.Item>

        {renderFlujoPreview()}

        <Divider />

        <Form.Item>
          <Space>
            <Button
              type="default"
              icon={<SaveOutlined />}
              onClick={() => {
                form.validateFields(['tipo', 'motivo'])
                  .then(values => {
                    handleSubmit(values, true);
                  })
                  .catch(() => {
                    const currentValues = form.getFieldsValue();
                    if (currentValues.tipo && currentValues.motivo) {
                      handleSubmit(currentValues, true);
                    } else {
                      notification.warning({
                        message: 'Campos requeridos',
                        description: 'Debes completar al menos el tipo de permiso y el motivo para guardar como borrador.'
                      });
                    }
                  });
              }}
              loading={loading}
            >
              Guardar Borrador
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              icon={<SendOutlined />}
              loading={loading}
            >
              Enviar Solicitud
            </Button>
          </Space>
        </Form.Item>
      </Form>
    </div>
  );
};

export default PermissionRequestForm;