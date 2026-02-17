import React, { useState, useMemo } from 'react';

import {
  Card,
  Table,
  Typography,
  Tag,
  Select,
  Button,
  Tooltip,
  Modal,
  message,
} from 'antd';
import { EditOutlined, EyeOutlined, FilterOutlined } from '@ant-design/icons';

import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { useUsersManagement, UserWithPuesto } from '../../hooks/useUsers';
import UserAvatar from '../../components/cards/UserAvatar';
import UserSearch from '../../components/common/UserSearch';
import EditSeniorityModal from './EditSeniorityModal';
import { vacationService } from '../../services/vacationService';
import { DatosVacaciones } from '../../types/Vacaciones';

import { solicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';
import { CONFIGURACION_TIPOS_SOLICITUD, SolicitudVacacionPermiso } from '../../types/SolicitudVacacionesPermisos';

// Habilitar el plugin para parsear formatos personalizados
dayjs.extend(customParseFormat);

const { Text } = Typography;
const { Option } = Select;

// Interfaces para mejor tipado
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
  const [selectedUser, setSelectedUser] = useState<UserWithPuesto | null>(null);
  const [isSeniorityModalVisible, setIsSeniorityModalVisible] = useState(false);
  const [isSolicitudesModalVisible, setIsSolicitudesModalVisible] = useState(false);
  const [selectedUserSolicitudes, setSelectedUserSolicitudes] = useState<UserWithPuesto | null>(null);
  const [loadingSolicitudes, setLoadingSolicitudes] = useState(false);
  const [downloadingReport, setDownloadingReport] = useState(false);
  const [solicitudesUsuario, setSolicitudesUsuario] = useState<SolicitudVacacionPermiso[]>([]);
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
          (allUsers as UserWithPuesto[]).filter((u) => !u?.disabled).map(async (u) => {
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
    return (allUsers as UserWithPuesto[]).filter((u) => !u?.disabled).map(user => {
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

  const handleEditSeniority = (user: UserWithPuesto) => {
    setSelectedUser(user);
    setIsSeniorityModalVisible(true);
  };

  const handleVerSolicitudes = async (user: UserWithPuesto) => {
    if (!user?.id) return;
    setSelectedUserSolicitudes(user);
    setIsSolicitudesModalVisible(true);
    setLoadingSolicitudes(true);
    try {
      const solicitudes = await solicitudVacacionesPermisosService.getSolicitudesUsuario(user.id);
      setSolicitudesUsuario(solicitudes);
    } catch (error) {
      console.error('Error al cargar solicitudes del usuario:', error);
      message.error('No se pudieron cargar las solicitudes del usuario');
      setSolicitudesUsuario([]);
    } finally {
      setLoadingSolicitudes(false);
    }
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
    let filtered = processedUsers.filter((u) => !u?.disabled);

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

  const escapeCsvValue = (value: unknown): string => {
    const s = String(value ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const handleDownloadReporteVacaciones = async () => {
    try {
      setDownloadingReport(true);
      const rows = getFilteredUsers();

      const header = [
        'Empleado',
        'Fecha de ingreso',
        'Año de ingreso',
        'Año(s) de antigüedad',
        'Tiempo en la empresa',
        'Vacaciones disponibles',
        'Vacaciones vencidas',
      ];

      const lines: string[] = [];
      lines.push(header.map(escapeCsvValue).join(','));

      rows.forEach((r) => {
        const ingreso = r.fechaIngreso ? toDayjs(r.fechaIngreso as any) : null;
        const fechaIngreso = ingreso?.isValid() ? ingreso.format('YYYY-MM-DD') : '';
        const anioIngreso = ingreso?.isValid() ? ingreso.year() : '';

        const antiguedadAnios = typeof r?.antiguedad?.años === 'number' ? r.antiguedad.años : '';
        const antiguedadTexto = r?.antiguedad
          ? `${r.antiguedad.años} año${r.antiguedad.años !== 1 ? 's' : ''}, ${r.antiguedad.meses} mes${r.antiguedad.meses !== 1 ? 'es' : ''}, ${r.antiguedad.dias} día${r.antiguedad.dias !== 1 ? 's' : ''}`
          : '';

        const disponibles = r.diasVacacionesDisponibles ?? 0;
        const vencidas = r.diasVencidas ?? 0;

        lines.push(
          [
            r.nombre,
            fechaIngreso,
            anioIngreso,
            antiguedadAnios,
            antiguedadTexto,
            disponibles,
            vencidas,
          ]
            .map(escapeCsvValue)
            .join(','),
        );
      });

      const csvContent = `\uFEFF${lines.join('\n')}`;
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);

      const now = dayjs();
      const filename = `reporte_vacaciones_${now.format('YYYY-MM-DD_HH-mm')}.csv`;

      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      message.success('Reporte descargado');
    } catch (e) {
      console.error('Error al descargar reporte de vacaciones:', e);
      message.error('No se pudo descargar el reporte');
    } finally {
      setDownloadingReport(false);
    }
  };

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
      title: 'Ver todas las solicitudes del usuario',
      key: 'solicitudes',
      width: 200,
      render: (record: UserVacationData) => (
        <Button
          size="small"
          icon={<EyeOutlined />}
          onClick={() => handleVerSolicitudes(record)}
          title="Ver todas las solicitudes del usuario"
        >
          Ver solicitudes
        </Button>
      ),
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

        <Button
          type="primary"
          onClick={handleDownloadReporteVacaciones}
          loading={downloadingReport}
          disabled={usersLoading || loadingDatosVac}
        >
          Descargar reporte de vacaciones
        </Button>

      </div>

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

      <Modal
        open={isSolicitudesModalVisible}
        title={selectedUserSolicitudes ? `Solicitudes - ${selectedUserSolicitudes.nombre}` : 'Solicitudes'}
        onCancel={() => {
          setIsSolicitudesModalVisible(false);
          setSelectedUserSolicitudes(null);
          setSolicitudesUsuario([]);
        }}
        footer={null}
        width={980}
      >
        <Table
          size="small"
          rowKey="id"
          loading={loadingSolicitudes}
          dataSource={solicitudesUsuario}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} solicitudes`,
          }}
          columns={[
            {
              title: 'Folio',
              dataIndex: 'folio',
              key: 'folio',
              width: 120,
              render: (folio: string) => <Text className="text-xs">{folio || '-'}</Text>,
            },
            {
              title: 'Tipo',
              dataIndex: 'tipo',
              key: 'tipo',
              width: 150,
              render: (tipo: any) => {
                const cfg = (CONFIGURACION_TIPOS_SOLICITUD as any)[tipo];
                const nombre = cfg?.nombre ?? String(tipo ?? '-');
                const color = cfg?.color ?? 'default';
                return <Tag color={color}>{nombre}</Tag>;
              },
            },
            {
              title: 'Fechas',
              key: 'fechas',
              width: 250,
              render: (r: SolicitudVacacionPermiso) => {
                const diasInd = (r.diasIndividuales ?? []).filter(Boolean);
                if (diasInd.length > 0) {
                  return <Text className="text-xs">{diasInd.length} día(s) individuales</Text>;
                }
                const ini = r.fechaInicio ? dayjs(r.fechaInicio).format('DD/MM/YYYY') : '-';
                const fin = r.fechaFin ? dayjs(r.fechaFin).format('DD/MM/YYYY') : '-';
                return <Text className="text-xs">{ini} - {fin}</Text>;
              },
            },
            {
              title: 'Días',
              dataIndex: 'diasSolicitados',
              key: 'diasSolicitados',
              width: 90,
              render: (dias: number) => <Text className="text-xs">{typeof dias === 'number' ? dias : '-'}</Text>,
            },
            {
              title: 'Estado',
              dataIndex: 'estado',
              key: 'estado',
              width: 120,
              render: (estado: any) => {
                const e = String(estado ?? '').toUpperCase();
                const color = e === 'APROBADA' ? 'green' : e === 'RECHAZADA' ? 'red' : e === 'CANCELADA' ? 'default' : 'orange';
                return <Tag color={color}>{e || '-'}</Tag>;
              },
            },
            {
              title: 'Solicitada',
              dataIndex: 'fechaSolicitud',
              key: 'fechaSolicitud',
              width: 130,
              render: (d: Date) => <Text className="text-xs">{d ? dayjs(d).format('DD/MM/YYYY') : '-'}</Text>,
            },
          ]}
        />
      </Modal>
    </div>
  );
};

export default VacationManagement;