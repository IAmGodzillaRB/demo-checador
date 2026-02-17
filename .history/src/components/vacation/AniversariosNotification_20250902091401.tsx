import React, { useState, useEffect } from 'react';
import { Card, Typography, Button, Space, Tag, Alert, Spin } from 'antd';
import { CalendarOutlined, GiftOutlined, ReloadOutlined } from '@ant-design/icons';
import { useAniversarios } from '../../hooks/useAniversarios';
import { vacationService } from '../../services/vacationService';

const { Title, Text } = Typography;

interface AniversarioInfo {
  userId: string;
  nombre: string;
  diasAgregados: number;
  antiguedad: number;
}

const AniversariosNotification: React.FC = () => {
  const { loading, verificarAniversarios, ultimaVerificacion } = useAniversarios();
  const [aniversarios, setAniversarios] = useState<AniversarioInfo[]>([]);
  const [mostrarNotificacion, setMostrarNotificacion] = useState(false);

  const verificarAniversariosConDetalle = async () => {
    try {
      const resultado = await verificarAniversarios();
      
      if (resultado.totalActualizados > 0) {
        // Obtener información detallada de los usuarios actualizados
        const aniversariosDetalle: AniversarioInfo[] = [];
        
        for (const userId of resultado.usuariosActualizados) {
          try {
            // Aquí podrías obtener el nombre del usuario desde la colección usuarios
            // Por ahora usamos el ID
            aniversariosDetalle.push({
              userId,
              nombre: `Usuario ${userId}`, // Reemplazar con nombre real
              diasAgregados: 0, // Se podría calcular
              antiguedad: 0 // Se podría calcular
            });
          } catch (error) {
            console.error('Error al obtener detalles del usuario:', error);
          }
        }
        
        setAniversarios(aniversariosDetalle);
        setMostrarNotificacion(true);
      }
    } catch (error) {
      console.error('Error al verificar aniversarios:', error);
    }
  };

  // Verificar aniversarios al cargar el componente
  useEffect(() => {
    verificarAniversariosConDetalle();
  }, []);

  if (!mostrarNotificacion || aniversarios.length === 0) {
    return null;
  }

  return (
    <Card className="mb-4 border-green-200 bg-green-50">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="flex items-center justify-center w-10 h-10 bg-green-500 rounded-full">
            <GiftOutlined className="text-white text-lg" />
          </div>
          <div>
            <Title level={5} className="mb-1 text-green-800">
              ¡Aniversarios Detectados!
            </Title>
            <Text className="text-green-700">
              {aniversarios.length} empleado{aniversarios.length > 1 ? 's' : ''} cumplió aniversario
            </Text>
          </div>
        </div>
        
        <Space>
          <Button
            type="primary"
            size="small"
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={verificarAniversariosConDetalle}
          >
            Verificar Nuevamente
          </Button>
          <Button
            size="small"
            onClick={() => setMostrarNotificacion(false)}
          >
            Cerrar
          </Button>
        </Space>
      </div>
      
      <div className="mt-3">
        <Alert
          message="Días de vacaciones actualizados automáticamente"
          description="Los empleados que cumplieron aniversario han recibido sus días de vacaciones correspondientes según la Ley Federal del Trabajo."
          type="success"
          showIcon
          className="border-green-200"
        />
      </div>
    </Card>
  );
};

export default AniversariosNotification;

