// src/components/pages/VacationManagement.tsx
import React, { useState, useEffect } from 'react';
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
  notification,
  Badge,
  DatePicker,
  Statistic,
  List,
  Empty,
  Select,
  TextArea,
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
  CalculatorOutlined,
  UserOutlined,
  GiftOutlined,
  HistoryOutlined,
  FileTextOutlined,
  CheckCircleOutlined,
  WarningOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';
import { db, collection, addDoc, updateDoc, deleteDoc, doc, query, where, getDocs } from '../../services/firebaseConfig';
import UserAvatar from '../../components/cards/UserAvatar';

const { Title, Text } = Typography;
const { Option } = Select;
const { RangePicker } = DatePicker;

interface RegistroVacacion {
  id?: string;
  userId: string;
  fechaInicio: Date;
  fechaFin: Date;
  diasTomados: number;
  tipo: 'vacaciones';
  observaciones?: string;
  createdAt: Date;
  status: 'aprobado' | 'pendiente' | 'rechazado';
  aprobadoPor?: string;
}

interface VacationStats {
  totalVacacionesDisponibles: number;
  totalVacacionesTomadas: number;
  vacacionesPendientes: number;
  empleadosConVacacionesVenciendo: number;
}

const VacationManagement: React.FC = () => {
  const { allUsers, loading } = useUsersManagement();
  
  // Estados principales
  const [vacationRecords, setVacationRecords] = useState<RegistroVacacion[]>([]);
  const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'add-vacation' | 'edit-seniority' | 'view-history'>('add-vacation');
  const [loading_vacation, setLoadingVacation] = useState(false);
  const [filtroVacaciones, setFiltroVacaciones] = useState<'todos' | 'vencen_pronto' | 'disponibles' | 'sin_tomar'>('todos');
  
  // Forms
  const [vacationForm] = Form.useForm();
  const [seniorityForm] = Form.useForm();
  
  // Estadísticas
  const [vacationStats, setVacationStats] = useState<VacationStats>({
    totalVacacionesDisponibles: 0,
    totalVacacionesTomadas: 0,
    vacacionesPendientes: 0,
    empleadosConVacacionesVenciendo: 0
  });

  // Cargar registros de vacaciones al montar
  useEffect(() => {
    loadVacationRecords();
  }, []);

  // Calcular estadísticas cuando cambien datos
  useEffect(() => {
    calculateVacationStats();
  }, [allUsers, vacationRecords]);

  const loadVacationRecords = async () => {
    try {
      const q = query(collection(db, 'registrosVacaciones'));
      const querySnapshot = await getDocs(q);
      const records: RegistroVacacion[] = [];
      
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        records.push({
          id: doc.id,
          ...data,
          fechaInicio: data.fechaInicio.toDate(),
          fechaFin: data.fechaFin.toDate(),
          createdAt: data.createdAt.toDate(),
        } as RegistroVacacion);
      });
      
      setVacationRecords(records);
    } catch (error) {
      console.error('Error loading vacation records:', error);
    }
  };

  const calculateVacationStats = () => {
    let totalDisponibles = 0;
    let totalTomadas = 0;
    let pendientes = 0;
    let venciendo = 0;

    allUsers.forEach(user => {
      const corresponden = calcularDiasVacaciones(user.fechaIngreso);
      const tomadas = calcularVacacionesTomadas(user.id);
      const disponibles = corresponden - tomadas;
      
      totalDisponibles += disponibles;
      totalTomadas += tomadas;
      
      if (disponibles > 0) {
        pendientes++;
        
        // Verificar si vencen en los próximos 30 días
        const fechaVencimiento = calcularFechaVencimientoVacaciones(user.fechaIngreso);
        const diasParaVencer = dayjs(fechaVencimiento).diff(dayjs(), 'days');
        if (diasParaVencer <= 30) {
          venciendo++;
        }
      }
    });

    setVacationStats({
      totalVacacionesDisponibles: totalDisponibles,
      totalVacacionesTomadas: totalTomadas,
      vacacionesPendientes: pendientes,
      empleadosConVacacionesVenciendo: venciendo
    });
  };

  // Funciones de cálculo de vacaciones
  const calcularAntiguedad = (fechaIngreso: any) => {
    if (!fechaIngreso) return { años: 0, meses: 0, dias: 0 };
    
    const fecha = dayjs(
      typeof fechaIngreso === 'object' && 'toDate' in fechaIngreso
        ? fechaIngreso.toDate()
        : fechaIngreso
    );
    
    const hoy = dayjs();
    const años = hoy.diff(fecha, 'years');
    const meses = hoy.diff(fecha.add(años, 'years'), 'months');
    const dias = hoy.diff(fecha.add(años, 'years').add(meses, 'months'), 'days');
    
    return { años, meses, dias };
  };

  const calcularDiasVacaciones = (fechaIngreso: any) => {
    const { años } = calcularAntiguedad(fechaIngreso);
    
    if (años < 1) return 0;
    if (años === 1) return 12;
    if (años === 2) return 14;
    if (años === 3) return 16;
    if (años === 4) return 18;
    if (años >= 5 && años <= 9) return 20;
    if (años >= 10 && años <= 14) return 22;
    if (años >= 15 && años <= 19) return 24;
    if (años >= 20 && años <= 24) return 26;
    if (años >= 25 && años <= 29) return 28;
    return 28 + (Math.floor((años - 25) / 5) * 2);
  };

  const calcularVacacionesTomadas = (userId: string) => {
    const currentYear = dayjs().year();
    return vacationRecords
      .filter(record => 
        record.userId === userId && 
        dayjs(record.fechaInicio).year() === currentYear &&
        record.status === 'aprobado'
      )
      .reduce((total, record) => total + record.diasTomados, 0);
  };

  const calcularFechaVencimientoVacaciones = (fechaIngreso: any) => {
    if (!fechaIngreso) return dayjs().add(1, 'year');
    
    const fecha = dayjs(
      typeof fechaIngreso === 'object' && 'toDate' in fechaIngreso
        ? fechaIngreso.toDate()
        : fechaIngreso
    );
    
    const proximoAniversario = fecha.add(1, 'year');
    return proximoAniversario.add(1, 'year');
  };

  const getUltimoRegistroVacaciones = (userId: string) => {
    const userRecords = vacationRecords
      .filter(record => record.userId === userId && record.status === 'aprobado')
      .sort((a, b) => dayjs(b.fechaFin).unix() - dayjs(a.fechaFin).unix());
    
    return userRecords[0] || null;
  };

  // Handlers para modales y acciones
  const handleAddVacation = async (values: any) => {
    if (!selectedUser) return;
    
    setLoadingVacation(true);
    try {
      const [fechaInicio, fechaFin] = values.fechas;
      const diasTomados = fechaFin.diff(fechaInicio, 'days') + 1;
      
      const newRecord: Omit<RegistroVacacion, 'id'> = {
        userId: selectedUser.id,
        fechaInicio: fechaInicio.toDate(),
        fechaFin: fechaFin.toDate(),
        diasTomados,
        tipo: 'vacaciones',
        observaciones: values.observaciones || '',
        createdAt: new Date(),
        status: 'aprobado' // Por ahora siempre aprobado
      };

      await addDoc(collection(db, 'registrosVacaciones'), newRecord);
      
      notification.success({
        message: 'Vacaciones registradas',
        description: `${diasTomados} días de vacaciones registrados para ${selectedUser.nombre}`
      });

      setIsModalVisible(false);
      vacationForm.resetFields();
      await loadVacationRecords();
      
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudieron registrar las vacaciones'
      });
    } finally {
      setLoadingVacation(false);
    }
  };

  const handleUpdateSeniority = async (values: any) => {
    if (!selectedUser) return;
    
    setLoadingVacation(true);
    try {
      await updateDoc(doc(db, 'usuarios', selectedUser.id), {
        fechaIngreso: values.fechaIngreso.toDate(),
        updatedAt: new Date()
      });

      notification.success({
        message: 'Fecha de ingreso actualizada',
        description: `La antigüedad de ${selectedUser.nombre} ha sido actualizada`
      });

      setIsModalVisible(false);
      seniorityForm.resetFields();
      
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo actualizar la fecha de ingreso'
      });
    } finally {
      setLoadingVacation(false);
    }
  };

  // Columnas para la tabla principal
  const vacationColumns = [
    {
      title: 'Empleado',
      key: 'empleado',
      width: 250,
      fixed: 'left' as const,
      render: (record: UserWithPuesto) => (
        <div className="flex items-center space-x-3">
          <UserAvatar
            photoUrl={record.photoUrl}
            nombre={record.nombre}
            size={40}
          />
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
      width: 120,
      render: (record: UserWithPuesto) => {
        const antiguedad = calcularAntiguedad(record.fechaIngreso);
        return (
          <div>
            <Text strong>{antiguedad.años}</Text>
            <Text type="secondary"> años</Text>
            <br />
            <Text type="secondary" className="text-xs">
              {antiguedad.meses} meses
            </Text>
          </div>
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
            const diasCorresponden = calcularDiasVacaciones(record.fechaIngreso);
            return (
              <Tag color="blue" className="text-center">
                {diasCorresponden} días
              </Tag>
            );
          },
        },
        {
          title: 'Tomadas',
          key: 'vacaciones_tomadas',
          width: 100,
          render: (record: UserWithPuesto) => {
            const diasTomadas = calcularVacacionesTomadas(record.id);
            return (
              <Tag color={diasTomadas > 0 ? 'orange' : 'default'}>
                {diasTomadas} días
              </Tag>
            );
          },
        },
        {
          title: 'Disponibles',
          key: 'vacaciones_disponibles',
          width: 100,
          render: (record: UserWithPuesto) => {
            const corresponden = calcularDiasVacaciones(record.fechaIngreso);
            const tomadas = calcularVacacionesTomadas(record.id);
            const disponibles = corresponden - tomadas;
            return (
              <Tag color={disponibles > 0 ? 'green' : disponibles === 0 ? 'gold' : 'red'}>
                {disponibles} días
              </Tag>
            );
          },
        },
      ],
    },
    {
      title: 'Fecha Vencimiento',
      key: 'fecha_vencimiento',
      width: 130,
      render: (record: UserWithPuesto) => {
        const fechaVencimiento = calcularFechaVencimientoVacaciones(record.fechaIngreso);
        const diasParaVencer = dayjs(fechaVencimiento).diff(dayjs(), 'days');
        return (
          <div>
            <div className="text-sm">{dayjs(fechaVencimiento).format('DD/MM/YYYY')}</div>
            <Text type="secondary" className="text-xs">
              {diasParaVencer > 0 ? `${diasParaVencer} días` : 'Vencidas'}
            </Text>
          </div>
        );
      },
    },
    {
      title: 'Último Período',
      key: 'ultimo_periodo',
      width: 150,
      render: (record: UserWithPuesto) => {
        const ultimoRegistro = getUltimoRegistroVacaciones(record.id);
        return ultimoRegistro ? (
          <div>
            <div>{dayjs(ultimoRegistro.fechaInicio).format('DD/MM/YYYY')}</div>
            <Text type="secondary" className="text-xs">
              {ultimoRegistro.diasTomados} días
            </Text>
          </div>
        ) : (
          <Tag color="default">Sin registro</Tag>
        );
      },
    },
    {
      title: 'Estado',
      key: 'estado_vacaciones',
      width: 120,
      render: (record: UserWithPuesto) => {
        const corresponden = calcularDiasVacaciones(record.fechaIngreso);
        const tomadas = calcularVacacionesTomadas(record.id);
        const disponibles = corresponden - tomadas;
        const fechaVencimiento = calcularFechaVencimientoVacaciones(record.fechaIngreso);
        const diasParaVencer = dayjs(fechaVencimiento).diff(dayjs(), 'days');
        
        if (disponibles === 0) {
          return <Tag color="gold">Completas</Tag>;
        }
        if (diasParaVencer <= 30 && disponibles > 0) {
          return <Tag color="red">Vencen Pronto</Tag>;
        }
        if (disponibles > 0) {
          return <Tag color="green">Disponibles</Tag>;
        }
        return <Tag color="default">N/A</Tag>;
      },
    },
    {
      title: 'Acciones',
      key: 'actions',
      width: 200,
      fixed: 'right' as const,
      render: (record: UserWithPuesto) => (
        <Space size="small">
          <Button
            size="small"
            icon={<PlusOutlined />}
            onClick={() => {
              setSelectedUser(record);
              setModalType('add-vacation');
              setIsModalVisible(true);
            }}
            title="Registrar vacaciones"
          >
            Agregar
          </Button>
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => {
              setSelectedUser(record);
              setModalType('view-history');
              setIsModalVisible(true);
            }}
            title="Ver historial"
          >
            Historial
          </Button>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => {
              setSelectedUser(record);
              setModalType('edit-seniority');
              seniorityForm.setFieldsValue({
                fechaIngreso: record.fechaIngreso 
                  ? dayjs(typeof record.fechaIngreso === 'object' && 'toDate' in record.fechaIngreso
                      ? record.fechaIngreso.toDate()
                      : record.fechaIngreso)
                  : null
              });
              setIsModalVisible(true);
            }}
            title="Editar antigüedad"
          >
            Editar
          </Button>
        </Space>
      ),
    },
  ];

  // Filtrar usuarios según el filtro seleccionado
  const getFilteredUsers = () => {
    switch (filtroVacaciones) {
      case 'vencen_pronto':
        return allUsers.filter(user => {
          const disponibles = calcularDiasVacaciones(user.fechaIngreso) - calcularVacacionesTomadas(user.id);
          const fechaVencimiento = calcularFechaVencimientoVacaciones(user.fechaIngreso);
          const diasParaVencer = dayjs(fechaVencimiento).diff(dayjs(), 'days');
          return disponibles > 0 && diasParaVencer <= 30;
        });
      case 'disponibles':
        return allUsers.filter(user => {
          const disponibles = calcularDiasVacaciones(user.fechaIngreso) - calcularVacacionesTomadas(user.id);
          return disponibles > 0;
        });
      case 'sin_tomar':
        return allUsers.filter(user => calcularVacacionesTomadas(user.id) === 0);
      default:
        return allUsers;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <Text strong className="text-lg">Gestión de Vacaciones</Text>
        <Space>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setSelectedUser(null);
              setModalType('add-vacation');
              setIsModalVisible(true);
            }}
          >
            Registrar Vacaciones
          </Button>
          <Button
            icon={<CalculatorOutlined />}
            onClick={() => {
              setSelectedUser(null);
              setModalType('edit-seniority');
              setIsModalVisible(true);
            }}
          >
            Gestionar Antigüedad
          </Button>
        </Space>
      </div>

      {/* Estadísticas de vacaciones */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} md={8}>
          <Card size="small">
            <Statistic
              title="Vacaciones Disponibles"
              value={vacationStats.totalVacacionesDisponibles}
              prefix={<CalendarOutlined />}
              suffix="días"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Card size="small">
            <Statistic
              title="Vacaciones Tomadas"
              value={vacationStats.totalVacacionesTomadas}
              prefix={<ClockCircleOutlined />}
              suffix="días"
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Card size="small">
            <Statistic
              title="Empleados con Vacaciones Pendientes"
              value={vacationStats.vacacionesPendientes}
              prefix={<ExclamationCircleOutlined />}
              suffix="empleados"
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Alertas */}
      {vacationStats.empleadosConVacacionesVenciendo > 0 && (
        <Alert
          message={`${vacationStats.empleadosConVacacionesVenciendo} empleados con vacaciones por vencer`}
          description="Hay empleados con vacaciones que vencen en los próximos 30 días"
          type="warning"
          showIcon
          closable
        />
      )}

      {/* Filtros rápidos */}
      <Card title="Filtros Rápidos" size="small">
        <Space wrap>
          <Button 
            type={filtroVacaciones === 'vencen_pronto' ? 'primary' : 'default'}
            onClick={() => setFiltroVacaciones('vencen_pronto')}
            icon={<WarningOutlined />}
          >
            Vencen Pronto
          </Button>
          <Button 
            type={filtroVacaciones === 'disponibles' ? 'primary' : 'default'}
            onClick={() => setFiltroVacaciones('disponibles')}
            icon={<CheckCircleOutlined />}
          >
            Con Días Disponibles
          </Button>
          <Button 
            type={filtroVacaciones === 'sin_tomar' ? 'primary' : 'default'}
            onClick={() => setFiltroVacaciones('sin_tomar')}
            icon={<UserOutlined />}
          >
            Sin Vacaciones Este Año
          </Button>
          <Button 
            type={filtroVacaciones === 'todos' ? 'primary' : 'default'}
            onClick={() => setFiltroVacaciones('todos')}
          >
            Todos
          </Button>
        </Space>
      </Card>

      {/* Tabla principal */}
      <Card title="Estado de Vacaciones por Empleado">
        <Table
          columns={vacationColumns}
          dataSource={getFilteredUsers()}
          rowKey="id"
          loading={loading}
          scroll={{ x: 1600 }}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} empleados`
          }}
        />
      </Card>

      {/* Modal para agregar vacaciones */}
      <Modal
        title={
          <span>
            <PlusOutlined /> Registrar Vacaciones - {selectedUser?.nombre}
          </span>
        }
        open={isModalVisible && modalType === 'add-vacation'}
        onCancel={() => setIsModalVisible(false)}
        footer={null}
        width={600}
      >
        <Form form={vacationForm} onFinish={handleAddVacation} layout="vertical">
          {selectedUser && (
            <Alert
              message="Información del empleado"
              description={
                <div className="mt-2 space-y-2">
                  <div>
                    <Text strong>Días que corresponden: </Text>
                    <Tag color="blue">{calcularDiasVacaciones(selectedUser.fechaIngreso)} días</Tag>
                  </div>
                  <div>
                    <Text strong>Días tomados este año: </Text>
                    <Tag color="orange">{calcularVacacionesTomadas(selectedUser.id)} días</Tag>
                  </div>
                  <div>
                    <Text strong>Días disponibles: </Text>
                    <Tag color="green">
                      {calcularDiasVacaciones(selectedUser.fechaIngreso) - calcularVacacionesTomadas(selectedUser.id)} días
                    </Tag>
                  </div>
                </div>
              }
              type="info"
              showIcon
              className="mb-4"
            />
          )}
          
          <Form.Item
            name="fechas"
            label="Período de Vacaciones"
            rules={[{ required: true, message: 'Selecciona el período de vacaciones' }]}
          >
            <RangePicker
              placeholder={['Fecha inicio', 'Fecha fin']}
              format="DD/MM/YYYY"
              className="w-full"
            />
          </Form.Item>

          <Form.Item
            name="observaciones"
            label="Observaciones (Opcional)"
          >
            <TextArea
              rows={3}
              placeholder="Observaciones adicionales sobre las vacaciones..."
            />
          </Form.Item>

          <div className="flex justify-end space-x-2">
            <Button onClick={() => setIsModalVisible(false)}>
              Cancelar
            </Button>
            <Button type="primary" htmlType="submit" loading={loading_vacation}>
              Registrar Vacaciones
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Modal para editar antigüedad */}
      <Modal
        title={
          <span>
            <EditOutlined /> Editar Antigüedad - {selectedUser?.nombre}
          </span>
        }
        open={isModalVisible && modalType === 'edit-seniority'}
        onCancel={() => setIsModalVisible(false)}
        footer={null}
        width={500}
      >
        <Form form={seniorityForm} onFinish={handleUpdateSeniority} layout="vertical">
          <Alert
            message="Actualizar Fecha de Ingreso"
            description="Cambiar la fecha de ingreso afectará el cálculo de días de vacaciones correspondientes"
            type="warning"
            showIcon
            className="mb-4"
          />
          
          <Form.Item
            name="fechaIngreso"
            label="Fecha de Ingreso"
            rules={[{ required: true, message: 'Selecciona la fecha de ingreso' }]}
          >
            <DatePicker
              placeholder="Fecha de ingreso"
              format="DD/MM/YYYY"
              className="w-full"
              disabledDate={(current) => current && current > dayjs().endOf('day')}
            />
          </Form.Item>

          <div className="flex justify-end space-x-2">
            <Button onClick={() => setIsModalVisible(false)}>
              Cancelar
            </Button>
            <Button type="primary" htmlType="submit" loading={loading_vacation}>
              Actualizar Antigüedad
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Modal para ver historial */}
      <Modal
        title={
          <span>
            <HistoryOutlined /> Historial de Vacaciones - {selectedUser?.nombre}
          </span>
        }
        open={isModalVisible && modalType === 'view-history'}
        onCancel={() => setIsModalVisible(false)}
        footer={null}
        width={800}
      >
        {selectedUser && (
          <div className="space-y-4">
            {/* Resumen del empleado */}
            <Card size="small">
              <Row gutter={16}>
                <Col span={8}>
                  <Statistic
                    title="Antigüedad"
                    value={calcularAntiguedad(selectedUser.fechaIngreso).años}
                    suffix="años"
                  />
                </Col>
                <Col span={8}>
                  <Statistic
                    title="Días Corresponden"
                    value={calcularDiasVacaciones(selectedUser.fechaIngreso)}
                    suffix="días"
                  />
                </Col>
                <Col span={8}>
                  <Statistic
                    title="Días Disponibles"
                    value={calcularDiasVacaciones(selectedUser.fechaIngreso) - calcularVacacionesTomadas(selectedUser.id)}
                    suffix="días"
                  />
                </Col>
              </Row>
            </Card>

            {/* Lista de registros */}
            <List
              header={<div>Registros de Vacaciones</div>}
              dataSource={vacationRecords.filter(record => record.userId === selectedUser.id)}
              renderItem={(record) => (
                <List.Item
                  actions={[
                    <Button key="edit" size="small" icon={<EditOutlined />}>
                      Editar
                    </Button>,
                    <Popconfirm
                      key="delete"
                      title="¿Eliminar este registro?"
                      onConfirm={() => {/* TODO: implementar */}}
                    >
                      <Button size="small" danger icon={<DeleteOutlined />}>
                        Eliminar
                      </Button>
                    </Popconfirm>
                  ]}
                >
                  <List.Item.Meta
                    avatar={<CalendarOutlined style={{ fontSize: 20, color: '#1890ff' }} />}
                    title={
                      <div className="flex items-center space-x-2">
                        <span>{dayjs(record.fechaInicio).format('DD/MM/YYYY')} - {dayjs(record.fechaFin).format('DD/MM/YYYY')}</span>
                        <Tag color="blue">{record.diasTomados} días</Tag>
                        <Tag color={
                          record.status === 'aprobado' ? 'green' : 
                          record.status === 'pendiente' ? 'orange' : 'red'
                        }>
                          {record.status.toUpperCase()}
                        </Tag>
                      </div>
                    }
                    description={
                      <div>
                        {record.observaciones && (
                          <Text type="secondary">{record.observaciones}</Text>
                        )}
                        <br />
                        <Text type="secondary" className="text-xs">
                          Registrado: {dayjs(record.createdAt).format('DD/MM/YYYY HH:mm')}
                        </Text>
                      </div>
                    }
                  />
                </List.Item>
              )}
            />
          </div>
        )}
      </Modal>
    </div>
  );
};

export default VacationManagement;