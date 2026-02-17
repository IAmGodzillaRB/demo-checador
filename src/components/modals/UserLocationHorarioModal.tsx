import React, { useState, useEffect } from 'react';
import { Modal, Card, Button, Table, Form, Input, Select, notification, Empty, Space, Badge } from 'antd';
import { UserOutlined, EnvironmentOutlined, EditOutlined, DeleteOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { User } from '../../types/User';
import { Ubicacion } from '../../types/Ubicacion';
import { Horario } from '../../types/Horario';
import { crearOActualizarHorario } from '../../services/horarios';
import { db, collection, getDocs, query, where, deleteDoc, doc, updateDoc } from '../../services/firebaseConfig';
import dayjs from 'dayjs';

type MinimalUser = Pick<User, 'id' | 'nombre' | 'ubicacionesAsignadas' | 'photoUrl'>;

interface Props {
  open: boolean;
  onClose: () => void;
  selectedUser: MinimalUser | null;
  ubicaciones: Ubicacion[];
  fetchUsers: () => void;
}

// Días de la semana en orden natural
const daysOfWeek = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const dayOrder = (dia: string) => daysOfWeek.indexOf(dia);

// Header Minimalista con dropdown buscable de ubicaciones
const MinimalHeader: React.FC<{ 
  user: MinimalUser; 
  assignedCount: number;
  assignedUbicaciones: Ubicacion[];
  activeTab: string;
  setActiveTab: (tab: string) => void;
  horariosPorUbicacion: (id: string) => Horario[];
  onAddLocation: () => void;
}> = ({ user, assignedCount, assignedUbicaciones, activeTab, setActiveTab, horariosPorUbicacion, onAddLocation }) => (
  <div className="mb-6">
    <div className="flex items-center justify-between mb-4">
      <div className="flex items-center space-x-4">
        <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center">
          <UserOutlined className="w-6 h-6 text-slate-600" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-slate-800">{user.nombre}</h1>
          <p className="text-slate-500 text-sm">Gestión de horarios y tolerancias</p>
        </div>
      </div>
      <div className="flex items-center space-x-3">
        <div className="bg-slate-100 px-3 py-1.5 rounded-lg">
          <span className="text-slate-600 text-sm font-medium">{assignedCount} ubicaciones</span>
        </div>
        <Button 
          type="primary" 
          size="small"
          icon={<PlusOutlined />}
          onClick={onAddLocation}
        >
          Asignar ubicación
        </Button>
      </div>
    </div>

    {assignedUbicaciones.length > 0 && (
      <div className="bg-white rounded-lg border border-slate-200 p-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <EnvironmentOutlined className="w-4 h-4 text-slate-500" />
            <span className="text-sm font-medium text-slate-700">Ubicación actual:</span>
          </div>
          <Select
            showSearch
            value={activeTab}
            onChange={setActiveTab}
            className="w-72"
            placeholder="Selecciona una ubicación"
            optionFilterProp="label"
            filterOption={(input, option) =>
              ((option?.label as string) || '').toLowerCase().includes(input.toLowerCase())
            }
            options={assignedUbicaciones.map((ubicacion, idx) => {
              const horariosCount = horariosPorUbicacion(ubicacion.id).length;
              const suffix = horariosCount > 0 ? ` (${horariosCount} horarios)` : '';
              return {
                label: `${ubicacion.nombre}${suffix}`,
                value: String(idx),
              };
            })}
          />
        </div>
      </div>
    )}
  </div>
);

// Formulario Minimalista
const MinimalScheduleForm: React.FC<{
  form: any;
  ubicacion: Ubicacion;
  predefinedSchedules: { label: string; value: string }[];
  selectedDays: string[];
  setSelectedDays: (days: string[]) => void;
  diasAsignados: (string | undefined)[];
  onSave: (values: any) => void;
  editingHorario: Horario | null;
  loading: boolean;
  setEditingHorario: (horario: Horario | null) => void;
}> = ({ form, ubicacion, predefinedSchedules, selectedDays, setSelectedDays, diasAsignados, onSave, editingHorario, loading, setEditingHorario }) => {
  const scheduleValue = Form.useWatch('schedule', form);

  const formatHorario12h = (value: string) => {
    if (!value) return '';
    const [entrada, salida] = value.split('-');
    const to12h = (h: string) => dayjs(h, 'HH:mm').format('h:mm A');
    return `${to12h(entrada)} - ${to12h(salida)}`;
  };

  const handleSubmit = async (values: any) => {
    // Asegurar que los días seleccionados estén en los valores del formulario
    const finalValues = {
      ...values,
      diasSemana: selectedDays.length > 0 ? selectedDays : values.diasSemana
    };
    
    if (!finalValues.diasSemana || finalValues.diasSemana.length === 0) {
      notification.error({ message: 'Selecciona al menos un día' });
      return;
    }
    if (!finalValues.schedule) {
      notification.error({ message: 'Selecciona un horario' });
      return;
    }
    if (finalValues.schedule === 'custom' && (!finalValues.horaEntrada || !finalValues.horaSalida)) {
      notification.error({ message: 'Completa las horas de entrada y salida' });
      return;
    }
    

    
    try {
      await onSave(finalValues);
    } catch (error) {
      console.error('Error saving schedule:', error);
      notification.error({ message: 'Error al guardar el horario' });
    }
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200">
      <div className="p-4 border-b border-slate-100">
        <h3 className="font-medium text-slate-800">Configurar horarios</h3>
        <p className="text-slate-500 text-sm">Define el horario de este empleado en {ubicacion.nombre}</p>
      </div>

      <div className="p-4">
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          className="space-y-4"
        >
          {/* Días de la Semana */}
          <Form.Item
            name="diasSemana"
            label="Días de la semana"
            rules={[{ required: true, message: 'Selecciona al menos un día' }]}
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {daysOfWeek.map(dia => {
                const isAssigned = diasAsignados.includes(dia);
                const isSelected = selectedDays.includes(dia);
                
                return (
                  <button
                    key={dia}
                    type="button"
                    className={`px-3 py-2 text-sm font-medium rounded-lg transition-all duration-200 ${
                      isSelected 
                        ? 'bg-blue-500 text-white' 
                        : isAssigned 
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                          : 'bg-white border border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50'
                    }`}
                    disabled={isAssigned && !isSelected}
                    onClick={() => {
                      if (isAssigned && !isSelected) return;
                      let newDays;
                      if (isSelected) {
                        newDays = selectedDays.filter(d => d !== dia);
                      } else {
                        newDays = [...selectedDays, dia];
                      }
                      setSelectedDays(newDays);
                      form.setFieldsValue({ diasSemana: newDays });
                    }}
                  >
                    {dia}
                  </button>
                );
              })}
            </div>
          </Form.Item>

          {/* Horario */}
          <Form.Item
            name="schedule"
            label="Horario"
            rules={[{ required: true, message: 'Selecciona o ingresa un horario' }]}
          >
            <Select
              placeholder="Selecciona un horario predefinido"
              className="rounded-lg"
              options={[
                ...predefinedSchedules.map(s => ({ 
                  ...s, 
                  label: formatHorario12h(s.value),
                  value: s.value 
                })),
                { label: 'Horario personalizado', value: 'custom' },
              ]}
              onChange={value => form.setFieldsValue({ useCustomTime: value === 'custom' })}
            />
          </Form.Item>

          {/* Horario Personalizado */}
          {scheduleValue === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Form.Item 
                name="horaEntrada" 
                label="Hora de entrada"
                rules={[{ required: true, message: 'Ingresa la hora de entrada' }]}
              >
                <Input 
                  type="time" 
                  className="rounded-lg" 
                />
              </Form.Item>
              <Form.Item 
                name="horaSalida" 
                label="Hora de salida"
                rules={[{ required: true, message: 'Ingresa la hora de salida' }]}
              >
                <Input 
                  type="time" 
                  className="rounded-lg" 
                />
              </Form.Item>
            </div>
          )}

          {/* Tolerancia personalizada (opcional) */}
          <Form.Item
            name="toleranciaMinutos"
            label="Tolerancia personalizada (minutos)"
            tooltip="Minutos de tolerancia después de la hora de entrada SOLO para este horario. Si lo dejas vacío, se usará la tolerancia general de la ubicación o el valor por defecto (11). Ej: si pones 11, hasta 10 minutos con 59 segundos NO es retardo; a los 11 minutos ya se considera retardo."
          >
            <>
              <Input
                type="number"
                min={0}
                className="rounded-lg"
                placeholder="Ej. 11"
              />
              <p className="mt-1 text-xs text-slate-500">
                Si lo dejas vacío, este día usará la tolerancia de la ubicación.
              </p>
            </>
          </Form.Item>

          {/* Botones */}
          <div className="flex gap-2 pt-2">
            <Button 
              type="primary" 
              htmlType="submit" 
              loading={loading} 
              className="flex-1"
            >
              {editingHorario ? 'Actualizar' : 'Guardar'}
            </Button>
            {editingHorario && (
              <Button
                onClick={() => {
                  setEditingHorario(null);
                  setSelectedDays([]);
                  form.resetFields();
                }}
              >
                Cancelar
              </Button>
            )}
          </div>
        </Form>
      </div>
    </div>
  );
};

