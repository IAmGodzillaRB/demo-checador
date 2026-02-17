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
} from 'antd';
import {
  UploadOutlined,
  SaveOutlined,
  SendOutlined,
  InfoCircleOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Timestamp } from 'firebase/firestore';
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

const { TextArea } = Input;
const { Text, Title } = Typography;
const { Option } = Select;

interface PermissionRequestFormProps {
  searchTerm?: string;
  solicitudEditar?: SolicitudPermiso; // Para editar borradores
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
  const [diasCalculados, setDiasCalculados] = useState(0);

  const { sortedActiveUsers } = useUsersManagement();
  const permisosService = new PermisosService(new JerarquiaService(), new NotificacionesService());
  const jerarquiaService = new JerarquiaService();
  const storage = getStorage();

  useEffect(() => {
    if (solicitudEditar) {
      form.setFieldsValue({
        tipo: solicitudEditar.tipo,
        fechaInicio: moment(
          solicitudEditar.fechaInicio instanceof Timestamp
            ? solicitudEditar.fechaInicio.toDate()
            : solicitudEditar.fechaInicio
        ),
        fechaFin: moment(
          solicitudEditar.fechaFin instanceof Timestamp
            ? solicitudEditar.fechaFin.toDate()
            : solicitudEditar.fechaFin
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

      // 1. Jefe directo
      const jefeId = await jerarquiaService.determinarJefeEfectivo({ id: userId } as any);
      if (jefeId && jefeId !== userId) {
        const jefe = sortedActiveUsers.find((u) => u.id === jefeId);
        flujo.push({
          nivel: 1,
          nombre: jefe?.nombre || 'Jefe directo',
          tipo: 'JEFE_DIRECTO',
          plazo: `${config.plazoAprobacionDias} días`,
        });
      }

      // 2. RRHH
      if (config.requiereAprobacionRRHH) {
        flujo.push({
          nivel: flujo.length + 1,
          nombre: 'Recursos Humanos',
          tipo: 'RRHH',
          plazo: `${config.plazoAprobacionDias + 2} días`,
        });
      }

      // 3. Dirección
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

  const calcularDias = (fechaInicio?: moment.Moment, fechaFin?: moment.Moment) => {
    if (fechaInicio && fechaFin) {
      const dias = fechaFin.diff(fechaInicio, 'days') + 1;
      setDiasCalculados(dias);
      return dias;
    }
    return 0;
  };

  const validarFormulario = (values: any): string[] => {
    const errores: string[] = [];
    const config = CONFIGURACION_PERMISOS[values.tipo as TipoPermiso];

    if (config.diasMaximos && diasCalculados > config.diasMaximos) {
      errores.push(`El permiso de ${values.tipo} no puede exceder ${config.diasMaximos} días`);
    }

    if (config.requiereDocumentos && fileList.length === 0) {
      errores.push(`El permiso de ${values.tipo} requiere documentos adjuntos`);
    }

    return errores;
  };

  const handleSubmit = async (values: any, esBorrador = false) => {
    const errores = validarFormulario(values);
    if (errores.length > 0 && !esBorrador) {
      notification.error({
        message: 'Errores de validación',
        description: errores.join(', '),
      });
      return;
    }

    setLoading(true);
    try {
      const userId = auth.currentUser?.uid;
      if (!userId) throw new Error('Usuario no autenticado');

      const fechaInicio = values.fechaInicio.toDate();
      const fechaFin = values.fechaFin.toDate();

      // Subir documentos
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

      if (solicitudEditar && solicitudEditar.estado === 'BORRADOR') {
        notification.info({ message: 'Funcionalidad de actualización en desarrollo' });
      } else {
        await permisosService.crearSolicitud(
          userId,
          values.tipo,
          fechaInicio,
          fechaFin,
          values.motivo,
          documentos.length ? documentos : undefined,
          esBorrador
        );

        form.resetFields();
        setFileList([]);
        setTipoSeleccionado(undefined);
        setFlujoPreview([]);
        setDiasCalculados(0);

        notification.success({
          message: esBorrador ? 'Borrador guardado' : 'Solicitud enviada con éxito',
          description: esBorrador
            ? 'Puedes continuar editando tu solicitud más tarde'
            : 'Tu solicitud ha sido enviada al flujo de aprobación',
        });

        onSuccess?.();
      }
    } catch (error) {
      notification.error({
        message: 'Error al procesar solicitud',
        description: String(error),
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
        <Timeline size="small">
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

        {/* ✅ Mensaje explicativo del flujo secuencial */}
        {flujoPreview.length > 1 && (
          <Alert
            message="Flujo secuencial de aprobación"
            description={
              <span>
                Tu solicitud será revisada en orden: primero por tu <strong>jefe directo</strong>,
                luego por {flujoPreview[1].nombre}.{' '}
                {flujoPreview.length > 2 && (
                  <>
                    Después, si aplica, por <strong>{flujoPreview[2].nombre}</strong>.
                  </>
                )}
              </span>
            }
            type="info"
            showIcon
            className="mt-3"
          />
        )}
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
          }
          if (changedValues.fechaInicio || changedValues.fechaFin) {
            const fechaInicio = form.getFieldValue('fechaInicio');
            const fechaFin = form.getFieldValue('fechaFin');
            calcularDias(fechaInicio, fechaFin);
          }
        }}
      >
        <Form.Item
          name="tipo"
          label="Tipo de Permiso"
          rules={[{ required: true, message: 'Seleccione un tipo de permiso' }]}
        >
          <Select
            placeholder="Selecciona el tipo de permiso"
            showSearch
            filterOption={(input, option) =>
              (option?.children as string)?.toLowerCase().includes(input.toLowerCase())
            }
          >
            {tiposFiltrados.map((config) => (
              <Option key={config.tipo} value={config.tipo}>
                <div className="flex justify-between items-center">
                  <span>{config.tipo.replace('_', ' ')}</span>
                  <Space size="small">
                    {config.requiereDocumentos && <Tag color="red" size="small">DOC</Tag>}
                    {config.diasMaximos && (
                      <Tag color="blue" size="small">
                        {config.diasMaximos}d max
                      </Tag>
                    )}
                  </Space>
                </div>
              </Option>
            ))}
          </Select>
        </Form.Item>

        {tipoSeleccionado && renderConfiguracionTipo(CONFIGURACION_PERMISOS[tipoSeleccionado])}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Form.Item
            name="fechaInicio"
            label="Fecha de Inicio"
            rules={[{ required: true, message: 'Seleccione la fecha de inicio' }]}
          >
            <DatePicker
              format="YYYY-MM-DD"
              disabledDate={(current) => current && current < moment().startOf('day')}
              className="w-full"
            />
          </Form.Item>

          <Form.Item
            name="fechaFin"
            label="Fecha de Fin"
            rules={[{ required: true, message: 'Seleccione la fecha de fin' }]}
          >
            <DatePicker
              format="YYYY-MM-DD"
              disabledDate={(current) => {
                const fechaInicio = form.getFieldValue('fechaInicio');
                return (
                  current &&
                  (current < moment().startOf('day') ||
                    (fechaInicio && current < fechaInicio))
                );
              }}
              className="w-full"
            />
          </Form.Item>
        </div>

        {diasCalculados > 0 && (
          <Alert
            message={`Total: ${diasCalculados} día${diasCalculados !== 1 ? 's' : ''} de permiso`}
            type={
              tipoSeleccionado &&
              CONFIGURACION_PERMISOS[tipoSeleccionado].diasMaximos &&
              diasCalculados > CONFIGURACION_PERMISOS[tipoSeleccionado].diasMaximos!
                ? 'error'
                : 'info'
            }
            showIcon
            className="mb-4"
          />
        )}

        <Form.Item
          name="motivo"
          label="Motivo"
          rules={[{ required: true, message: 'Ingrese el motivo del permiso' }]}
        >
          <TextArea
            rows={4}
            placeholder="Describe el motivo de tu solicitud..."
            showCount
            maxLength={500}
          />
        </Form.Item>

        <Form.Item
          name="documentos"
          label={
            <Space>
              Documentos
              {tipoSeleccionado && CONFIGURACION_PERMISOS[tipoSeleccionado].requiereDocumentos && (
                <Tag color="red" size="small">
                  REQUERIDO
                </Tag>
              )}
            </Space>
          }
        >
          <Upload
            fileList={fileList}
            beforeUpload={(file) => {
              const isValidType =
                file.type === 'application/pdf' ||
                file.type.startsWith('image/') ||
                file.type === 'application/msword' ||
                file.type ===
                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

              if (!isValidType) {
                notification.error({
                  message: 'Tipo de archivo no válido',
                  description: 'Solo se permiten archivos PDF, imágenes, Word',
                });
                return false;
              }

              const isValidSize = file.size! / 1024 / 1024 < 5;
              if (!isValidSize) {
                notification.error({
                  message: 'Archivo muy grande',
                  description: 'El archivo debe ser menor a 5MB',
                });
                return false;
              }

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
          <Text type="secondary" className="text-xs mt-1 block">
            Formatos permitidos: PDF, DOC, DOCX, JPG, PNG (máximo 5MB cada uno)
          </Text>
        </Form.Item>

        {renderFlujoPreview()}

        <Divider />

        <Form.Item>
          <Space>
            <Button
              type="default"
              icon={<SaveOutlined />}
              onClick={() => {
                form.validateFields().then((values) => {
                  handleSubmit(values, true);
                }).catch(() => {
                  const values = form.getFieldsValue();
                  if (values.tipo && values.motivo) {
                    handleSubmit(values, true);
                  } else {
                    notification.warning({
                      message: 'Datos insuficientes',
                      description: 'Para guardar un borrador necesitas al menos el tipo y motivo',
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
              className="bg-gradient-to-r from-indigo-500 to-blue-600 border-0"
            >
              Enviar Solicitud
            </Button>
          </Space>
        </Form.Item>

        {/* ✅ Mensaje general de flujo secuencial */}
        {tipoSeleccionado && (
          <Alert
            message={
              <div>
                <InfoCircleOutlined className="mr-2" />
                <strong>Proceso de aprobación</strong>
                <ul className="mt-2 mb-0">
                  <li>La solicitud se envía primero a tu <strong>jefe directo</strong></li>
                  {CONFIGURACION_PERMISOS[tipoSeleccionado].requiereAprobacionRRHH && (
                    <li>Luego, si aprueba, pasa a <strong>Recursos Humanos</strong></li>
                  )}
                  {CONFIGURACION_PERMISOS[tipoSeleccionado].requiereAprobacionDireccion && (
                    <li>Finalmente, requiere aprobación de <strong>Dirección</strong></li>
                  )}
                  <li>No podrás modificar la solicitud una vez enviada</li>
                </ul>
              </div>
            }
            type="info"
            showIcon={false}
            className="mt-4"
          />
        )}
      </Form>
    </div>
  );
};

export default PermissionRequestForm;