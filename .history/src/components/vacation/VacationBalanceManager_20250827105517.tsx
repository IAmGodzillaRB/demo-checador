// src/components/vacation/VacationBalanceManager.tsx
import React, { useState } from 'react';
import {
  Card,
  Table,
  Button,
  Tag,
  Space,
  Typography,
  Alert,
  Tooltip,
  Popconfirm,
  Modal
} from 'antd';
import {
  EditOutlined,
  HistoryOutlined,
  ExclamationCircleOutlined,
  CalendarOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { VacationBalance } from '../../types/Vacaciones';
import { UserWithPuesto } from '../../hooks/useUsers';
import AdjustBalanceModal from '../modals/AdjustBalanceModal';

const { Text } = Typography;

interface VacationBalanceManagerProps {
  user: UserWithPuesto;
  balances: VacationBalance[];
  onAdjustBalance: (balanceId: string, ajuste: any) => Promise<void>;
  onCreateBalance?: (userId: string, year: number) => Promise<void>;
  loading?: boolean;
}

const VacationBalanceManager: React.FC<VacationBalanceManagerProps> = ({
  user,
  balances,
  onAdjustBalance,
  onCreateBalance,
  loading = false
}) => {
  const [selectedBalance, setSelectedBalance] = useState<VacationBalance | null>(null);
  const [adjustModalVisible, setAdjustModalVisible] = useState(false);

  const handleAdjustBalance = (balance: VacationBalance) => {
    setSelectedBalance(balance);
    setAdjustModalVisible(true);
  };

  const handleAdjustSuccess = async (ajuste: any) => {
    if (!selectedBalance?.id) return;
    await onAdjustBalance(selectedBalance.id, ajuste);
    setAdjustModalVisible(false);
    setSelectedBalance(null);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'activo': return 'green';
      case 'vencido': return 'red';
      case 'usado': return 'blue';
      default: return 'default';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'activo': return <CheckCircleOutlined />;
      case 'vencido': return <CloseCircleOutlined />;
      case 'usado': return <CalendarOutlined />;
      default: return <ExclamationCircleOutlined />;
    }
  };

  const columns = [
    {
      title: 'Período',
      dataIndex: 'year',
      key: 'year',
      width: 80,
      render: (year: number) => <Text strong>Año {year}</Text>
    },
    {
      title: 'Vigencia',
      key: 'vigencia',
      width: 200,
      render: (record: VacationBalance) => (
        <div>
          <div className="text-xs text-gray-500">
            {dayjs(record.fechaInicioPeriodo).format('DD/MM/YYYY')} - {dayjs(record.fechaFinPeriodo).format('DD/MM/YYYY')}
          </div>
          <div className="text-xs">
            <Text type="secondary">
              Vence: {dayjs(record.fechaVencimiento).format('DD/MM/YYYY')}
            </Text>
          </div>
        </div>
      )
    },
    {
      title: 'Corresponden',
      dataIndex: 'diasCorresponden',
      key: 'diasCorresponden',
      width: 100,
      render: (dias: number) => <Tag color="blue">{dias} días</Tag>
    },
    {
      title: 'Disponibles',
      dataIndex: 'diasDisponibles',
      key: 'diasDisponibles',
      width: 100,
      render: (dias: number, record: VacationBalance) => {
        const disponiblesReales = Math.max(0, dias - record.diasTomados);
        return (
          <Tag color={disponiblesReales > 0 ? 'green' : 'orange'}>
            {disponiblesReales} días
          </Tag>
        );
      }
    },
    {
      title: 'Tomados',
      dataIndex: 'diasTomados',
      key: 'diasTomados',
      width: 100,
      render: (dias: number) => <Tag color="orange">{dias} días</Tag>
    },
    {
      title: 'Vencidos',
      dataIndex: 'diasVencidos',
      key: 'diasVencidos',
      width: 100,
      render: (dias: number) => (
        <Tag color={dias > 0 ? 'red' : 'default'}>
          {dias} días
        </Tag>
      )
    },
    {
      title: 'Estado',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Tag color={getStatusColor(status)} icon={getStatusIcon(status)}>
          {status.toUpperCase()}
        </Tag>
      )
    },
    {
      title: 'Ajustes',
      key: 'ajustes',
      width: 150,
      render: (record: VacationBalance) => {
        if (record.ajusteManual) {
          return (
            <Tooltip title={record.motivoAjuste}>
              <Tag color={record.ajusteManual > 0 ? 'green' : 'red'}>
                {record.ajusteManual > 0 ? '+' : ''}{record.ajusteManual} días
              </Tag>
            </Tooltip>
          );
        }
        return <Tag color="default">Sin ajustes</Tag>;
      }
    },
    {
      title: 'Acciones',
      key: 'actions',
      width: 150,
      render: (record: VacationBalance) => (
        <Space size="small">
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleAdjustBalance(record)}
            disabled={record.status === 'vencido'}
            title={record.status === 'vencido' ? 'No se pueden ajustar balances vencidos' : 'Ajustar saldo'}
          >
            Ajustar
          </Button>
        </Space>
      )
    }
  ];

  const activeBalance = balances.find(b => b.status === 'activo');
  const hasVencidos = balances.some(b => b.status === 'vencido' && b.diasVencidos > 0);
  const totalVencidos = balances
    .filter(b => b.status === 'vencido')
    .reduce((sum, b) => sum + b.diasVencidos, 0);

  return (
    <div className="space-y-4">
      {/* Alertas */}
      {!activeBalance && (
        <Alert
          message="Sin balance activo"
          description="Este empleado no tiene un balance de vacaciones activo. Se creará automáticamente en su próximo aniversario."
          type="info"
          showIcon
        />
      )}

      {hasVencidos && (
        <Alert
          message={`${totalVencidos} días de vacaciones vencidos`}
          description="Este empleado tiene días de vacaciones que han vencido y se han perdido."
          type="error"
          showIcon
          closable
        />
      )}

      {activeBalance && dayjs(activeBalance.fechaVencimiento).diff(dayjs(), 'days') <= 30 && (
        <Alert
          message="Vacaciones próximas a vencer"
          description={`Las vacaciones actuales vencen el ${dayjs(activeBalance.fechaVencimiento).format('DD/MM/YYYY')}`}
          type="warning"
          showIcon
          closable
        />
      )}

      {/* Tabla de balances */}
      <Card
        title={
          <div className="flex items-center space-x-2">
            <HistoryOutlined />
            <span>Historial de Balances de Vacaciones</span>
          </div>
        }
        size="small"
      >
        <Table
          columns={columns}
          dataSource={balances}
          rowKey="id"
          loading={loading}
          pagination={false}
          scroll={{ x: 1000 }}
          locale={{
            emptyText: 'No hay balances registrados para este empleado'
          }}
        />
      </Card>

      {/* Modal de ajuste */}
      <AdjustBalanceModal
        visible={adjustModalVisible}
        balance={selectedBalance}
        userName={user.nombre}
        onClose={() => {
          setAdjustModalVisible(false);
          setSelectedBalance(null);
        }}
        onSuccess={handleAdjustSuccess}
      />
    </div>
  );
};

export default VacationBalanceManager;