// Tabla de Horarios Minimalista
const MinimalScheduleTable: React.FC<{
  horarios: Horario[];
  onEdit: (horario: Horario) => void;
  onDelete: (horarioId: string) => void;
}> = ({ horarios, onEdit, onDelete }) => (
  <div className="bg-white rounded-lg border border-slate-200">
    <div className="p-4 border-b border-slate-100">
      <h3 className="font-medium text-slate-800">Horarios configurados</h3>
      <p className="text-slate-500 text-sm">{horarios.length} horarios activos</p>
    </div>

    <Table
      dataSource={horarios.sort((a, b) => dayOrder(a.diaSemana || '') - dayOrder(b.diaSemana || ''))}
      columns={[
        { 
          title: 'Día', 
          dataIndex: 'diaSemana', 
          key: 'diaSemana', 
          render: (dia: string) => (
            <span className="font-medium">{dia}</span>
          )
        },
        { 
          title: 'Entrada', 
          dataIndex: 'horaEntrada', 
          key: 'horaEntrada', 
          render: (h: string) => (
            <span className="text-green-600 font-medium">
              {dayjs(h, 'HH:mm').format('h:mm A')}
            </span>
          )
        },
        { 
          title: 'Salida', 
          dataIndex: 'horaSalida', 
          key: 'horaSalida', 
          render: (h: string) => (
            <span className="text-red-600 font-medium">
              {dayjs(h, 'HH:mm').format('h:mm A')}
            </span>
          )
        },
        {
          title: 'Tolerancia (min)',
          dataIndex: 'toleranciaMinutos',
          key: 'toleranciaMinutos',
          render: (t: number | undefined) => (
            <span>{typeof t === 'number' ? t : '-'}</span>
          ),
        },
        { 
          title: 'Comida', 
          dataIndex: 'tieneComida', 
          key: 'tieneComida', 
          render: (tiene: boolean) => (
            <Badge 
              status={tiene ? 'success' : 'default'} 
              text={tiene ? 'Sí' : 'No'} 
            />
          )
        },
        { 
          title: 'Acciones', 
          key: 'acciones', 
          render: (record: Horario) => (
            <Space>
              <Button 
                type="text" 
                size="small"
                icon={<EditOutlined />} 
                onClick={() => onEdit(record)}
              />
              <Button 
                type="text" 
                size="small"
                danger 
                icon={<DeleteOutlined />} 
                onClick={() => onDelete(record.id)}
              />
            </Space>
          )
        },
      ]}
      rowKey="id"
      pagination={false}
      size="small"
    />
  </div>
);

