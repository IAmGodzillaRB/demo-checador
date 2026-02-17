import React, { useMemo, useState } from 'react';
import { Modal, Form, Button, Input, Card, Typography, Popconfirm, message, Select, InputNumber, Checkbox, Radio, Tooltip } from 'antd';
import { PlusOutlined, DeleteOutlined, EditOutlined, CalendarOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import 'dayjs/locale/es';
import { solicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';
import { SolicitudVacacionPermiso } from '../../types/SolicitudVacacionesPermisos';

const { Text, Title } = Typography;
const { TextArea } = Input;
const { Option } = Select;

export interface DetalleDiaTomado {
  id: string;
  numero: number;
  año: number;
  mes: number;
  diasSeleccionados: number[]; // Array de días del mes
  quincena: number;
  totalDias: number;
  periodoAsignado?: number;
  comentarios: string;
  esMedioDia?: boolean;
  tipoMedioDia?: 'MAÑANA' | 'TARDE';
}

interface DetallesDiasTomadosModalProps {
  visible: boolean;
  onClose: () => void;
  año: number;
  detalles: DetalleDiaTomado[];
  onSave: (detalles: DetalleDiaTomado[]) => void;
  maxDias: number;
  fechaIngreso?: Date; // Agregar fecha de ingreso para calcular años correctos
}

const DetallesDiasTomadosModal: React.FC<DetallesDiasTomadosModalProps> = ({
  visible,
  onClose,
  año,
  detalles,
  onSave,
  maxDias,
  fechaIngreso
}) => {
  const [form] = Form.useForm();
  const [detallesLocal, setDetallesLocal] = useState<DetalleDiaTomado[]>(detalles);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [añoSeleccionado, setAñoSeleccionado] = useState<number | null>(null);
  const [mesSeleccionado, setMesSeleccionado] = useState<number | null>(null);
  const [esMedioDia, setEsMedioDia] = useState(false);
  const [tipoMedioDia, setTipoMedioDia] = useState<'MAÑANA' | 'TARDE'>('MAÑANA');
  const [modalSolicitudVisible, setModalSolicitudVisible] = useState(false);
  const [solicitudSeleccionada, setSolicitudSeleccionada] = useState<any>(null);
  const [solicitudesAutoById, setSolicitudesAutoById] = useState<Record<string, SolicitudVacacionPermiso>>({});
  const [diasExpandedByDetalleId, setDiasExpandedByDetalleId] = useState<Record<string, boolean>>({});
  const [solicitudesRevertirSeleccionadas, setSolicitudesRevertirSeleccionadas] = useState<string[]>([]);
  const [revirtiendoSolicitudes, setRevirtiendoSolicitudes] = useState(false);

  // Obtener fecha actual
  const fechaActual = new Date();
  const añoActual = fechaActual.getFullYear();
  const mesActual = fechaActual.getMonth() + 1; // getMonth() devuelve 0-11
  const diaActual = fechaActual.getDate();

  // Configurar dayjs en español
  dayjs.locale('es');

  // Función para verificar si un detalle proviene de una solicitud automática
  const esSolicitudAutomatica = (detalle: DetalleDiaTomado): boolean => {
    return (
      detalle.comentarios?.includes('Solicitud aprobada automáticamente') || 
      detalle.id?.startsWith('auto-') ||
      false
    );
  };

  const getSolicitudIdFromDetalle = (detalle: DetalleDiaTomado): string | null => {
    const raw = String(detalle.id || '');
    if (!raw.startsWith('auto-')) return null;

    // Soportar ids tipo: auto-{solicitudId} y auto-{solicitudId}-parteX
    // Firestore IDs normalmente son alfanuméricos, así que tomamos el primer bloque.
    const match = raw.match(/^auto-([A-Za-z0-9]+)/);
    if (match && match[1]) return match[1];

    return raw.replace('auto-', '');
  };

  const getSolicitudLookupFromDetalle = (detalle: DetalleDiaTomado): { key: string; query: string } | null => {
    const solicitudId = getSolicitudIdFromDetalle(detalle);
    if (solicitudId) return { key: solicitudId, query: solicitudId };

    const folio = extraerIdSolicitud(detalle.comentarios || '');
    if (folio) return { key: `folio:${folio}`, query: folio };

    return null;
  };

  // Función para extraer el ID de la solicitud del comentario
  const extraerIdSolicitud = (comentarios: string): string | null => {
    const match = comentarios.match(/Folio:\s*#(\w+)/);
    return match ? match[1] : null;
  };

  // Función para mostrar detalles de la solicitud (simulada por ahora)
  const mostrarDetallesSolicitud = async (detalle: DetalleDiaTomado) => {
    const solicitudId = getSolicitudIdFromDetalle(detalle) || (detalle.id || '');

    if (solicitudId) {
      try {
        const solicitudReal = await solicitudVacacionesPermisosService.getSolicitudPorFolioOId(solicitudId);
        if (solicitudReal) {
          setSolicitudSeleccionada(solicitudReal as any);
          setModalSolicitudVisible(true);
          return;
        }
      } catch (error) {
        console.warn('No se pudo cargar solicitud real, usando fallback:', error);
      }
    }

    const folioSolicitud = extraerIdSolicitud(detalle.comentarios) || '';

    const periodoAsignado = detalle.periodoAsignado ?? año;
    const añoFallback = (() => {
      if (typeof detalle.año === 'number' && detalle.año >= 1900) return detalle.año;
      if (fechaIngreso && typeof periodoAsignado === 'number') {
        return fechaIngreso.getFullYear() + (periodoAsignado - 1);
      }
      return new Date().getFullYear();
    })();

    const diasOrdenados = (detalle.diasSeleccionados || []).slice().sort((a, b) => a - b);
    const firstDay = diasOrdenados[0] || 1;
    const lastDay = diasOrdenados[diasOrdenados.length - 1] || firstDay;

    const solicitudSimulada = {
      id: solicitudId || detalle.id,
      folio: folioSolicitud,
      tipo: 'VACACIONES',
      empleadoNombre: 'Usuario',
      fechaInicio: new Date(añoFallback, (detalle.mes || 1) - 1, firstDay),
      fechaFin: new Date(añoFallback, (detalle.mes || 1) - 1, lastDay),
      diasSolicitados: detalle.totalDias,
      periodoAsignado,
      estado: 'APROBADA',
      motivo: detalle.comentarios.split(' - ').slice(2).join(' - ').replace(' - Asignado al período ' + año, ''),
      fechaSolicitud: new Date(),
      fechaRespuesta: new Date()
    };

    setSolicitudSeleccionada(solicitudSimulada);
    setModalSolicitudVisible(true);
  };

  // Calcular los años disponibles basado en el período de vacaciones específico
  const calcularAñosDisponibles = () => {
    if (!fechaIngreso) {
      // Fallback si no hay fecha de ingreso
      return [añoActual - 1, añoActual];
    }
    
    const añoIngreso = fechaIngreso.getFullYear();
    
    // El parámetro 'año' es el número del período (1, 2, 3, etc.)
    // Calcular el año calendario correspondiente a este período
    // Si ingresó en marzo 2020:
    // - Año 1 (período 2020-2021) → año calendario base = 2020
    // - Año 2 (período 2021-2022) → año calendario base = 2021
    // - etc.
    const añoCalendarioBase = añoIngreso + (año - 1);
    
    // Mostrar rango de años: 5 años antes del período actual hasta 5 años después
    const años = [];
    for (let añoCalendario = añoCalendarioBase - 5; añoCalendario <= añoCalendarioBase + 5; añoCalendario++) {
      años.push(añoCalendario);
    }
    
    return años;
  };
  
  const añosDisponibles = calcularAñosDisponibles();

  React.useEffect(() => {
    setDetallesLocal(detalles);
  }, [detalles]);

  const solicitudesRevertibles = useMemo(() => {
    const items = new Map<string, { key: string; query: string; label: string }>();

    (detallesLocal || []).forEach((detalle) => {
      if (!esSolicitudAutomatica(detalle)) return;
      const lookup = getSolicitudLookupFromDetalle(detalle);
      if (!lookup) return;

      const solicitud = solicitudesAutoById[lookup.key];
      const label = solicitud
        ? `#${solicitud.folio || ''} - ${solicitud.empleadoNombre || ''} - ${solicitud.tipo || ''}`.trim()
        : lookup.key.startsWith('folio:')
          ? `Folio #${lookup.key.replace('folio:', '')}`
          : `Solicitud ${lookup.query}`;

      items.set(lookup.key, { key: lookup.key, query: lookup.query, label });
    });

    return Array.from(items.values());
  }, [detallesLocal, solicitudesAutoById]);

  const revertirSolicitudesSeleccionadas = async () => {
    if (solicitudesRevertirSeleccionadas.length === 0) {
      message.warning('Selecciona al menos una solicitud para revertir');
      return;
    }

    const seleccion = solicitudesRevertirSeleccionadas
      .map((key) => solicitudesRevertibles.find((s) => s.key === key))
      .filter((x): x is { key: string; query: string; label: string } => !!x);

    Modal.confirm({
      title: 'Revertir solicitudes seleccionadas',
      content: (
        <div>
          <div className="text-sm text-gray-700">Se revertirán las siguientes solicitudes:</div>
          <div className="mt-2 space-y-1">
            {seleccion.map((s) => (
              <div key={s.key} className="text-xs text-gray-600">- {s.label}</div>
            ))}
          </div>
        </div>
      ),
      okText: 'Revertir',
      cancelText: 'Cancelar',
      okButtonProps: { danger: true, loading: revirtiendoSolicitudes },
      onOk: async () => {
        setRevirtiendoSolicitudes(true);
        try {
          const ok: string[] = [];
          const fail: Array<{ key: string; error: unknown }> = [];

          for (const s of seleccion) {
            try {
              await solicitudVacacionesPermisosService.revertirAprobacionSolicitud(s.query);
              ok.push(s.key);
            } catch (error) {
              fail.push({ key: s.key, error });
            }
          }

          if (ok.length > 0) {
            const nuevosDetalles = (detallesLocal || []).filter((detalle) => {
              if (!esSolicitudAutomatica(detalle)) return true;

              const lookup = getSolicitudLookupFromDetalle(detalle);
              if (!lookup) return true;
              if (!ok.includes(lookup.key)) return true;

              if (lookup.key.startsWith('folio:')) {
                const folio = lookup.key.replace('folio:', '');
                return !(detalle.comentarios || '').includes(`Folio: #${folio}`);
              }

              const solicitudId = getSolicitudIdFromDetalle(detalle);
              if (solicitudId) {
                return !String(detalle.id || '').startsWith(`auto-${solicitudId}`);
              }

              return true;
            });

            setDetallesLocal(nuevosDetalles);
            onSave(nuevosDetalles);

            setSolicitudesAutoById((prev) => {
              const next = { ...prev };
              ok.forEach((key) => {
                delete next[key];
              });
              return next;
            });
          }

          setSolicitudesRevertirSeleccionadas([]);

          if (fail.length > 0) {
            message.warning(`Se revirtieron ${ok.length} solicitudes. Fallaron ${fail.length}. Revisa consola para detalles.`);
            console.error('Errores al revertir solicitudes:', fail);
            return;
          }

          message.success(`Se revirtieron ${ok.length} solicitudes`);
        } finally {
          setRevirtiendoSolicitudes(false);
        }
      }
    });
  };

  // Limpiar estado cuando el modal se cierra o se abre
  React.useEffect(() => {
    if (visible) {
      // Cuando se abre el modal, resetear estados
      setDetallesLocal(detalles);
      setEditandoId(null);
      setAñoSeleccionado(null);
      setMesSeleccionado(null);
      form.resetFields();
    }
  }, [visible, detalles, form]);

  // Limpiar estado cuando cambia el año del período
  React.useEffect(() => {
    setDetallesLocal(detalles);
    setEditandoId(null);
    setAñoSeleccionado(null);
    setMesSeleccionado(null);
    form.resetFields();
  }, [año, detalles, form]);

  const totalDiasTomados = detallesLocal.reduce((sum, detalle) => sum + detalle.totalDias, 0);

  // Función para calcular la quincena global del año (1-24)
  const calcularQuincena = (mes: number, diasSeleccionados: number[]): number => {
    if (diasSeleccionados.length === 0) return 1;
    
    const primerDia = Math.min(...diasSeleccionados);
    const ultimoDia = Math.max(...diasSeleccionados);
    
    // Determinar si es primera o segunda quincena del mes
    let quincenaDelMes;
    if (ultimoDia <= 15) {
      quincenaDelMes = 1; // Primera quincena del mes
    } else if (primerDia >= 16) {
      quincenaDelMes = 2; // Segunda quincena del mes
    } else {
      // Si hay días en ambas quincenas, determinar por mayoría
      const diasPrimeraQuincena = diasSeleccionados.filter(dia => dia <= 15).length;
      const diasSegundaQuincena = diasSeleccionados.filter(dia => dia >= 16).length;
      quincenaDelMes = diasPrimeraQuincena >= diasSegundaQuincena ? 1 : 2;
    }
    
    // Calcular quincena global del año: (mes - 1) * 2 + quincena del mes
    return (mes - 1) * 2 + quincenaDelMes;
  };

  React.useEffect(() => {
    if (!visible) return;

    const lookups = Array.from(
      new Set(
        (detallesLocal || [])
          .map(d => getSolicitudLookupFromDetalle(d))
          .filter((x): x is { key: string; query: string } => !!x)
          .map(x => JSON.stringify(x))
      )
    )
      .map((x) => {
        try {
          return JSON.parse(x) as { key: string; query: string };
        } catch {
          return null;
        }
      })
      .filter((x): x is { key: string; query: string } => !!x)
      .filter(({ key }) => !solicitudesAutoById[key]);

    if (lookups.length === 0) return;

    let cancelled = false;
    (async () => {
      const fetched: Record<string, SolicitudVacacionPermiso> = {};
      for (const l of lookups) {
        try {
          const s = await solicitudVacacionesPermisosService.getSolicitudPorFolioOId(l.query);
          if (s) fetched[l.key] = s;
        } catch {
          // ignore
        }
      }

      if (cancelled) return;
      if (Object.keys(fetched).length > 0) {
        setSolicitudesAutoById(prev => ({ ...prev, ...fetched }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, detallesLocal, solicitudesAutoById]);

  const agregarDetalle = (values: any) => {
    const diasSeleccionados = values.diasSeleccionados || [];
    // Si es medio día, solo cuenta como 0.5 días
    const totalDias = esMedioDia ? diasSeleccionados.length * 0.5 : diasSeleccionados.length;
    
    if (totalDiasTomados + totalDias > maxDias) {
      message.error(`No puedes exceder ${maxDias} días para este período`);
      return;
    }

    if (diasSeleccionados.length === 0) {
      message.error('Debes seleccionar al menos un día');
      return;
    }

    const quincenaCalculada = calcularQuincena(values.mes, diasSeleccionados);

    const nuevoDetalle: DetalleDiaTomado = {
      id: Date.now().toString(),
      numero: values.numero || (detallesLocal.length + 1),
      año: values.año || año,
      mes: values.mes,
      diasSeleccionados: diasSeleccionados.sort((a: number, b: number) => a - b),
      quincena: quincenaCalculada,
      totalDias,
      comentarios: values.comentarios || '',
      esMedioDia,
      tipoMedioDia: esMedioDia ? tipoMedioDia : undefined
    };

    setDetallesLocal([...detallesLocal, nuevoDetalle]);
    form.resetFields();
    setEsMedioDia(false);
    setTipoMedioDia('MAÑANA');
    message.success('Detalle agregado correctamente');
  };

  const editarDetalle = (detalle: DetalleDiaTomado) => {
    setEditandoId(detalle.id);
    setEsMedioDia(detalle.esMedioDia || false);
    setTipoMedioDia(detalle.tipoMedioDia || 'MAÑANA');
    
    form.setFieldsValue({
      numero: detalle.numero,
      año: detalle.año,
      mes: detalle.mes,
      diasSeleccionados: detalle.diasSeleccionados,
      comentarios: detalle.comentarios
    });
  };

  const actualizarDetalle = (values: any) => {
    if (!editandoId) return;
    
    const diasSeleccionados = values.diasSeleccionados || [];
    // Si es medio día, solo cuenta como 0.5 días
    const totalDias = esMedioDia ? diasSeleccionados.length * 0.5 : diasSeleccionados.length;
    
    const detalleActual = detallesLocal.find(d => d.id === editandoId);
    const otrosDias = totalDiasTomados - (detalleActual?.totalDias || 0);
    
    if (otrosDias + totalDias > maxDias) {
      message.error(`No puedes exceder ${maxDias} días para este período`);
      return;
    }

    if (diasSeleccionados.length === 0) {
      message.error('Debes seleccionar al menos un día');
      return;
    }

    const quincenaCalculada = calcularQuincena(values.mes, diasSeleccionados);

    const detalleActualizado: DetalleDiaTomado = {
      ...detalleActual!,
      numero: values.numero,
      año: values.año,
      mes: values.mes,
      diasSeleccionados: diasSeleccionados.sort((a: number, b: number) => a - b),
      quincena: quincenaCalculada,
      totalDias,
      comentarios: values.comentarios || '',
      esMedioDia,
      tipoMedioDia: esMedioDia ? tipoMedioDia : undefined
    };

    setDetallesLocal(detallesLocal.map(d => 
      d.id === editandoId ? detalleActualizado : d
    ));
    
    setEditandoId(null);
    form.resetFields();
    setEsMedioDia(false);
    setTipoMedioDia('MAÑANA');
    message.success('Detalle actualizado correctamente');
  };

  const eliminarDetalle = (id: string) => {
    const nuevosDetalles = detallesLocal.filter(d => d.id !== id);
    setDetallesLocal(nuevosDetalles);
    message.success('Detalle eliminado correctamente');
  };

  const guardar = () => {
    onSave(detallesLocal);
    onClose();
  };

  const cancelarEdicion = () => {
    setEditandoId(null);
    form.resetFields();
    setEsMedioDia(false);
    setTipoMedioDia('MAÑANA');
  };

  return (
    <Modal
      title={
        <div className="flex items-center space-x-3">
          <CalendarOutlined className="text-blue-600" />
          <Title level={4} className="mb-0">
            Detalles de Días Tomados - Año {año}
          </Title>
        </div>
      }
      open={visible}
      onCancel={onClose}
      footer={[
        <Button
          key="clear-revert-selection"
          disabled={solicitudesRevertirSeleccionadas.length === 0}
          onClick={() => setSolicitudesRevertirSeleccionadas([])}
        >
          Limpiar selección
        </Button>,
        <Button
          key="revert-selected"
          danger
          ghost
          loading={revirtiendoSolicitudes}
          disabled={solicitudesRevertirSeleccionadas.length === 0}
          onClick={revertirSolicitudesSeleccionadas}
        >
          Revertir seleccionadas ({solicitudesRevertirSeleccionadas.length})
        </Button>,
        <Button key="cancel" onClick={onClose}>
          Cancelar
        </Button>,
        <Button key="save" type="primary" onClick={guardar}>
          Guardar Cambios
        </Button>
      ]}
      width={800}
      destroyOnClose
    >
      <div className="space-y-6">
        {/* Resumen */}
        <Card size="small" className="bg-blue-50 border-blue-200">
          <div className="flex justify-between items-center">
            <div>
              <Text className="text-sm text-gray-600">Total días tomados:</Text>
              <Text className={`ml-2 font-semibold ${totalDiasTomados > maxDias ? 'text-red-600' : 'text-green-600'}`}>
                {totalDiasTomados} de {maxDias} días
              </Text>
            </div>
            <div>
              <Text className="text-sm text-gray-600">Disponibles:</Text>
              <Text className={`ml-2 font-semibold ${(maxDias - totalDiasTomados) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {maxDias - totalDiasTomados} días
              </Text>
            </div>
          </div>
        </Card>

        {/* Formulario para agregar/editar */}
        <Card 
          title={editandoId ? "Editar Detalle" : "Agregar Nuevo Detalle"} 
          size="small"
          className="border-gray-200"
        >
          <Form
            form={form}
            onFinish={editandoId ? actualizarDetalle : agregarDetalle}
            layout="vertical"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Número */}
              <Form.Item
                name="numero"
                label="Número"
                rules={[{ required: true, message: 'Ingresa el número' }]}
              >
                <InputNumber 
                  min={1}
                  style={{ width: '100%' }}
                  placeholder="Ej: 1"
                />
              </Form.Item>

              {/* Año */}
              <Form.Item
                name="año"
                label="Año"
                rules={[{ required: true, message: 'Selecciona el año' }]}
              >
                <Select 
                  placeholder="Selecciona el año"
                  onChange={(value) => {
                    setAñoSeleccionado(value);
                    // Limpiar mes si el año cambia
                    form.setFieldsValue({ mes: undefined, diasSeleccionados: [] });
                    setMesSeleccionado(null);
                  }}
                >
                  {añosDisponibles.map(year => (
                    <Option key={year} value={year}>{year}</Option>
                  ))}
                </Select>
              </Form.Item>

              {/* Mes */}
              <Form.Item
                name="mes"
                label="Mes"
                rules={[{ required: true, message: 'Selecciona el mes' }]}
              >
                <Select 
                  placeholder="Selecciona el mes"
                  disabled={!añoSeleccionado}
                  onChange={(value) => {
                    setMesSeleccionado(value);
                    // Limpiar días seleccionados cuando cambia el mes
                    form.setFieldsValue({ diasSeleccionados: [] });
                  }}
                >
                  {[
                    { value: 1, label: 'Enero' },
                    { value: 2, label: 'Febrero' },
                    { value: 3, label: 'Marzo' },
                    { value: 4, label: 'Abril' },
                    { value: 5, label: 'Mayo' },
                    { value: 6, label: 'Junio' },
                    { value: 7, label: 'Julio' },
                    { value: 8, label: 'Agosto' },
                    { value: 9, label: 'Septiembre' },
                    { value: 10, label: 'Octubre' },
                    { value: 11, label: 'Noviembre' },
                    { value: 12, label: 'Diciembre' }
                  ].filter(mes => {
                    // Si es año actual, solo mostrar meses hasta el actual
                    if (añoSeleccionado === añoActual) {
                      return mes.value <= mesActual;
                    }
                    // Si es año anterior, mostrar todos los meses
                    return true;
                  }).map(mes => (
                    <Option key={mes.value} value={mes.value}>{mes.label}</Option>
                  ))}
                </Select>
              </Form.Item>
            </div>

            {/* Opción de medio día */}
            <div className="border-t pt-4">
              <div className="flex items-center space-x-4 mb-4">
                <Checkbox
                  checked={esMedioDia}
                  onChange={(e) => setEsMedioDia(e.target.checked)}
                >
                  <span className="font-medium">Medio día</span>
                </Checkbox>
                {esMedioDia && (
                  <div className="text-sm text-blue-600 bg-blue-50 px-3 py-1 rounded">
                    Los días seleccionados contarán como 0.5 días cada uno
                  </div>
                )}
              </div>

              {esMedioDia && (
                <div className="ml-6 space-y-3">
                  <div className="text-sm font-medium text-gray-700">Horario:</div>
                  <Radio.Group
                    value={tipoMedioDia}
                    onChange={(e) => setTipoMedioDia(e.target.value)}
                  >
                    <div className="space-y-2">
                      <Radio value="MAÑANA">
                        <div>
                          <div className="font-medium">Mañana</div>
                          <div className="text-xs text-gray-500">Primera mitad del día laboral</div>
                        </div>
                      </Radio>
                      <Radio value="TARDE">
                        <div>
                          <div className="font-medium">Tarde</div>
                          <div className="text-xs text-gray-500">Segunda mitad del día laboral</div>
                        </div>
                      </Radio>
                    </div>
                  </Radio.Group>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4">
              {/* Días del Mes con contador */}
              <Form.Item
                name="diasSeleccionados"
                label={
                  <div className="flex items-center justify-between">
                    <span>Días del Mes</span>
                    <span className="text-sm bg-blue-100 text-blue-800 px-2 py-1 rounded">
                      Total: {esMedioDia 
                        ? `${(Form.useWatch('diasSeleccionados', form)?.length || 0) * 0.5} días` 
                        : `${Form.useWatch('diasSeleccionados', form)?.length || 0} días`}
                    </span>
                  </div>
                }
                rules={[{ required: true, message: 'Selecciona al menos un día' }]}
              >
                <Checkbox.Group style={{ width: '100%' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '8px' }}>
                    {Array.from({ length: 31 }, (_, i) => i + 1)
                      .filter(dia => {
                        // Validar que el día sea válido para el mes seleccionado
                        if (!añoSeleccionado || !mesSeleccionado) return false;
                        
                        // Verificar que el día existe en el mes
                        const diasEnMes = new Date(añoSeleccionado, mesSeleccionado, 0).getDate();
                        if (dia > diasEnMes) return false;
                        
                        // Si es el año y mes actual, no permitir días futuros
                        if (añoSeleccionado === añoActual && mesSeleccionado === mesActual) {
                          return dia <= diaActual;
                        }
                        
                        return true;
                      })
                      .map(dia => {
                        // Crear fecha para obtener el día de la semana (validación adicional)
                        if (!añoSeleccionado || !mesSeleccionado) return null;
                        
                        const fecha = dayjs(`${añoSeleccionado}-${mesSeleccionado.toString().padStart(2, '0')}-${dia.toString().padStart(2, '0')}`);
                        const diaSemana = fecha.format('ddd'); // Lun, Mar, Mié, etc.
                        
                        return (
                          <Checkbox key={dia} value={dia}>
                            <div className="text-center">
                              <div className="text-xs text-gray-500">{diaSemana}</div>
                              <div className="font-medium">{dia}</div>
                            </div>
                          </Checkbox>
                        );
                      })
                      .filter(Boolean)}
                  </div>
                </Checkbox.Group>
              </Form.Item>
            </div>

            <div className="grid grid-cols-1 gap-4">

              {/* Comentarios */}
              <Form.Item
                name="comentarios"
                label="COMENTARIOS"
              >
                <TextArea
                  rows={4}
                  placeholder="Motivo, observaciones o comentarios adicionales"
                  maxLength={500}
                  showCount
                />
              </Form.Item>
            </div>
            
            <div className="flex justify-end space-x-2">
              {editandoId && (
                <Button onClick={cancelarEdicion}>
                  Cancelar Edición
                </Button>
              )}
              <Button 
                type="primary" 
                htmlType="submit"
                icon={editandoId ? <EditOutlined /> : <PlusOutlined />}
              >
                {editandoId ? 'Actualizar' : 'Agregar'}
              </Button>
            </div>
          </Form>
        </Card>

        {/* Lista de detalles */}
        <Card title="Detalles Registrados" size="small">
          {detallesLocal.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <CalendarOutlined className="text-4xl mb-2" />
              <div>No hay detalles registrados para este año</div>
              <div className="text-sm">Agrega los períodos de vacaciones tomados</div>
            </div>
          ) : (
            <div className="space-y-4">
              {detallesLocal.map(detalle => (
                <div key={detalle.id} className="border rounded-lg p-4 transition-colors bg-white hover:bg-gray-50 border-gray-200">
                  <div className="grid grid-cols-7 gap-4 items-center">
                    {(() => {
                      const lookup = getSolicitudLookupFromDetalle(detalle);
                      const solicitudReal = lookup ? solicitudesAutoById[lookup.key] : undefined;

                      const fechasRaw: any[] = Array.isArray((solicitudReal as any)?.fechasAprobadas)
                        ? (solicitudReal as any).fechasAprobadas
                        : Array.isArray((solicitudReal as any)?.diasIndividuales)
                          ? (solicitudReal as any).diasIndividuales
                          : [];

                      const fechas = (fechasRaw || [])
                        .map((x: any) => dayjs(x))
                        .filter((d: dayjs.Dayjs) => d.isValid())
                        .sort((a: dayjs.Dayjs, b: dayjs.Dayjs) => a.valueOf() - b.valueOf());

                      const fechaInicio = solicitudReal ? dayjs((solicitudReal as any).fechaInicio) : null;
                      const fechaFin = solicitudReal ? dayjs((solicitudReal as any).fechaFin) : null;

                      const baseFecha = fechas[0] || (fechaInicio && fechaInicio.isValid() ? fechaInicio : null);
                      const mesNumero = baseFecha ? baseFecha.month() + 1 : detalle.mes;
                      const anioNumero = baseFecha ? baseFecha.year() : detalle.año;

                      const periodoAsignado = detalle.periodoAsignado ?? año;
                      const anioMostrable = (() => {
                        const anioValido = typeof anioNumero === 'number' && anioNumero >= 1900 && anioNumero <= 2100;
                        if (anioValido) return anioNumero;
                        if (fechaIngreso && typeof periodoAsignado === 'number') {
                          return fechaIngreso.getFullYear() + (periodoAsignado - 1);
                        }
                        return new Date().getFullYear();
                      })();

                      const mesMostrable = (() => {
                        const mesValido = typeof mesNumero === 'number' && mesNumero >= 1 && mesNumero <= 12;
                        if (mesValido) return mesNumero;
                        const mesDetalleValido = typeof detalle.mes === 'number' && detalle.mes >= 1 && detalle.mes <= 12;
                        if (mesDetalleValido) return detalle.mes;
                        return 1;
                      })();

                      const diasMostrados = fechas.length > 0
                        ? fechas.map((d: dayjs.Dayjs) => d.date())
                        : (detalle.diasSeleccionados || []);

                      const firstFecha = fechas.length > 0
                        ? fechas[0]
                        : (fechaInicio && fechaInicio.isValid() ? fechaInicio : null);
                      const lastFecha = fechas.length > 0
                        ? fechas[fechas.length - 1]
                        : (fechaFin && fechaFin.isValid() ? fechaFin : firstFecha);

                      const rangoMultiMes = !!(firstFecha && lastFecha && (
                        firstFecha.year() !== lastFecha.year() || firstFecha.month() !== lastFecha.month()
                      ));

                      const mesTexto = firstFecha
                        ? (
                          rangoMultiMes && lastFecha
                            ? `${firstFecha.format('MMMM')} - ${lastFecha.format('MMMM')}`
                            : firstFecha.format('MMMM')
                        )
                        : new Date(anioMostrable, (mesMostrable || 1) - 1).toLocaleDateString('es-ES', { month: 'long' });

                      const quincenaMostrada = rangoMultiMes
                        ? (detalle.quincena ?? calcularQuincena(mesMostrable, diasMostrados))
                        : calcularQuincena(mesMostrable, diasMostrados);

                      const diasTexto = (
                        fechas.length > 0
                          ? (
                            rangoMultiMes
                              ? fechas.map((d: dayjs.Dayjs) => d.format('D MMM')).join(', ')
                              : diasMostrados.join(', ')
                          )
                          : (() => {
                            if (fechaInicio && fechaInicio.isValid() && fechaFin && fechaFin.isValid()) {
                              if (fechaInicio.isSame(fechaFin, 'day')) {
                                return `${fechaInicio.date()}`;
                              }
                              if (fechaInicio.year() === fechaFin.year() && fechaInicio.month() === fechaFin.month()) {
                                return `${fechaInicio.date()} - ${fechaFin.date()}`;
                              }
                              return `${fechaInicio.format('D MMM')} - ${fechaFin.format('D MMM')}`;
                            }
                            return diasMostrados.join(', ');
                          })()
                      );

                      const diasLabels: string[] = (() => {
                        if (fechas.length > 0) {
                          return rangoMultiMes
                            ? fechas.map((d: dayjs.Dayjs) => d.format('D MMM'))
                            : fechas.map((d: dayjs.Dayjs) => String(d.date()));
                        }
                        const arr = (detalle.diasSeleccionados || []).map(d => String(d));
                        return arr;
                      })();

                      const expanded = !!diasExpandedByDetalleId[detalle.id];
                      const hasOverflow = diasLabels.length > 6;
                      const visibleDias = hasOverflow && !expanded ? diasLabels.slice(0, 6) : diasLabels;
                      const diasTextoPlano = visibleDias.join(', ');

                      const anioMostrado = baseFecha ? anioMostrable : anioMostrable;

                      return (
                        <>
                    {/* Fecha */}
                    <div className="text-center">
                      <Text className="text-xs text-gray-600">Fecha:</Text>
                      <Text className="text-xs">
                        {mesTexto}
                        {' '}
                        -
                        {' '}
                        Días:
                        {' '}
                        {diasLabels.length > 0 ? (
                          <>
                            {diasTextoPlano}
                            {hasOverflow && (
                              <Button
                                type="text"
                                size="small"
                                onClick={() => setDiasExpandedByDetalleId(prev => ({
                                  ...prev,
                                  [detalle.id]: !expanded
                                }))}
                              >
                                {expanded ? 'ocultar' : '...'}
                              </Button>
                            )}
                          </>
                        ) : (
                          diasTexto
                        )}
                      </Text>
                    </div>
                    
                    {/* AÑO */}
                    <div className="text-center">
                      <Text className="text-xs text-gray-500 block">AÑO</Text>
                      <Text strong>{anioMostrado as any}</Text>
                    </div>

                    {/* PERÍODO ASIGNADO */}
                    <div className="text-center">
                      <Text className="text-xs text-gray-500 block">PERÍODO</Text>
                      <Text strong className="text-purple-600">{detalle.periodoAsignado ?? año}</Text>
                    </div>
                    
                    {/* QUINCENA */}
                    <div className="text-center">
                      <Text className="text-xs text-gray-500 block">QUINCENA</Text>
                      <Text strong>{quincenaMostrada === null ? '—' : `${quincenaMostrada}ª`}</Text>
                    </div>
                    
                    {/* FECHA */}
                    <div className="text-center">
                      <Text className="text-xs text-gray-500 block">FECHA</Text>
                      <Text strong className="text-sm">
                        {mesTexto}
                        <br />
                        Días:
                        {' '}
                        {diasLabels.length > 0 ? (
                          <>
                            {diasTextoPlano}
                            {hasOverflow && (
                              <Button
                                type="text"
                                size="small"
                                onClick={() => setDiasExpandedByDetalleId(prev => ({
                                  ...prev,
                                  [detalle.id]: !expanded
                                }))}
                              >
                                {expanded ? 'ocultar' : '...'}
                              </Button>
                            )}
                          </>
                        ) : (
                          diasTexto
                        )}
                      </Text>
                    </div>
                    
                    {/* TOTAL DE DÍAS */}
                    <div className="text-center">
                      <Text className="text-xs text-gray-500 block">TOTAL DÍAS</Text>
                      <div className="flex items-center justify-center space-x-2">
                        <Text strong className="text-lg text-blue-600">
                          {detalle.totalDias}
                        </Text>
                        {detalle.esMedioDia && (
                          <div className="text-xs bg-orange-100 text-orange-800 px-2 py-1 rounded">
                            {detalle.tipoMedioDia === 'MAÑANA' ? '🌅 Mañana' : '🌇 Tarde'}
                          </div>
                        )}
                      </div>
                    </div>
                    
                    {/* COMENTARIOS Y ACCIONES */}
                    <div>
                      <Text className="text-xs text-gray-500 block">COMENTARIOS</Text>
                      <Text className="text-sm text-gray-700 block mb-2">
                        {detalle.comentarios || 'Sin comentarios'}
                      </Text>
                      <div className="flex space-x-1">
                        {(() => {
                          const auto = esSolicitudAutomatica(detalle);
                          const lookup = getSolicitudLookupFromDetalle(detalle);
                          const selectable = auto && !!lookup?.key;
                          const selectedKey = lookup?.key;
                          const checked = selectable && selectedKey
                            ? solicitudesRevertirSeleccionadas.includes(selectedKey)
                            : false;

                          const deleteDisabled = auto;
                          const deleteTooltip = auto
                            ? 'Este folio proviene de una solicitud aprobada. Para eliminarlo, primero debes revertir o cancelar la solicitud.'
                            : 'Eliminar este detalle';

                          return (
                            <>
                        {selectable && selectedKey && (
                          <Tooltip title={checked ? 'Quitar de selección para revertir' : 'Seleccionar para revertir'}>
                            <Checkbox
                              checked={checked}
                              onChange={(e) => {
                                const isChecked = e.target.checked;
                                setSolicitudesRevertirSeleccionadas((prev) => {
                                  if (isChecked) {
                                    return prev.includes(selectedKey) ? prev : [...prev, selectedKey];
                                  }
                                  return prev.filter((k) => k !== selectedKey);
                                });
                              }}
                            />
                          </Tooltip>
                        )}
                        {esSolicitudAutomatica(detalle) && (
                          <Button 
                            size="small" 
                            type="text" 
                            className="text-blue-600 hover:text-blue-800"
                            onClick={() => mostrarDetallesSolicitud(detalle)}
                            title="Ver detalles de la solicitud original"
                          >
                            📋
                          </Button>
                        )}
                        <Button 
                          size="small" 
                          type="text" 
                          icon={<EditOutlined />}
                          onClick={() => editarDetalle(detalle)}
                        />
                        <Tooltip title={deleteTooltip}>
                          <span>
                            <Popconfirm
                              title={deleteDisabled ? deleteTooltip : '¿Eliminar este detalle?'}
                              onConfirm={() => eliminarDetalle(detalle.id)}
                              okText="Sí"
                              cancelText="No"
                              disabled={deleteDisabled}
                            >
                              <Button 
                                size="small" 
                                type="text" 
                                danger 
                                icon={<DeleteOutlined />}
                                disabled={deleteDisabled}
                              />
                            </Popconfirm>
                          </span>
                        </Tooltip>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Modal de detalles de la solicitud original */}
      <Modal
        title="📋 Detalles de la Solicitud Original"
        open={modalSolicitudVisible}
        onCancel={() => {
          setModalSolicitudVisible(false);
          setSolicitudSeleccionada(null);
        }}
        footer={[
          <Button key="close" onClick={() => {
            setModalSolicitudVisible(false);
            setSolicitudSeleccionada(null);
          }}>
            Cerrar
          </Button>
        ]}
        width={600}
      >
        {solicitudSeleccionada && (
          <div className="space-y-4">
            <Card size="small" className="border-l-4 border-l-green-500">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Text strong>Folio:</Text> #{solicitudSeleccionada.folio}
                </div>
                <div>
                  <Text strong>Tipo:</Text> {solicitudSeleccionada.tipo}
                </div>
                <div>
                  <Text strong>Empleado:</Text> {solicitudSeleccionada.empleadoNombre}
                </div>
                <div>
                  <Text strong>Estado:</Text> 
                  <span className="ml-2 px-2 py-1 bg-green-100 text-green-800 rounded text-xs font-semibold">
                    {solicitudSeleccionada.estado}
                  </span>
                </div>
                <div>
                  <Text strong>Fecha Inicio:</Text> {dayjs(solicitudSeleccionada.fechaInicio).format('DD/MM/YYYY')}
                </div>
                <div>
                  <Text strong>Fecha Fin:</Text> {dayjs(solicitudSeleccionada.fechaFin).format('DD/MM/YYYY')}
                </div>
                <div>
                  <Text strong>Días Solicitados:</Text> 
                  <span className="font-semibold text-blue-600">{solicitudSeleccionada.diasSolicitados}</span>
                </div>
                <div>
                  <Text strong>Asignado al Período:</Text> 
                  <span className="font-semibold text-purple-600">{solicitudSeleccionada.periodoAsignado ?? año}</span>
                </div>
                {solicitudSeleccionada.motivo && (
                  <div className="col-span-2">
                    <Text strong>Motivo:</Text> 
                    <div className="mt-1 p-2 bg-gray-50 rounded text-sm">
                      {solicitudSeleccionada.motivo}
                    </div>
                  </div>
                )}
                <div className="col-span-2">
                  <Text strong>Fecha de Solicitud:</Text> {dayjs(solicitudSeleccionada.fechaSolicitud).format('DD/MM/YYYY HH:mm')}
                </div>
                <div className="col-span-2">
                  <Text strong>Fecha de Aprobación:</Text> {dayjs(solicitudSeleccionada.fechaRespuesta).format('DD/MM/YYYY HH:mm')}
                </div>
              </div>
            </Card>
          </div>
        )}
      </Modal>
    </Modal>
  );
};

export default DetallesDiasTomadosModal;
