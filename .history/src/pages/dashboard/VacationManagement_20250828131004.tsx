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
  Select,
} from 'antd';
import {
  CalendarOutlined,
  ClockCircleOutlined,
  EditOutlined,
  UserOutlined,
  FilterOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';
import UserAvatar from '../../components/cards/UserAvatar';
import UserSearch from '../../components/common/UserSearch';

// 🔁 Reemplaza EditSeniorityModal por tu nuevo modal
import VacationSetupModal from '../../components/modals/VacationSetupModal'; // ✅ Asegúrate de la ruta

const { TextArea } = Input;
const { Text } = Typography;
const { RangePicker } = DatePicker;
const { Option } = Select;

// ✅ Función para calcular fecha de vencimiento (6 meses después del aniversario)
const getExpirationDate = (fechaIngreso: dayjs.Dayjs): dayjs.Dayjs => {
  const today = dayjs();
  const years = today.diff(fechaIngreso, 'year');
  const nextAnniversary = fechaIngreso.add(years + 1, 'year');
  return nextAnniversary.add(6, 'month');
};

// ✅ Función para calcular días de vacaciones según LFT
const getVacationDaysBySeniority = (years: number): number => {
  if (years >= 1 && years <= 5) return 10 + 2 * years; // 12, 14, 16, 18, 20
  const extraPeriods = Math.floor((years - 1) / 5);
  return Math.min(12 + 2 * extraPeriods, 32);
};

const VacationManagement: React.FC = () => {
  const { allUsers, loading: usersLoading, updateUserLocally } = useUsersManagement();
  const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [isSetupModalVisible, setIsSetupModalVisible] = useState(false); // ✅ Nuevo nombre
  const [userForSetup, setUserForSetup] = useState<UserWithPuesto | null>(null);
  const [filtroVacaciones, setFiltroVacaciones] = useState<'todos' | 'vencen_pronto' | 'disponibles' | 'sin_tomar'>('todos');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [vacationForm] = Form.useForm();

  // ✅ Abrir modal de configuración de vacaciones
  const handleOpenSetupModal = (user: UserWithPuesto) => {
    setUserForSetup(user);
    setIsSetupModalVisible(true);
  };

  // ✅ Éxito al guardar en el modal
  const handleSetupSuccess = (updatedUser: UserWithPuesto) => {
    updateUserLocally(updatedUser);
    setIsSetupModalVisible(false);
    setUserForSetup(null);
  };

  const handleSearchChange = (term: string) => {
    setSearchTerm(term);
  };

  const getFilteredUsers = () => {
    let filtered = allUsers;
    if (searchTerm.trim()) {
      const searchTermLower = searchTerm.toLowerCase().trim();
      filtered = filtered.filter(
        (user) =>
          user.nombre.toLowerCase().includes(searchTermLower) ||
          user.email.toLowerCase().includes(searchTermLower) ||
          user.puesto?.toLowerCase().includes(searchTermLower),
      );
    }
    return filtered;
  };

  // ✅ Columnas actualizadas con datos reales
  const vacationColumns = [
    {
      title: 'Empleado',
      key: 'empleado',
      width: 320,
      fixed: 'left' as const,
      render: (record: UserWithPuesto) => (
        <div className="flex items-center space-x-3">
          <UserAvatar photoUrl={record.photoUrl} nombre={record.nombre} size={40} />
          <div>
            <div className="font-medium">{record.nombre}</div>
          </div>
        </div>
      ),
    },
    {
      title: 'Antigüedad',
      key: 'antiguedad',
      width: 150,
      render: (record: UserWithPuesto) => {
        const years = dayjs().diff(record.fechaIngreso, 'year');
        const months = dayjs().diff(record.fechaIngreso, 'month') % 12;
        return (
          <Text type="secondary" className="text-xs">
            {years} año{years !== 1 ? 's' : ''}, {months} mes{months !== 1 ? 'es' : ''}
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
          render: (record: UserWithPuesto) => {
            const years = dayjs().diff(dayjs(record.fechaIngreso), 'year');
            const diasLFT = getVacationDaysBySeniority(years);
            return <Tag color="blue">{record.diasVacacionesAsignados ?? diasLFT}</Tag>;
          },
        },
        {
          title: 'Disponibles',
          key: 'vacaciones_disponibles',
          width: 100,
          render: (record: UserWithPuesto) => {
            const asignados = record.diasVacacionesAsignados || 0;
            const tomados = record.vacacionesTomadas || 0;
            const disponibles = asignados - tomados;
            return <Tag color="green">{Math.max(disponibles, 0)}</Tag>;
          },
        },
        {
          title: 'Tomadas',
          key: 'vacaciones_tomadas',
          width: 100,
          render: (record: UserWithPuesto) => <Tag color="orange">{record.vacacionesTomadas || 0}</Tag>,
        },
        {
          title: 'Vencidas',
          key: 'vacaciones_vencidas',
          width: 100,
          render: (record: UserWithPuesto) => {
            const expDate = getExpirationDate(dayjs(record.fechaIngreso));
            const vencidas = dayjs().isAfter(expDate) && 
                            (record.diasVacacionesAsignados || 0) > (record.vacacionesTomadas || 0);
            return <Tag color={vencidas ? 'red' : 'default'}>{vencidas ? 'Sí' : 'No'}</Tag>;
          },
        },
      ],
    },
    {
      title: 'Fecha Vencimiento',
      key: 'fecha_vencimiento',
      width: 130,
      render: (record: UserWithPuesto) => (
        <Text type="secondary" className="text-xs">
          {record.fechaIngreso ? getExpirationDate(dayjs(record.fechaIngreso)).format('DD/MM/YYYY') : '-'}
        </Text>
      ),
    },
    {
      title: 'Último Período',
      key: 'ultimo_periodo',
      width: 150,
      render: (record: UserWithPuesto) => {
        // Aquí podrías mostrar el último periodo registrado
        return <Tag color="default">Sin registro</Tag>;
      },
    },
    {
      title: 'Estado',
      key: 'estado_vacaciones',
      width: 120,
      render: (record: UserWithPuesto) => {
        const asignados = record.diasVacacionesAsignados || 0;
        const tomados = record.vacacionesTomadas || 0;
        if (tomados === 0) return <Tag color="warning">Pendiente</Tag>;
        if (asignados > tomados) return <Tag color="processing">Parcial</Tag>;
        return <Tag color="success">Completado</Tag>;
      },
    },
    {
      title: 'Acciones',
      key: 'actions',
      width: 200,
      fixed: 'right' as const,
      render: (record: UserWithPuesto) => (
        <Button
          size="small"
          icon={<EditOutlined />}
          onClick={() => handleOpenSetupModal(record)}
          title="Configurar vacaciones"
        >
          Configurar
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <Text strong className="text-lg">
          Gestión de Vacaciones
        </Text>
        <Button type="primary" icon={<ClockCircleOutlined />}>
          Procesar Vencimientos
        </Button>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title="Vacaciones Disponibles"
              value={allUsers.reduce((acc, u) => acc + (u.diasVacacionesAsignados - (u.vacacionesTomadas || 0)), 0)}
              prefix={<CalendarOutlined />}
              suffix="días"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title="Vacaciones Tomadas"
              value={allUsers.reduce((acc, u) => acc + (u.vacacionesTomadas || 0), 0)}
              prefix={<CalendarOutlined />}
              suffix="días"
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title="Vencen Pronto"
              value={allUsers.filter(u => {
                const exp = getExpirationDate(dayjs(u.fechaIngreso));
                return dayjs().add(30, 'day').isAfter(exp) && dayjs().isBefore(exp);
              }).length}
              prefix={<CalendarOutlined />}
              suffix="empleados"
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title="Vacaciones Vencidas"
              value={allUsers.filter(u => {
                const exp = getExpirationDate(dayjs(u.fechaIngreso));
                return dayjs().isAfter(exp) && (u.diasVacacionesAsignados > (u.vacacionesTomadas || 0));
              }).length}
              prefix={<CalendarOutlined />}
              suffix="empleados"
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
      </Row>

      <Card size="small">
        <div className="flex flex-wrap gap-4 items-center">
          <div className="flex-1 min-w-[300px]">
            <UserSearch onSearch={handleSearchChange} placeholder="Buscar empleados..." users={[]} />
          </div>
          <Select
            value={filtroVacaciones}
            onChange={setFiltroVacaciones}
            style={{ width: 200 }}
            prefix={<FilterOutlined />}
          >
            <Option value="todos">Todos los empleados</Option>
            <Option value="vencen_pronto">Vencen en 30 días</Option>
            <Option value="disponibles">Con días disponibles</Option>
            <Option value="sin_tomar">Sin tomar vacaciones</Option>
          </Select>
        </div>
      </Card>

      <Card>
        <Table
          columns={vacationColumns}
          dataSource={getFilteredUsers()}
          rowKey="id"
          loading={usersLoading}
          scroll={{ x: 1200 }}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} empleados`,
          }}
        />
      </Card>

      {/* Modal para registrar vacaciones (puede mejorarse después) */}
      <Modal
        title="Registrar Vacaciones"
        open={isModalVisible}
        onCancel={() => {
          setIsModalVisible(false);
          setSelectedUser(null);
          vacationForm.resetFields();
        }}
        footer={null}
        width={800}
        destroyOnClose
      >
        {selectedUser && (
          <Form form={vacationForm} layout="vertical">
            <Alert
              message={`Días disponibles: ${Math.max(
                (selectedUser.diasVacacionesAsignados || 0) - (selectedUser.vacacionesTomadas || 0),
                0
              )}`}
              type="info"
              showIcon
              className="mb-4"
            />
            <Form.Item
              name="fechas"
              label="Período de Vacaciones"
              rules={[{ required: true, message: 'Selecciona las fechas' }]}
            >
              <RangePicker
                style={{ width: '100%' }}
                placeholder={['Fecha inicio', 'Fecha fin']}
                disabledDate={(current) => current && current < dayjs().startOf('day')}
              />
            </Form.Item>
            <Form.Item name="observaciones" label="Observaciones (opcional)">
              <TextArea rows={3} placeholder="Comentarios adicionales..." />
            </Form.Item>
            <div className="flex justify-end space-x-2">
              <Button onClick={() => setIsModalVisible(false)}>Cancelar</Button>
              <Button type="primary" htmlType="submit">
                Registrar Vacaciones
              </Button>
            </div>
          </Form>
        )}
      </Modal>

      {/* ✅ Modal de configuración de vacaciones */}
      <VacationSetupModal
        visible={isSetupModalVisible}
        user={userForSetup}
        onClose={() => {
          setIsSetupModalVisible(false);
          setUserForSetup(null);
        }}
        onSuccess={handleSetupSuccess}
      />
    </div>
  );
};

export default VacationManagement;