// Ubicaciones Disponibles Minimalista
const MinimalAvailableLocations: React.FC<{
  availableUbicaciones: Ubicacion[];
  searchAvailable: string;
  setSearchAvailable: (value: string) => void;
  onAssign: (ubicacionId: string) => void;
}> = ({ availableUbicaciones, searchAvailable, setSearchAvailable, onAssign }) => (
  <div className="space-y-4">
    <div className="bg-white rounded-lg border border-slate-200">
      <div className="p-4 border-b border-slate-100">
        <h3 className="font-medium text-slate-800">Ubicaciones disponibles</h3>
        <p className="text-slate-500 text-sm">Asigna nuevas ubicaciones al usuario</p>
      </div>

      <div className="p-4">
        <div className="mb-4">
          <Input
            placeholder="Buscar ubicaciones..."
            value={searchAvailable}
            onChange={e => setSearchAvailable(e.target.value)}
            className="rounded-lg"
            prefix={<SearchOutlined className="text-slate-400" />}
          />
        </div>

        {availableUbicaciones.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-1 md:grid-cols-2">
            {availableUbicaciones.map(ubicacion => (
              <Card
                key={ubicacion.id}
                className="border border-slate-200 hover:border-blue-300 transition-colors"
                styles={{ body: { padding: '16px' } }}
                extra={
                  <Button 
                    type="primary"
                    size="small"
                    icon={<PlusOutlined />} 
                    onClick={() => onAssign(ubicacion.id)}
                  />
                }
              >
                <div className="flex items-start space-x-3">
                  <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center">
                    <EnvironmentOutlined className="w-4 h-4 text-slate-600" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-medium text-slate-800 mb-1">{ubicacion.nombre}</h4>
                    <p className="text-slate-500 text-xs mb-2">{ubicacion.descripcion || 'Sin descripción'}</p>
                    <Badge 
                      status={ubicacion.activa ? 'success' : 'error'} 
                      text={ubicacion.activa ? 'Activa' : 'Inactiva'} 
                      size="small"
                    />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Empty 
            description="No hay ubicaciones disponibles" 
            className="py-8"
          />
        )}
      </div>
    </div>
  </div>
);

const UserLocationHorarioModal: React.FC<Props> = ({ open, onClose, selectedUser, ubicaciones, fetchUsers }) => {
  const [activeTab, setActiveTab] = useState<string>('0');
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm();
  const [editingHorario, setEditingHorario] = useState<Horario | null>(null);
  const [searchAvailable, setSearchAvailable] = useState('');
  const [predefinedSchedules, setPredefinedSchedules] = useState<{ label: string; value: string }[]>([]);
  const [selectedDays, setSelectedDays] = useState<string[]>([]);

  // Cargar horarios predefinidos
  useEffect(() => {
    const fetchPredefinedSchedules = async () => {
      try {
        const schedulesSnapshot = await getDocs(collection(db, 'horariosPredefinidos'));
        setPredefinedSchedules(schedulesSnapshot.docs.map(doc => doc.data() as { label: string; value: string }));
      } catch {}
    };
    fetchPredefinedSchedules();
  }, []);

  // Cargar horarios del usuario
  useEffect(() => {
    if (selectedUser) {
      const fetchHorarios = async () => {
        setLoading(true);
        try {
          const horariosSnapshot = await getDocs(query(collection(db, 'horarios'), where('userId', '==', selectedUser.id)));
          const horariosData = horariosSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Horario));
          setHorarios(horariosData);
          
          // Reset form when user changes
          form.resetFields();
          setSelectedDays([]);
          setEditingHorario(null);
        } catch (error) {
          console.error('Error loading horarios:', error);
          notification.error({ message: 'Error al cargar horarios' });
        } finally {
          setLoading(false);
        }
      };
      fetchHorarios();
    } else {
      // Clear horarios when no user is selected
      setHorarios([]);
    }
  }, [selectedUser, form]);

  // Al cambiar de tab o resetear el formulario, limpiar selectedDays
  useEffect(() => {
    if (!selectedUser) return;
    
    // Limpiar completamente el formulario al cambiar de ubicación
    setSelectedDays([]);
    setEditingHorario(null);
    form.resetFields();
    
    // Asegurar que el formulario esté limpio
    setTimeout(() => {
      form.setFieldsValue({
        diasSemana: [],
        schedule: undefined,
        horaEntrada: undefined,
        horaSalida: undefined
      });
    }, 100);
  }, [activeTab, form, selectedUser, ubicaciones]);

  if (!selectedUser) return null;

  // Ubicaciones asignadas y disponibles
  const availableUbicaciones = ubicaciones.filter(u => !selectedUser.ubicacionesAsignadas.includes(u.id) && u.nombre.toLowerCase().includes(searchAvailable.toLowerCase()));

  // Acciones de ubicaciones
  const handleAssignUbicacion = async (ubicacionId: string) => {
    setLoading(true);
    try {
      const userRef = doc(db, 'usuarios', selectedUser.id);
      const nuevas = [...selectedUser.ubicacionesAsignadas, ubicacionId];
      await updateDoc(userRef, { ubicacionesAsignadas: nuevas });
      selectedUser.ubicacionesAsignadas = nuevas;
      fetchUsers();
      notification.success({ message: 'Ubicación asignada exitosamente' });
    } finally {
      setLoading(false);
    }
  };

  // Horarios por ubicación
  const horariosPorUbicacion = (ubicacionId: string) => {
    return horarios.filter(h => h.ubicacionId === ubicacionId);
  };

  // Obtener días ya asignados en la ubicación actual
  const diasAsignados = (ubicacionId: string) =>
    horarios.filter(h => h.ubicacionId === ubicacionId).map(h => h.diaSemana);

  // Guardar horario
  const handleSaveHorario = async (values: any, ubicacionId: string) => {
    const ubicacionActual = ubicaciones.find(u => u.id === ubicacionId);
    
    if (!ubicacionActual) {
      notification.error({ message: 'Error: No se pudo identificar la ubicación' });
      return;
    }
    
    setLoading(true);
    try {
      const { diasSemana, schedule, horaEntrada, horaSalida, toleranciaMinutos } = values;
      let finalHoraEntrada = horaEntrada;
      let finalHoraSalida = horaSalida;
      
      if (schedule && schedule !== 'custom') {
        [finalHoraEntrada, finalHoraSalida] = schedule.split('-');
      }
      
      // Guardar cada día por separado
      for (const dia of diasSemana) {
        await crearOActualizarHorario(
          selectedUser.id,
          ubicacionId,
          dia,
          finalHoraEntrada,
          finalHoraSalida,
          typeof toleranciaMinutos === 'number' ? Number(toleranciaMinutos) : undefined,
        );
      }
      
      notification.success({ 
        message: `Horarios guardados exitosamente en ${ubicacionActual.nombre}` 
      });
      form.resetFields();
      setEditingHorario(null);
      setSelectedDays([]);
      
      // Recargar horarios
      const horariosSnapshot = await getDocs(query(collection(db, 'horarios'), where('userId', '==', selectedUser.id)));
      const newHorarios = horariosSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Horario));
      setHorarios(newHorarios);
      
    } catch (error: any) {
      console.error('Error in handleSaveHorario:', error);
      notification.error({ message: 'Error al guardar el horario: ' + (error?.message || 'Error desconocido') });
    } finally {
      setLoading(false);
    }
  };

  // Eliminar horario
  const handleDeleteHorario = async (horarioId: string) => {
    setLoading(true);
    try {
      await deleteDoc(doc(db, 'horarios', horarioId));
      notification.success({ message: 'Horario eliminado exitosamente' });
      setHorarios(horarios.filter(h => h.id !== horarioId));
    } finally {
      setLoading(false);
    }
  };

  // Ubicaciones asignadas al usuario
  const assignedUbicaciones = ubicaciones.filter(u => selectedUser.ubicacionesAsignadas.includes(u.id));

  const selectedUbicacion =
    activeTab === 'asignar'
      ? null
      : assignedUbicaciones[Number.isNaN(Number(activeTab)) ? 0 : Number(activeTab)] || null;

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={960}
      className="rounded-lg"
      styles={{ body: { padding: 0, background: '#f8fafc' } }}
      title={null}
    >
      <div className="p-6">
        <MinimalHeader
          user={selectedUser}
          assignedCount={assignedUbicaciones.length}
          assignedUbicaciones={assignedUbicaciones}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          horariosPorUbicacion={horariosPorUbicacion}
          onAddLocation={() => setActiveTab('asignar')}
        />

        {/* Vista de asignar ubicación */}
        {activeTab === 'asignar' ? (
          <div className="mt-4">
            <div className="mb-4 flex items-center justify-between">
              <Button
                type="text"
                icon={<EnvironmentOutlined />}
                onClick={() => setActiveTab('0')}
                className="text-slate-600 hover:text-slate-800"
              >
                ← Volver a horarios
              </Button>
            </div>
            <MinimalAvailableLocations
              availableUbicaciones={availableUbicaciones}
              searchAvailable={searchAvailable}
              setSearchAvailable={setSearchAvailable}
              onAssign={handleAssignUbicacion}
            />
          </div>
        ) : assignedUbicaciones.length === 0 ? (
          // Estado vacío cuando no hay ubicaciones asignadas
          <div className="mt-8 text-center py-12">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <EnvironmentOutlined className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-lg font-medium text-slate-800 mb-2">Sin ubicaciones asignadas</h3>
            <p className="text-slate-500 mb-4">Este usuario no tiene ubicaciones asignadas aún.</p>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setActiveTab('asignar')}
            >
              Asignar ubicación
            </Button>
          </div>
        ) : (
          <div className="mt-4">
            {selectedUbicacion && (
              <div className="space-y-4">
                {/* Card de formulario */}
                <Card
                  className="border-slate-200 shadow-sm"
                  styles={{ body: { padding: 16 } }}
                >
                  <MinimalScheduleForm
                    form={form}
                    ubicacion={selectedUbicacion}
                    predefinedSchedules={predefinedSchedules}
                    selectedDays={selectedDays}
                    setSelectedDays={setSelectedDays}
                    diasAsignados={diasAsignados(selectedUbicacion.id)}
                    onSave={(values) => {
                      handleSaveHorario(values, selectedUbicacion.id);
                    }}
                    editingHorario={editingHorario}
                    loading={loading}
                    setEditingHorario={setEditingHorario}
                  />
                </Card>

                {/* Card de tabla de horarios */}
                <Card
                  className="border-slate-200 shadow-sm"
                  styles={{ body: { padding: 16 } }}
                >
                  {(() => {
                    const horariosForUbicacion = horariosPorUbicacion(selectedUbicacion.id);

                    if (horariosForUbicacion.length === 0) {
                      return (
                        <div className="text-center py-6 text-slate-500">
                          <p>No hay horarios configurados para esta ubicación.</p>
                        </div>
                      );
                    }

                    return (
                      <MinimalScheduleTable
                        horarios={horariosForUbicacion}
                        onEdit={(horario) => {
                          if (!horario.diaSemana) return;
                          setEditingHorario(horario);
                          setSelectedDays([horario.diaSemana]);
                          form.setFieldsValue({
                            diasSemana: [horario.diaSemana],
                            schedule: predefinedSchedules.some(
                              s => s.value === `${horario.horaEntrada}-${horario.horaSalida}`,
                            )
                              ? `${horario.horaEntrada}-${horario.horaSalida}`
                              : 'custom',
                            horaEntrada: horario.horaEntrada,
                            horaSalida: horario.horaSalida,
                            toleranciaMinutos: horario.toleranciaMinutos,
                          });
                        }}
                        onDelete={handleDeleteHorario}
                      />
                    );
                  })()}
                </Card>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
;

export default UserLocationHorarioModal; 