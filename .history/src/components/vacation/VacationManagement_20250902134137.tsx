import React, { useState, useMemo } from 'react';
import {
  Card,
  Table,
  Typography,
  Tag,
  Row,
  Col,
  Statistic,
  Select,
  Button,
  Tooltip,
} from 'antd';
import { CalendarOutlined, EditOutlined, FilterOutlined, WarningOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';
import UserAvatar from '../../components/cards/UserAvatar';
import UserSearch from '../../components/common/UserSearch';
import EditSeniorityModal from './EditSeniorityModal';
import { vacationService } from '../../services/vacationService';
import { DatosVacaciones } from '../../types/Vacaciones';

// Habilitar el plugin para parsear formatos personalizados
dayjs.extend(customParseFormat);

const { Text } = Typography;
const { Option } = Select;

// Interfaces para mejor tipado
interface VacationStats {
  totalDisponibles: number;
  totalTomadas: number;
  empleadosVencenPronto: number;
  totalVencidas: number;
}

interface UserVacationData extends UserWithPuesto {
  antiguedad: { años: number; meses: number; dias: number };
  diasCorresponden: number;
  diasTomadas: number;
  diasVencidas: number;
  fechaProximoVencimiento: string | null;
  estadoVacaciones: 'al_dia' | 'vence_pronto' | 'vencido' | 'sin_vacaciones';
}

// Componente principal
const VacationManagement: React.FC = () => {
  const { allUsers, loading: usersLoading, updateUser } = useUsersManagement();
  const { loading: aniversariosLoading, verificarAniversarios, ultimaVerificacion } = useAniversarios();
  const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
  const [isSeniorityModalVisible, setIsSeniorityModalVisible] = useState(false);
  const [filtroVacaciones, setFiltroVacaciones] = useState<
    'todos' | 'vencen_pronto' | 'disponibles' | 'sin_tomar' | 'vencidos'
  >('todos');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [datosVacMap, setDatosVacMap] = useState<Record<string, DatosVacaciones | null>>({});
  const [loadingDatosVac, setLoadingDatosVac] = useState(false);

  // Helper: normaliza Timestamp de Firestore a Date si aplica
  const toDayjs = (value: string | Date | any) => {
    const v: any = value as any;
    if (v && typeof v === 'object' && typeof v.toDate === 'function') {
      return dayjs(v.toDate());
    }
    return dayjs(value as any);
  };

  // Cargar datos reales de vacaciones desde subcolección usuarios/{id}/vacaciones/datos
  React.useEffect(() => {
    const cargarDatos = async () => {
      if (!allUsers || (allUsers as UserWithPuesto[]).length === 0) return;
      setLoadingDatosVac(true);
      try {
        const entries = await Promise.all(
          (allUsers as UserWithPuesto[]).map(async (u) => {
            if (!u.id) return [u.id, null] as const;
            try {
              const datos = await vacationService.getConfiguracionVacaciones(u.id);
              return [u.id, datos ?? null] as const;
            } catch {
              return [u.id, null] as const;
            }
          })
        );
        const map: Record<string, DatosVacaciones | null> = {};
        for (const [id, datos] of entries) {
          if (id) map[id] = datos;
        }
        setDatosVacMap(map);
      } finally {
        setLoadingDatosVac(false);
      }
    };
    cargarDatos();
  }, [allUsers]);

  // Función para calcular antigüedad precisa
  const calcularAntiguedad = (fechaIngreso: string | Date | any) => {
    const ingreso = toDayjs(fechaIngreso);
    const now = dayjs(); // Usar fecha actual real
    
    // Calcular años de antigüedad de manera más precisa
    let años = now.diff(ingreso, 'year');
    
    // Ajustar si aún no ha cumplido el aniversario este año
    const aniversarioEsteAño = ingreso.add(años, 'year');
    if (now.isBefore(aniversarioEsteAño)) {
      años--;
    }
    
    const meses = now.diff(ingreso.add(años, 'year'), 'month');
    const dias = now.diff(ingreso.add(años, 'year').add(meses, 'month'), 'day');
    
    console.log(`Cálculo antigüedad en VacationManagement:`, {
      fechaIngreso: ingreso.format('YYYY-MM-DD'),
      fechaActual: now.format('YYYY-MM-DD'),
      años,
      meses,
      dias
    });
    
    return { años, meses, dias };
  };

  // Función para calcular días de vacaciones según LFT México (reforma 2023)
  const calcularDiasVacaciones = (fechaIngreso: string | Date | any) => {
    const ingreso = toDayjs(fechaIngreso);
    const now = dayjs();
    
    // Calcular años de antigüedad de manera más precisa
    let años = now.diff(ingreso, 'year');
    
    // Ajustar si aún no ha cumplido el aniversario este año
    const aniversarioEsteAño = ingreso.add(años, 'year');
    if (now.isBefore(aniversarioEsteAño)) {
      años--;
    }
    
    if (años <= 0) return 0;
    if (años <= 5) return 10 + 2 * años;
    return 20 + 2 * Math.ceil((años - 5) / 5);
  };

  // Función corregida para calcular días vencidos (12 meses según LFT Art. 81)
  const calcularDiasVencidos = (fechaIngreso: string | Date | any) => {
    const ingreso = toDayjs(fechaIngreso);
    const now = dayjs(); // Usar fecha actual real
    
    // Calcular años de antigüedad de manera más precisa
    let años = now.diff(ingreso, 'year');
    
    // Ajustar si aún no ha cumplido el aniversario este año
    const aniversarioEsteAño = ingreso.add(años, 'year');
    if (now.isBefore(aniversarioEsteAño)) {
      años--;
    }
    
    if (años < 1) return 0;

    let totalVencido = 0;

    for (let i = 1; i <= años; i++) {
      const diasPorAño = i <= 5 ? 10 + 2 * i : 20 + 2 * Math.ceil((i - 5) / 5);

      const finAñoLaboral = ingreso.add(i, 'year');
      const fechaVencimiento = finAñoLaboral.add(12, 'month'); // Corregido: 12 meses según LFT
      
      if (now.isAfter(fechaVencimiento)) {
        totalVencido += diasPorAño;
      }
    }

    return totalVencido;
  };

  // Calcular días tomadas
  const calcularDiasTomadas = (fechaIngreso: string | Date | any, diasDisponibles: number) => {
    const ingreso = toDayjs(fechaIngreso);
    const now = dayjs();
    
    // Calcular años de antigüedad de manera más precisa
    let años = now.diff(ingreso, 'year');
    
    // Ajustar si aún no ha cumplido el aniversario este año
    const aniversarioEsteAño = ingreso.add(años, 'year');
    if (now.isBefore(aniversarioEsteAño)) {
      años--;
    }
    
    if (años < 1) return 0;

    let totalAcumulado = 0;
    for (let i = 1; i <= años; i++) {
      const diasPorAño = i <= 5 ? 10 + 2 * i : 20 + 2 * Math.ceil((i - 5) / 5);
      totalAcumulado += diasPorAño;
    }

    const diasVencidos = calcularDiasVencidos(fechaIngreso);
    return Math.max(0, totalAcumulado - diasDisponibles - diasVencidos);
  };

  // Calcular próximo vencimiento
  const calcularProximoVencimiento = (fechaIngreso: string | Date | any): string | null => {
    const ingreso = toDayjs(fechaIngreso);
    const now = dayjs();
    
    // Calcular años de antigüedad de manera más precisa
    let años = now.diff(ingreso, 'year');
    
    // Ajustar si aún no ha cumplido el aniversario este año
    const aniversarioEsteAño = ingreso.add(años, 'year');
    if (now.isBefore(aniversarioEsteAño)) {
      años--;
    }
    
    if (años < 1) {
      // Si aún no completa el primer año, el próximo vencimiento será 18 meses después del ingreso
      return ingreso.add(18, 'month').format('DD/MM/YYYY');
    }

    // Buscar el próximo período que aún no ha vencido
    for (let i = 1; i <= años + 1; i++) {
      const finAñoLaboral = ingreso.add(i, 'year');
      const fechaVencimiento = finAñoLaboral.add(12, 'month');
      
      if (now.isBefore(fechaVencimiento)) {
        return fechaVencimiento.format('DD/MM/YYYY');
      }
    }

    return null;
  };

  // Determinar estado de vacaciones
  const determinarEstadoVacaciones = (fechaIngreso: string | Date | any, diasDisponibles: number): UserVacationData['estadoVacaciones'] => {
    if (!fechaIngreso) return 'sin_vacaciones';
    
    const diasVencidos = calcularDiasVencidos(fechaIngreso);
    const proximoVencimiento = calcularProximoVencimiento(fechaIngreso);
    
    if (diasVencidos > 0) return 'vencido';
    
    if (proximoVencimiento) {
      const fechaVencimiento = dayjs(proximoVencimiento, 'DD/MM/YYYY');
      const diasHastaVencimiento = fechaVencimiento.diff(dayjs(), 'day');
      if (diasHastaVencimiento <= 30 && diasHastaVencimiento > 0) {
        return 'vence_pronto';
      }
    }
    
    if (diasDisponibles > 0) return 'al_dia';
    return 'sin_vacaciones';
  };

  // Procesar datos de usuarios con información de vacaciones
  const processedUsers: UserVacationData[] = useMemo(() => {
    return (allUsers as UserWithPuesto[]).map(user => {
      const antiguedad = user.fechaIngreso ? calcularAntiguedad(user.fechaIngreso as any) : { años: 0, meses: 0, dias: 0 };
      const diasCorresponden = user.fechaIngreso ? calcularDiasVacaciones(user.fechaIngreso as any) : 0;
      // Leer subcolección real si existe, con fallback al doc principal/cálculo
      const datos = user.id ? datosVacMap[user.id] ?? null : null;
      const diasDisponibles = datos?.diasDisponibles ?? user.diasVacacionesDisponibles ?? diasCorresponden;
      const diasVencidas = datos?.diasVencidos ?? (user.fechaIngreso ? calcularDiasVencidos(user.fechaIngreso as any) : 0);
      const diasTomadas = datos?.diasTomados ?? (user.fechaIngreso ? calcularDiasTomadas(user.fechaIngreso as any, diasDisponibles) : 0);
      const fechaProximoVencimiento = user.fechaIngreso ? calcularProximoVencimiento(user.fechaIngreso as any) : null;
      const estadoVacaciones = user.fechaIngreso ? determinarEstadoVacaciones(user.fechaIngreso as any, diasDisponibles) : 'sin_vacaciones' as const;

      return {
        ...user,
        diasVacacionesDisponibles: diasDisponibles,
        antiguedad,
        diasCorresponden,
        diasTomadas,
        diasVencidas,
        fechaProximoVencimiento,
        estadoVacaciones
      };
    });
  }, [allUsers, datosVacMap]);

  // Calcular estadísticas generales
  const vacationStats: VacationStats = useMemo(() => {
    const stats = processedUsers.reduce((acc, user) => {
      const diasDisponibles = user.diasVacacionesDisponibles ?? 0;
      
      return {
        totalDisponibles: acc.totalDisponibles + diasDisponibles,
        totalTomadas: acc.totalTomadas + user.diasTomadas,
        empleadosVencenPronto: acc.empleadosVencenPronto + (user.estadoVacaciones === 'vence_pronto' ? 1 : 0),
        totalVencidas: acc.totalVencidas + user.diasVencidas
      };
    }, {
      totalDisponibles: 0,
      totalTomadas: 0,
      empleadosVencenPronto: 0,
      totalVencidas: 0
    });

    return stats;
  }, [processedUsers]);

  const handleEditSeniority = (user: UserWithPuesto) => {
    setSelectedUser(user);
    setIsSeniorityModalVisible(true);
  };

  const handleSenioritySuccess = async (updatedUser: UserWithPuesto) => {
    try {
      // Solo actualizar la fecha de ingreso en el documento principal
      // Los días disponibles se manejan en la subcolección de vacaciones
      await updateUser(updatedUser.id, {
        fechaIngreso: updatedUser.fechaIngreso,
        // NO actualizar diasVacacionesDisponibles aquí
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

  // Filtrar usuarios según criterios
  const getFilteredUsers = (): UserVacationData[] => {
    let filtered = processedUsers;
    
    // Filtro por término de búsqueda
    if (searchTerm.trim()) {
      const searchTermLower = searchTerm.toLowerCase().trim();
      filtered = filtered.filter(
        (user) =>
          user.nombre.toLowerCase().includes(searchTermLower) ||
          user.email.toLowerCase().includes(searchTermLower),
      );
    }

    // Filtro por estado de vacaciones
    switch (filtroVacaciones) {
      case 'vencen_pronto':
        filtered = filtered.filter(user => user.estadoVacaciones === 'vence_pronto');
        break;
      case 'disponibles':
        filtered = filtered.filter(user => (user.diasVacacionesDisponibles ?? 0) > 0);
        break;
      case 'sin_tomar':
        filtered = filtered.filter(user => user.diasTomadas === 0 && user.antiguedad.años > 0);
        break;
      case 'vencidos':
        filtered = filtered.filter(user => user.diasVencidas > 0);
        break;
      default:
        break;
    }

    return filtered;
  };

  // (Columna de estado removida por solicitud)

  const vacationColumns = [
    {
      title: 'Empleado',
      key: 'empleado',
      width: 320,
      fixed: 'left' as const,
      render: (record: UserVacationData) => (
        <div className="flex items-center space-x-3">
          <UserAvatar photoUrl={record.photoUrl} nombre={record.nombre} size={40} />
          <div>
            <div className="font-medium">{record.nombre}</div>
            <div className="text-sm text-gray-500">{record.email}</div>
            {record.idPuesto && <div className="text-xs text-gray-400">Puesto: {record.idPuesto}</div>}
          </div>
        </div>
      ),
    },
    {
      title: 'Antigüedad',
      key: 'antiguedad',
      width: 120,
      render: (record: UserVacationData) => {
        if (!record.fechaIngreso) return <Text type="secondary">Sin fecha</Text>;
        const { años, meses, dias } = record.antiguedad;
        return (
          <Tooltip title={`${años} año${años !== 1 ? 's' : ''}, ${meses} mes${meses !== 1 ? 'es' : ''}, ${dias} día${dias !== 1 ? 's' : ''}`}>
            <Text className="text-sm">
              {`${años} año${años !== 1 ? 's' : ''}, ${meses} mes${meses !== 1 ? 'es' : ''}, ${dias} día${dias !== 1 ? 's' : ''}`}
            </Text>
          </Tooltip>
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
          render: (record: UserVacationData) => {
            return <Tag color="blue">{record.diasCorresponden} días</Tag>;
          },
        },
        {
          title: 'Disponibles',
          key: 'vacaciones_disponibles',
          width: 100,
          render: (record: UserVacationData) => {
            const disponibles = record.diasVacacionesDisponibles ?? 0;
            return <Tag color="green">{disponibles} días</Tag>;
          },
        },
        {
          title: 'Tomadas',
          key: 'vacaciones_tomadas',
          width: 100,
          render: (record: UserVacationData) => {
            return <Tag color="orange">{record.diasTomadas} días</Tag>;
          },
        },
        {
          title: 'Vencidas',
          key: 'vacaciones_vencidas',
          width: 100,
          render: (record: UserVacationData) => {
            const color = record.diasVencidas > 0 ? 'red' : 'green';
            return <Tag color={color}>{record.diasVencidas} días</Tag>;
          },
        },
      ],
    },
    {
      title: 'Próximo Vencimiento',
      key: 'fecha_vencimiento',
      width: 130,
      render: (record: UserVacationData) => {
        if (!record.fechaProximoVencimiento) {
          return <Text type="secondary" className="text-xs">-</Text>;
        }
        
        const fechaVencimiento = dayjs(record.fechaProximoVencimiento, 'DD/MM/YYYY');
        const diasHastaVencimiento = fechaVencimiento.diff(dayjs(), 'day');
        
        let color = 'default';
        if (diasHastaVencimiento <= 30 && diasHastaVencimiento > 0) {
          color = 'orange';
        } else if (diasHastaVencimiento <= 0) {
          color = 'red';
        }

        return (
          <Tooltip title={`${diasHastaVencimiento > 0 ? 'En ' + diasHastaVencimiento + ' días' : 'Vencido'}`}>
            <Tag color={color} className="text-xs">
              {record.fechaProximoVencimiento}
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: 'Acciones',
      key: 'actions',
      width: 200,
      fixed: 'right' as const,
      render: (record: UserVacationData) => (
        <Button
          size="small"
          icon={<EditOutlined />}
          onClick={() => handleEditSeniority(record)}
          title="Gestionar vacaciones y antigüedad"
        >
          Gestionar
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
        <div className="flex items-center space-x-3">
          {ultimaVerificacion && (
            <Text type="secondary" className="text-sm">
              Última verificación: {ultimaVerificacion.toLocaleString()}
            </Text>
          )}
          <Button
            type="primary"
            icon={<CalendarOutlined />}
            loading={aniversariosLoading}
            onClick={verificarAniversarios}
            size="small"
          >
            Verificar Aniversarios
          </Button>
        </div>
      </div>

      {/* Estadísticas */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title="Vacaciones Disponibles"
              value={vacationStats.totalDisponibles}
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
              value={vacationStats.totalTomadas}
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
              value={vacationStats.empleadosVencenPronto}
              prefix={<WarningOutlined />}
              suffix="empleados"
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title="Vacaciones Vencidas"
              value={vacationStats.totalVencidas}
              prefix={<CalendarOutlined />}
              suffix="días"
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Filtros */}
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
            <Option value="vencidos">Con días vencidos</Option>
          </Select>
        </div>
      </Card>

      {/* Tabla principal */}
      <Card>
        <Table
          columns={vacationColumns}
          dataSource={getFilteredUsers()}
          rowKey="id"
          loading={usersLoading || loadingDatosVac}
          scroll={{ x: 1200 }}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} empleados`,
          }}
          rowClassName={(record) => {
            switch (record.estadoVacaciones) {
              case 'vencido':
                return 'bg-red-50';
              case 'vence_pronto':
                return 'bg-orange-50';
              default:
                return '';
            }
          }}
        />
      </Card>

      {/* Modal de edición */}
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

      />
    </div>
  );
};

export default VacationManagement;