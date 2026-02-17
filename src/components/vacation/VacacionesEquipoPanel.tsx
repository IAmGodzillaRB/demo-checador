import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Tag,
  Progress,
  Statistic,
  Row,
  Col,
  Avatar,
  Button,
  Typography,
  Alert,
  Spin,
  Empty,
  Select
} from 'antd';
import {
  UserOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  WarningOutlined,
  TeamOutlined
} from '@ant-design/icons';
import { auth } from '../../services/firebaseConfig';
import { vacationService } from '../../services/vacationService';
import { teamAttendanceService } from '../../services/teamAttendanceService';
import { solicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';

const { Title, Text } = Typography;
const { Option } = Select;

interface EmpleadoVacaciones {
  id: string;
  nombre: string;
  email: string;
  photoUrl?: string;
  puesto?: string;
  diasDisponibles: number;
  diasVencidos: number;
  diasTomados: number;
  totalCorresponden: number;
  proximoVencimiento?: Date;
  solicitudesPendientes: number;
  ultimaVacacion?: Date;
  periodos: Array<{
    año: number;
    diasCorresponden: number;
    diasTomados: number;
    diasVencidos: number;
    diasDisponibles: number;
  }>;
}

const VacacionesEquipoPanel: React.FC = () => {
  const [empleados, setEmpleados] = useState<EmpleadoVacaciones[]>([]);
  const [loading, setLoading] = useState(false);
  const [ordenarPor, setOrdenarPor] = useState<'nombre' | 'disponibles' | 'vencidos' | 'tomados'>('nombre');

  useEffect(() => {
    cargarDatosEquipo();
  }, []);

  const cargarDatosEquipo = async () => {
    if (!auth.currentUser) return;
    
    setLoading(true);
    try {
      // Obtener empleados del equipo
      const empleadosEquipo = await teamAttendanceService.getEmpleadosDelJefe(auth.currentUser.uid);
      console.log('👥 Empleados del equipo:', empleadosEquipo.length);

      const datosVacaciones: EmpleadoVacaciones[] = [];

      for (const empleado of empleadosEquipo) {
        try {
          // Obtener historial para calcular próximo vencimiento
          const historial = await vacationService.getHistorialVacaciones(empleado.id);

          // Obtener detalle completo que incluye días vencidos
          const detalleVacaciones = await solicitudVacacionesPermisosService.getDetalleVacacionesUsuario(empleado.id);

          // Obtener solicitudes pendientes
          const solicitudesPendientes = await solicitudVacacionesPermisosService.getSolicitudesUsuario(empleado.id, { estado: 'PENDIENTE' });

          // Calcular total de días que corresponden
          const totalCorresponden = historial?.periodos?.reduce((total, periodo) => 
            total + (periodo.diasCorresponden || 0), 0) || 0;

          // Encontrar próximo vencimiento (31 de diciembre del año correspondiente)
          const periodosConDiasDisponibles = historial?.periodos
            ?.filter(p => (p.diasCorresponden - p.diasTomados - p.diasVencidos) > 0)
            ?.sort((a, b) => a.año - b.año);
          
          const proximoVencimiento = periodosConDiasDisponibles && periodosConDiasDisponibles.length > 0
            ? new Date(periodosConDiasDisponibles[0].año, 11, 31) // 31 de diciembre del año
            : undefined;

          // Encontrar última vacación (esto requeriría más lógica, por ahora null)
          const ultimaVacacion = undefined;

          const empleadoData: EmpleadoVacaciones = {
            id: empleado.id,
            nombre: empleado.nombre || 'Sin nombre',
            email: empleado.email || '',
            photoUrl: empleado.photoUrl || undefined,
            puesto: empleado.idPuesto || undefined,
            diasDisponibles: detalleVacaciones.diasDisponibles || 0,
            diasVencidos: detalleVacaciones.diasVencidos || 0,
            diasTomados: detalleVacaciones.diasTomados || 0,
            totalCorresponden,
            proximoVencimiento,
            solicitudesPendientes: solicitudesPendientes?.length || 0,
            ultimaVacacion,
            periodos: detalleVacaciones.periodos?.map(p => ({
              año: p.año,
              diasCorresponden: p.diasCorresponden,
              diasTomados: p.diasTomados,
              diasVencidos: p.diasVencidos,
              diasDisponibles: p.diasDisponibles
            })) || []
          };

          datosVacaciones.push(empleadoData);
        } catch (error) {
          console.error(`Error al cargar datos de vacaciones para ${empleado.nombre}:`, error);
          // Agregar empleado con datos por defecto en caso de error
          datosVacaciones.push({
            id: empleado.id,
            nombre: empleado.nombre || 'Sin nombre',
            email: empleado.email || '',
            photoUrl: empleado.photoUrl || undefined,
            puesto: empleado.idPuesto || undefined,
            diasDisponibles: 0,
            diasVencidos: 0,
            diasTomados: 0,
            totalCorresponden: 0,
            solicitudesPendientes: 0,
            periodos: []
          });
        }
      }

      // Ordenar según criterio seleccionado
      const datosOrdenados = ordenarEmpleados(datosVacaciones, ordenarPor);
      setEmpleados(datosOrdenados);

    } catch (error) {
      console.error('Error al cargar datos del equipo:', error);
    } finally {
      setLoading(false);
    }
  };

  const ordenarEmpleados = (empleados: EmpleadoVacaciones[], criterio: string): EmpleadoVacaciones[] => {
    return [...empleados].sort((a, b) => {
      switch (criterio) {
        case 'nombre':
          return a.nombre.localeCompare(b.nombre);
        case 'disponibles':
          return b.diasDisponibles - a.diasDisponibles;
        case 'vencidos':
          return b.diasVencidos - a.diasVencidos;
        case 'tomados':
          return b.diasTomados - a.diasTomados;
        default:
          return 0;
      }
    });
  };

  const handleOrdenarChange = (valor: string) => {
    setOrdenarPor(valor as any);
    const datosOrdenados = ordenarEmpleados(empleados, valor);
    setEmpleados(datosOrdenados);
  };

  const getProgressColor = (disponibles: number, total: number): string => {
    const porcentaje = total > 0 ? (disponibles / total) * 100 : 0;
    if (porcentaje > 70) return '#52c41a'; // Verde
    if (porcentaje > 30) return '#faad14'; // Amarillo
    return '#ff4d4f'; // Rojo
  };


  const columns = [
    {
      title: 'Empleado',
      key: 'empleado',
      render: (_: any, record: EmpleadoVacaciones) => (
        <div className="flex items-center space-x-3">
          <Avatar
            src={record.photoUrl}
            icon={<UserOutlined />}
            size={40}
          />
          <div>
            <div className="font-medium text-gray-900">{record.nombre}</div>
            <div className="text-sm text-gray-500">{record.puesto || 'Sin puesto'}</div>
            {record.solicitudesPendientes > 0 && (
              <Tag color="orange" className="text-xs mt-1">
                {record.solicitudesPendientes} pendiente{record.solicitudesPendientes > 1 ? 's' : ''}
              </Tag>
            )}
          </div>
        </div>
      ),
    },
    {
      title: 'Días Disponibles',
      key: 'disponibles',
      render: (_: any, record: EmpleadoVacaciones) => (
        <div className="text-center">
          <div className="text-2xl font-bold text-green-600">{record.diasDisponibles}</div>
          <div className="text-xs text-gray-500">disponibles</div>
        </div>
      ),
      sorter: (a: EmpleadoVacaciones, b: EmpleadoVacaciones) => a.diasDisponibles - b.diasDisponibles,
    },
    {
      title: 'Días Vencidos',
      key: 'vencidos',
      render: (_: any, record: EmpleadoVacaciones) => (
        <div className="text-center">
          <div className={`text-2xl font-bold ${record.diasVencidos > 0 ? 'text-red-600' : 'text-gray-400'}`}>
            {record.diasVencidos}
          </div>
          <div className="text-xs text-gray-500">vencidos</div>
        </div>
      ),
      sorter: (a: EmpleadoVacaciones, b: EmpleadoVacaciones) => a.diasVencidos - b.diasVencidos,
    },
    {
      title: 'Días Tomados',
      key: 'tomados',
      render: (_: any, record: EmpleadoVacaciones) => (
        <div className="text-center">
          <div className="text-2xl font-bold text-blue-600">{record.diasTomados}</div>
          <div className="text-xs text-gray-500">tomados</div>
        </div>
      ),
      sorter: (a: EmpleadoVacaciones, b: EmpleadoVacaciones) => a.diasTomados - b.diasTomados,
    },
    {
      title: 'Progreso',
      key: 'progreso',
      render: (_: any, record: EmpleadoVacaciones) => {
        const total = record.totalCorresponden;
        const usado = record.diasTomados;
        const porcentaje = total > 0 ? (usado / total) * 100 : 0;
        
        return (
          <div className="w-24">
            <Progress
              percent={Math.round(porcentaje)}
              size="small"
              strokeColor={getProgressColor(record.diasDisponibles, total)}
              format={() => `${usado}/${total}`}
            />
          </div>
        );
      },
    },
  ];

  // Calcular estadísticas del equipo
  const estadisticas = {
    totalEmpleados: empleados.length,
    totalDisponibles: empleados.reduce((sum, emp) => sum + emp.diasDisponibles, 0),
    totalVencidos: empleados.reduce((sum, emp) => sum + emp.diasVencidos, 0),
    empleadosConVencidos: empleados.filter(emp => emp.diasVencidos > 0).length,
    solicitudesPendientes: empleados.reduce((sum, emp) => sum + emp.solicitudesPendientes, 0)
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-purple-500 to-purple-600 rounded-xl shadow-lg">
            <TeamOutlined className="text-white text-xl" />
          </div>
          <div>
            <Title level={3} className="m-0">Vacaciones del Equipo</Title>
            <Text className="text-gray-600">Estado de vacaciones de tus empleados</Text>
          </div>
        </div>
        
        <div className="flex items-center space-x-3">
          <Select
            value={ordenarPor}
            onChange={handleOrdenarChange}
            style={{ width: 150 }}
            placeholder="Ordenar por"
          >
            <Option value="nombre">Nombre</Option>
            <Option value="disponibles">Disponibles</Option>
            <Option value="vencidos">Vencidos</Option>
            <Option value="tomados">Tomados</Option>
          </Select>
          
          <Button
            icon={<CalendarOutlined />}
            onClick={cargarDatosEquipo}
            loading={loading}
          >
            Actualizar
          </Button>
        </div>
      </div>

      {/* Estadísticas generales */}
      <Row gutter={16}>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Total Empleados"
              value={estadisticas.totalEmpleados}
              prefix={<TeamOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Días Disponibles"
              value={estadisticas.totalDisponibles}
              prefix={<CalendarOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Días Vencidos"
              value={estadisticas.totalVencidos}
              prefix={<WarningOutlined />}
              valueStyle={{ color: estadisticas.totalVencidos > 0 ? '#ff4d4f' : '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Solicitudes Pendientes"
              value={estadisticas.solicitudesPendientes}
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: estadisticas.solicitudesPendientes > 0 ? '#faad14' : '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Alertas */}
      {estadisticas.empleadosConVencidos > 0 && (
        <Alert
          message="Atención: Empleados con días vencidos"
          description={`${estadisticas.empleadosConVencidos} empleado${estadisticas.empleadosConVencidos > 1 ? 's tienen' : ' tiene'} días de vacaciones vencidos. Considera programar sus vacaciones pronto.`}
          type="warning"
          showIcon
          icon={<WarningOutlined />}
        />
      )}

      {/* Tabla de empleados */}
      <Card>
        <Spin spinning={loading}>
          {empleados.length === 0 && !loading ? (
            <Empty
              description="No se encontraron empleados en tu equipo"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : (
            <Table
              columns={columns}
              dataSource={empleados}
              rowKey="id"
              pagination={{
                pageSize: 10,
                showSizeChanger: true,
                showQuickJumper: true,
                showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} empleados`
              }}
            />
          )}
        </Spin>
      </Card>

    </div>
  );
};

export default VacacionesEquipoPanel;
