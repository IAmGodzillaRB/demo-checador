import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, Empty, message, Modal, Space, Table, Tag, Typography } from 'antd';
import { CheckCircleOutlined, EyeOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { solicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';
import { SolicitudVacacionPermiso, CONFIGURACION_TIPOS_SOLICITUD, TipoSolicitud } from '../../types/SolicitudVacacionesPermisos';
import { auth } from '../../services/firebaseConfig';

const { Text } = Typography;

const AdminAprobacionJefeOverridePanel: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SolicitudVacacionPermiso[]>([]);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const lista = await solicitudVacacionesPermisosService.getSolicitudesPendientesJefeParaAdmin();
      setData(Array.isArray(lista) ? lista : []);
    } catch (e) {
      console.error(e);
      message.error('No se pudieron cargar las solicitudes');
      setData([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const rows = useMemo(() => {
    return data.map((s) => {
      const jefeItem = s.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'JEFE_DIRECTO');
      const rrhhItem = s.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'RRHH');
      return {
        key: s.id,
        solicitud: s,
        jefeItem,
        rrhhItem,
      };
    });
  }, [data]);

  const handleOverrideAprobarJefe = async (solicitud: SolicitudVacacionPermiso) => {
    const adminId = auth.currentUser?.uid;
    if (!adminId) {
      message.error('No se encontró el usuario administrador');
      return;
    }

    setLoading(true);
    try {
      await solicitudVacacionesPermisosService.aprobarJefePorAdministrador(solicitud.id, adminId);
      message.success('Aprobación del jefe marcada por Administrador');
      await cargar();
    } catch (e) {
      console.error(e);
      message.error('No se pudo aprobar el nivel del jefe');
    } finally {
      setLoading(false);
    }
  };

  const confirmarOverrideAprobarJefe = (solicitud: SolicitudVacacionPermiso) => {
    const tipo = solicitud.tipo as TipoSolicitud;
    const cfg = CONFIGURACION_TIPOS_SOLICITUD[tipo];

    Modal.confirm({
      title: 'Confirmar aprobación (override del Jefe)',
      content: (
        <div>
          <div style={{ marginBottom: 8 }}>
            Esta acción marcará como <b>APROBADO</b> el nivel de <b>Jefe Directo</b> para la solicitud.
          </div>
          <div style={{ marginBottom: 4 }}>
            <b>Empleado:</b> {solicitud.empleadoNombre}
          </div>
          <div style={{ marginBottom: 4 }}>
            <b>Tipo:</b> {cfg?.nombre || solicitud.tipo}
          </div>
          <div style={{ marginBottom: 4 }}>
            <b>Fechas:</b> {dayjs(solicitud.fechaInicio).format('DD/MM/YYYY')} - {dayjs(solicitud.fechaFin).format('DD/MM/YYYY')}
          </div>
          <div style={{ marginBottom: 4 }}>
            <b>Días solicitados:</b> {solicitud.diasSolicitados}
          </div>
          <div>
            <b>Folio:</b> {solicitud.folio || solicitud.id.slice(-8)}
          </div>
        </div>
      ),
      okText: 'Confirmar',
      cancelText: 'Cancelar',
      okButtonProps: { type: 'primary' },
      onOk: async () => {
        await handleOverrideAprobarJefe(solicitud);
      },
    });
  };

  const columns: any[] = [
    {
      title: 'Empleado',
      dataIndex: ['solicitud', 'empleadoNombre'],
      key: 'empleadoNombre',
      render: (_: any, row: any) => (
        <div>
          <div className="font-medium">{row.solicitud.empleadoNombre}</div>
          <div className="text-xs text-gray-500">Folio: {row.solicitud.folio || row.solicitud.id.slice(-8)}</div>
        </div>
      ),
    },
    {
      title: 'Tipo',
      key: 'tipo',
      render: (_: any, row: any) => {
        const tipo = row.solicitud.tipo as TipoSolicitud;
        const cfg = CONFIGURACION_TIPOS_SOLICITUD[tipo];
        return (
          <Space size={6}>
            <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: cfg?.color || '#999' }} />
            <span>{cfg?.nombre || row.solicitud.tipo}</span>
          </Space>
        );
      }
    },
    {
      title: 'Fechas',
      key: 'fechas',
      render: (_: any, row: any) => (
        <div>
          <div>{dayjs(row.solicitud.fechaInicio).format('DD/MM/YYYY')} - {dayjs(row.solicitud.fechaFin).format('DD/MM/YYYY')}</div>
          <div className="text-xs text-gray-500">{row.solicitud.diasSolicitados} día(s)</div>
        </div>
      ),
    },
    {
      title: 'Jefe',
      key: 'jefe',
      render: (_: any, row: any) => (
        <Tag color={row.jefeItem?.estado === 'APROBADO' ? 'green' : row.jefeItem?.estado === 'RECHAZADO' ? 'red' : 'gold'}>
          {row.jefeItem?.estado || '—'}
        </Tag>
      ),
    },
    {
      title: 'RRHH',
      key: 'rrhh',
      render: (_: any, row: any) => (
        <Tag color={row.rrhhItem?.estado === 'APROBADO' ? 'green' : row.rrhhItem?.estado === 'RECHAZADO' ? 'red' : 'gold'}>
          {row.rrhhItem?.estado || '—'}
        </Tag>
      ),
    },
    {
      title: 'Acciones',
      key: 'acciones',
      render: (_: any, row: any) => (
        <Space>
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => {
              message.info('El detalle completo se visualiza en Panel de RRHH (Ver Detalle).');
            }}
          />
          <Button
            size="small"
            type="primary"
            icon={<CheckCircleOutlined />}
            onClick={() => confirmarOverrideAprobarJefe(row.solicitud)}
            disabled={row.jefeItem?.estado === 'APROBADO'}
          >
            Aprobar Jefe (Admin)
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="Aprobación Admin (Override Jefe)"
      extra={
        <Button icon={<ReloadOutlined />} onClick={cargar} loading={loading}>
          Recargar
        </Button>
      }
    >
      <div className="mb-3">
        <Text type="secondary">
          Aquí puedes marcar como aprobado el nivel de <b>Jefe Directo</b> (override) sin aprobar RRHH.
        </Text>
      </div>

      {rows.length === 0 ? (
        <Empty description="No hay solicitudes pendientes del jefe" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        <Table
          loading={loading}
          columns={columns}
          dataSource={rows}
          pagination={{ pageSize: 10 }}
        />
      )}
    </Card>
  );
};

export default AdminAprobacionJefeOverridePanel;
