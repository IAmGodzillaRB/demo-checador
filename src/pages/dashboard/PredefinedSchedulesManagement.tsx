import React, { useState, useEffect, useCallback } from 'react';
import { db, collection, doc, getDocs, setDoc, deleteDoc } from '../../services/firebaseConfig';
import { Table, Input, Button, notification, Modal, Form, Popconfirm } from 'antd';
import { EditOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';

interface PredefinedSchedule {
  id: string;
  label: string; // Ej: "08:30 - 15:00" o "9:00 AM - 6:00 PM"
  value: string; // Ej: "08:30-15:00"
}

// Función para convertir un horario individual de 24 horas a 12 horas
const convert24To12 = (time24: string): string => {
  const [hours, minutes] = time24.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const adjustedHours = hours % 12 || 12;
  return `${adjustedHours}:${minutes.toString().padStart(2, '0')} ${period}`;
};

// Función para extraer y formatear horaEntrada y horaSalida desde value
const getScheduleTimes = (value: string): { horaEntrada: string; horaSalida: string } => {
  const [horaEntrada, horaSalida] = value.split('-').map((time) => time.trim());
  return {
    horaEntrada: convert24To12(horaEntrada),
    horaSalida: convert24To12(horaSalida),
  };
};

const PredefinedSchedulesManagement: React.FC = () => {
  const [openEditModal, setOpenEditModal] = useState<boolean>(false);
  const [allSchedules, setAllSchedules] = useState<PredefinedSchedule[]>([]);
  const [filteredSchedules, setFilteredSchedules] = useState<PredefinedSchedule[]>([]);
  const [formData, setFormData] = useState({
    id: '',
    horaEntrada: '',
    horaSalida: '',
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [modalLoading, setModalLoading] = useState<boolean>(false);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [form] = Form.useForm();

  // Función para convertir formato de 12 horas a 24 horas
  const convert12To24 = (time12: string): string => {
    const [time, period] = time12.split(' ');
    let [hours, minutes] = time.split(':').map(Number);
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  };

  // Obtener horarios predefinidos desde Firebase
  const fetchSchedules = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const querySnapshot = await getDocs(collection(db, 'horariosPredefinidos'));
      const schedules = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      } as PredefinedSchedule));
      setAllSchedules(schedules);
      setFilteredSchedules(schedules);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
      showNotification('error', 'Error al cargar horarios predefinidos', errorMessage);
    } finally {
      setLoading(false);
    }
  }, []);

  // Cargar datos iniciales
  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules]);

  // Mostrar notificaciones
  const showNotification = (type: 'success' | 'error', message: string, description?: string) => {
    notification[type]({
      message,
      description,
    });
  };

  // Agregar o actualizar horario predefinido
  const handleSaveSchedule = async (values: any) => {
    const { horaEntrada, horaSalida } = values;
    try {
      setModalLoading(true);

      // Convertir a formato 24 horas
      const entrada24 = convert12To24(horaEntrada);
      const salida24 = convert12To24(horaSalida);
      const value = `${entrada24}-${salida24}`;
      const label = `${horaEntrada} - ${horaSalida}`; // Formato con espacios: "9:00 AM - 6:00 PM"

      // Validar que no exista un horario duplicado (mismo value)
      const exists = allSchedules.some(
        (s) => s.value === value && (!isEditMode || s.id !== formData.id)
      );
      if (exists) {
        showNotification('error', 'Error', 'Ya existe un horario predefinido con este rango de horas.');
        return;
      }

      // Guardar o actualizar en Firestore
      const scheduleData = { label, value };
      if (isEditMode) {
        await setDoc(doc(db, 'horariosPredefinidos', formData.id), scheduleData);
        showNotification('success', 'Éxito', 'Horario predefinido actualizado correctamente.');
      } else {
        await setDoc(doc(collection(db, 'horariosPredefinidos')), scheduleData);
        showNotification('success', 'Éxito', 'Horario predefinido creado correctamente.');
      }

      // Recargar horarios
      await fetchSchedules();
      setOpenEditModal(false);
      setFormData({ id: '', horaEntrada: '', horaSalida: '' });
      setIsEditMode(false);
      form.resetFields();
    } catch (error: any) {
      showNotification('error', 'Error al guardar horario predefinido', error.message);
    } finally {
      setModalLoading(false);
    }
  };

  // Eliminar horario predefinido
  const handleDelete = async (id: string) => {
    try {
      setModalLoading(true);
      await deleteDoc(doc(db, 'horariosPredefinidos', id));
      showNotification('success', 'Éxito', 'Horario predefinido eliminado correctamente.');
      await fetchSchedules();
    } catch (error: any) {
      showNotification('error', 'Error al eliminar horario predefinido', error.message);
    } finally {
      setModalLoading(false);
    }
  };

  // Buscar horarios
  const handleSearch = (searchTerm: string) => {
    const filtered = allSchedules.filter((schedule) => {
      const { horaEntrada, horaSalida } = getScheduleTimes(schedule.value);
      const searchString = `${horaEntrada} - ${horaSalida}`.toLowerCase();
      return searchString.includes(searchTerm.toLowerCase());
    });
    setFilteredSchedules(filtered);
  };

  // Abrir modal para agregar horario
  const handleOpenAddScheduleModal = () => {
    setFormData({ id: '', horaEntrada: '', horaSalida: '' });
    setIsEditMode(false);
    setOpenEditModal(true);
  };

  // Abrir modal para editar horario
  const handleEditSchedule = (schedule: PredefinedSchedule) => {
    const [horaEntrada, horaSalida] = schedule.label.split(' - ').map((time) => time.trim());
    const entrada12 = horaEntrada.includes('AM') || horaEntrada.includes('PM') ? horaEntrada : convert24To12(horaEntrada);
    const salida12 = horaSalida.includes('AM') || horaSalida.includes('PM') ? horaSalida : convert24To12(horaSalida);
    setFormData({ id: schedule.id, horaEntrada: entrada12, horaSalida: salida12 });
    setIsEditMode(true);
    setOpenEditModal(true);
    form.setFieldsValue({ horaEntrada: entrada12, horaSalida: salida12 });
  };

  // Columnas de la tabla
  const columns = [
    {
      title: 'Horario Entrada',
      dataIndex: 'value',
      key: 'horaEntrada',
      render: (value: string) => getScheduleTimes(value).horaEntrada,
    },
    {
      title: 'Horario Salida',
      dataIndex: 'value',
      key: 'horaSalida',
      render: (value: string) => getScheduleTimes(value).horaSalida,
    },
    {
      title: 'Acciones',
      key: 'acciones',
      render: (record: PredefinedSchedule) => (
        <div className="flex space-x-2">
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => handleEditSchedule(record)}
            aria-label="Editar horario predefinido"
            disabled={modalLoading}
          />
          <Popconfirm
            title="Eliminar horario predefinido"
            description="¿Estás seguro de eliminar este horario predefinido? Esta acción es irreversible."
            onConfirm={() => handleDelete(record.id)}
            okText="Sí"
            cancelText="No"
            disabled={modalLoading}
          >
            <Button
              type="link"
              icon={<DeleteOutlined />}
              aria-label="Eliminar horario predefinido"
              danger
              disabled={modalLoading}
            />
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <div className="flex justify-center h-screen bg-gray-100">
      <div className="w-full px-6 py-8 flex flex-col h-full bg-white shadow-lg rounded-lg">
        <h2 className="text-3xl font-semibold mb-6 text-center text-blue-800">Gestión de Horarios Predefinidos</h2>

        {error && (
          <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-4" role="alert">
            <p className="font-bold">Error</p>
            <p>{error}</p>
          </div>
        )}

        <div className="flex flex-col md:flex-row justify-between items-center mb-6">
          <Input
            placeholder="Buscar por horario (ej. 8:30 AM)"
            className="w-full md:w-1/3"
            onChange={(e) => handleSearch(e.target.value)}
            aria-label="Buscar horarios predefinidos"
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleOpenAddScheduleModal}
            aria-label="Agregar horario predefinido"
            disabled={modalLoading}
          >
            Agregar horario
          </Button>
        </div>

        <div className="overflow-x-auto flex flex-col h-full">
          <Table
            dataSource={filteredSchedules}
            columns={columns}
            rowKey="id"
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              pageSizeOptions: ['10', '15', '20'],
            }}
            bordered
            scroll={{ x: 'max-content' }}
            loading={loading}
            className="w-full"
          />
        </div>

        <Modal
          title={isEditMode ? 'Editar Horario Predefinido' : 'Crear Horario Predefinido'}
          open={openEditModal}
          onCancel={() => {
            setOpenEditModal(false);
            setFormData({ id: '', horaEntrada: '', horaSalida: '' });
            setIsEditMode(false);
            form.resetFields();
          }}
          footer={null}
          width={500}
          className="rounded-lg shadow-xl"
        >
          <Form
            form={form}
            onFinish={handleSaveSchedule}
            layout="vertical"
            className="space-y-6 bg-white p-6 rounded-lg shadow-sm"
            initialValues={formData}
          >
            <Form.Item
              name="horaEntrada"
              label="Hora de Entrada"
              rules={[{ required: true, message: 'Por favor, ingrese la hora de entrada' }]}
            >
              <Input type="time" disabled={modalLoading} className="w-full" />
            </Form.Item>
            <Form.Item
              name="horaSalida"
              label="Hora de Salida"
              rules={[
                { required: true, message: 'Por favor, ingrese la hora de salida' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || !getFieldValue('horaEntrada')) {
                      return Promise.resolve();
                    }
                    const [entradaTime, entradaPeriod] = getFieldValue('horaEntrada').split(' ');
                    const [salidaTime, salidaPeriod] = value.split(' ');
                    let [entradaHours, entradaMinutes] = entradaTime.split(':').map(Number);
                    let [salidaHours, salidaMinutes] = salidaTime.split(':').map(Number);
                    if (entradaPeriod === 'PM' && entradaHours !== 12) entradaHours += 12;
                    if (entradaPeriod === 'AM' && entradaHours === 12) entradaHours = 0;
                    if (salidaPeriod === 'PM' && salidaHours !== 12) salidaHours += 12;
                    if (salidaPeriod === 'AM' && salidaHours === 12) salidaHours = 0;
                    const entradaTotal = entradaHours * 60 + entradaMinutes;
                    const salidaTotal = salidaHours * 60 + salidaMinutes;
                    if (salidaTotal <= entradaTotal) {
                      return Promise.reject(new Error('La salida debe ser posterior a la entrada'));
                    }
                    return Promise.resolve();
                  },
                }),
              ]}
            >
              <Input type="time" disabled={modalLoading} className="w-full" />
            </Form.Item>
            <Form.Item>
              <Button
                type="primary"
                htmlType="submit"
                loading={modalLoading}
                className="bg-blue-600 hover:bg-blue-700 w-full transition-colors"
              >
                {isEditMode ? 'Actualizar Horario' : 'Crear Horario'}
              </Button>
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </div>
  );
};

export default PredefinedSchedulesManagement;