import React, { useState, useEffect } from 'react';
import { 
  Card, 
  Table, 
  Tag, 
  Button, 
  Typography, 
  Row, 
  Col, 
  Statistic, 
  Alert,
  Modal,
  Timeline,
  Tooltip,
  Empty,
  Upload,
  Image,
  message,
  Popconfirm
} from 'antd';
import {
  CalendarOutlined,
  ClockCircleOutlined,
  EyeOutlined,
  PlusOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  HistoryOutlined,
  FileImageOutlined,
  EditOutlined,
  DeleteOutlined,
  UploadOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import 'dayjs/locale/es';
import { auth } from '../../services/firebaseConfig';
import { solicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';
import {
  SolicitudVacacionPermiso,
  DetalleVacacionesUsuario,
  CONFIGURACION_TIPOS_SOLICITUD
} from '../../types/SolicitudVacacionesPermisos';
import SolicitudVacacionesPermisosForm from './SolicitudVacacionesPermisosForm';
import { uploadSolicitudDocuments } from '../../services/storageService';

const { Title, Text } = Typography;

interface DashboardSolicitudesUsuarioProps {
  usuarioNombre: string;
  allowCrear?: boolean;
}

const DashboardSolicitudesUsuario: React.FC<DashboardSolicitudesUsuarioProps> = ({
  usuarioNombre,
  allowCrear = true
}) => {
  const getTipoConfigSafe = (tipo: any) => {
    const safeTipo = (tipo || 'OTRO').toString();
    return (CONFIGURACION_TIPOS_SOLICITUD as any)[safeTipo] || { nombre: safeTipo, color: '#8c8c8c', requiereDocumentacion: false };
  };

  const [detalleVacaciones, setDetalleVacaciones] = useState<DetalleVacacionesUsuario | null>(null);
  const [solicitudes, setSolicitudes] = useState<SolicitudVacacionPermiso[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalFormVisible, setModalFormVisible] = useState(false);
  const [modalDetalleVisible, setModalDetalleVisible] = useState(false);
  const [solicitudSeleccionada, setSolicitudSeleccionada] = useState<SolicitudVacacionPermiso | null>(null);
  const [editandoDocumentos, setEditandoDocumentos] = useState(false);
  const [subiendoDocumentos, setSubiendoDocumentos] = useState(false);
  const [archivosSeleccionados, setArchivosSeleccionados] = useState<File[]>([]);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [diasPaternidadDetalle, setDiasPaternidadDetalle] = useState<Date[] | null>(null);
  const [procesandoCancelacion, setProcesandoCancelacion] = useState(false);

  useEffect(() => {
    cargarDatos();
  }, []);

  const cancelarSolicitudSeleccionada = async () => {
    if (!solicitudSeleccionada?.id) return;
    if (!auth.currentUser?.uid) return;

    try {
      setProcesandoCancelacion(true);
      await solicitudVacacionesPermisosService.cancelarSolicitudUsuario(
        solicitudSeleccionada.id,
        auth.currentUser.uid
      );
      message.success('Solicitud cancelada');
      setModalDetalleVisible(false);
      setSolicitudSeleccionada(null);
      await cargarDatos();
    } catch (error) {
      console.error('Error al cancelar solicitud:', error);
      message.error(error instanceof Error ? error.message : 'No se pudo cancelar la solicitud');
    } finally {
      setProcesandoCancelacion(false);
    }
  };

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Cargar detalle de días hábiles para solicitudes de paternidad en el modal de usuario
  useEffect(() => {
    const cargarDiasPaternidad = async () => {
      if (!solicitudSeleccionada) {
        setDiasPaternidadDetalle(null);
        return;
      }

      if (solicitudSeleccionada.tipo === 'MATERNIDAD') {
        setDiasPaternidadDetalle(null);
        return;
      }

      if (solicitudSeleccionada.diasIndividuales && solicitudSeleccionada.diasIndividuales.length > 0) {
        try {
          const dias = solicitudSeleccionada.diasIndividuales
            .map((d: any) => dayjs(d))
            .filter(d => d.isValid())
            .sort((a, b) => a.valueOf() - b.valueOf())
            .map(d => d.toDate());
          setDiasPaternidadDetalle(dias);
          return;
        } catch (error) {
          console.error('Error al procesar diasIndividuales en DashboardSolicitudesUsuario:', error);
          setDiasPaternidadDetalle(null);
          return;
        }
      }

      try {
        const dias = await solicitudVacacionesPermisosService.obtenerDiasHabilesEntreFechas(
          solicitudSeleccionada.empleadoId,
          new Date(solicitudSeleccionada.fechaInicio),
          new Date(solicitudSeleccionada.fechaFin)
        );
        setDiasPaternidadDetalle(dias);
      } catch (error) {
        console.error('Error al obtener días de paternidad en DashboardSolicitudesUsuario:', error);
        setDiasPaternidadDetalle(null);
      }
    };

    cargarDiasPaternidad();
  }, [solicitudSeleccionada]);

  const cargarDatos = async () => {
    if (!auth.currentUser?.uid) {
      console.log('🔍 [DEBUG] No hay usuario autenticado');
      return;
    }
    
    console.log('🔍 [DEBUG] Cargando datos para usuario:', auth.currentUser.uid);
    setLoading(true);
    try {
      console.log('🔍 [DEBUG] Obteniendo detalle de vacaciones...');
      const detalle = await solicitudVacacionesPermisosService.getDetalleVacacionesUsuario(auth.currentUser.uid);
      console.log('🔍 [DEBUG] Detalle obtenido:', detalle);
      
      console.log('🔍 [DEBUG] Obteniendo solicitudes...');
      const todasSolicitudes = await solicitudVacacionesPermisosService.getSolicitudesUsuario(auth.currentUser.uid);
      console.log('🔍 [DEBUG] Solicitudes obtenidas:', todasSolicitudes);
      
      setDetalleVacaciones(detalle);
      setSolicitudes(todasSolicitudes);
    } catch (error) {
      console.error('❌ [ERROR] Error al cargar datos de vacaciones:', error);
      // Mostrar datos por defecto con valores de ejemplo
      setDetalleVacaciones({
        diasDisponibles: 15,
        diasTomados: 5,
        diasVencidos: 2,
        solicitudesPendientes: [],
        solicitudesRecientes: [],
        periodos: []
      });
      setSolicitudes([]);
    } finally {
      setLoading(false);
    }
  };

  const manejarSeleccionArchivos = (info: any) => {
    const { fileList } = info;
    
    // Obtener solo los archivos que tienen originFileObj (archivos reales)
    const archivos = fileList
      .filter((f: any) => f.originFileObj)
      .map((f: any) => f.originFileObj);
    
    setArchivosSeleccionados(archivos);
  };

  const guardarDocumentos = async () => {
    if (!solicitudSeleccionada || archivosSeleccionados.length === 0) return;
    
    setSubiendoDocumentos(true);
    
    try {
      // Subir archivos a Firebase Storage
      const nuevasUrls = await uploadSolicitudDocuments(solicitudSeleccionada.id, archivosSeleccionados);
      
      // Combinar URLs existentes con las nuevas
      const urlsExistentes = solicitudSeleccionada.documentacion || [];
      const todasLasUrls = [...urlsExistentes, ...nuevasUrls];
      
      // Actualizar la solicitud con todas las URLs
      await solicitudVacacionesPermisosService.actualizarDocumentacionSolicitud(
        solicitudSeleccionada.id, 
        todasLasUrls
      );
      
      message.success('Documentos guardados correctamente');
      cargarDatos(); // Recargar datos
      
      // Actualizar la solicitud seleccionada
      setSolicitudSeleccionada({
        ...solicitudSeleccionada,
        documentacion: todasLasUrls
      });
      
      // Limpiar archivos seleccionados
      setArchivosSeleccionados([]);
      
    } catch (error) {
      console.error('Error al guardar documentos:', error);
      message.error('Error al guardar documentos');
    } finally {
      setSubiendoDocumentos(false);
    }
  };

  const eliminarDocumento = async (url: string) => {
    if (!solicitudSeleccionada) return;
    
    try {
      const nuevasUrls = (solicitudSeleccionada.documentacion || []).filter(doc => doc !== url);
      
      await solicitudVacacionesPermisosService.actualizarDocumentacionSolicitud(
        solicitudSeleccionada.id, 
        nuevasUrls
      );
      
      message.success('Documento eliminado correctamente');
      
      // Actualizar la solicitud seleccionada
      setSolicitudSeleccionada({
        ...solicitudSeleccionada,
        documentacion: nuevasUrls
      });
      
    } catch (error) {
      console.error('Error al eliminar documento:', error);
      message.error('Error al eliminar documento');
    }
  };

  const getEstadoColor = (estado: string) => {
    switch (estado) {
      case 'APROBADA': return 'green';
      case 'RECHAZADA': return 'red';
      case 'CANCELADA': return 'gray';
      case 'PENDIENTE': return 'orange';
      default: return 'default';
    }
  };

  const getEstadoIcon = (estado: string) => {
    switch (estado) {
      case 'APROBADA': return <CheckCircleOutlined />;
      case 'RECHAZADA': return <CloseCircleOutlined />;
      case 'PENDIENTE': return <ExclamationCircleOutlined />;
      default: return <ClockCircleOutlined />;
    }
  };

  // Configurar dayjs en español
  dayjs.locale('es');

  // Función para formatear fechas inteligentemente
  const formatearFechasInteligente = (solicitud: SolicitudVacacionPermiso) => {
    try {
      const inicio = dayjs(solicitud.fechaInicio);
      const fin = dayjs(solicitud.fechaFin);

      // Si la solicitud tiene días individuales, mostrar esos días específicos (no el rango)
      if (solicitud.diasIndividuales && solicitud.diasIndividuales.length > 0) {
        const diasOrdenados = solicitud.diasIndividuales
          .map((d: any) => dayjs(d))
          .filter(d => d.isValid())
          .sort((a, b) => a.valueOf() - b.valueOf());

        if (diasOrdenados.length > 0) {
          if (diasOrdenados.length <= 5) {
            return diasOrdenados.map(d => d.format('DD/MM')).join(', ');
          }

          const primeros = diasOrdenados.slice(0, 2).map(d => d.format('DD/MM'));
          const ultimos = diasOrdenados.slice(-2).map(d => d.format('DD/MM'));
          return `${primeros.join(', ')} ... ${ultimos.join(', ')} (${diasOrdenados.length} días)`;
        }
      }
      
      // Validar que las fechas sean válidas
      if (!inicio.isValid() || !fin.isValid()) {
        return `${dayjs(solicitud.fechaInicio).format('DD/MM/YYYY')} - ${dayjs(solicitud.fechaFin).format('DD/MM/YYYY')}`;
      }
      
      // Si es el mismo día
      if (inicio.isSame(fin, 'day')) {
        return inicio.format('DD [de] MMMM');
      }
      
      // Si hay fechas aprobadas específicas (para aprobaciones parciales)
      if (solicitud.fechasAprobadas && solicitud.fechasAprobadas.length > 0) {
        const fechasOrdenadas = solicitud.fechasAprobadas
          .map(fecha => dayjs(fecha))
          .filter(fecha => fecha.isValid())
          .sort((a, b) => a.valueOf() - b.valueOf());
        
        if (fechasOrdenadas.length === 0) {
          return `${inicio.format('DD/MM/YYYY')} - ${fin.format('DD/MM/YYYY')}`;
        }
        
        // Si son días consecutivos
        let sonConsecutivos = true;
        for (let i = 1; i < fechasOrdenadas.length; i++) {
          if (fechasOrdenadas[i].diff(fechasOrdenadas[i-1], 'day') !== 1) {
            sonConsecutivos = false;
            break;
          }
        }
        
        if (sonConsecutivos && fechasOrdenadas.length > 2) {
          // Días consecutivos: "24 a 27 de septiembre"
          return `${fechasOrdenadas[0].format('DD')} a ${fechasOrdenadas[fechasOrdenadas.length - 1].format('DD [de] MMMM')}`;
        } else if (fechasOrdenadas.length <= 3) {
          // Días salteados: "24, 25, 26 de septiembre"
          const dias = fechasOrdenadas.map(f => f.format('DD')).join(', ');
          const mes = fechasOrdenadas[0].format('[de] MMMM');
          return `${dias} ${mes}`;
        }
      }
      
      // Rango normal: verificar si son consecutivos
      const diffDays = fin.diff(inicio, 'day');
      if (diffDays <= 7) {
        // Para rangos cortos, mostrar como rango
        if (inicio.month() === fin.month()) {
          return `${inicio.format('DD')} a ${fin.format('DD [de] MMMM')}`;
        } else {
          return `${inicio.format('DD [de] MMMM')} a ${fin.format('DD [de] MMMM')}`;
        }
      }
      
      // Para rangos largos, formato completo
      return `${inicio.format('DD/MM')} a ${fin.format('DD/MM/YYYY')}`;
      
    } catch (error) {
      console.error('Error formateando fechas:', error);
      return `${dayjs(solicitud.fechaInicio).format('DD/MM/YYYY')} - ${dayjs(solicitud.fechaFin).format('DD/MM/YYYY')}`;
    }
  };

  // Componente Card intuitivo para móvil
  const SolicitudCard = ({ solicitud }: { solicitud: SolicitudVacacionPermiso }) => {
    const config = (CONFIGURACION_TIPOS_SOLICITUD as any)?.[solicitud.tipo] as { color?: string; nombre?: string } | undefined;
    const color = config?.color ?? '#d9d9d9';
    const nombre = config?.nombre ?? (solicitud.tipo ? `Tipo: ${solicitud.tipo}` : 'Tipo desconocido');
    const initial = (nombre?.trim()?.[0] ?? '?').toUpperCase();
    
    return (
      <Card 
        className="mb-3 shadow-sm hover:shadow-md transition-all duration-200 border border-gray-200 hover:border-blue-300"
        bodyStyle={{ padding: '16px' }}
        onClick={() => {
          setSolicitudSeleccionada(solicitud);
          setModalDetalleVisible(true);
        }}
        style={{ cursor: 'pointer' }}
      >
        {/* Header intuitivo */}
        <div className="flex justify-between items-start mb-3">
          <div className="flex items-center space-x-3">
            <div 
              className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-sm" 
              style={{ backgroundColor: color }}
            >
              {initial}
            </div>
            <div>
              <Text className="font-semibold text-base text-gray-800">{nombre}</Text>
              <div className="text-sm text-gray-500">Folio #{solicitud.folio}</div>
            </div>
          </div>
          <div className="text-right">
            <Tag 
              color={getEstadoColor(solicitud.estado)} 
              icon={getEstadoIcon(solicitud.estado)} 
              className="text-sm font-medium mb-1"
            >
              {solicitud.estado}
            </Tag>
            <div className="text-xs text-gray-400">
              {dayjs(solicitud.fechaSolicitud).format('DD/MM/YYYY')}
            </div>
          </div>
        </div>

        {/* Información principal destacada */}
        <div className="mb-3 p-3 bg-blue-50 rounded-lg border-l-4 border-blue-400">
          <div className="flex justify-between items-center mb-2">
            <div className="flex items-center space-x-2">
              <CalendarOutlined className="text-blue-600" />
              <Text className="font-medium text-gray-700">Periodo solicitado</Text>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold text-blue-600">
                {solicitud.diasSolicitados % 1 === 0 ? solicitud.diasSolicitados : solicitud.diasSolicitados.toFixed(1)}
              </div>
              <div className="text-xs text-gray-500 -mt-1">
                {solicitud.diasSolicitados === 1 ? 'día' : 'días'}
              </div>
            </div>
          </div>
          
          <div className="text-base font-medium text-gray-800 mb-2">
            {formatearFechasInteligente(solicitud)}
          </div>
          
          {solicitud.esMedioDia && (
            <div className="flex items-center space-x-2 mt-2">
              <ClockCircleOutlined className="text-orange-500" />
              <Tag color="orange" className="text-sm">
                Medio día - {solicitud.tipoMedioDia === 'MAÑANA' ? 'Mañana' : 'Tarde'}
              </Tag>
            </div>
          )}
        </div>

        {/* Motivo si existe */}
        {solicitud.motivo && (
          <div className="mb-3">
            <div className="flex items-start space-x-2">
              <div className="text-gray-400 mt-1">💬</div>
              <div>
                <Text className="text-sm font-medium text-gray-600 block mb-1">Motivo:</Text>
                <div className="text-sm text-gray-700 leading-relaxed">
                  {solicitud.motivo.length > 80 ? `${solicitud.motivo.substring(0, 80)}...` : solicitud.motivo}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Indicador de acción */}
        <div className="flex items-center justify-center pt-2 border-t border-gray-100">
          <div className="flex items-center space-x-2 text-blue-600">
            <EyeOutlined />
            <Text className="text-sm font-medium">Toca para ver detalles completos</Text>
          </div>
        </div>
      </Card>
    );
  };

  const columns = [
    {
      title: 'Tipo',
      key: 'tipo',
      width: 120,
      render: (record: SolicitudVacacionPermiso) => {
        const config = (CONFIGURACION_TIPOS_SOLICITUD as any)?.[record.tipo] as { color?: string; nombre?: string } | undefined;
        const color = config?.color ?? '#d9d9d9';
        const nombre = config?.nombre ?? (record.tipo ? `Tipo: ${record.tipo}` : 'Tipo desconocido');
        return (
          <div className="flex items-center space-x-2">
            <div 
              className="w-3 h-3 rounded-full flex-shrink-0" 
              style={{ backgroundColor: color }}
            />
            <Text className="text-sm truncate">{nombre}</Text>
          </div>
        );
      }
    },
    {
      title: 'Fechas',
      key: 'fechas',
      width: 150,
      render: (record: SolicitudVacacionPermiso) => (
        <div className="space-y-1">
          <div className="text-sm font-medium">
            {formatearFechasInteligente(record)}
          </div>
          <div className="text-xs text-blue-600 font-medium">
            {record.diasSolicitados % 1 === 0 ? record.diasSolicitados : record.diasSolicitados.toFixed(1)} días
          </div>
        </div>
      )
    },
    {
      title: 'Estado',
      key: 'estado',
      width: 120,
      render: (record: SolicitudVacacionPermiso) => (
        <div>
          <Tag color={getEstadoColor(record.estado)} icon={getEstadoIcon(record.estado)}>
            {record.estado}
          </Tag>
          
          {/* Timeline del flujo de aprobación - Diseño mejorado */}
          {record.flujoAprobacion && record.flujoAprobacion.length > 0 && (
            <div style={{
              marginTop: '12px',
              padding: '16px',
              background: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 50%, #f0fdf4 100%)',
              borderRadius: '12px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 2px 8px rgba(0,0,0,0.06)'
            }}>
              {/* Título del flujo */}
              <div style={{ 
                textAlign: 'center', 
                marginBottom: '16px',
                fontSize: '12px',
                fontWeight: '600',
                color: '#64748b'
              }}>
                FLUJO DE APROBACIÓN
              </div>
              
              {/* Timeline horizontal - responsive */}
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'space-between',
                position: 'relative',
                marginBottom: '16px',
                flexWrap: 'nowrap',
                gap: '0'
              }}>
                {/* Línea de conexión de fondo */}
                {record.flujoAprobacion.length > 1 && (
                  <div style={{
                    position: 'absolute',
                    top: '20px',
                    left: '20px',
                    right: '20px',
                    height: '3px',
                    background: '#e2e8f0',
                    borderRadius: '2px',
                    zIndex: 1
                  }}></div>
                )}
                
                {/* Línea de progreso */}
                {record.flujoAprobacion.length > 1 && (
                  <div style={{
                    position: 'absolute',
                    top: '20px',
                    left: '20px',
                    height: '3px',
                    background: 'linear-gradient(90deg, #3b82f6, #10b981)',
                    borderRadius: '2px',
                    zIndex: 2,
                    width: `calc((100% - 40px) * ${record.flujoAprobacion.filter(item => item.estado === 'APROBADO').length / record.flujoAprobacion.length})`,
                    transition: 'width 0.5s ease'
                  }}></div>
                )}

                {record.flujoAprobacion.map((item, index) => (
                  <Tooltip
                    key={index}
                    title={
                      <div style={{ textAlign: 'center', padding: '8px' }}>
                        <div style={{ fontWeight: '600', marginBottom: '8px', fontSize: '14px' }}>
                          {item.tipoAprobador === 'JEFE_DIRECTO' ? '👤 Jefe Directo' : 
                           item.tipoAprobador === 'RRHH' ? '🏢 Recursos Humanos' : 
                           item.tipoAprobador === 'DIRECCION' ? '🎯 Dirección' : '✅ Aprobador'}
                        </div>
                        <div style={{ fontSize: '13px', fontWeight: '500', marginBottom: '4px' }}>
                          {item.aprobadorNombre}
                        </div>
                        {item.estado === 'APROBADO' && item.fechaRespuesta && (
                          <div style={{ color: '#10b981', fontSize: '12px', marginBottom: '4px' }}>
                            ✅ Aprobado: {dayjs(item.fechaRespuesta).format('DD/MM/YYYY h:mm A')}
                          </div>
                        )}
                        {item.estado === 'RECHAZADO' && item.fechaRespuesta && (
                          <div style={{ color: '#ef4444', fontSize: '12px', marginBottom: '4px' }}>
                            ❌ Rechazado: {dayjs(item.fechaRespuesta).format('DD/MM/YYYY h:mm A')}
                          </div>
                        )}
                        {item.estado === 'PENDIENTE' && (
                          <div style={{ color: '#f59e0b', fontSize: '12px', marginBottom: '4px' }}>
                            ⏳ Pendiente de aprobación
                          </div>
                        )}
                        {item.estado === 'CANCELADO' && (
                          <div style={{ color: '#6b7280', fontSize: '12px', marginBottom: '4px' }}>
                            🚫 Cancelado
                          </div>
                        )}
                        {item.fechaVisto && (
                          <div style={{ color: '#6b7280', fontSize: '11px', marginTop: '4px' }}>
                            👁️ Visto: {item.fechaVisto instanceof Date && !isNaN(item.fechaVisto.getTime()) ? 
                              dayjs(item.fechaVisto).format('DD/MM/YYYY h:mm A') : 
                              'Fecha no disponible'}
                          </div>
                        )}
                        {item.comentarios && (
                          <div style={{ color: '#6b7280', fontSize: '11px', marginTop: '6px', fontStyle: 'italic', maxWidth: '200px' }}>
                            💬 "{item.comentarios}"
                          </div>
                        )}
                      </div>
                    }
                    placement="top"
                    overlayStyle={{ maxWidth: '250px' }}
                  >
                    <div style={{ 
                      display: 'flex', 
                      flexDirection: 'column', 
                      alignItems: 'center',
                      cursor: 'pointer',
                      zIndex: 3,
                      position: 'relative'
                    }}>
                      {/* Círculo de estado mejorado */}
                      <div style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '16px',
                        fontWeight: 'bold',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                        transition: 'all 0.3s ease',
                        border: '3px solid white',
                        background: item.estado === 'APROBADO' ? 'linear-gradient(135deg, #10b981, #059669)' :
                                   item.estado === 'RECHAZADO' ? 'linear-gradient(135deg, #ef4444, #dc2626)' :
                                   'linear-gradient(135deg, #3b82f6, #2563eb)',
                        color: 'white'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'scale(1.1)';
                        e.currentTarget.style.boxShadow = '0 6px 20px rgba(0,0,0,0.25)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'scale(1)';
                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
                      }}>
                        {item.estado === 'APROBADO' ? '✓' : 
                         item.estado === 'RECHAZADO' ? '✗' : 
                         '⏳'}
                      </div>
                      
                      {/* Label y información */}
                      <div style={{ textAlign: 'center', marginTop: '8px' }}>
                        <div style={{
                          fontSize: '11px',
                          fontWeight: '700',
                          color: item.estado === 'APROBADO' ? '#059669' :
                                 item.estado === 'RECHAZADO' ? '#dc2626' :
                                 '#2563eb',
                          marginBottom: '2px'
                        }}>
                          {item.tipoAprobador === 'JEFE_DIRECTO' ? 'JEFE' : 
                           item.tipoAprobador === 'RRHH' ? 'RH' : 
                           item.tipoAprobador === 'DIRECCION' ? 'DIR' : 'APR'}
                        </div>
                        {item.fechaRespuesta && (
                          <div style={{ color: '#6b7280', fontSize: '10px', fontWeight: '500' }}>
                            {dayjs(item.fechaRespuesta).format('DD/MM')}
                          </div>
                        )}
                        {!item.fechaRespuesta && item.fechaVisto && (
                          <div style={{ color: '#f59e0b', fontSize: '10px', fontWeight: '500' }}>
                            👁️ {item.fechaVisto instanceof Date && !isNaN(item.fechaVisto.getTime()) ? 
                              dayjs(item.fechaVisto).format('DD/MM h:mm A') : 
                              '--:--'}
                          </div>
                        )}
                      </div>
                    </div>
                  </Tooltip>
                ))}
              </div>
              
              {/* Indicador de progreso mejorado */}
              <div style={{ 
                textAlign: 'center',
                background: 'rgba(255,255,255,0.7)',
                borderRadius: '20px',
                padding: '6px 12px',
                display: 'inline-block',
                margin: '0 auto',
                fontSize: '11px',
                fontWeight: '600',
                color: '#374151',
                boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
              }}>
                📊 {Math.round((record.flujoAprobacion.filter(item => item.estado === 'APROBADO').length / record.flujoAprobacion.length) * 100)}% completado
                <span style={{ 
                  marginLeft: '8px', 
                  fontSize: '10px', 
                  color: '#6b7280' 
                }}>
                  ({record.flujoAprobacion.filter(item => item.estado === 'APROBADO').length}/{record.flujoAprobacion.length})
                </span>
              </div>
            </div>
          )}
          
          {/* Tag de aprobación parcial */}
          {record.esAprobacionParcial && (
            <div className="mt-2">
              <Tag color="orange" className="text-xs">
                PARCIAL: {record.diasAprobados && record.diasAprobados % 1 === 0 ? record.diasAprobados : (record.diasAprobados || 0).toFixed(1)}/{record.diasSolicitados % 1 === 0 ? record.diasSolicitados : record.diasSolicitados.toFixed(1)} días
              </Tag>
            </div>
          )}
        </div>
      )
    },
    {
      title: 'Solicitud',
      key: 'fechaSolicitud',
      width: 100,
      render: (record: SolicitudVacacionPermiso) => (
        <Text className="text-sm text-gray-500">
          {dayjs(record.fechaSolicitud).format('DD/MM/YYYY')}
        </Text>
      )
    },
    {
      title: 'Acciones',
      key: 'acciones',
      width: 100,
      render: (record: SolicitudVacacionPermiso) => (
        <Button
          size="small"
          icon={<EyeOutlined />}
          onClick={() => {
            setSolicitudSeleccionada(record);
            setModalDetalleVisible(true);
          }}
        >
          Ver
        </Button>
      )
    }
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-xl shadow-lg">
            <CalendarOutlined className="text-white text-xl" />
          </div>
          <div>
            <Title level={4} className="m-0">Mis Vacaciones y Permisos</Title>
            <Text type="secondary" className="hidden sm:block">Gestiona tus solicitudes de tiempo libre</Text>
          </div>
        </div>
        {allowCrear && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            size="large"
            onClick={() => setModalFormVisible(true)}
            className="w-full sm:w-auto"
          >
            <span className="sm:inline">Nueva Solicitud</span>
          </Button>
        )}
      </div>

      {/* Estadísticas de vacaciones */}
      {detalleVacaciones && (
        <Row gutter={[8, 8]} className="vacation-stats">
          <Col xs={24} sm={12} md={6}>
            <Card 
              size="small" 
              className="h-full vacation-stat-card available"
              style={{
                background: 'linear-gradient(135deg, #f6ffed 0%, #f0f9ff 100%)',
                border: '1px solid #b7eb8f',
                borderRadius: '12px'
              }}
            >
              <Statistic
                title={<span className="text-xs sm:text-sm font-medium text-gray-700">Días Disponibles</span>}
                value={detalleVacaciones.diasDisponibles % 1 === 0 ? detalleVacaciones.diasDisponibles : detalleVacaciones.diasDisponibles.toFixed(1)}
                suffix={<span className="text-xs sm:text-sm text-gray-500">días</span>}
                valueStyle={{ 
                  color: '#52c41a', 
                  fontSize: isMobile ? '20px' : '28px',
                  fontWeight: 'bold'
                }}
                prefix={<CheckCircleOutlined className="text-green-500" />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card 
              size="small" 
              className="h-full vacation-stat-card expired"
              style={{
                background: 'linear-gradient(135deg, #fff2f0 0%, #fff1f0 100%)',
                border: '1px solid #ffccc7',
                borderRadius: '12px'
              }}
            >
              <Statistic
                title={<span className="text-xs sm:text-sm font-medium text-gray-700">Días Vencidos</span>}
                value={detalleVacaciones.diasVencidos ?? 0}
                suffix={<span className="text-xs sm:text-sm text-gray-500">días</span>}
                valueStyle={{ 
                  color: '#ff4d4f', 
                  fontSize: isMobile ? '20px' : '28px',
                  fontWeight: 'bold'
                }}
                prefix={<ExclamationCircleOutlined className="text-red-500" />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card 
              size="small" 
              className="h-full vacation-stat-card taken"
              style={{
                background: 'linear-gradient(135deg, #f0f9ff 0%, #e6f7ff 100%)',
                border: '1px solid #91d5ff',
                borderRadius: '12px'
              }}
            >
              <Statistic
                title={<span className="text-xs sm:text-sm font-medium text-gray-700">Días Tomados</span>}
                value={detalleVacaciones.diasTomados % 1 === 0 ? detalleVacaciones.diasTomados : detalleVacaciones.diasTomados.toFixed(1)}
                suffix={<span className="text-xs sm:text-sm text-gray-500">días</span>}
                valueStyle={{ 
                  color: '#1890ff', 
                  fontSize: isMobile ? '20px' : '28px',
                  fontWeight: 'bold'
                }}
                prefix={<CalendarOutlined className="text-blue-500" />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card 
              size="small" 
              className="h-full vacation-stat-card pending"
              style={{
                background: 'linear-gradient(135deg, #fffbf0 0%, #fff7e6 100%)',
                border: '1px solid #ffd591',
                borderRadius: '12px'
              }}
            >
              <Statistic
                title={<span className="text-xs sm:text-sm font-medium text-gray-700">Solicitudes Pendientes</span>}
                value={detalleVacaciones.solicitudesPendientes?.length ?? 0}
                valueStyle={{ 
                  color: '#faad14', 
                  fontSize: isMobile ? '20px' : '28px',
                  fontWeight: 'bold'
                }}
                prefix={<ClockCircleOutlined className="text-yellow-500" />}
              />
            </Card>
          </Col>
        </Row>
      )}

      {/* Alertas importantes */}

      {detalleVacaciones?.proximoVencimiento && (
        <Alert
          message="Próximo vencimiento de vacaciones"
          description={`Algunos de tus días de vacaciones vencerán el ${detalleVacaciones?.proximoVencimiento ? dayjs(detalleVacaciones.proximoVencimiento).format('DD/MM/YYYY') : ''}.`}
          type="info"
          showIcon
          closable
        />
      )}

      {/* Historial de solicitudes - Responsive */}
      <Card title="Historial de Solicitudes">
        {isMobile ? (
          // Vista móvil: Cards
          <div>
            {loading ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                <Text className="text-gray-500 mt-2">Cargando solicitudes...</Text>
              </div>
            ) : solicitudes.length > 0 ? (
              <div className="space-y-0">
                {solicitudes.map((solicitud) => (
                  <SolicitudCard key={solicitud.id} solicitud={solicitud} />
                ))}
              </div>
            ) : (
              <Empty
                description="No tienes solicitudes aún"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              >
                {allowCrear && (
                  <Button type="primary" onClick={() => setModalFormVisible(true)}>
                    Crear Primera Solicitud
                  </Button>
                )}
              </Empty>
            )}
          </div>
        ) : (
          // Vista desktop: Tabla
          <Table
            columns={columns}
            dataSource={solicitudes}
            rowKey="id"
            loading={loading}
            scroll={{ x: 800 }}
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} solicitudes`
            }}
            locale={{
              emptyText: (
                <Empty
                  description="No tienes solicitudes aún"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                >
                  {allowCrear && (
                    <Button type="primary" onClick={() => setModalFormVisible(true)}>
                      Crear Primera Solicitud
                    </Button>
                  )}
                </Empty>
              )
            }}
          />
        )}
      </Card>

      {/* Modal de nueva solicitud */}
      {allowCrear && (
        <SolicitudVacacionesPermisosForm
          visible={modalFormVisible}
          onClose={() => setModalFormVisible(false)}
          onSuccess={cargarDatos}
          usuarioNombre={usuarioNombre}
        />
      )}

      {/* Modal de detalle de solicitud */}
      <Modal
        title={
          <div className="flex items-center space-x-2">
            <HistoryOutlined />
            <span>Detalle de Solicitud</span>
          </div>
        }
        open={modalDetalleVisible}
        onCancel={() => setModalDetalleVisible(false)}
        footer={null}
        width={800}
      >
        {solicitudSeleccionada && (
          <div className="space-y-4">
            {(() => {
              const jefeItem = solicitudSeleccionada.flujoAprobacion?.find(i => (i.tipoAprobador || '').toUpperCase() === 'JEFE_DIRECTO');
              const puedeCancelar = solicitudSeleccionada.estado === 'PENDIENTE' && jefeItem?.estado !== 'APROBADO';
              if (!puedeCancelar) return null;
              return (
                <Alert
                  type="warning"
                  showIcon
                  message="Esta solicitud aún puede cancelarse"
                  description={
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm">
                        Puedes cancelar mientras no haya sido aprobada por tu jefe.
                      </div>
                      <Popconfirm
                        title="¿Cancelar solicitud?"
                        description="Esto marcará la solicitud como cancelada y ya no podrá ser aprobada."
                        okText="Sí, cancelar"
                        cancelText="No"
                        onConfirm={cancelarSolicitudSeleccionada}
                        okButtonProps={{ danger: true, loading: procesandoCancelacion }}
                      >
                        <Button danger loading={procesandoCancelacion}>
                          Cancelar solicitud
                        </Button>
                      </Popconfirm>
                    </div>
                  }
                />
              );
            })()}

            {/* Información básica */}
            <Card size="small">
              <Row gutter={16}>
                <Col span={12}>
                  <div className="space-y-2">
                    <div>
                      <Text type="secondary">Folio:</Text>
                      <div className="mt-1">
                        <Text strong className="text-base" copyable>{solicitudSeleccionada.folio}</Text>
                      </div>
                    </div>
                    <div>
                      <Text type="secondary">Tipo:</Text>
                      <div className="flex items-center space-x-2 mt-1">
                        <div 
                          className="w-3 h-3 rounded-full" 
                          style={{ backgroundColor: getTipoConfigSafe(solicitudSeleccionada.tipo).color }}
                        />
                        <Text strong>{getTipoConfigSafe(solicitudSeleccionada.tipo).nombre}</Text>
                      </div>
                    </div>
                    <div>
                      <Text type="secondary">Fechas:</Text>
                      <div className="mt-1">
                        <Text strong>
                          {formatearFechasInteligente(solicitudSeleccionada)}
                        </Text>
                        <Text className="ml-2 text-blue-600">({solicitudSeleccionada.diasSolicitados % 1 === 0 ? solicitudSeleccionada.diasSolicitados : solicitudSeleccionada.diasSolicitados.toFixed(1)} días)</Text>
                      </div>
                      {solicitudSeleccionada.tipo !== 'MATERNIDAD' &&
                        diasPaternidadDetalle &&
                        diasPaternidadDetalle.length > 0 && (
                          <div className="mt-1 text-xs text-gray-700">
                            <div>Días que se tomarán:</div>
                            <ul className="list-disc list-inside mt-1">
                              {diasPaternidadDetalle.map((d: Date, idx: number) => (
                                <li key={idx}>{dayjs(d).format('dddd DD/MM/YYYY')}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                    </div>
                  </div>
                </Col>
                <Col span={12}>
                  <div className="space-y-2">
                    <div>
                      <Text type="secondary">Estado:</Text>
                      <div className="mt-1">
                        <Tag color={getEstadoColor(solicitudSeleccionada.estado)} icon={getEstadoIcon(solicitudSeleccionada.estado)}>
                          {solicitudSeleccionada.estado}
                        </Tag>
                      </div>
                    </div>
                    <div>
                      <Text type="secondary">Fecha de solicitud:</Text>
                      <div className="mt-1">
                        <Text>{dayjs(solicitudSeleccionada.fechaSolicitud).format('DD/MM/YYYY HH:mm')}</Text>
                      </div>
                    </div>
                  </div>
                </Col>
              </Row>
            </Card>

            {/* Motivo */}
            <Card size="small" title="Motivo">
              <Text>{solicitudSeleccionada.motivo}</Text>
            </Card>

            {/* Documentación - Solo para tipos que requieren documentación */}
            {getTipoConfigSafe(solicitudSeleccionada.tipo).requiereDocumentacion && (
              <Card 
                size="small" 
                title={
                  <div className="flex items-center justify-between">
                    <span className="flex items-center space-x-2">
                      <FileImageOutlined />
                      <span>Documentación</span>
                    </span>
                    {/* Solo permitir edición si la solicitud está pendiente o aprobada y es del usuario actual */}
                    {(solicitudSeleccionada.estado === 'PENDIENTE' || solicitudSeleccionada.estado === 'APROBADA') && solicitudSeleccionada.empleadoId === auth.currentUser?.uid && (
                      <Button
                        type="link"
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => {
                          setEditandoDocumentos(!editandoDocumentos);
                          if (editandoDocumentos) {
                            // Limpiar archivos seleccionados al cancelar
                            setArchivosSeleccionados([]);
                          }
                        }}
                      >
                        {editandoDocumentos ? 'Cancelar' : 'Editar'}
                      </Button>
                    )}
                  </div>
                }
              >
                {/* Mostrar documentos existentes */}
                {solicitudSeleccionada.documentacion && solicitudSeleccionada.documentacion.length > 0 ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {solicitudSeleccionada.documentacion.map((url, index) => (
                        <div key={index} className="relative group">
                          <div className="border-2 border-gray-200 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow bg-white">
                            {/* Verificar si es imagen */}
                            {url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                              <div className="relative">
                                <Image
                                  src={url}
                                  alt={`Documento médico ${index + 1}`}
                                  className="w-full h-48 object-cover"
                                  preview={{
                                    mask: (
                                      <div className="flex flex-col items-center justify-center text-white bg-black bg-opacity-50 h-full">
                                        <EyeOutlined className="text-2xl mb-2" />
                                        <span className="text-sm font-medium">Ver imagen completa</span>
                                      </div>
                                    )
                                  }}
                                />
                                {/* Overlay con información */}
                                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black to-transparent p-3">
                                  <div className="text-white text-sm font-medium">
                                    📄 Documento médico {index + 1}
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="w-full h-48 bg-gradient-to-br from-blue-50 to-indigo-100 flex flex-col items-center justify-center">
                                <div className="text-center p-4">
                                  <div className="w-16 h-16 bg-blue-500 rounded-full flex items-center justify-center mb-3">
                                    <FileImageOutlined className="text-2xl text-white" />
                                  </div>
                                  <Text className="text-sm font-medium text-gray-700 block mb-1">
                                    📄 Documento médico {index + 1}
                                  </Text>
                                  <Button 
                                    type="link" 
                                    size="small" 
                                    className="mt-2 p-0"
                                    onClick={() => window.open(url, '_blank')}
                                  >
                                    <EyeOutlined className="mr-1" />
                                    Abrir archivo
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                          
                          {/* Botón de eliminar - solo en modo edición */}
                          {editandoDocumentos && (
                            <Popconfirm
                              title="¿Eliminar documento médico?"
                              description="Esta acción no se puede deshacer"
                              onConfirm={() => eliminarDocumento(url)}
                              okText="Eliminar"
                              cancelText="Cancelar"
                              okButtonProps={{ danger: true }}
                            >
                              <Button
                                type="primary"
                                danger
                                size="small"
                                icon={<DeleteOutlined />}
                                className="absolute -top-2 -right-2 opacity-0 group-hover:opacity-100 transition-all duration-200 shadow-lg z-10"
                                style={{
                                  borderRadius: '50%',
                                  width: '32px',
                                  height: '32px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center'
                                }}
                              />
                            </Popconfirm>
                          )}
                        </div>
                      ))}
                    </div>
                    
                    {/* Upload component para agregar más documentos */}
                    {editandoDocumentos && (
                      <div className="mt-6 pt-6 border-t border-gray-200">
                        <div className="space-y-4">
                          <Upload
                            multiple
                            accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                            maxCount={5 - (solicitudSeleccionada.documentacion?.length || 0)}
                            onChange={manejarSeleccionArchivos}
                            showUploadList={true}
                            disabled={subiendoDocumentos}
                            className="w-full"
                            beforeUpload={() => false}
                          >
                            <div className="flex flex-col items-center justify-center p-6 bg-gradient-to-br from-green-50 to-blue-50 rounded-lg border-2 border-dashed border-green-300 hover:border-green-400 transition-colors cursor-pointer">
                              <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center mb-3">
                                <UploadOutlined className="text-xl text-white" />
                              </div>
                              <div className="text-sm font-medium text-gray-700 mb-1">
                                📋 Seleccionar más documentos
                              </div>
                              <div className="text-xs text-gray-500">
                                PDF, JPG, PNG, DOC • Máx. {5 - (solicitudSeleccionada.documentacion?.length || 0)} archivos
                              </div>
                            </div>
                          </Upload>
                          
                          <div className="flex justify-center">
                            <Button
                              type="primary"
                              size="large"
                              icon={<UploadOutlined />}
                              loading={subiendoDocumentos}
                              onClick={guardarDocumentos}
                              disabled={archivosSeleccionados.length === 0}
                              className="bg-green-500 hover:bg-green-600 border-green-500 hover:border-green-600 disabled:bg-gray-300 disabled:border-gray-300"
                            >
                              {subiendoDocumentos 
                                ? 'Guardando...' 
                                : archivosSeleccionados.length > 0 
                                  ? `Guardar ${archivosSeleccionados.length} documento(s)`
                                  : 'Selecciona archivos para guardar'
                              }
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    {editandoDocumentos ? (
                      <div className="max-w-md mx-auto space-y-4">
                        <Upload
                          multiple
                          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                          maxCount={5}
                          onChange={manejarSeleccionArchivos}
                          showUploadList={true}
                          disabled={subiendoDocumentos}
                          className="w-full"
                          beforeUpload={() => false}
                        >
                          <div className="flex flex-col items-center justify-center p-8 bg-gradient-to-br from-orange-50 to-red-50 rounded-xl border-2 border-dashed border-orange-300 hover:border-orange-400 transition-colors cursor-pointer">
                            <div className="w-16 h-16 bg-orange-500 rounded-full flex items-center justify-center mb-4">
                              <UploadOutlined className="text-2xl text-white" />
                            </div>
                            <div className="text-lg font-medium text-gray-700 mb-2">
                              🏥 Seleccionar documentos médicos
                            </div>
                            <div className="text-sm text-gray-600 mb-3">
                              Adjunta recetas, incapacidades o comprobantes médicos
                            </div>
                            <div className="text-xs text-gray-500 bg-white px-3 py-1 rounded-full">
                              PDF, JPG, PNG, DOC • Máx. 5 archivos
                            </div>
                          </div>
                        </Upload>
                        
                        <div className="flex justify-center">
                          <Button
                            type="primary"
                            size="large"
                            icon={<UploadOutlined />}
                            loading={subiendoDocumentos}
                            onClick={guardarDocumentos}
                            disabled={archivosSeleccionados.length === 0}
                            className="bg-orange-500 hover:bg-orange-600 border-orange-500 hover:border-orange-600 disabled:bg-gray-300 disabled:border-gray-300"
                          >
                            {subiendoDocumentos 
                              ? 'Guardando...' 
                              : archivosSeleccionados.length > 0 
                                ? `Guardar ${archivosSeleccionados.length} documento(s)`
                                : 'Selecciona archivos para guardar'
                            }
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-gray-400">
                        <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                          <FileImageOutlined className="text-3xl" />
                        </div>
                        <div className="text-lg font-medium mb-2">No hay documentos médicos</div>
                        <div className="text-sm">Esta solicitud no tiene documentación adjunta</div>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            )}

            {/* Desglose de vacaciones */}
            {solicitudSeleccionada.tipo === 'VACACIONES' && (
              <Card size="small" title="Desglose de Días de Vacaciones">
                <Row gutter={16}>
                  <Col span={12}>
                    <Statistic
                      title="Días Vencidos Utilizados"
                      value={solicitudSeleccionada.diasVencidosUtilizados || 0}
                      valueStyle={{ color: '#ff4d4f' }}
                    />
                  </Col>
                  <Col span={12}>
                    <Statistic
                      title="Días Disponibles Utilizados"
                      value={solicitudSeleccionada.diasDisponiblesUtilizados || 0}
                      valueStyle={{ color: '#52c41a' }}
                    />
                  </Col>
                </Row>
              </Card>
            )}

            {/* Flujo de aprobación */}
            {solicitudSeleccionada.flujoAprobacion.length > 0 && (
              <Card size="small" title="Flujo de Aprobación">
                <Timeline>
                  {solicitudSeleccionada.flujoAprobacion.map((item, index) => (
                    <Timeline.Item
                      key={index}
                      color={
                        item.estado === 'APROBADO' ? 'green' :
                        item.estado === 'RECHAZADO' ? 'red' : 'blue'
                      }
                      dot={
                        item.estado === 'APROBADO' ? <CheckCircleOutlined /> :
                        item.estado === 'RECHAZADO' ? <CloseCircleOutlined /> :
                        <ClockCircleOutlined />
                      }
                    >
                      <div>
                        <Text strong>{item.aprobadorNombre}</Text>
                        <Text className="ml-2 text-gray-500">({item.tipoAprobador})</Text>
                      </div>
                      <div className="text-sm text-gray-600">
                        {item.estado === 'PENDIENTE' ? (
                          <span>Plazo máximo: {dayjs(item.plazoMaximo).format('DD/MM/YYYY')}</span>
                        ) : item.estado === 'CANCELADO' ? (
                          <span className="text-gray-500">Cancelado</span>
                        ) : (
                          <span>
                            {item.estado === 'APROBADO' ? '✅ Aprobado' : '❌ Rechazado'}
                          </span>
                        )}
                      </div>
                      {item.comentarios && (
                        <div className="text-sm text-gray-700 mt-1">
                          "{item.comentarios}"
                        </div>
                      )}
                    </Timeline.Item>
                  ))}
                </Timeline>
              </Card>
            )}

            {/* Historial de cambios */}
            {solicitudSeleccionada.historial.length > 0 && (
              <Card size="small" title="Historial de Cambios">
                <Timeline>
                  {solicitudSeleccionada.historial.map((item, index) => (
                    <Timeline.Item key={index}>
                      <div>
                        <Text strong className="text-sm">{item.accion}</Text>
                        <div className="text-xs text-gray-500">
                          {dayjs(item.fecha).format('DD/MM/YYYY HH:mm')} - {item.usuarioNombre}
                        </div>
                        {item.comentario && (
                          <div className="text-xs text-gray-600 mt-1">
                            {item.comentario}
                          </div>
                        )}
                      </div>
                    </Timeline.Item>
                  ))}
                </Timeline>
              </Card>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default DashboardSolicitudesUsuario;
