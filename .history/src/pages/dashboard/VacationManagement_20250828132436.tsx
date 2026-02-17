import React, { useState } from 'react';
import {
  Card,
  Form,
  Button,
  Modal,
  Table,
  Space,
  Typography,
  Tag,
  Row,
  Col,
  DatePicker,
  Statistic,
  Select,
  InputNumber,
  Descriptions,
} from 'antd';
import {
  CalendarOutlined,
  ClockCircleOutlined,
  EditOutlined,
  FilterOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';
import UserAvatar from '../../components/cards/UserAvatar';
import UserSearch from '../../components/common/UserSearch';

const { Text } = Typography;
const { Option } = Select;

// Extensión del tipo para incluir días disponibles (agrega esto en tu tipo UserWithPuesto si no existe)
interface UserWithPuestoExtended extends UserWithPuesto {
  diasVacacionesDisponibles?: number;
}

const VacationManagement: React.FC = () => {
  const { allUsers, loading: usersLoading, updateUserLocally } = useUsersManagement();
  const [selectedUser, setSelectedUser] = useState<UserWithPuestoExtended | null>(null);
  const [isSeniorityModalVisible, setIsSeniorityModalVisible] = useState(false);
  const [filtroVacaciones, setFiltroVacaciones] = useState<'todos' | 'vencen_pronto' | 'disponibles' | 'sin_tomar'>('todos');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [form] = Form.useForm();

  // Función para calcular antigüedad precisa
  const calcularAntiguedad = (fechaIngreso: string | Date) => {
    const ingreso = dayjs(fechaIngreso);
    const now = dayjs();
    const años = now.diff(ingreso, 'year');
    const meses = now.diff(ingreso, 'month') % 12;
    const dias = now.diff(ingreso.add(años, 'year').add(meses, 'month'), 'day');
    return { años, meses, dias };
  };

  // Función para calcular días de vacaciones según LFT México (reforma 2023)
  const calcularDiasVacaciones = (fechaIngreso: string | Date) => {
    const ingreso = dayjs(fechaIngreso);
    const años = dayjs().diff(ingreso, 'year');
    if (años <= 0) return 0;
    if (años <= 5) return 10 + 2 * años;
    return 20 + 2 * Math.ceil((años - 5) / 5);
  };

  const handleEditSeniority = (user: UserWithPuestoExtended) => {
    setSelectedUser(user);
    form.setFieldsValue({
      fechaIngreso: user.fechaIngreso ? dayjs(user.fechaIngreso) : null,
      diasDisponibles: user.diasVacacionesDisponibles ?? calcularDiasVacaciones(user.fechaIngreso || dayjs()),
    });
    setIsSeniorityModalVisible(true);
  };

  const handleSenioritySuccess = (values: any) => {
    if (!selectedUser) return;
    const updatedUser = {
      ...selectedUser,
      fechaIngreso: values.fechaIngreso.toDate(),
      diasVacacionesDisponibles: values.diasDisponibles,
    };
    updateUserLocally(updatedUser);
    setIsSeniorityModalVisible(false);
    setSelectedUser(null);
  };

  const handleSearchChange = (term: string) => {
    setSearchTerm(term);
  };

  const getFilteredUsers = () => {
    let filtered = allUsers as UserWithPuestoExtended[];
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
      render: (record: UserWithPuestoExtended) => (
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
      render: (record: UserWithPuestoExtended) => {
        if (!record.fechaIngreso) return <Text type="secondary">Sin fecha</Text>;
        const { años, meses, dias } = calcularAntiguedad(record.fechaIngreso);
        return (
          <Text type="secondary" className="text-xs">
            {años} año{años !== 1 ? 's' : ''}, {meses} mes{meses !== 1 ? 'es' : ''}, {dias} día{dias !== 1 ? 's' : ''}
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
          render: (record: UserWithPuestoExtended) => {
            if (!record.fechaIngreso) return <Tag color="blue">-</Tag>;
            const dias = calcularDiasVacaciones(record.fechaIngreso);
            return <Tag color="blue">{dias} días</Tag>;
          },
        },
        {
          title: 'Disponibles',
          key: 'vacaciones_disponibles',
          width: 100,
          render: (record: UserWithPuestoExtended) => {
            if (!record.fechaIngreso) return <Tag color="green">-</Tag>;
            const disponibles = record.diasVacacionesDisponibles ?? calcularDiasVacaciones(record.fechaIngreso);
            return <Tag color="green">{disponibles} días</Tag>;
          },
        },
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
      render: (record: UserWithPuestoExtended) => (
        <Button
          size="small"
          icon={<EditOutlined />}
          onClick={() => handleEditSeniority(record)}
          title="Asignar/Editar fecha de ingreso y vacaciones"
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
        {/* Otras estadísticas similares... */}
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
            {/* Opciones... */}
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

      {/* Modal para Asignar/Editar Fecha de Ingreso y Vacaciones */}
      <Modal
        title="Asignar/Editar Fecha de Ingreso y Vacaciones"
        visible={isSeniorityModalVisible}
        onCancel={() => {
          setIsSeniorityModalVisible(false);
          setSelectedUser(null);
        }}
        footer={null}
        destroyOnClose
      >
        <Form form={form} onFinish={handleSenioritySuccess} layout="vertical">
          <Form.Item
            name="fechaIngreso"
            label="Fecha de Ingreso"
            rules={[{ required: true, message: 'Selecciona la fecha de ingreso' }]}
          >
            <DatePicker
              style={{ width: '100%' }}
              onChange={(date) => {
                if (date) {
                  const diasCorresponden = calcularDiasVacaciones(date);
                  form.setFieldsValue({ diasDisponibles: form.getFieldValue('diasDisponibles') ?? diasCorresponden });
                }
              }}
            />
          </Form.Item>

          <Form.Item shouldUpdate noStyle>
            {({ getFieldValue }) => {
              const fecha = getFieldValue('fechaIngreso');
              if (!fecha) return null;
              const { años, meses, dias } = calcularAntiguedad(fecha);
              const diasCorresponden = calcularDiasVacaciones(fecha);
              return (
                <Descriptions column={1} size="small" bordered>
                  <Descriptions.Item label="Antigüedad Calculada">
                    {años} año{años !== 1 ? 's' : ''}, {meses} mes{meses !== 1 ? 'es' : ''}, {dias} día{dias !== 1 ? 's' : ''}
                  </Descriptions.Item>
                  <Descriptions.Item label="Días que Corresponden (según LFT)">
                    {diasCorresponden} días
                  </Descriptions.Item>
                </Descriptions>
              );
            }}
          </Form.Item>

          <Form.Item
            name="diasDisponibles"
            label="Días Disponibles Actuales (editable para ajuste inicial)"
            rules={[{ required: true, message: 'Ingresa los días disponibles' }]}
          >
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>

          <div className="flex justify-end space-x-2">
            <Button onClick={() => setIsSeniorityModalVisible(false)}>Cancelar</Button>
            <Button type="primary" htmlType="submit">
              Guardar
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default VacationManagement;