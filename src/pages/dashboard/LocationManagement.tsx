import React, { useState, useEffect, useCallback } from 'react';
import { db, collection, addDoc, getDocs, updateDoc, doc, deleteDoc } from '../../services/firebaseConfig';
import { Table, Button, notification, Form, Input, Space, Tag, Popconfirm, Spin, Empty } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined, EnvironmentOutlined } from '@ant-design/icons';
import LocationMapModal from '../../components/modals/LocationMapModal';
import { Ubicacion } from '../../types/Ubicacion';
import { useNavigate } from 'react-router-dom';
import EditUbicacionModal from '../../components/modals/EditUbicacionModal';

const LocationManagement: React.FC = () => {
  const [ubicaciones, setUbicaciones] = useState<Ubicacion[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [form] = Form.useForm();
  const [editingUbicacion, setEditingUbicacion] = useState<Ubicacion | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filteredUbicaciones, setFilteredUbicaciones] = useState<Ubicacion[]>([]);
  const [tablePageSize, setTablePageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [mapUbicacion, setMapUbicacion] = useState<Ubicacion | null>(null);
  const navigate = useNavigate();

  // Obtener Ubicaciones
  const fetchUbicaciones = useCallback(async () => {
    try {
      setLoading(true);
      const ubicacionesCollection = collection(db, 'ubicaciones');
      const ubicacionesSnapshot = await getDocs(ubicacionesCollection);
      const ubicacionesData: Ubicacion[] = ubicacionesSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data() as Omit<Ubicacion, 'id'>,
      }));
      setUbicaciones(ubicacionesData);
      setFilteredUbicaciones(ubicacionesData);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
      showNotification('error', 'Error al cargar Ubicaciones', errorMessage);
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, []);

  // Cargar datos iniciales
  useEffect(() => {
    fetchUbicaciones();
  }, [fetchUbicaciones]);

  // Filtrar ubicaciones por búsqueda
  useEffect(() => {
    if (!searchTerm) {
      setFilteredUbicaciones(ubicaciones);
    } else {
      setFilteredUbicaciones(
        ubicaciones.filter(u =>
          u.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (u.descripcion && u.descripcion.toLowerCase().includes(searchTerm.toLowerCase()))
        )
      );
    }
    setCurrentPage(1);
  }, [searchTerm, ubicaciones]);

  const showNotification = (type: 'success' | 'error', message: string, description?: string) => {
    notification[type]({
      message,
      description,
    });
  };

  // Crear o editar ubicación
  const handleCreateOrUpdateLocation = async (values: any) => {
    try {
      const Ubicacion: Omit<Ubicacion, 'id'> = {
        nombre: values.nombre,
        latitud: values.latitud,
        longitud: values.longitud,
        radio: values.radio || 10,
        toleranciaDefaultMinutos: values.toleranciaDefaultMinutos ?? null,
        activa: editingUbicacion ? editingUbicacion.activa : true,
      };

      if (editingUbicacion) {
        await updateDoc(doc(db, 'ubicaciones', editingUbicacion.id), Ubicacion);
        showNotification('success', 'Ubicación actualizada', 'La ubicación ha sido actualizada correctamente.');
      } else {
        await addDoc(collection(db, 'ubicaciones'), Ubicacion);
        showNotification('success', 'Ubicación creada', 'La nueva ubicación ha sido creada correctamente.');
      }

      await fetchUbicaciones();
      setIsModalOpen(false);
      setEditingUbicacion(null);
      form.resetFields();
    } catch (error: any) {
      showNotification('error', editingUbicacion ? 'Error al actualizar ubicación' : 'Error al crear ubicación', error.message);
    }
  };

  // Eliminar ubicación
  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'ubicaciones', id));
      setUbicaciones((prevList) => prevList.filter((Ubicacion) => Ubicacion.id !== id));
      setFilteredUbicaciones((prevList) => prevList.filter((Ubicacion) => Ubicacion.id !== id));
      showNotification('success', 'Éxito', 'La ubicación ha sido eliminada correctamente.');
    } catch (error: any) {
      showNotification('error', 'Error al eliminar ubicación', error.message);
    }
  };

  // Columnas de la tabla
  const columns = [
    {
      title: 'Nombre',
      dataIndex: 'nombre',
      key: 'nombre',
      ellipsis: true,
    },
    {
      title: 'Descripción',
      dataIndex: 'descripcion',
      key: 'descripcion',
      ellipsis: true,
      render: (text: string) => text || '-',
    },
    {
      title: '',
      key: 'mapa',
      width: 56,
      align: 'center' as 'center',
      render: (record: Ubicacion) => (
        <Button
          type="link"
          icon={<EnvironmentOutlined style={{ fontSize: 20, color: '#1890ff' }} />}
          onClick={() => navigate(`/dashboard/ubicaciones/mapa/${record.id}`)}
          aria-label="Ver en el mapa"
        />
      ),
    },
    {
      title: 'Radio',
      dataIndex: 'radio',
      key: 'radio',
      width: 80,
      align: 'center' as 'center',
      ellipsis: true,
    },
    {
      title: 'Tolerancia (min)',
      dataIndex: 'toleranciaDefaultMinutos',
      key: 'toleranciaDefaultMinutos',
      width: 130,
      align: 'center' as 'center',
      ellipsis: true,
      render: (value: number | undefined) => (value ?? 11),
    },
    {
      title: 'Estado',
      dataIndex: 'activa',
      key: 'activa',
      width: 90,
      align: 'center' as 'center',
      render: (activa: boolean) => (
        <Tag color={activa ? 'green' : 'red'}>{activa ? 'Activa' : 'Inactiva'}</Tag>
      ),
    },
    {
      title: 'Acciones',
      key: 'actions',
      width: 90,
      align: 'center' as 'center',
      render: (record: Ubicacion) => (
        <Space>
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => {
              setEditingUbicacion(record);
              form.setFieldsValue({
                nombre: record.nombre,
                descripcion: record.descripcion,
                latitud: record.latitud,
                longitud: record.longitud,
                radio: record.radio,
              });
              setIsModalOpen(true);
            }}
            aria-label="Editar ubicación"
          />
          <Popconfirm
            title="¿Estás seguro de eliminar esta ubicación?"
            onConfirm={() => handleDelete(record.id)}
            okText="Sí, eliminar"
            cancelText="Cancelar"
          >
            <Button
              type="link"
              icon={<DeleteOutlined />}
              aria-label="Eliminar ubicación"
              danger
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="w-full min-h-screen bg-gray-100 py-8 px-2">
      <div className="bg-white shadow-lg rounded-lg p-8 w-full">
        <h2 className="text-3xl font-semibold mb-6 text-center text-blue-800">Gestión de Ubicaciones</h2>

        {error && (
          <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-4" role="alert">
            <p className="font-bold">Error</p>
            <p>{error}</p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:justify-between items-center mb-6 gap-4">
          <Input
            placeholder="Buscar ubicación..."
            prefix={<SearchOutlined />}
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full sm:w-72"
            allowClear
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setEditingUbicacion(null);
              form.resetFields();
              setIsModalOpen(true);
            }}
            aria-label="Agregar nueva ubicación"
          >
            Agregar Ubicación
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-12">
            <Spin size="large" />
          </div>
        ) : filteredUbicaciones.length === 0 ? (
          <Empty description="No hay ubicaciones registradas" className="my-12" />
        ) : (
          <Table
            columns={columns}
            dataSource={filteredUbicaciones}
            rowKey="id"
            pagination={{
              pageSize: tablePageSize,
              current: currentPage,
              onChange: (page, pageSize) => {
                setCurrentPage(page);
                setTablePageSize(pageSize || 10);
              },
              showSizeChanger: true,
              pageSizeOptions: ['5', '10', '20', '50'],
              showTotal: (total) => `Total: ${total} ubicaciones`,
            }}
          />
        )}

        <EditUbicacionModal
          open={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingUbicacion(null);
            form.resetFields();
          }}
          onSubmit={handleCreateOrUpdateLocation}
          loading={loading}
          ubicacion={editingUbicacion}
        />

        <LocationMapModal
          open={mapModalOpen}
          onClose={() => {
            setMapModalOpen(false);
            setMapUbicacion(null);
          }}
          ubicacion={mapUbicacion}
        />
      </div>
    </div>
  );
};

export default LocationManagement;