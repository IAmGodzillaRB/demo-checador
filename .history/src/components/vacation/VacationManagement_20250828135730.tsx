```tsx
import React, { useState } from 'react';
import { Card, Table, Space, Typography, Tag, Row, Col, Statistic, Select, Button } from 'antd';
import { CalendarOutlined, EditOutlined, FilterOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';
import UserAvatar from '../../components/cards/UserAvatar';
import UserSearch from '../../components/common/UserSearch';
import EditSeniorityModal from './EditSeniorityModal';

const { Text } = Typography;
const { Option } = Select;

const VacationManagement: React.FC = () => {
  const { allUsers, loading: usersLoading, updateUser } = useUsersManagement();
  const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
  const [isSeniorityModalVisible, setIsSeniorityModalVisible] = useState(false);
  const [filtroVacaciones, setFiltroVacaciones] = useState<'todos' | 'vencen_pronto' | 'disponibles' | 'sin_tomar'>('todos');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Función para calcular antigüedad precisa
  const calcularAntiguedad = (fechaIngreso: string | Date) => {
    const ingreso = dayjs(fechaIngreso);
    const now = dayjs('2025-08-28'); // Fecha fija para consistencia
    const años = now.diff(ingreso, 'year');
    const meses = now.diff(ingreso, 'month') % 12;
    const dias = now.diff(ingreso.add(años, 'year').add(meses, 'month'), 'day');
    return { años, meses, dias };
  };

  // Función para calcular días de vacaciones según LFT México (reforma 2023)
  const calcularDiasVacaciones = (fechaIngreso: string | Date) => {
    const ingreso = dayjs(fechaIngreso);
    const años = dayjs('2025-08-28').diff(ingreso, 'year');
    if (años <= 0) return 0;
    if (años <= 5) return 10 + 2 * años;
    return 20 + 2 * Math.ceil((años - 5) / 5);
  };

  // Función para calcular días vencidos
  const calcularDiasVencidos = (fechaIngreso: string | Date, diasDisponibles: number) => {
    const ingreso = dayjs(fechaIngreso);
    const now = dayjs('2025-08-28');
    const años = now.diff(ingreso, 'year');
    if (años < 1) return 0;

    let totalCorresponden = 0;
    let vencidos = 0;

    // Calcular días que corresponden por cada año
    for (let i = 1; i <= años; i++) {
      const diasPorAño = i <= 5 ? 10 + 2 * i : 20 + 2 * Math.ceil((i - 5) / 5);
      totalCorresponden += diasPorAño;

      // Verificar si los días de ese año han vencido (18 meses después del fin del año laboral)
      const finAñoLaboral = ingreso.add(i, 'year');
      const fechaVencimiento = finAñoLaboral.add(18, 'month');
      if (now.isAfter(fechaVencimiento)) {
        vencidos += diasPorAño;
      }
    }

    // Días vencidos = total corresponden - disponibles (ajustados manualmente)
    return Math.max(0, totalCorresponden - diasDisponibles);
  };

  const handleEditSeniority = (user: UserWithPuesto) => {
    setSelectedUser(user);
    setIsSeniorityModalVisible(true);
  };

  const handleSenioritySuccess = async (updatedUser: UserWithPuesto) => {
    try {
      await updateUser(updatedUser.id, {
        fechaIngreso: updatedUser.fechaIngreso,
        diasVacacionesDisponibles: updatedUser.diasVacacionesDisponibles,
      });
      setIsSeniorityModalVisible(false);
      setSelectedUser(null);
    } catch (error) {
      console.error('Error al actualizar usuario:', error);
    }
  };

  const handleSearchChange = (term: string) => {
    setSearchTerm(term);
  };

  const getFilteredUsers = () => {
    let filtered = allUsers as UserWithPuesto[];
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
          render: (record: UserWithPuesto) => {
            if (!record.fechaIngreso) return <Tag color="blue">-</Tag>;
            const dias = calcularDiasVacaciones(record.fechaIngreso);
            return <Tag color="blue">{dias} días</Tag>;
          },
        },
        {
          title: 'Disponibles',
          key: 'vacaciones_disponibles',
          width: 100,
          render: (record: UserWithPuesto) => {
            if (!record.fechaIngreso) return <Tag color="green">-</Tag>;
            const disponibles = record.diasVacacionesDisponibles ?? calcularDiasVacaciones(record.fechaIngreso);
            return <Tag color="green">{disponibles} días</Tag>;
          },
        },
        {
          title: 'Tomadas',
          key: 'vacaciones_tomadas',
          width: 100,
          render: (record: UserWithPuesto) => {
            // Placeholder: Puedes calcular usando registrosVacaciones si está implementado
            return <Tag color="orange">-</Tag>;
          },
        },
        {
          title: 'Vencidas',
          key: 'vacaciones_vencidas',
          width: 100,
          render: (record: UserWithPuesto) => {
            if (!record.fechaIngreso) return <Tag color="red">-</Tag>;
            const disponibles = record.diasVacacionesDisponibles ?? calcularDiasVacaciones(record.fechaIngreso);
            const vencidos = calcularDiasVencidos(record.fechaIngreso, disponibles);
            return <Tag color="red">{vencidos} días</Tag>;
          },
        },
      ],
    },
    {
      title: 'Fecha Vencimiento',
      key: 'fecha_vencimiento',
      width: 130,
      render: (record: UserWithPuesto) => {
        if (!record.fechaIngreso) return <Text type="secondary" className="text-xs">-</Text>;
        const ingreso = dayjs(record.fechaIngreso);
        const años = dayjs('2025-08-28').diff(ingreso, 'year');
        if (años < 1) return <Text type="secondary" className="text-xs">-</Text>;
        const fechaVencimiento = ingreso.add(años, 'year').add(18, 'month').format('DD/MM/YYYY');
        return <Text type="secondary" className="text-xs">{fechaVencimiento}</Text>;
      },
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
        <Col xs={24} sm={12} md={6>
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
            <UserSearch onSearch={handleSearchChange} placeholder="Buscar empleados..." />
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

      <EditSeniorityModal
        visible={isSeniorityModalVisible}
        user={selectedUser}
        onClose={() => {
          setIsSeniorityModalVisible(false);
          setSelectedUser(null);
        }}
        onSuccess={handleSenioritySuccess}
        calcularAntiguedad={calcularAntiguedad}
        calcularDiasVacaciones={calcularDiasVacaciones}
        calcularDiasVencidos={calcularDiasVencidos}
      />
    </div>
  );
};

export default VacationManagement;