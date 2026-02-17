import React, { useEffect, useState } from 'react';
import { Modal, Form, Button, Table, Input, notification, message } from 'antd';
import { db, collection, getDocs, setDoc, doc, deleteDoc } from '../../services/firebaseConfig';

interface PredefinedSchedule {
  id: string;
  label: string; // Ej: "9:00 AM - 6:00 PM"
  value: string; // Ej: "09:00-18:00"
}

interface PredefinedSchedulesModalProps {
  open: boolean;
  onClose: () => void;
}

const PredefinedSchedulesModal: React.FC<PredefinedSchedulesModalProps> = ({ open, onClose }) => {
  const [form] = Form.useForm();
  const [schedules, setSchedules] = useState<PredefinedSchedule[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<PredefinedSchedule | null>(null);

  // Función para convertir formato de 12 horas a 24 horas
  const convert12To24 = (time12: string): string => {
    const [time, period] = time12.split(' ');
    let [hours, minutes] = time.split(':').map(Number);
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  };

  // Cargar horarios predefinidos desde Firebase
  useEffect(() => {
    const fetchSchedules = async () => {
      setLoading(true);
      try {
        const schedulesSnapshot = await getDocs(collection(db, 'horariosPredefinidos'));
        const fetchedSchedules = schedulesSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        } as PredefinedSchedule));
        setSchedules(fetchedSchedules);
      } catch (error: any) {
        notification.error({
          message: 'Error al cargar horarios predefinidos',
          description: error.message,
        });
      } finally {
        setLoading(false);
      }
    };
    fetchSchedules();
  }, []);

  // Guardar o actualizar un horario predefinido
  const handleSaveSchedule = async (values: any) => {
    setLoading(true);
    try {
      const { horaEntrada, horaSalida } = values;

      // Convertir a formato 24 horas
      const entrada24 = convert12To24(horaEntrada);
      const salida24 = convert12To24(horaSalida);
      const value = `${entrada24}-${salida24}`;
      const label = `${horaEntrada}-${horaSalida}`;

      // Validar que no exista un horario duplicado (mismo value)
      const exists = schedules.some(
        s => s.value === value && (!editingSchedule || s.id !== editingSchedule.id)
      );
      if (exists) {
        message.error('Ya existe un horario predefinido con este rango de horas.');
        setLoading(false);
        return;
      }

      // Guardar o actualizar en Firestore
      const scheduleData = { label, value };
      if (editingSchedule) {
        await setDoc(doc(db, 'horariosPredefinidos', editingSchedule.id), scheduleData);
        notification.success({ message: 'Horario predefinido actualizado correctamente' });
      } else {
        await setDoc(doc(collection(db, 'horariosPredefinidos')), scheduleData);
        notification.success({ message: 'Horario predefinido guardado correctamente' });
      }

      // Recargar horarios
      const schedulesSnapshot = await getDocs(collection(db, 'horariosPredefinidos'));
      setSchedules(schedulesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PredefinedSchedule)));

      // Resetear formulario
      form.resetFields();
      setEditingSchedule(null);
    } catch (error: any) {
      notification.error({
        message: 'Error al guardar horario predefinido',
        description: error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  // Editar un horario predefinido
  const handleEditSchedule = (record: PredefinedSchedule) => {
    const [horaEntrada, horaSalida] = record.label.split('-').map(time => time.trim());
    form.setFieldsValue({
      horaEntrada,
      horaSalida,
    });
    setEditingSchedule(record);
  };

  // Eliminar un horario predefinido
  const handleDeleteSchedule = async (id: string) => {
    setLoading(true);
    try {
      await deleteDoc(doc(db, 'horariosPredefinidos', id));
      notification.success({ message: 'Horario predefinido eliminado correctamente' });
      setSchedules(schedules.filter(schedule => schedule.id !== id));
      if (editingSchedule && editingSchedule.id === id) {
        setEditingSchedule(null);
        form.resetFields();
      }
    } catch (error: any) {
      notification.error({
        message: 'Error al eliminar horario predefinido',
        description: error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  // Columnas para la tabla de horarios predefinidos
  const columns = [
    {
      title: 'Horario',
      dataIndex: 'label',
      key: 'label',
    },
    {
      title: 'Valor (24h)',
      dataIndex: 'value',
      key: 'value',
    },
    {
      title: 'Acciones',
      key: 'acciones',
      render: (record: PredefinedSchedule) => (
        <div className="flex space-x-2">
          <Button
            type="link"
            onClick={() => handleEditSchedule(record)}
            disabled={loading}
            className="text-blue-600 hover:text-blue-800 transition-colors"
          >
            Editar
          </Button>
          <Button
            type="link"
            danger
            onClick={() => handleDeleteSchedule(record.id)}
            disabled={loading}
            className="hover:text-red-800 transition-colors"
          >
            Eliminar
          </Button>
        </div>
      ),
    },
  ];

  return (
    <Modal
      title="Gestionar Horarios Predefinidos"
      open={open}
      onCancel={() => {
        form.resetFields();
        setEditingSchedule(null);
        onClose();
      }}
      footer={null}
      width={700}
      className="rounded-lg shadow-xl"
    >
      <div className="p-6 bg-gray-50 rounded-lg">
        <Form
          form={form}
          onFinish={handleSaveSchedule}
          layout="vertical"
          className="space-y-6 bg-white p-6 rounded-lg shadow-sm"
        >
          <Form.Item
            name="horaEntrada"
            label="Hora de Entrada"
            rules={[{ required: true, message: 'Por favor, ingrese la hora de entrada' }]}
          >
            <Input type="time" disabled={loading} className="w-full" />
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
            <Input type="time" disabled={loading} className="w-full" />
          </Form.Item>
          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              className="bg-blue-600 hover:bg-blue-700 w-full transition-colors"
            >
              {editingSchedule ? 'Actualizar Horario' : 'Guardar Horario'}
            </Button>
          </Form.Item>
        </Form>

        <Table
          dataSource={schedules}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={false}
          className="mt-6"
        />
      </div>
    </Modal>
  );
};

export default PredefinedSchedulesModal;