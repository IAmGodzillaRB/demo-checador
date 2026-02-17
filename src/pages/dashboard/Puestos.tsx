import React, { useEffect, useState, useMemo } from 'react';
import { db, collection, getDocs, doc, query, where, deleteDoc } from '../../services/firebaseConfig';
import { Table, Input, Button, Tag, Tooltip } from 'antd';
import { EditOutlined, DeleteOutlined, EyeOutlined, FileAddOutlined, TeamOutlined, SearchOutlined } from '@ant-design/icons';
import Swal from 'sweetalert2';
import { Link } from 'react-router-dom';
import PuestoModal from '../../components/modals/PuestoModal';

// Tipos para los datos de puesto
interface Puesto {
  id: string;
  nombrePuesto: string;
  empleadosCount: number;
}

const Positions: React.FC = () => {
  const [positionsList, setPositionsList] = useState<Puesto[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [selectedPuesto, setSelectedPuesto] = useState<Puesto | null>(null);
  const [pageSize, setPageSize] = useState<number>(10);
  const [loading, setLoading] = useState<boolean>(true);

  // Calcular total de empleados sumando todos los puestos
  const totalEmpleados = useMemo(() => positionsList.reduce((acc, p) => acc + p.empleadosCount, 0), [positionsList]);

  const fetchPuestos = async () => {
    setLoading(true);
    const puestosCollection = collection(db, 'puestos');
    const puestosSnapshot = await getDocs(puestosCollection);
    const puestosData: Puesto[] = puestosSnapshot.docs.map((doc) => ({
      id: doc.id,
      nombrePuesto: doc.data().nombrePuesto,
      empleadosCount: 0,
    }));
    const puestosConEmpleados = await Promise.all(
      puestosData.map(async (puesto) => {
        const empleadosQuery = query(
          collection(db, 'colaboradores'),
          where('idPuesto', '==', doc(db, 'puestos', puesto.id))
        );
        const empleadosSnapshot = await getDocs(empleadosQuery);
        return { ...puesto, empleadosCount: empleadosSnapshot.size };
      })
    );
    setPositionsList(puestosConEmpleados);
    setLoading(false);
  };

  useEffect(() => {
    fetchPuestos();
  }, []);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value.toLowerCase());
  };

  const handleEdit = (position: Puesto) => {
    setSelectedPuesto(position);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    const result = await Swal.fire({
      title: '¿Estás seguro?',
      text: 'Esta acción eliminará el puesto de forma permanente.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
    });
    if (result.isConfirmed) {
      await deleteDoc(doc(db, 'puestos', id));
      setPositionsList((prevList) => prevList.filter((puesto) => puesto.id !== id));
      Swal.fire('Eliminado', 'El puesto ha sido eliminado.', 'success');
    }
  };

  // Columnas de la tabla
  const columns = [
    {
      title: 'Puesto',
      dataIndex: 'nombrePuesto',
      key: 'nombrePuesto',
      ellipsis: true,
      render: (nombre: string) => (
        <span className="font-medium text-gray-900">{nombre}</span>
      ),
    },
    {
      title: 'Empleados',
      dataIndex: 'empleadosCount',
      key: 'empleadosCount',
      render: (empleadosCount: number, record: Puesto) => (
        <div className="flex items-center space-x-2">
          <Tag color="blue" className="rounded-full px-3 py-1 text-sm font-medium">{empleadosCount}</Tag>
          <Link to={`/colaboradores?puesto=${record.id}`} className="text-blue-600 hover:text-blue-700 text-sm flex items-center gap-1 transition-colors">
            <EyeOutlined /> Ver
          </Link>
        </div>
      ),
    },
    {
      title: 'Acciones',
      key: 'actions',
      render: (record: Puesto) => (
        <div className="flex space-x-2">
          <Tooltip title="Editar puesto">
            <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)} />
          </Tooltip>
          <Tooltip title="Eliminar puesto">
            <Button type="link" icon={<DeleteOutlined />} onClick={() => handleDelete(record.id)} danger />
          </Tooltip>
        </div>
      ),
    },
  ];

  // Filtrar puestos según búsqueda
  const filteredPositions = positionsList.filter((p) =>
    !searchTerm || p.nombrePuesto.toLowerCase().includes(searchTerm)
  );

  return (
    <div className="flex flex-col h-full min-h-screen bg-gray-50">
      <div className="w-full px-2 lg:px-4 py-2 lg:py-4 flex flex-col flex-1">
        <div className="bg-white rounded-2xl border border-gray-200 p-4 lg:p-6">
          {/* Encabezado */}
          <div className="mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div className="flex items-center space-x-4">
                <div className="flex items-center justify-center w-12 h-12 bg-blue-50 border border-blue-100 rounded-xl">
                  <TeamOutlined className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <h1 className="text-lg lg:text-xl font-semibold text-gray-900">Gestión de Puestos</h1>
                  <p className="text-gray-600 mt-1">Administra, edita y consulta los puestos de la organización</p>
                </div>
              </div>

              <Button
                type="primary"
                icon={<FileAddOutlined />}
                onClick={() => {
                  setSelectedPuesto(null);
                  setIsModalOpen(true);
                }}
                className="btn-primary"
              >
                Nuevo puesto
              </Button>
            </div>

            <div className="flex flex-wrap gap-2 mb-4">
              <span className="badge badge-blue">Puestos: {filteredPositions.length}</span>
              <span className="badge badge-green">Empleados: {totalEmpleados}</span>
            </div>

            {/* Buscador */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <Input
                prefix={<SearchOutlined className="text-gray-400" />}
                placeholder="Buscar por puesto..."
                className="w-full sm:w-72 input"
                value={searchTerm}
                onChange={handleSearch}
                allowClear
              />
            </div>
          </div>

          {/* Tabla */}
          <div className="custom-table">
            <Table
              dataSource={filteredPositions}
              columns={columns}
              rowKey="id"
              pagination={{
                pageSize: pageSize,
                showSizeChanger: true,
                pageSizeOptions: ['10', '20', '50'],
                onShowSizeChange: (_, size) => setPageSize(size),
                className: 'custom-pagination',
              }}
              bordered={false}
              size="middle"
              className="min-w-[500px]"
              rowClassName={() => 'cursor-pointer'}
              sticky
              loading={loading}
            />
          </div>

        {/* Modal para agregar/editar puestos */}
        {isModalOpen && (
          <PuestoModal
            open={isModalOpen}
            isEditMode={!!selectedPuesto}
            puestoData={selectedPuesto || undefined}
            onClose={() => setIsModalOpen(false)}
            onUpdate={fetchPuestos}
          />
        )}
        </div>
      </div>
    </div>
  );
};

export default Positions;
