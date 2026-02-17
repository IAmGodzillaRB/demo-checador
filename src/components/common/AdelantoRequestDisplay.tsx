// components/common/AdelantoRequestDisplay.tsx
import React from 'react';
import { Card, Tag, Alert, Descriptions, Progress, Typography, Space, Divider } from 'antd';
import { CalendarOutlined, WarningOutlined, InfoCircleOutlined } from '@ant-design/icons';
import moment from 'moment';
import { SolicitudPermiso } from '../../types/solicitudPermiso';

const { Text } = Typography;

interface AdelantoRequestDisplayProps {
  solicitud: SolicitudPermiso;
  showApprovalSection?: boolean;
  onApprove?: () => void;
  onReject?: () => void;
}

const AdelantoRequestDisplay: React.FC<AdelantoRequestDisplayProps> = ({
  solicitud,
  showApprovalSection = false,
}) => {
  const { metadata } = solicitud;
  const esAdelanto = metadata?.solicitarAdelanto && metadata?.usoVacaciones?.necesitaAdelanto;
  
  if (!esAdelanto || !metadata?.usoVacaciones) {
    return null;
  }

  const { usoVacaciones } = metadata;
  const fechaInicio = moment(
    solicitud.fechaInicio instanceof Date 
      ? solicitud.fechaInicio 
      : solicitud.fechaInicio.toDate()
  );
  const fechaFin = moment(
    solicitud.fechaFin instanceof Date 
      ? solicitud.fechaFin 
      : solicitud.fechaFin.toDate()
  );

  return (
    <div className="space-y-4">
      {/* Alerta principal de adelanto */}
      <Alert
        message="Solicitud con Adelanto de Vacaciones"
        description={`Esta solicitud requiere ${usoVacaciones.adelantoSolicitado} días de adelanto del próximo período`}
        type="warning"
        icon={<WarningOutlined />}
        showIcon
        className="mb-4"
      />

      {/* Detalles del período solicitado */}
      <Card size="small" title={<span><CalendarOutlined className="mr-2" />Período Solicitado</span>}>
        <Descriptions column={2} size="small">
          <Descriptions.Item label="Fechas">
            {fechaInicio.format('DD/MM/YYYY')} - {fechaFin.format('DD/MM/YYYY')}
          </Descriptions.Item>
          <Descriptions.Item label="Total días">
            <Tag color="blue">{usoVacaciones.totalUsados} días</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="Días disponibles usados">
            <Tag color="green">{usoVacaciones.disponiblesUsados} días</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="Días vencidos usados">
            <Tag color="orange">{usoVacaciones.vencidosUsados} días</Tag>
          </Descriptions.Item>
        </Descriptions>
      </Card>

      {/* Desglose del adelanto */}
      <Card size="small" title="Análisis de Adelanto" className="border-yellow-200">
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <Text strong>Días de adelanto solicitados:</Text>
            <Tag color="red" className="text-base font-medium px-3 py-1">
              {usoVacaciones.adelantoSolicitado} días
            </Tag>
          </div>

          <Divider dashed className="my-2" />

          <div className="bg-yellow-50 p-3 rounded border border-yellow-200">
            <Text strong className="text-yellow-800">Impacto en próximo período:</Text>
            <div className="mt-2 space-y-2">
              <div className="flex justify-between">
                <Text type="secondary">Días que corresponderán:</Text>
                <Text>{(metadata?.diasDisponibles ?? 0) + usoVacaciones.adelantoSolicitado} días</Text>
              </div>
              <div className="flex justify-between">
                <Text type="secondary">Días adelantados:</Text>
                <Text>-{usoVacaciones.adelantoSolicitado} días</Text>
              </div>
              <div className="flex justify-between font-medium border-t pt-1">
                <Text strong>Disponibles el próximo año:</Text>
                <Text strong>{usoVacaciones.detalleUso.proximoPeriodoDisponible} días</Text>
              </div>
            </div>
          </div>

          {/* Barra de progreso visual */}
          <div className="mt-3">
            <Text type="secondary" className="text-xs">Uso del próximo período:</Text>
            <Progress
              percent={(() => {
                const total = (metadata?.diasDisponibles ?? 0) + usoVacaciones.adelantoSolicitado;
                return total > 0 ? (usoVacaciones.adelantoSolicitado / total) * 100 : 0;
              })()}
              strokeColor="#faad14"
              format={() => {
                const total = (metadata?.diasDisponibles ?? 0) + usoVacaciones.adelantoSolicitado;
                return `${usoVacaciones.adelantoSolicitado}/${total}`;
              }}
              size="small"
              className="mt-1"
            />
          </div>
        </div>
      </Card>

      {/* Información adicional para aprobadores */}
      <Alert
        message="Consideraciones para la Aprobación"
        description={
          <div className="space-y-2 mt-2">
            <div>• El empleado quedará con {usoVacaciones.detalleUso.proximoPeriodoDisponible} días disponibles el próximo año</div>
            <div>• Se recomienda verificar el historial de vacaciones del empleado</div>
            <div>• Considerar si hay precedentes similares en el área</div>
            {usoVacaciones.adelantoSolicitado > 10 && (
              <div>• <Text strong>ATENCIÓN:</Text> Adelanto superior a 10 días requiere justificación especial</div>
            )}
          </div>
        }
        type="info"
        icon={<InfoCircleOutlined />}
      />

      {/* Sección de aprobación específica (solo para aprobadores) */}
      {showApprovalSection && (
        <Card size="small" title="Decisión sobre Adelanto">
          <div className="space-y-3">
            <Text type="secondary">
              Como aprobador de dirección, debes decidir específicamente sobre el adelanto de vacaciones:
            </Text>
            
            <Space>
              <Tag color="red">RECHAZAR</Tag>
              <Text type="secondary">→ Se rechaza toda la solicitud</Text>
            </Space>
            
            <Space>
              <Tag color="green">APROBAR</Tag>
              <Text type="secondary">→ Se aprueba incluyendo el adelanto</Text>
            </Space>

            <Alert
              message="El empleado será notificado de la decisión específica sobre el adelanto"
              type="info"
            />
          </div>
        </Card>
      )}
    </div>
  );
};

export default AdelantoRequestDisplay;