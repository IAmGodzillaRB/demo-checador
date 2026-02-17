import React from 'react';
import { Modal, Tag, Descriptions, Avatar } from 'antd';
import { Calendar, Clock, FileText, Hash } from 'lucide-react';
import dayjs from 'dayjs';
import { PermisoDelDia } from '../../types/RegistroAsistencia';
import { User as UserType } from '../../types/User';

interface DetallePermisoModalProps {
  visible: boolean;
  onClose: () => void;
  permisoInfo: PermisoDelDia | null;
  userData: UserType | undefined;
  fecha: Date;
}

const DetallePermisoModal: React.FC<DetallePermisoModalProps> = ({
  visible,
  onClose,
  permisoInfo,
  userData,
  fecha
}) => {
  if (!permisoInfo) return null;

  // Función auxiliar para convertir cualquier valor a string seguro
  const toSafeString = (value: any, fallback: string = 'N/A'): string => {
    if (value === null || value === undefined) return fallback;
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return value.toString();
    if (typeof value === 'boolean') return value.toString();
    // Si es un objeto, intentar extraer un valor útil o usar fallback
    if (typeof value === 'object') {
      console.warn('Objeto detectado en modal:', value);
      return fallback;
    }
    return String(value);
  };

  const { tipo, esMedioDia, horaInicio, horaFin, motivo, folio, color } = permisoInfo;
  
  // Convertir todos los valores a strings seguros
  const tipoSafe = toSafeString(tipo, 'Tipo desconocido');
  const motivoSafe = toSafeString(motivo, 'Sin motivo especificado');
  const folioSafe = toSafeString(folio, 'N/A');
  const horaInicioSafe = horaInicio ? toSafeString(horaInicio, 'N/A') : undefined;
  const horaFinSafe = horaFin ? toSafeString(horaFin, 'N/A') : undefined;
  const colorSafe = toSafeString(color, '#gray');

  return (
    <Modal
      title={
        <div className="flex items-center space-x-2">
          <div 
            className="w-4 h-4 rounded-full" 
            style={{ backgroundColor: colorSafe }}
          />
          <span>Detalles del Permiso</span>
        </div>
      }
      open={visible}
      onCancel={onClose}
      footer={null}
      width={600}
      className="detalle-permiso-modal"
    >
      <div className="space-y-6">
        {/* Información del Usuario */}
        <div className="flex items-center space-x-3 p-4 bg-gray-50 rounded-lg">
          <Avatar
            src={typeof userData?.photoUrl === 'string' ? userData.photoUrl : undefined}
            size={48}
            className="flex-shrink-0"
          >
            {toSafeString(userData?.nombre, 'U').charAt(0)}
          </Avatar>
          <div>
            <h3 className="font-semibold text-gray-800">
              {toSafeString(userData?.nombre, 'Usuario no encontrado')}
            </h3>
            <p className="text-gray-600 text-sm">
              {toSafeString(userData?.email, 'Sin email')}
            </p>
            {userData?.idPuesto && (
              <p className="text-gray-500 text-xs">
                {toSafeString(userData.idPuesto, 'Sin puesto')}
              </p>
            )}
          </div>
        </div>

        {/* Detalles del Permiso */}
        <Descriptions
          bordered
          column={1}
          size="small"
          labelStyle={{ fontWeight: 'bold', backgroundColor: '#fafafa' }}
        >
          <Descriptions.Item 
            label={
              <div className="flex items-center space-x-2">
                <FileText className="w-4 h-4 text-blue-500" />
                <span>Tipo de Permiso</span>
              </div>
            }
          >
            <div className="flex items-center space-x-2">
              <div 
                className="w-3 h-3 rounded-full" 
                style={{ backgroundColor: colorSafe }}
              />
              <span className="font-medium">{tipoSafe}</span>
            </div>
          </Descriptions.Item>

          <Descriptions.Item 
            label={
              <div className="flex items-center space-x-2">
                <Hash className="w-4 h-4 text-gray-500" />
                <span>Folio</span>
              </div>
            }
          >
            <Tag color="blue">#{folioSafe}</Tag>
          </Descriptions.Item>

          <Descriptions.Item 
            label={
              <div className="flex items-center space-x-2">
                <Calendar className="w-4 h-4 text-green-500" />
                <span>Fecha</span>
              </div>
            }
          >
            {dayjs(fecha instanceof Date ? fecha : (fecha as any)?.toDate?.() || new Date()).format('dddd, DD [de] MMMM [de] YYYY')}
          </Descriptions.Item>

          <Descriptions.Item 
            label={
              <div className="flex items-center space-x-2">
                <Clock className="w-4 h-4 text-orange-500" />
                <span>Duración</span>
              </div>
            }
          >
            <div className="flex items-center space-x-2">
              {esMedioDia ? (
                <Tag color="orange">
                  Medio día
                  {horaInicioSafe && horaFinSafe && (
                    <span className="ml-2">
                      ({horaInicioSafe} - {horaFinSafe})
                    </span>
                  )}
                </Tag>
              ) : (
                <Tag color="blue">Día completo</Tag>
              )}
            </div>
          </Descriptions.Item>

          <Descriptions.Item 
            label={
              <div className="flex items-center space-x-2">
                <FileText className="w-4 h-4 text-purple-500" />
                <span>Motivo</span>
              </div>
            }
          >
            <div className="bg-gray-50 p-3 rounded-md">
              <p className="text-gray-700 whitespace-pre-wrap">
                {motivoSafe}
              </p>
            </div>
          </Descriptions.Item>
        </Descriptions>

        {/* Estado del Permiso */}
        <div className="flex items-center justify-center p-4 bg-green-50 rounded-lg border border-green-200">
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 bg-green-500 rounded-full"></div>
            <span className="text-green-700 font-medium">Permiso Aprobado</span>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default DetallePermisoModal;
