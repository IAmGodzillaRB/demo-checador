import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Select,
  Button,
  Statistic,
  Row,
  Col,
  Tag,
  Tooltip,
  Typography,
  Alert,
  Spin,
  Empty,
  Modal
} from 'antd';
import {
  TeamOutlined,
  CalendarOutlined,
  ClockCircleOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useAuth } from '../../context/AuthContext';
import { teamAttendanceService, AsistenciaQuincenal, QuincenaInfo } from '../../services/teamAttendanceService';
import UserAvatar from '../cards/UserAvatar';
import { formatTimeTo12Hour } from '../../utils/timeUtils';
import './AsistenciasEquipo.css';

const { Title, Text } = Typography;
const { Option } = Select;

interface AsistenciasEquipoProps {
  className?: string;
}

const AsistenciasEquipo: React.FC<AsistenciasEquipoProps> = ({ className }) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [asistenciasEquipo, setAsistenciasEquipo] = useState<AsistenciaQuincenal[]>([]);
  const [quincenaInfo, setQuincenaInfo] = useState<QuincenaInfo | null>(null);
  const [showRetardosModal, setShowRetardosModal] = useState(false);
  const [mesSeleccionado, setMesSeleccionado] = useState<number>(dayjs().month() + 1); // 1-12
  const [anoSeleccionado, setAnoSeleccionado] = useState<number>(dayjs().year());
  const [quincenaSeleccionada, setQuincenaSeleccionada] = useState<number>(dayjs().date() <= 15 ? 1 : 2); // 1 o 2

  // Cargar datos iniciales
  useEffect(() => {
    if (user?.id) {
      cargarAsistenciasEquipo();
    }
  }, [user?.id, mesSeleccionado, anoSeleccionado, quincenaSeleccionada]);

  const cargarAsistenciasEquipo = async () => {
    if (!user?.id) return;

    setLoading(true);
    try {
      // Crear fecha basada en mes, año y quincena seleccionados
      const fecha = crearFechaDeQuincena(anoSeleccionado, mesSeleccionado, quincenaSeleccionada);
      const quincena = teamAttendanceService.getQuincenaInfo(fecha);
      const asistencias = await teamAttendanceService.getAsistenciasQuincenalesEquipo(user.id, fecha);
      
      setQuincenaInfo(quincena);
      setAsistenciasEquipo(asistencias);
    } catch (error) {
      console.error('Error al cargar asistencias del equipo:', error);
    } finally {
      setLoading(false);
    }
  };

  // Función para crear fecha basada en año, mes y quincena
  const crearFechaDeQuincena = (ano: number, mes: number, quincena: number): Date => {
    if (quincena === 1) {
      // Primera quincena: día 1
      return dayjs().year(ano).month(mes - 1).date(1).toDate();
    } else {
      // Segunda quincena: día 16
      return dayjs().year(ano).month(mes - 1).date(16).toDate();
    }
  };

  const handleMesChange = (mes: number) => {
    setMesSeleccionado(mes);
  };

  const handleAnoChange = (ano: number) => {
    setAnoSeleccionado(ano);
  };

  const handleQuincenaChange = (quincena: number) => {
    setQuincenaSeleccionada(quincena);
  };

  const irAQuincenaActual = () => {
    const hoy = dayjs();
    setAnoSeleccionado(hoy.year());
    setMesSeleccionado(hoy.month() + 1);
    setQuincenaSeleccionada(hoy.date() <= 15 ? 1 : 2);
  };


  // Obtener lista única de empleados
  const obtenerEmpleadosUnicos = () => {
    const empleadosMap = new Map();
    
    asistenciasEquipo.forEach(empleadoData => {
      if (!empleadosMap.has(empleadoData.empleado.id)) {
        empleadosMap.set(empleadoData.empleado.id, empleadoData.empleado);
      }
    });

    return Array.from(empleadosMap.values()).sort((a, b) => 
      a.nombre.localeCompare(b.nombre)
    );
  };


  // Calcular estadísticas generales del equipo
  const calcularEstadisticasEquipo = () => {
    if (asistenciasEquipo.length === 0) {
      return {
        totalEmpleados: 0,
        totalRetardos: 0
      };
    }

    const totalEmpleados = asistenciasEquipo.length;
    const totalRetardos = asistenciasEquipo.reduce((sum, emp) => sum + emp.resumenAsistencia.diasConRetardo, 0);

    return {
      totalEmpleados,
      totalRetardos
    };
  };

  const estadisticas = calcularEstadisticasEquipo();

  // Obtener detalles de retardos
  const obtenerDetallesRetardos = () => {
    const retardos: Array<{
      empleado: any;
      fecha: Date;
      horaEntrada: Date;
    }> = [];

    asistenciasEquipo.forEach(empleadoData => {
      empleadoData.registros.forEach(registro => {
        // Buscar chequeo de entrada con retardo
        const entrada = registro.chequeos?.find((c: any) => c.tipo === 'entrada' && c.esRetardo);
        if (entrada) {
          retardos.push({
            empleado: empleadoData.empleado,
            fecha: registro.timestamp,
            horaEntrada: entrada.fecha
          });
        }
      });
    });

    return retardos.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  };

  const handleMostrarRetardos = () => {
    setShowRetardosModal(true);
  };

  // Crear estructura de datos para la tabla detallada
  const crearDatosTablaDetallada = () => {
    const datosTabla: any[] = [];
    
    asistenciasEquipo.forEach(empleadoData => {
      empleadoData.registros.forEach(registro => {
        datosTabla.push({
          key: `${empleadoData.empleado.id}-${registro.id}`,
          empleado: empleadoData.empleado,
          fecha: registro.timestamp,
          registro: registro,
          chequeos: registro.chequeos || [],
          permisoDelDia: registro.permisoDelDia,
          esVirtual: registro.id.startsWith('virtual-')
        });
      });
    });

    // Ordenar por fecha descendente
    return datosTabla.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  };

  // Columnas para la tabla detallada estilo control de asistencia
  const columns = [
    {
      title: 'Empleado',
      key: 'empleado',
      width: 200,
      filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }: any) => (
        <div className="p-2 w-64">
          <Select
            placeholder="Filtrar por empleado"
            value={selectedKeys[0]}
            onChange={(value) => {
              setSelectedKeys(value ? [value] : []);
              confirm({ closeDropdown: false });
            }}
            onClear={() => {
              clearFilters?.();
              confirm();
            }}
            allowClear
            showSearch
            className="w-full mb-2"
            optionFilterProp="children"
            filterOption={(input, option) =>
              (option?.children as unknown as string)?.toLowerCase().includes(input.toLowerCase())
            }
          >
            {obtenerEmpleadosUnicos().map(empleado => (
              <Option key={empleado.id} value={empleado.id}>
                <div className="flex items-center space-x-2">
                  <UserAvatar
                    photoUrl={empleado.photoUrl || null}
                    nombre={empleado.nombre}
                    email={empleado.email || ''}
                    size={20}
                    shape="circle"
                  />
                  <span>{empleado.nombre}</span>
                </div>
              </Option>
            ))}
          </Select>
          <div className="flex justify-between">
            <Button
              type="link"
              size="small"
              onClick={() => {
                clearFilters?.();
                confirm();
              }}
            >
              Limpiar
            </Button>
            <Button
              type="primary"
              size="small"
              onClick={() => confirm()}
            >
              Filtrar
            </Button>
          </div>
        </div>
      ),
      onFilter: (value: any, record: any) => record.empleado.id === value,
      render: (_: any, record: any) => (
        <div className="flex items-center space-x-2">
          <UserAvatar
            photoUrl={record.empleado.photoUrl || null}
            nombre={record.empleado.nombre}
            email={record.empleado.email || ''}
            size={32}
            shape="circle"
          />
          <div>
            <div className="font-medium text-sm">{record.empleado.nombre}</div>
            <div className="text-xs text-gray-500">{record.empleado.areaDireccion}</div>
          </div>
        </div>
      ),
    },
    {
      title: 'Fecha',
      key: 'fecha',
      width: 120,
      render: (_: any, record: any) => (
        <div className="text-sm">
          <div className="font-medium">{dayjs(record.fecha).format('DD/MM/YYYY')}</div>
          <div className="text-xs text-gray-500">{dayjs(record.fecha).format('dddd')}</div>
        </div>
      ),
      sorter: (a: any, b: any) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime(),
    },
    {
      title: 'Entrada',
      key: 'entrada',
      width: 100,
      render: (_: any, record: any) => {
        if (record.esVirtual) {
          return <span className="text-purple-600 text-sm">Con permiso</span>;
        }
        
        // Para sistemas simples: usar timestamp como entrada
        if (!record.registro || !record.fecha) {
          return <span className="text-gray-400">—</span>;
        }

        // Detectar si es retardo (después de las 9:00 AM)
        const hora = dayjs(record.fecha).hour();
        const esRetardo = hora >= 9;

        return (
          <div className="flex items-center space-x-1">
            <span className="text-gray-600">{formatTimeTo12Hour(record.fecha)}</span>
            <span className="text-gray-400 text-xs">
              ({record.registro.ubicacionNombre || 'Sin ubicación'})
            </span>
            {esRetardo && <Tag color="orange" className="ml-1 text-xs">Retardo</Tag>}
          </div>
        );
      },
    },
    {
      title: (
        <div className="flex items-center space-x-1">
          <span>Inicio Comida</span>
        </div>
      ),
      key: 'inicioComida',
      width: 120,
      render: (_: any, record: any) => {
        if (record.esVirtual) {
          return <span className="text-gray-400">—</span>;
        }

        const inicioComida = record.chequeos.find((c: any) => c.tipo === 'inicioComida');
        if (!inicioComida) return <span className="text-gray-400">—</span>;

        return (
          <div className="flex items-center space-x-1">
            <span className="text-gray-600">{formatTimeTo12Hour(inicioComida.fecha)}</span>
            <span className="text-gray-400 text-xs">
              ({inicioComida.ubicacionNombre || 'Sin ubicación'})
            </span>
          </div>
        );
      },
    },
    {
      title: (
        <div className="flex items-center space-x-1">
          <span>Fin Comida</span>
        </div>
      ),
      key: 'finComida',
      width: 120,
      render: (_: any, record: any) => {
        if (record.esVirtual) {
          return <span className="text-gray-400">—</span>;
        }

        const finComida = record.chequeos.find((c: any) => c.tipo === 'finComida');
        if (!finComida) return <span className="text-gray-400">—</span>;

        return (
          <div className="flex items-center space-x-1">
            <span className="text-gray-600">{formatTimeTo12Hour(finComida.fecha)}</span>
            <span className="text-gray-400 text-xs">
              ({finComida.ubicacionNombre || 'Sin ubicación'})
            </span>
          </div>
        );
      },
    },
    {
      title: (
        <div className="flex items-center space-x-1">
          <span>Salida</span>
        </div>
      ),
      key: 'salida',
      width: 100,
      render: (_: any, record: any) => {
        if (record.esVirtual) {
          return <span className="text-gray-400">—</span>;
        }

        const salida = record.chequeos.find((c: any) => c.tipo === 'salida');
        if (!salida) return <span className="text-gray-400">—</span>;

        return (
          <div className="flex items-center space-x-1">
            <span className="text-gray-600">{formatTimeTo12Hour(salida.fecha)}</span>
            <span className="text-gray-400 text-xs">
              ({salida.ubicacionNombre || 'Sin ubicación'})
            </span>
          </div>
        );
      },
    },
    {
      title: 'Permiso',
      key: 'permiso',
      width: 120,
      render: (_: any, record: any) => {
        if (!record.permisoDelDia) {
          return <span className="text-gray-400">—</span>;
        }
        
        const permiso = record.permisoDelDia;
        return (
          <div className="text-xs">
            <Tag color="blue" className="text-xs">{permiso.tipo}</Tag>
            {permiso.esMedioDia && (
              <div className="mt-1">
                <Tag className="text-xs">Medio día</Tag>
              </div>
            )}
            {permiso.folio && (
              <div className="text-gray-500">#{permiso.folio}</div>
            )}
          </div>
        );
      },
    },
    {
      title: 'Comentarios',
      key: 'comentarios',
      render: (_: any, record: any) => {
        if (record.registro.comentario) {
          return (
            <Tooltip title={record.registro.comentario}>
              <div className="text-xs text-gray-600 truncate max-w-32">
                {record.registro.comentario}
              </div>
            </Tooltip>
          );
        }
        return <span className="text-gray-400">—</span>;
      },
    },
  ];

  if (!user?.esJefe && !user?.roles?.includes('jefe')) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <Alert
          message="Acceso Restringido"
          description="Esta sección está disponible únicamente para usuarios con rol de jefe."
          type="warning"
          showIcon
        />
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-gray-50 p-2 sm:p-4 lg:p-6 ${className}`}>
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-4 lg:mb-6">
          <div className="responsive-header flex flex-col lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center space-x-3 lg:space-x-4">
              <div className="flex items-center justify-center w-10 h-10 lg:w-12 lg:h-12 bg-gradient-to-r from-blue-500 to-blue-600 rounded-xl shadow-lg">
                <TeamOutlined className="text-white text-lg lg:text-xl" />
              </div>
              <div>
                <Title level={3} className="mb-0 lg:text-2xl">Asistencias de mi Equipo</Title>
                <Text type="secondary" className="text-sm lg:text-base">
                  {quincenaInfo && (
                    <>
                      {dayjs(quincenaInfo.fechaInicio).format('MMMM YYYY')} - 
                      {quincenaSeleccionada === 1 ? ' 1ra Quincena (1-15)' : ` 2da Quincena (16-${dayjs(quincenaInfo.fechaFin).date()})`}
                    </>
                  )}
                </Text>
              </div>
            </div>
            
          </div>
        </div>

        {/* Estadísticas Generales */}
        <Row gutter={[8, 8]} className="mb-4 lg:mb-6">
          <Col xs={12} sm={12} md={6}>
            <Card size="small" className="h-full mobile-stat-card">
              <Statistic
                title={<span className="text-xs lg:text-sm">Total Empleados</span>}
                value={estadisticas.totalEmpleados}
                prefix={<TeamOutlined className="text-sm lg:text-base" />}
                valueStyle={{ color: '#1890ff', fontSize: '1.5rem' }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={12} md={6}>
            <Card 
              size="small" 
              className="h-full cursor-pointer hover:shadow-md transition-shadow"
              onClick={estadisticas.totalRetardos > 0 ? handleMostrarRetardos : undefined}
            >
              <Statistic
                title={<span className="text-xs lg:text-sm">Total Retardos</span>}
                value={estadisticas.totalRetardos}
                prefix={<ClockCircleOutlined className="text-sm lg:text-base" />}
                valueStyle={{ 
                  color: estadisticas.totalRetardos > 0 ? '#faad14' : '#52c41a',
                  fontSize: '1.5rem'
                }}
              />
              {estadisticas.totalRetardos > 0 && (
                <div className="text-xs text-gray-500 mt-1">
                  Haz clic para ver detalles
                </div>
              )}
            </Card>
          </Col>
        </Row>

        {/* Filtros de Período */}
        <Card className="mb-4 lg:mb-6">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div>
              <Title level={5} className="mb-1">Filtrar Período</Title>
              <Text type="secondary" className="text-sm">
                Selecciona el año, mes y quincena para ver los registros
              </Text>
            </div>
            
            <div className="space-y-4">
              {/* Primera fila: Filtros de período */}
              <div className="quincenal-selectors flex flex-col sm:flex-row items-stretch sm:items-center">
                {/* Selector de Año */}
                <Select
                  value={anoSeleccionado}
                  onChange={handleAnoChange}
                  className="w-full sm:w-24"
                  placeholder="Año"
                >
                  {[2023, 2024, 2025, 2026].map(ano => (
                    <Option key={ano} value={ano}>{ano}</Option>
                  ))}
                </Select>

                {/* Selector de Mes */}
                <Select
                  value={mesSeleccionado}
                  onChange={handleMesChange}
                  className="w-full sm:w-32"
                  placeholder="Mes"
                >
                  <Option value={1}>Enero</Option>
                  <Option value={2}>Febrero</Option>
                  <Option value={3}>Marzo</Option>
                  <Option value={4}>Abril</Option>
                  <Option value={5}>Mayo</Option>
                  <Option value={6}>Junio</Option>
                  <Option value={7}>Julio</Option>
                  <Option value={8}>Agosto</Option>
                  <Option value={9}>Septiembre</Option>
                  <Option value={10}>Octubre</Option>
                  <Option value={11}>Noviembre</Option>
                  <Option value={12}>Diciembre</Option>
                </Select>

                {/* Selector de Quincena */}
                <Select
                  value={quincenaSeleccionada}
                  onChange={handleQuincenaChange}
                  className="w-full sm:w-40"
                  placeholder="Quincena"
                >
                  <Option value={1}>
                    1ra Quincena (1-15)
                  </Option>
                  <Option value={2}>
                    2da Quincena (16-{dayjs().year(anoSeleccionado).month(mesSeleccionado - 1).endOf('month').date()})
                  </Option>
                </Select>

                <Button
                  type="primary"
                  icon={<CalendarOutlined />}
                  onClick={irAQuincenaActual}
                  className="w-full sm:w-auto"
                  size="middle"
                >
                  <span className="hidden sm:inline">Quincena Actual</span>
                  <span className="sm:hidden">Actual</span>
                </Button>
              </div>

            </div>
          </div>
        </Card>

        {/* Tabla Detallada de Asistencias - Desktop */}
        <div className="hidden lg:block">
          <Card title="Control de Asistencias del Equipo" className="shadow-sm">
            <Spin spinning={loading}>
              {asistenciasEquipo.length === 0 && !loading ? (
                <Empty
                  description="No se encontraron empleados a tu cargo"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                />
              ) : (
                <Table
                  columns={columns}
                  dataSource={crearDatosTablaDetallada()}
                  rowKey={(record) => record.key}
                  pagination={{
                    pageSize: 15,
                    showSizeChanger: true,
                    showQuickJumper: true,
                    showTotal: (total, range) => 
                      `${range[0]}-${range[1]} de ${total} registros`,
                  }}
                  scroll={{ x: 1000 }}
                  size="small"
                />
              )}
            </Spin>
          </Card>
        </div>

        {/* Vista de Tarjetas Detalladas - Mobile/Tablet */}
        <div className="block lg:hidden">
          <Card title="Control de Asistencias del Equipo" className="shadow-sm">
            <Spin spinning={loading}>
              {asistenciasEquipo.length === 0 && !loading ? (
                <Empty
                  description="No se encontraron empleados a tu cargo"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                />
              ) : (
                <div className="space-y-3 fade-in">
                  {crearDatosTablaDetallada().map((registro) => (
                    <Card
                      key={registro.key}
                      size="small"
                      className="mobile-employee-card border border-gray-200"
                    >
                      <div className="space-y-3">
                        {/* Header del registro */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <UserAvatar
                              photoUrl={registro.empleado.photoUrl || null}
                              nombre={registro.empleado.nombre}
                              email={registro.empleado.email || ''}
                              size={32}
                              shape="circle"
                            />
                            <div>
                              <div className="font-medium text-sm">{registro.empleado.nombre}</div>
                              <div className="text-xs text-gray-500">{registro.empleado.areaDireccion}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-medium text-sm">{dayjs(registro.fecha).format('DD/MM/YYYY')}</div>
                            <div className="text-xs text-gray-500">{dayjs(registro.fecha).format('dddd')}</div>
                          </div>
                        </div>

                        {/* Detalles de asistencia */}
                        <div className="grid grid-cols-4 gap-2 text-xs">
                          {/* Entrada */}
                          <div className="text-center p-2 bg-gray-50 rounded">
                            <div className="font-medium text-gray-600 mb-1">Entrada</div>
                            {registro.esVirtual ? (
                              <span className="text-purple-600">Con permiso</span>
                            ) : (
                              (() => {
                                if (!registro.registro || !registro.fecha) {
                                  return <span className="text-gray-400">—</span>;
                                }
                                
                                const hora = dayjs(registro.fecha).hour();
                                const esRetardo = hora >= 9;
                                
                                return (
                                  <div>
                                    <div className="text-gray-600">
                                      {formatTimeTo12Hour(registro.fecha)}
                                    </div>
                                    {esRetardo && (
                                      <Tag color="orange" className="text-xs mt-1">Retardo</Tag>
                                    )}
                                  </div>
                                );
                              })()
                            )}
                          </div>

                          {/* Inicio Comida */}
                          <div className="text-center p-2 bg-gray-50 rounded">
                            <div className="font-medium text-gray-600 mb-1">Inicio Comida</div>
                            {registro.esVirtual ? (
                              <span className="text-gray-400">—</span>
                            ) : (
                              (() => {
                                const inicioComida = registro.chequeos.find((c: any) => c.tipo === 'inicioComida');
                                if (!inicioComida) return <span className="text-gray-400">—</span>;
                                
                                return (
                                  <div className="text-gray-600">
                                    {formatTimeTo12Hour(inicioComida.fecha)}
                                  </div>
                                );
                              })()
                            )}
                          </div>

                          {/* Fin Comida */}
                          <div className="text-center p-2 bg-gray-50 rounded">
                            <div className="font-medium text-gray-600 mb-1">Fin Comida</div>
                            {registro.esVirtual ? (
                              <span className="text-gray-400">—</span>
                            ) : (
                              (() => {
                                const finComida = registro.chequeos.find((c: any) => c.tipo === 'finComida');
                                if (!finComida) return <span className="text-gray-400">—</span>;
                                
                                return (
                                  <div className="text-gray-600">
                                    {formatTimeTo12Hour(finComida.fecha)}
                                  </div>
                                );
                              })()
                            )}
                          </div>

                          {/* Salida */}
                          <div className="text-center p-2 bg-gray-50 rounded">
                            <div className="font-medium text-gray-600 mb-1">Salida</div>
                            {registro.esVirtual ? (
                              <span className="text-gray-400">—</span>
                            ) : (
                              (() => {
                                const salida = registro.chequeos.find((c: any) => c.tipo === 'salida');
                                if (!salida) return <span className="text-gray-400">—</span>;
                                
                                return (
                                  <div className="text-blue-600">
                                    {formatTimeTo12Hour(salida.fecha)}
                                  </div>
                                );
                              })()
                            )}
                          </div>
                        </div>

                        {/* Permisos y comentarios */}
                        {(registro.permisoDelDia || registro.registro.comentario) && (
                          <div className="border-t pt-2">
                            {registro.permisoDelDia && (
                              <div className="mb-2">
                                <Tag color="blue" className="text-xs">{registro.permisoDelDia.tipo}</Tag>
                                {registro.permisoDelDia.esMedioDia && (
                                  <Tag className="text-xs ml-1">Medio día</Tag>
                                )}
                                {registro.permisoDelDia.folio && (
                                  <span className="text-gray-500 text-xs ml-2">#{registro.permisoDelDia.folio}</span>
                                )}
                              </div>
                            )}
                            {registro.registro.comentario && (
                              <div className="text-xs text-gray-600 italic">
                                {registro.registro.comentario}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </Spin>
          </Card>
        </div>

      </div>

      {/* Modal de Detalles de Retardos */}
      <Modal
        title={
          <div className="flex items-center space-x-2">
            <ClockCircleOutlined className="text-orange-500" />
            <span>Detalle de Retardos - {quincenaSeleccionada === 1 ? '1ra' : '2da'} Quincena {mesSeleccionado}/{anoSeleccionado}</span>
          </div>
        }
        open={showRetardosModal}
        onCancel={() => setShowRetardosModal(false)}
        width={800}
        footer={[
          <Button key="close" onClick={() => setShowRetardosModal(false)}>
            Cerrar
          </Button>
        ]}
      >
        <div className="space-y-4">
          {obtenerDetallesRetardos().length === 0 ? (
            <Empty 
              description="No hay retardos en este período"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : (
            <div className="space-y-3">
              {obtenerDetallesRetardos().map((retardo, index) => (
                <div key={index} className="border rounded-lg p-4 bg-orange-50">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <UserAvatar
                        photoUrl={retardo.empleado.photoUrl || null}
                        nombre={retardo.empleado.nombre}
                        email={retardo.empleado.email || ''}
                        size={40}
                        shape="circle"
                      />
                      <div>
                        <div className="font-medium text-gray-800">
                          {retardo.empleado.nombre}
                        </div>
                        <div className="text-sm text-gray-500">
                          {retardo.empleado.areaDireccion}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-medium text-orange-600">
                        {formatTimeTo12Hour(retardo.horaEntrada)}
                      </div>
                      <div className="text-sm text-gray-500">
                        {dayjs(retardo.fecha).format('DD/MM/YYYY - dddd')}
                      </div>
                      <Tag color="orange" className="mt-1">
                        Retardo
                      </Tag>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

    </div>
  );
};

export default AsistenciasEquipo;
