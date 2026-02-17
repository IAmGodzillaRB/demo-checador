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
import EditSeniorityModal from '../../components/modals/forms/EditSeniorityModal';

const { TextArea } = Input;
const { Text } = Typography;
const { RangePicker } = DatePicker;
const { Option } = Select;

const VacationManagement: React.FC = () => {
  const { allUsers, loading: usersLoading, updateUserLocally } = useUsersManagement();
  const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [isSeniorityModalVisible, setIsSeniorityModalVisible] = useState(false);
  const [userForSeniority, setUserForSeniority] = useState<UserWithPuesto | null>(null);
  const [filtroVacaciones, setFiltroVacaciones] = useState<'todos' | 'vencen_pronto' | 'disponibles' | 'sin_tomar'>('todos');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [vacationForm] = Form.useForm();

  const handleEditSeniority = (user: UserWithPuesto) => {
    setUserForSeniority(user);
    setIsSeniorityModalVisible(true);
  };

  const handleSenioritySuccess = (updatedUser: UserWithPuesto) => {
    updateUserLocally(updatedUser);
    setIsSeniorityModalVisible(false);
    setUserForSeniority(null);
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
            <div className="text-sm text-gray-500">{record.email}</div>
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
        { title: 'Corresponden', key: 'vacaciones_corresponden', width: 100, render: () => <Tag color="blue">-</Tag> },
        { title: 'Disponibles', key: 'vacaciones_disponibles', width: 100, render: () => <Tag color="green">-</Tag> },
        { title: 'Tomadas', key: 'vacaciones_tomadas', width: 100, render: () => <Tag color="orange">-</Tag> },
        { title: 'Vencidas', key: 'vacaciones_vencidas', width: 100, render: () => <Tag color="red">-</Tag> },
      ],
    },
    {
      title: 'Fecha Vencimiento',
      key: 'fecha_vencimiento',
      width: 130,
      render: () => <Text type="secondary" className="text-xs">-</Text>,
    },
    {
      title: 'Último Período',
      key: 'ultimo_periodo',
      width: 150,
      render: () => <Tag color="default">Sin registro</Tag>,
    },
    {
      title: 'Estado',
      key: 'estado_vacaciones',
      width: 120,
      render: () => <Tag color="default">N/A</Tag>,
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
          onClick={() => handleEditSeniority(record)}
          title="Asignar fecha de ingreso"
        >
          Asignar Fecha de Ingreso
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
              value={0}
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
              value={0}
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
              value={0}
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
              value={0}
              prefix={<CalendarOutlined />}
              suffix="días"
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
            <Alert message="Días disponibles: -" type="info" showIcon className="mb-4" />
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