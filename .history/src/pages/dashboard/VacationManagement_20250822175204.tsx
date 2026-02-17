// src/components/pages/VacationManagement.tsx
import React, { useState } from 'react';
import {
  Card,
  Form,
  Input,
  Button,
  Modal,
  Table,
  Space,
  Typography,
  Tag,
  Alert,
  Row,
  Col,
  DatePicker,
  Statistic,
  List,
  Popconfirm
} from 'antd';
import {
  CalendarOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  PlusOutlined,
  EyeOutlined,
  EditOutlined,
  DeleteOutlined,
  HistoryOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  UserOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';
import { useVacationManagement } from '../../hooks/useVacationManagement';
import UserAvatar from '../../components/cards/UserAvatar';
import UserSearch from '../../components/common/UserSearch';
import EditSeniorityModal from '../../components/modals/forms/EditSeniorityModal';

const { TextArea } = Input;
const { Text } = Typography;
const { RangePicker } = DatePicker;

const VacationManagement: React.FC = () => {
  const {
    allUsers,
    loading: usersLoading,
    updateUserLocally
  } = useUsersManagement();
  const {
    loading: vacationLoading,
    addVacationRecord,
    deleteVacationRecord,
    calcularAntiguedad,
    calcularDiasVacaciones,
    calcularVacacionesTomadas,
    calcularFechaVencimientoVacaciones,
    getUltimoRegistroVacaciones,
    getUserVacationRecords,
    calculateVacationStats,
    filterUsers,
    getDiasVencidos,
  } = useVacationManagement();

  // Estados principales
  const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
  const [modalType, setModalType] = useState<'add-vacation' | 'view-history'>('add-vacation');
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [isSeniorityModalVisible, setIsSeniorityModalVisible] = useState(false);
  const [userForSeniority, setUserForSeniority] = useState<UserWithPuesto | null>(null);
  const [filtroVacaciones, setFiltroVacaciones] = useState<'todos' | 'vencen_pronto' | 'disponibles' | 'sin_tomar'>('todos');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Forms
  const [vacationForm] = Form.useForm();

  // Estadísticas calculadas
  const vacationStats = calculateVacationStats(allUsers);

  // Handlers
  const handleAddVacation = async (values: any) => {
    if (!selectedUser) return;
    try {
      const [fechaInicio, fechaFin] = values.fechas;
      const diasTomados = fechaFin.diff(fechaInicio, 'days') + 1;
      const newRecord = {
        userId: selectedUser.id,
        fechaInicio: fechaInicio.toDate(),
        fechaFin: fechaFin.toDate(),
        diasTomados,
        tipo: 'vacaciones' as const,
        observaciones: values.observaciones || '',
        status: 'aprobado' as const
      };
      await addVacationRecord(newRecord);
      setIsModalVisible(false);
      vacationForm.resetFields();
      setSelectedUser(null);
    } catch (error) {
      console.error('Error in handleAddVacation:', error);
    }
  };

  const handleEditSeniority = (user: UserWithPuesto) => {
    setUserForSeniority(user);
    setIsSeniorityModalVisible(true);
  };

  const handleSenioritySuccess = (updatedUser: UserWithPuesto) => {
    updateUserLocally(updatedUser);
  };

  const handleDeleteVacationRecord = async (recordId: string) => {
    try {
      await deleteVacationRecord(recordId);
    } catch (error) {
      console.error('Error deleting record:', error);
    }
  };

  // Columnas responsivas
  const vacationColumns = [
    {
      title: 'Empleado',
      key: 'empleado',
      width: 280,
      fixed: 'left' as const,
      responsive: ['xs', 'sm', 'md', 'lg'], // Siempre visible
      render: (record: UserWithPuesto) => (
        <div className="flex items-center space-x-3 py-2">
          <UserAvatar
            photoUrl={record.photoUrl}
            nombre={record.nombre}
            size={40}
          />
          <div>
            <div className="font-medium">{record.nombre}</div>
            <div className="text-sm text-gray-500 truncate max-w-[180px]">{record.email}</div>
          </div>
        </div>
      ),
    },
    {
      title: 'Antigüedad',
      key: 'antiguedad',
      width: 140,
      responsive: ['md', 'lg'], // Ocultar en xs, sm
      render: (record: UserWithPuesto) => {
        const antiguedad = calcularAntiguedad(record.fechaIngreso);
        return (
          <Text type="secondary" className="text-xs">
            {antiguedad.años}a {antiguedad.meses}m {antiguedad.dias}d
          </Text>
        );
      },
    },
    {
      title: 'Vacaciones',
      children: [
        {
          title: 'Corresponden',
          key: 'vacaciones_corresponden',
          width: 100,
          responsive: ['sm', 'md', 'lg'],
          render: (record: UserWithPuesto) => (
            <Tag color="blue">{calcularDiasVacaciones(record.fechaIngreso)} días</Tag>
          ),
        },
        {
          title: 'Tomadas',
          key: 'vacaciones_tomadas',
          width: 90,
          responsive: ['md', 'lg'],
          render: (record: UserWithPuesto) => (
            <Tag color={calcularVacacionesTomadas(record.id) > 0 ? 'orange' : 'default'}>
              {calcularVacacionesTomadas(record.id)} días
            </Tag>
          ),
        },
        {
          title: 'Disponibles',
          key: 'vacaciones_disponibles',
          width: 100,
          responsive: ['sm', 'md', 'lg'],
          render: (record: UserWithPuesto) => {
            const disponibles = calcularDiasVacaciones(record.fechaIngreso) - calcularVacacionesTomadas(record.id);
            return (
              <Tag color={disponibles > 0 ? 'green' : 'gold'}>
                {disponibles} días
              </Tag>
            );
          },
        },
      ],
    },
    {
      title: 'Vencimiento',
      key: 'fecha_vencimiento',
      width: 120,
      responsive: ['sm', 'md', 'lg'],
      render: (record: UserWithPuesto) => {
        const fechaVencimiento = calcularFechaVencimientoVacaciones(record.fechaIngreso);
        const diasParaVencer = dayjs(fechaVencimiento).diff(dayjs(), 'days');
        return (
          <div>
            <div className="text-sm">{dayjs(fechaVencimiento).format('DD/MM')}</div>
            <Text type="secondary" className="text-xs">
              {diasParaVencer > 0 ? `${diasParaVencer}d` : 'Vencidas'}
            </Text>
          </div>
        );
      },
    },
    {
      title: 'Vencidas',
      key: 'vacaciones_vencidas',
      width: 130,
      responsive: ['md', 'lg'],
      render: (record: UserWithPuesto) => {
        const vencidos = getDiasVencidos(record.fechaIngreso, record.id);
        return vencidos > 0 ? (
          <Tag color="error" className="text-center">
            {vencidos} días
          </Tag>
        ) : (
          <Tag color="success">0 días</Tag>
        );
      },
    },
    {
      title: 'Último',
      key: 'ultimo_periodo',
      width: 120,
      responsive: ['sm', 'md', 'lg'],
      render: (record: UserWithPuesto) => {
        const ultimo = getUltimoRegistroVacaciones(record.id);
        return ultimo ? (
          <div>
            <div>{dayjs(ultimo.fechaInicio).format('DD/MM')}</div>
            <Text type="secondary" className="text-xs">{ultimo.diasTomados} días</Text>
          </div>
        ) : (
          <Tag color="default">N/A</Tag>
        );
      },
    },
    {
      title: 'Estado',
      key: 'estado_vacaciones',
      width: 120,
      responsive: ['md', 'lg'],
      render: (record: UserWithPuesto) => {
        const disponibles = calcularDiasVacaciones(record.fechaIngreso) - calcularVacacionesTomadas(record.id);
        const fechaVencimiento = calcularFechaVencimientoVacaciones(record.fechaIngreso);
        const diasParaVencer = dayjs(fechaVencimiento).diff(dayjs(), 'days');
        if (disponibles === 0) return <Tag color="gold">Completas</Tag>;
        if (diasParaVencer <= 30 && disponibles > 0) return <Tag color="red">Pronto</Tag>;
        if (disponibles > 0) return <Tag color="green">Disponibles</Tag>;
        return <Tag color="default">N/A</Tag>;
      },
    },
    {
      title: 'Acciones',
      key: 'actions',
      width: 150,
      fixed: 'right' as const,
      responsive: ['xs', 'sm', 'md', 'lg'],
      render: (record: UserWithPuesto) => (
        <Space size="small">
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => {
              setSelectedUser(record);
              setModalType('view-history');
              setIsModalVisible(true);
            }}
            title="Ver historial"
          />
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEditSeniority(record)}
            title="Editar antigüedad"
          />
        </Space>
      ),
    },
  ];

  const getFilteredUsers = () => {
    let filtered = filterUsers(allUsers, filtroVacaciones);
    if (searchTerm.trim()) {
      const searchTermLower = searchTerm.toLowerCase().trim();
      filtered = filtered.filter(user =>
        user.nombre.toLowerCase().includes(searchTermLower) ||
        user.email.toLowerCase().includes(searchTermLower) ||
        user.puesto?.toLowerCase().includes(searchTermLower)
      );
    }
    return filtered;
  };

  const handleSearchChange = (term: string) => {
    setSearchTerm(term);
  };

  return (
    <div className="space-y-6 px-4 py-6 md:px-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <Text strong className="text-lg">Gestión de Vacaciones</Text>
        <UserSearch
          users={allUsers}
          onSearch={handleSearchChange}
          placeholder="Buscar empleado..."
          style={{ width: '100%', maxWidth: 350 }}
        />
      </div>

      {/* Estadísticas - responsive */}
      <Row gutter={[16, 16]} className="mt-2">
        <Col xs={24} sm={12} md={8}>
          <Card size="small">
            <Statistic
              title="Vac. Disponibles"
              value={vacationStats.totalVacacionesDisponibles}
              prefix={<CalendarOutlined />}
              valueStyle={{ fontSize: '1rem' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Card size="small">
            <Statistic
              title="Vac. Tomadas"
              value={vacationStats.totalVacacionesTomadas}
              prefix={<ClockCircleOutlined />}
              valueStyle={{ fontSize: '1rem' }}
            />
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card size="small">
            <Statistic
              title="Empleados Pendientes"
              value={vacationStats.vacacionesPendientes}
              prefix={<ExclamationCircleOutlined />}
              valueStyle={{ fontSize: '1rem' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Alertas */}
      {vacationStats.empleadosConVacacionesVenciendo > 0 && (
        <Alert
          message={`${vacationStats.empleadosConVacacionesVenciendo} empleados con vacaciones por vencer`}
          type="warning"
          showIcon
          closable
          className="text-xs"
        />
      )}

      {/* Filtros */}
      <Card title="Filtros" size="small">
        <Space wrap>
          <Button
            type={filtroVacaciones === 'vencen_pronto' ? 'primary' : 'default'}
            onClick={() => setFiltroVacaciones('vencen_pronto')}
            icon={<WarningOutlined />}
            size="small"
          >
            Vencen Pronto
          </Button>
          <Button
            type={filtroVacaciones === 'disponibles' ? 'primary' : 'default'}
            onClick={() => setFiltroVacaciones('disponibles')}
            icon={<CheckCircleOutlined />}
            size="small"
          >
            Disponibles
          </Button>
          <Button
            type={filtroVacaciones === 'sin_tomar' ? 'primary' : 'default'}
            onClick={() => setFiltroVacaciones('sin_tomar')}
            icon={<UserOutlined />}
            size="small"
          >
            Sin Vac.
          </Button>
          <Button
            type={filtroVacaciones === 'todos' ? 'primary' : 'default'}
            onClick={() => setFiltroVacaciones('todos')}
            size="small"
          >
            Todos
          </Button>
        </Space>
      </Card>

      {/* Tabla */}
      <Card>
        <Table
          columns={vacationColumns}
          dataSource={getFilteredUsers()}
          rowKey="id"
          loading={usersLoading || vacationLoading}
          scroll={{ x: 1200 }} // Ajuste para responsividad
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total, range) => `${range[0]}-${range[1]} de ${total}`
          }}
          size="small"
        />
      </Card>

      {/* Modales (sin cambios) */}
      <Modal
        title={<span><PlusOutlined /> Registrar Vacaciones</span>}
        open={isModalVisible && modalType === 'add-vacation'}
        onCancel={() => { setIsModalVisible(false); setSelectedUser(null); }}
        footer={null}
        width={500}
      >
        {/* ...tu contenido del modal */}
      </Modal>

      <Modal
        title={<span><HistoryOutlined /> Historial - {selectedUser?.nombre}</span>}
        open={isModalVisible && modalType === 'view-history'}
        onCancel={() => { setIsModalVisible(false); setSelectedUser(null); }}
        footer={null}
        width={700}
      >
        {/* ...tu contenido del modal */}
      </Modal>

      <EditSeniorityModal
        visible={isSeniorityModalVisible}
        user={userForSeniority}
        onClose={() => {
          setIsSeniorityModalVisible(false);
          setUserForSeniority(null);
        }}
        onSuccess={handleSenioritySuccess}
      />
    </div>
  );
};

export default VacationManagement;