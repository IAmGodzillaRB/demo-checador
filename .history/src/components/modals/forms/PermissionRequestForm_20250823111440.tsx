// src/components/forms/PermissionRequestForm.tsx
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
  Alert,
  Divider,
  Checkbox,
  Divider as DividerAntd,
} from 'antd';
import {
  UploadOutlined,
  SaveOutlined,
  SendOutlined,
  InfoCircleOutlined,
  UserOutlined,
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
  const [usarVencidos, setUsarVencidos] = useState(false);
  const [showUsarVencidos, setShowUsarVencidos] = useState(false);

  const { sortedActiveUsers } = useUsersManagement();
  const { diasDisponibles, diasVencidos, calcularUso, loading: vacationLoading } = useVacationEligibility();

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

      // Dirección
      if (config.requiereAprobacionDireccion) {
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

  const handleSubmit = async (values: any, esBorrador = false) => {
    const userId = auth.currentUser?.uid;
    if (!userId) throw new Error('Usuario no autenticado');

    const fechaInicio = values.fechaInicio.toDate();
    const fechaFin = values.fechaFin.toDate();
    const diasSolicitados = moment(fechaFin).diff(moment(fechaInicio), 'days') + 1;

    if (!esBorrador && values.tipo === 'VACACIONES') {
      const uso = calcularUso(diasSolicitados);
      setUsoVacaciones(uso);

      if (!uso.puedeSolicitar) {
        notification.error({
          message: 'Vacaciones insuficientes',
          description: `Solo puedes solicitar hasta ${uso.maximoDisponible} días.`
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

      // CORRECCIÓN: Pasar todos los parámetros correctamente
      await permisosService.crearSolicitud(
        userId,                                          // 1. usuarioId
        values.tipo,                                     // 2. tipo
        fechaInicio,                                     // 3. fechaInicio
        fechaFin,                                        // 4. fechaFin
        values.motivo,                                   // 5. motivo
        documentos.length ? documentos : undefined,      // 6. documentos (opcional)
        {                                                // 7. options (opcional)
          esBorrador,
          metadata: {
            usarDiasVencidos: usarVencidos,
            diasSolicitados,
            diasDisponibles,
            diasVencidos,
            usoVacaciones: usoVacaciones ?? undefined,
          }
        }
      );

      notification.success({
        message: esBorrador ? 'Borrador guardado' : 'Solicitud enviada',
        description: usarVencidos
          ? 'Solicitud enviada usando días vencidos'
          : 'Solicitud enviada correctamente'
      });

      onSuccess?.();
      form.resetFields();
      setFileList([]);
      setTipoSeleccionado(undefined);
      setFlujoPreview([]);
      setUsoVacaciones(null);
      setUsarVencidos(false);
      setShowUsarVencidos(false);
    } catch (error) {
      notification.error({
        message: 'Error',
        description: String(error)
      });
    } finally {
      setLoading(false);
    }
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
            <Timeline.Item key={index} dot={<UserOutlined />}>
              <div>
                <Text strong>{paso.nombre}</Text>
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
            setShowUsarVencidos(false);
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
            <DatePicker format="YYYY-MM-DD" disabledDate={(current) => current && current < moment().startOf('day')} className="w-full" />
          </Form.Item>
          <Form.Item name="fechaFin" label="Fecha de Fin" rules={[{ required: true }]}>
            <DatePicker format="YYYY-MM-DD" disabledDate={(current) => {
              const fechaInicio = form.getFieldValue('fechaInicio');
              return current && (current < moment().startOf('day') || (fechaInicio && current < fechaInicio));
            }} className="w-full" />
          </Form.Item>
        </div>

        {tipoSeleccionado === 'VACACIONES' && !vacationLoading && usoVacaciones && (
          <Card size="small" className="mb-4">
            <div className="space-y-3">
              <div className="flex justify-between">
                <Text strong>Días disponibles:</Text>
                <Tag color={diasDisponibles > 0 ? 'green' : 'red'}>{diasDisponibles} días</Tag>
              </div>
              <div className="flex justify-between">
                <Text strong>Días vencidos:</Text>
                <Tag color={diasVencidos > 0 ? 'orange' : 'default'}>{diasVencidos} días</Tag>
              </div>
              <DividerAntd dashed />
              <div className="bg-blue-50 p-3 rounded border border-blue-200">
                <Text strong className="text-blue-800">Uso de vacaciones:</Text>
                <div className="mt-2 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <Text type="secondary">Disponibles usados:</Text>
                    <Text>{usoVacaciones.disponiblesUsados} días</Text>
                  </div>
                  {usoVacaciones.vencidosUsados > 0 && (
                    <div className="flex justify-between">
                      <Text type="secondary">Vencidos usados:</Text>
                      <Text>{usoVacaciones.vencidosUsados} días</Text>
                    </div>
                  )}
                  <div className="flex justify-between font-medium">
                    <Text>Total:</Text>
                    <Text>{usoVacaciones.totalUsados} días</Text>
                  </div>
                </div>
              </div>

              {showUsarVencidos && (
                <div className="mt-3 p-3 bg-orange-50 rounded border border-orange-200">
                  <div className="flex items-start space-x-2">
                    <Checkbox
                      checked={usarVencidos}
                      onChange={(e) => setUsarVencidos(e.target.checked)}
                    >
                      <Text>Usar <strong>{usoVacaciones.vencidosUsados}</strong> días vencidos</Text>
                    </Checkbox>
                  </div>
                </div>
              )}
            </div>
          </Card>
        )}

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
                // Validar campos mínimos requeridos para borrador
                form.validateFields(['tipo', 'motivo'])
                  .then(values => {
                    // Si la validación pasa, usar esos valores
                    handleSubmit(values, true);
                  })
                  .catch(() => {
                    // Si falla la validación, intentar con los valores actuales del form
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