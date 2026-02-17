// src/pages/AsistenciasAdmin.tsx
import React, { useState, useEffect } from 'react';
import { Table, DatePicker, Select, Tag, Button, Badge, Modal, Form, TimePicker, Checkbox, Popconfirm, Menu, Dropdown } from 'antd';
import { Filter, RefreshCw, FileText, MessageSquare, Clock, Utensils, LogOut, Trash2, ShirtIcon, Edit, History, MoreVertical, Calendar, Eye } from 'lucide-react';
import dayjs from 'dayjs';
import { notification } from 'antd';
import { exportAsistenciasToExcel } from '../../utils/excelExport';
import ComentarioModal from '../../components/modals/ComentarioModal';
import ExportAsistenciasModal from '../../components/ExportAsistenciasModal';
import UserHistoryModal from '../../components/modals/UserHistoryModal';
import DetallePermisoModal from '../../components/modals/DetallePermisoModal';
import UserAvatar from '../../components/cards/UserAvatar';
import { formatTimeTo12Hour } from '../../utils/timeUtils';
import { useAuthAndUsers } from '../../hooks/useAuthAndUsers';
import { useAsistencias } from '../../hooks/useAsistencias';
import { RegistroAsistenciaExtended } from '../../types/RegistroAsistencia';
import { solicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';
import { db, getDoc, doc } from '../../services/firebaseConfig';
import { User } from '../../types/User';
import { fetchAsistenciasPorRango } from '../../services/asistenciasService';
import { vacationService } from '../../services/vacationService';
import { CONFIGURACION_TIPOS_SOLICITUD } from '../../types/SolicitudVacacionesPermisos';

const { Option } = Select;

const diasInhabiles = [
  '2025-05-01', // ejemplo: 1 de mayo de 2025
];

const AsistenciasAdmin: React.FC = () => {
  const { users, userRole } = useAuthAndUsers();
  const {
    registros,
    ubicaciones,
    loading,
    filterLoading,
    pagination,
    setPagination,
    filters,
    setFilters,
    handleFilter,
    resetFilters,
    handleCommentSave,
    handleToggleUniforme,
    handleEditChequeosSave,
    handleDeleteChequeo,
  } = useAsistencias();

  const [isModalVisible, setIsModalVisible] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<RegistroAsistenciaExtended | null>(null);
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [isEditChequeosModalVisible, setIsEditChequeosModalVisible] = useState(false);
  const [currentChequeosRecord, setCurrentChequeosRecord] = useState<RegistroAsistenciaExtended | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [selectedUserForHistory, setSelectedUserForHistory] = useState<string | null>(null);
  const [showPermisoModal, setShowPermisoModal] = useState(false);
  const [selectedPermisoRecord, setSelectedPermisoRecord] = useState<RegistroAsistenciaExtended | null>(null);
  const [form] = Form.useForm();

  // 🔥 Cargar datos al montar el componente
  useEffect(() => {
    console.log('🟢 [AsistenciasAdmin] Componente montado. Estado de filters:', {
      dia: filters.dia?.format('DD/MM/YYYY'),
      mes: filters.mes?.format('MM/YYYY'),
    });

    if (!filters.dia) {
      console.log('📅 No hay día seleccionado. Inicializando filtros al día de hoy...');
      resetFilters();
    } else {
      console.log('✅ Filtros listos. Cargando asistencias para:', filters.dia.format('DD/MM/YYYY'));
      handleFilter();
    }
  }, [filters.dia, handleFilter, resetFilters]);

  // Abrir modal de comentario
  const openCommentModal = (record: RegistroAsistenciaExtended) => {
    setCurrentRecord(record);
    setIsModalVisible(true);
  };

  const openPermisoModal = (record: RegistroAsistenciaExtended) => {
    setSelectedPermisoRecord(record);
    setShowPermisoModal(true);
  };

  // Cancelar modal de comentario
  const handleModalCancel = () => {
    setIsModalVisible(false);
    setCurrentRecord(null);
  };

  // Abrir modal de edición de chequeos
  const openEditChequeosModal = (record: RegistroAsistenciaExtended) => {
    setCurrentChequeosRecord(record);
    setIsEditChequeosModalVisible(true);
    const entrada = record.chequeos.find((c) => c.tipo === 'entrada');
    const inicioComida = record.chequeos.find((c) => c.tipo === 'inicioComida');
    const finComida = record.chequeos.find((c) => c.tipo === 'finComida');
    const salida = record.chequeos.find((c) => c.tipo === 'salida');

    form.setFieldsValue({
      entrada: {
        time: entrada ? dayjs(entrada.fecha) : null,
        esRetardo: entrada?.esRetardo === true,
        ubicacionId: entrada?.ubicacionId || null,
      },
      inicioComida: {
        time: inicioComida ? dayjs(inicioComida.fecha) : null,
        ubicacionId: inicioComida?.ubicacionId || null,
      },
      finComida: {
        time: finComida ? dayjs(finComida.fecha) : null,
        ubicacionId: finComida?.ubicacionId || null,
      },
      salida: {
        time: salida ? dayjs(salida.fecha) : null,
        ubicacionId: salida?.ubicacionId || null,
      },
    });
  };

  // Cancelar modal de edición de chequeos
  const handleEditChequeosCancel = () => {
    setIsEditChequeosModalVisible(false);
    setCurrentChequeosRecord(null);
    form.resetFields();
  };

  // Abrir modal de historial de usuario
  const handleOpenUserHistory = (user: User) => {
    setSelectedUserForHistory(user.id);
    setShowHistoryModal(true);
  };

  // Cerrar modal de historial de usuario
  const handleCloseUserHistory = () => {
    setShowHistoryModal(false);
    setSelectedUserForHistory(null);
  };

  // Manejar exportación de asistencias
  const handleExportAsistencias = async (options: { fechaInicio: any; fechaFin: any; usuarios: 'todos' | 'conRegistros' | 'soloUsuario'; userId?: string }) => {
    setExportLoading(true);
    try {
      const fechaInicioSolicitada = dayjs(options.fechaInicio);
      const fechaFinSolicitada = dayjs(options.fechaFin);

      if (options.usuarios === 'soloUsuario' && !options.userId) {
        notification.error({
          message: 'Falta usuario',
          description: 'Selecciona un usuario para exportar.',
        });
        return;
      }

      console.log('📊 [Export] Iniciando exportación:', {
        fechaInicio: fechaInicioSolicitada.format('DD/MM/YYYY'),
        fechaFin: fechaFinSolicitada.format('DD/MM/YYYY'),
        filtroActual: filters.dia?.format('DD/MM/YYYY'),
        registrosActuales: registros.length
      });

      let registrosExportar: RegistroAsistenciaExtended[] = [];

      const mergeVacacionesManualesIntoRegistros = async (items: RegistroAsistenciaExtended[]) => {
        try {
          const userIds = (() => {
            if (options.usuarios === 'soloUsuario' && options.userId) return [options.userId];

            // Si exporta "todos", incluir usuarios activos aunque no tengan registros en el rango
            if (options.usuarios === 'todos') {
              return (users || [])
                .filter((u) => !u.disabled)
                .map((u) => u.id)
                .filter(Boolean);
            }

            // "conRegistros": solo los que aparecen en los registros base
            return Array.from(new Set(items.map((r) => r.userId).filter(Boolean)));
          })();
          if (userIds.length === 0) return items;

          const inicioRango = fechaInicioSolicitada.clone().startOf('day');
          const finRango = fechaFinSolicitada.clone().startOf('day');

          const configVac = CONFIGURACION_TIPOS_SOLICITUD['VACACIONES'];
          const colorVacaciones = configVac?.color || '#722ed1';

          // Map: userId -> (YYYY-MM-DD -> { motivo, esMedioDia, folio })
          const manualByUser = new Map<string, Map<string, { motivo: string; esMedioDia: boolean; folio: string }>>();

          await Promise.all(
            userIds.map(async (uid) => {
              const historial = await vacationService.getHistorialVacaciones(uid);
              if (!historial?.periodos || historial.periodos.length === 0) return;

              const dateMap = new Map<string, { motivo: string; esMedioDia: boolean; folio: string }>();

              (historial.periodos || []).forEach((p: any) => {
                const detalles = Array.isArray(p?.detallesDiasTomados) ? p.detallesDiasTomados : [];
                detalles.forEach((det: any) => {
                  const anio = typeof det?.año === 'number' ? det.año : null;
                  const mes = typeof det?.mes === 'number' ? det.mes : null;
                  const dias = Array.isArray(det?.diasSeleccionados) ? det.diasSeleccionados : [];
                  if (!anio || !mes || dias.length === 0) return;

                  const motivo = (det?.comentarios && String(det.comentarios).trim()) ? String(det.comentarios).trim() : 'Vacaciones (gestión manual)';
                  const esMedioDia = det?.esMedioDia === true;
                  const folio = det?.id ? `MANUAL-${String(det.id)}` : 'MANUAL';

                  dias.forEach((d: any) => {
                    if (typeof d !== 'number') return;
                    const fechaDetalle = dayjs(new Date(anio, mes - 1, d)).startOf('day');
                    if (fechaDetalle.isBefore(inicioRango, 'day') || fechaDetalle.isAfter(finRango, 'day')) return;
                    const key = fechaDetalle.format('YYYY-MM-DD');
                    dateMap.set(key, { motivo, esMedioDia, folio });
                  });
                });
              });

              if (dateMap.size > 0) {
                manualByUser.set(uid, dateMap);
              }
            })
          );

          if (manualByUser.size === 0) return items;

          // 1) Enriquecer registros existentes
          const enriched = items.map((r) => {
            const key = dayjs(r.timestamp).format('YYYY-MM-DD');
            const map = manualByUser.get(r.userId);
            const manual = map?.get(key);
            if (!manual) return r;

            // Si ya tiene permiso (solicitud aprobada), respetarlo
            if (r.permisoDelDia) return r;

            return {
              ...r,
              permisoDelDia: {
                tipo: configVac?.nombre || 'Vacaciones',
                esMedioDia: manual.esMedioDia,
                motivo: manual.motivo,
                folio: manual.folio,
                color: colorVacaciones,
              }
            } as RegistroAsistenciaExtended;
          });

          // 2) Crear virtuales por vacaciones manuales cuando no hay registro de asistencia ese día
          const existingKey = new Set(enriched.map((r) => `${r.userId}__${dayjs(r.timestamp).format('YYYY-MM-DD')}`));

          const virtuales: RegistroAsistenciaExtended[] = [];
          for (const [uid, map] of manualByUser.entries()) {
            for (const [key, manual] of map.entries()) {
              const unique = `${uid}__${key}`;
              if (existingKey.has(unique)) continue;

              // Obtener datos de usuario (solo si hace falta)
              let userData: User | undefined = undefined;
              try {
                const userDoc = await getDoc(doc(db, 'usuarios', uid));
                if (userDoc.exists()) {
                  userData = { id: userDoc.id, ...userDoc.data() } as User;
                }
              } catch (error) {
                console.error(`Error al cargar usuario ${uid}:`, error);
              }

              virtuales.push({
                id: `virtual-manual-vac-${uid}-${key}`,
                userId: uid,
                ubicacionId: '',
                chequeos: [],
                timestamp: dayjs(key, 'YYYY-MM-DD').toDate(),
                comentario: '',
                trajoUniforme: false,
                userData,
                permisoDelDia: {
                  tipo: configVac?.nombre || 'Vacaciones',
                  esMedioDia: manual.esMedioDia,
                  motivo: manual.motivo,
                  folio: manual.folio,
                  color: colorVacaciones,
                }
              } as RegistroAsistenciaExtended);

              existingKey.add(unique);
            }
          }

          if (virtuales.length > 0) {
            enriched.push(...virtuales);
          }

          return enriched;
        } catch (error) {
          console.error('❌ [Export] Error al integrar vacaciones manuales:', error);
          return items;
        }
      };

      // Si estamos viendo exactamente el mismo día, usar los datos actuales que ya tienen permisos
      if (filters.dia && 
          fechaInicioSolicitada.isSame(filters.dia, 'day') && 
          fechaFinSolicitada.isSame(filters.dia, 'day')) {
        console.log('📊 [Export] Usando datos actuales con permisos:', registros.length, 'registros');
        registrosExportar = options.usuarios === 'soloUsuario' && options.userId
          ? registros.filter((r) => r.userId === options.userId)
          : [...registros];

        // Verificar que los datos tienen permisos
        const registrosConPermisos = registrosExportar.filter(r => r.permisoDelDia);
        console.log('📊 [Export] Registros con permisos:', registrosConPermisos.length);

      } else if (fechaInicioSolicitada.isSame(fechaFinSolicitada, 'day')) {
        // Si es un día específico diferente al actual, intentar cargar con permisos
        console.log('📊 [Export] Cargando día específico con permisos');

        try {
          // Obtener registros básicos
          registrosExportar = await fetchAsistenciasPorRango({ 
            fechaInicio: options.fechaInicio, 
            fechaFin: options.fechaFin,
            userId: options.usuarios === 'soloUsuario' ? options.userId : undefined,
          });

          // Agregar permisos manualmente para este día
          const resumenPermisos = await solicitudVacacionesPermisosService.getResumenPermisosDelDia(fechaInicioSolicitada.toDate());
          console.log('📊 [Export] Permisos obtenidos:', resumenPermisos.size);

          // Agregar permisos a registros existentes
          registrosExportar.forEach(registro => {
            if (registro.userId && resumenPermisos.has(registro.userId)) {
              registro.permisoDelDia = resumenPermisos.get(registro.userId);
            }
          });

          // Crear registros virtuales para usuarios con permisos pero sin asistencia
          const usuariosConAsistencia = new Set(registrosExportar.map(r => r.userId));
          for (const [userId, permisoInfo] of resumenPermisos.entries()) {
            if (options.usuarios === 'soloUsuario' && options.userId && userId !== options.userId) continue;
            if (!usuariosConAsistencia.has(userId)) {
              // Obtener datos del usuario
              let userData: User | undefined = undefined;

              try {
                const userDoc = await getDoc(doc(db, 'usuarios', userId));
                if (userDoc.exists()) {
                  userData = { id: userDoc.id, ...userDoc.data() } as User;
                }
              } catch (error) {
                console.error(`Error al cargar usuario ${userId}:`, error);
              }

              const registroVirtual: RegistroAsistenciaExtended = {
                id: `virtual-${userId}-${fechaInicioSolicitada.format('YYYY-MM-DD')}`,
                userId,
                ubicacionId: '',
                chequeos: [],
                timestamp: fechaInicioSolicitada.toDate(),
                comentario: `Usuario con ${permisoInfo.tipo.toLowerCase()} aprobado`,
                trajoUniforme: false,
                userData,
                permisoDelDia: permisoInfo
              };

              registrosExportar.push(registroVirtual);
            }
          }

        } catch (error) {
          console.error('Error al cargar permisos:', error);
          notification.warning({
            message: 'Información de Permisos',
            description: 'No se pudieron cargar los permisos para este día. El Excel incluirá solo datos de asistencia.',
            duration: 5,
          });
        }

      } else {
        // Para rangos múltiples, cargar permisos día por día
        console.log('📊 [Export] Cargando rango múltiple con permisos');

        // Mostrar notificación de progreso
        notification.info({
          message: 'Cargando Permisos',
          description: 'Obteniendo información de permisos para el rango seleccionado. Esto puede tomar unos momentos...',
          duration: 3,
        });

        try {
          // Obtener registros básicos
          registrosExportar = await fetchAsistenciasPorRango({ 
            fechaInicio: options.fechaInicio, 
            fechaFin: options.fechaFin,
            userId: options.usuarios === 'soloUsuario' ? options.userId : undefined,
          });

          // Generar lista de días en el rango
          const diasDelRango = [];
          let currentDay = fechaInicioSolicitada.clone();
          while (currentDay.isSameOrBefore(fechaFinSolicitada, 'day')) {
            diasDelRango.push(currentDay.clone());
            currentDay = currentDay.add(1, 'day');
          }

          console.log('📊 [Export] Procesando', diasDelRango.length, 'días');

          // Procesar permisos día por día
          for (const dia of diasDelRango) {
            try {
              const resumenPermisos = await solicitudVacacionesPermisosService.getResumenPermisosDelDia(dia.toDate());
              console.log(`📊 [Export] Día ${dia.format('DD/MM/YYYY')}: ${resumenPermisos.size} permisos`);

              // Agregar permisos a registros existentes de ese día
              registrosExportar.forEach(registro => {
                const registroFecha = dayjs(registro.timestamp);
                if (registroFecha.isSame(dia, 'day') && registro.userId && resumenPermisos.has(registro.userId)) {
                  registro.permisoDelDia = resumenPermisos.get(registro.userId);
                }
              });

              // Crear registros virtuales para usuarios con permisos pero sin asistencia
              const usuariosConAsistenciaDelDia = new Set(
                registrosExportar
                  .filter(r => dayjs(r.timestamp).isSame(dia, 'day'))
                  .map(r => r.userId)
              );

              for (const [userId, permisoInfo] of resumenPermisos.entries()) {
                if (options.usuarios === 'soloUsuario' && options.userId && userId !== options.userId) continue;
                if (!usuariosConAsistenciaDelDia.has(userId)) {
                  // Obtener datos del usuario
                  let userData: User | undefined = undefined;

                  try {
                    const userDoc = await getDoc(doc(db, 'usuarios', userId));
                    if (userDoc.exists()) {
                      userData = { id: userDoc.id, ...userDoc.data() } as User;
                    }
                  } catch (error) {
                    console.error(`Error al cargar usuario ${userId}:`, error);
                  }

                  const registroVirtual: RegistroAsistenciaExtended = {
                    id: `virtual-${userId}-${dia.format('YYYY-MM-DD')}`,
                    userId,
                    ubicacionId: '',
                    chequeos: [],
                    timestamp: dia.toDate(),
                    comentario: `Usuario con ${permisoInfo.tipo.toLowerCase()} aprobado`,
                    trajoUniforme: false,
                    userData,
                    permisoDelDia: permisoInfo
                  };

                  registrosExportar.push(registroVirtual);
                }
              }

            } catch (error) {
              console.error(`Error al obtener permisos para ${dia.format('DD/MM/YYYY')}:`, error);
            }
          }

          const totalPermisosAgregados = registrosExportar.filter(r => r.permisoDelDia).length;
          console.log('📊 [Export] Total registros con permisos:', totalPermisosAgregados);

          if (totalPermisosAgregados > 0) {
            notification.success({
              message: 'Permisos Cargados',
              description: `Se cargaron permisos para ${totalPermisosAgregados} registros en el rango seleccionado.`,
              duration: 3,
            });
          }

        } catch (error) {
          console.error('Error al cargar permisos para rango múltiple:', error);
          notification.warning({
            message: 'Error al Cargar Permisos',
            description: 'No se pudieron cargar todos los permisos. El Excel incluirá los datos disponibles.',
            duration: 5,
          });
        }
      }

      if (options.usuarios === 'conRegistros') {
        const usuariosConRegistros = Array.from(new Set(registrosExportar.map((r) => r.userId)));
        registrosExportar = registrosExportar.filter((r) => usuariosConRegistros.includes(r.userId));
      }

      if (options.usuarios === 'soloUsuario' && options.userId) {
        registrosExportar = registrosExportar.filter((r) => r.userId === options.userId);
      }

      // Integrar vacaciones capturadas manualmente desde Gestión de Vacaciones (historial.detallesDiasTomados)
      registrosExportar = await mergeVacacionesManualesIntoRegistros(registrosExportar);

      console.log('📊 [Export] Exportando', registrosExportar.length, 'registros');

      const selectedUserName =
        options.usuarios === 'soloUsuario' && options.userId
          ? (users.find((u) => u.id === options.userId)?.nombre || '')
          : '';

      exportAsistenciasToExcel(
        registrosExportar,
        {
          fechaInicio: options.fechaInicio,
          fechaFin: options.fechaFin,
          usuarios: options.usuarios === 'soloUsuario' ? 'todos' : options.usuarios,
          diasInhabiles,
        },
        options.usuarios === 'soloUsuario' && selectedUserName
          ? `asistencias_${selectedUserName}_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx`
          : undefined,
      );

      notification.success({
        message: 'Éxito',
        description: 'Archivo Excel exportado correctamente.',
      });
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo exportar el archivo.',
      });
      console.error('Error export:', error);
    } finally {
      setExportLoading(false);
    }
  };

  // Menú de acciones
  const getActionsMenu = (record: RegistroAsistenciaExtended) => (
    <Menu>
      {userRole === 'admin' && (
        <Menu.Item
          key="edit"
          icon={<Edit className="w-4 h-4" />}
          onClick={() => openEditChequeosModal(record)}
        >
          Editar horarios
        </Menu.Item>
      )}
      <Menu.Item
        key="history"
        icon={<History className="w-4 h-4" />}
        onClick={() => record.userData && handleOpenUserHistory(record.userData)}
        disabled={!record.userData}
      >
        Ver historial
      </Menu.Item>
    </Menu>
  );

  // Columnas de la tabla
  const columns = [
    {
      title: 'Usuario',
      key: 'userName',
      render: (_: any, record: RegistroAsistenciaExtended) => {
        const esRegistroVirtual = record.id.startsWith('virtual-');

        return (
          <div className="flex items-center space-x-2">
            <UserAvatar
              photoUrl={record.userData?.photoUrl || null}
              nombre={record.userData?.nombre || 'Usuario no encontrado'}
              email={record.userData?.email || 'Sin email'}
              size={32}
              shape="circle"
              className="flex-shrink-0"
            />
            <div className="flex flex-col">
              <span className={`font-medium ${esRegistroVirtual ? 'text-purple-700' : 'text-gray-800'}`}>
                {record.userData?.nombre || 'Usuario no encontrado'}
              </span>
              {esRegistroVirtual && record.permisoDelDia && (
                <span className="text-xs text-purple-600 font-medium">
                  Con permiso aprobado
                </span>
              )}
              {esRegistroVirtual && !record.permisoDelDia && (
                <span className="text-xs text-gray-500 font-medium">
                  Sin chequeo
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Fecha',
      key: 'date',
      render: (_: any, record: RegistroAsistenciaExtended) => (
        <span className="text-gray-600">{dayjs(record.timestamp).format('DD/MM/YYYY')}</span>
      ),
    },
    {
      title: (
        <div className="flex items-center space-x-1">
          <ShirtIcon className="w-4 h-4 text-purple-500" />
          <span>Uniforme</span>
        </div>
      ),
      key: 'trajoUniforme',
      render: (_: any, record: RegistroAsistenciaExtended) => {
        const esRegistroVirtual = record.id.startsWith('virtual-');

        if (esRegistroVirtual) {
          return <span className="text-gray-400">—</span>;
        }

        return (
          <div className="flex items-center justify-center">
            <Button
              type="text"
              onClick={() => handleToggleUniforme(record.id, record.trajoUniforme || false)}
              className={`border-0 p-2 rounded-lg transition-all duration-200 hover:scale-105 ${
                record.trajoUniforme
                  ? 'bg-green-100 hover:bg-green-200 text-green-700'
                  : 'bg-red-100 hover:bg-red-200 text-red-700'
              }`}
            >
              <div className="flex items-center space-x-1">
                <ShirtIcon className="w-4 h-4" />
                <span className="text-xs font-medium">{record.trajoUniforme ? 'Sí' : 'No'}</span>
              </div>
            </Button>
          </div>
        );
      },
    },
    {
      title: 'Comentario',
      key: 'comentario',
      render: (_: any, record: RegistroAsistenciaExtended) => (
        <Badge count={record.comentario ? 1 : 0} offset={[0, -20]} className="comment-badge">
          <Button
            icon={<MessageSquare className="w-4 h-4" />}
            onClick={() => openCommentModal(record)}
            className="border-gray-200 text-gray-600 hover:bg-gray-100 rounded-md flex items-center"
          >
            {record.comentario ? 'Ver' : 'No'}
          </Button>
        </Badge>
      ),
    },
    {
      title: (
        <div className="flex items-center space-x-1">
          <Calendar className="w-4 h-4 text-purple-500" />
          <span>Permiso</span>
        </div>
      ),
      key: 'permiso',
      render: (_: any, record: RegistroAsistenciaExtended) => {
        if (!record.permisoDelDia) {
          return <span className="text-gray-400">—</span>;
        }

        const { tipo, esMedioDia, horaInicio, horaFin, folio, color } = record.permisoDelDia;

        return (
          <div className="flex items-center space-x-2">
            <div className="flex flex-col space-y-1">
              <div className="flex items-center space-x-1">
                <div 
                  className="w-2 h-2 rounded-full" 
                  style={{ backgroundColor: color }}
                />
                <span className="text-xs font-medium text-gray-700">
                  {tipo}
                </span>
              </div>

              {esMedioDia && (
                <Tag color="orange" className="text-xs">
                  Medio día
                  {horaInicio && horaFin && (
                    <span className="ml-1">
                      {horaInicio}-{horaFin}
                    </span>
                  )}
                </Tag>
              )}

              {!esMedioDia && (
                <Tag color="blue" className="text-xs">
                  Día completo
                </Tag>
              )}

              <span className="text-xs text-gray-500">
                #{folio}
              </span>
            </div>

            <Button
              type="text"
              size="small"
              icon={<Eye className="w-3 h-3" />}
              onClick={() => openPermisoModal(record)}
              className="text-purple-600 hover:text-purple-800 hover:bg-purple-50 border-0 p-1"
              title="Ver detalles del permiso"
            />
          </div>
        );
      },
    },
    {
      title: (
        <div className="flex items-center space-x-1">
          <Clock className="w-4 h-4 text-blue-500" />
          <span>Entrada</span>
        </div>
      ),
      key: 'entrada',
      render: (_: any, record: RegistroAsistenciaExtended) => {
        const esRegistroVirtual = record.id.startsWith('virtual-');

        if (esRegistroVirtual) {
          if (record.permisoDelDia) {
            return (
              <div className="flex items-center justify-center">
                <Tag color="purple" className="text-xs">
                  Con permiso
                </Tag>
              </div>
            );
          } else {
            return (
              <div className="flex items-center justify-center">
                <Tag color="default" className="text-xs">
                  Sin chequeo
                </Tag>
              </div>
            );
          }
        }

        const entrada = record.chequeos.find((c) => c.tipo === 'entrada');
        if (!entrada) return <span className="text-gray-400">—</span>;

        return (
          <div className="flex items-center space-x-1">
            <span className="text-gray-600">{formatTimeTo12Hour(entrada.fecha)}</span>
            <span className="text-gray-400 text-xs">
              ({entrada.ubicacionNombre || 'Sin ubicación'})
            </span>
            {entrada.esRetardo && <Tag color="orange" className="ml-1 text-xs">Retardo</Tag>}
          </div>
        );
      },
    },
    {
      title: (
        <div className="flex items-center space-x-1">
          <Utensils className="w-4 h-4 text-orange-400" />
          <span>Inicio Comida</span>
        </div>
      ),
      key: 'inicioComida',
      render: (_: any, record: RegistroAsistenciaExtended) => {
        const esRegistroVirtual = record.id.startsWith('virtual-');

        if (esRegistroVirtual) {
          return <span className="text-gray-400">—</span>;
        }

        const inicioComida = record.chequeos.find((c) => c.tipo === 'inicioComida');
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
          <Utensils className="w-4 h-4 text-orange-400" />
          <span>Fin Comida</span>
        </div>
      ),
      key: 'finComida',
      render: (_: any, record: RegistroAsistenciaExtended) => {
        const esRegistroVirtual = record.id.startsWith('virtual-');

        if (esRegistroVirtual) {
          return <span className="text-gray-400">—</span>;
        }

        const finComida = record.chequeos.find((c) => c.tipo === 'finComida');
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
          <LogOut className="w-4 h-4 text-blue-500" />
          <span>Salida</span>
        </div>
      ),
      key: 'salida',
      render: (_: any, record: RegistroAsistenciaExtended) => {
        const esRegistroVirtual = record.id.startsWith('virtual-');

        if (esRegistroVirtual) {
          return <span className="text-gray-400">—</span>;
        }

        const salida = record.chequeos.find((c) => c.tipo === 'salida');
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
      title: 'Acciones',
      key: 'acciones',
      render: (_: any, record: RegistroAsistenciaExtended) => (
        <Dropdown overlay={getActionsMenu(record)} trigger={['click']} placement="bottomRight">
          <Button
            icon={<MoreVertical className="w-4 h-4" />}
            className="btn-secondary"
          >
            Opciones
          </Button>
        </Dropdown>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header Section */}
        <div className="card">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 bg-blue-50 rounded-xl border border-blue-100">
                <Clock className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h1 className="text-2xl font-medium text-gray-900">Control de Asistencia</h1>
                <p className="text-sm text-gray-500 mt-1">Gestiona y revisa los registros de asistencia</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-2xl font-semibold text-gray-900">{registros.length}</div>
                <div className="text-xs text-gray-500">Registros</div>
              </div>
            </div>
          </div>
        </div>

        {/* Filters Section */}
        <div className="card">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between mb-4">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-gray-500" />
              <h2 className="text-base font-medium text-gray-900">Filtros</h2>
            </div>
            <div className="flex items-center gap-2">
              <Button
                icon={<RefreshCw className="w-4 h-4" />}
                onClick={resetFilters}
                className="btn-secondary"
              >
                Limpiar
              </Button>
              <Button
                type="primary"
                icon={<Filter className="w-4 h-4" />}
                loading={filterLoading}
                onClick={handleFilter}
                className="btn-primary"
              >
                Aplicar
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Día Específico</label>
              <DatePicker
                format="DD/MM/YYYY"
                value={filters.dia}
                onChange={(date) => setFilters({ ...filters, dia: date, mes: date ? date : filters.mes })}
                className="w-full"
                allowClear={false}
                placeholder="Seleccionar día"
              />

            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Mes</label>
              <DatePicker
                picker="month"
                format="MM/YYYY"
                value={filters.mes}
                onChange={(date) => setFilters({ ...filters, mes: date, dia: null })}
                className="w-full"
                placeholder="Seleccionar mes"
              />

            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Usuario</label>
              <Select
                allowClear
                showSearch
                placeholder="Buscar y seleccionar usuario"
                className="w-full"
                value={filters.userId}
                onChange={(value) => setFilters({ ...filters, userId: value })}
                filterOption={(input, option) => {
                  const user = users.find((u) => u.id === option?.value);
                  return user?.nombre?.toLowerCase().includes(input.toLowerCase()) || false;
                }}
                optionFilterProp="children"

                notFoundContent={
                  <div className="p-3 text-center text-gray-500">
                    <div className="w-8 h-8 mx-auto mb-2 bg-gray-100 rounded-full flex items-center justify-center">
                      <span className="text-sm">🔍</span>
                    </div>
                    <p className="text-sm">No se encontraron usuarios</p>
                  </div>
                }
              >
                {users.map((user) => (
                  <Option key={user.id} value={user.id}>
                    <div className="flex items-center gap-2">
                      <UserAvatar
                        photoUrl={user.photoUrl || null}
                        nombre={user.nombre}
                        email={user.email || 'Sin email'}
                        size={24}
                        shape="circle"
                      />
                      <span className="font-medium">{user.nombre}</span>
                      {user.email && <span className="text-xs text-gray-500">({user.email})</span>}
                    </div>
                  </Option>
                ))}
              </Select>
            </div>
          </div>
        </div>

        {/* Table Section */}
        <div className="card">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between mb-4">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-gray-500" />
              <h2 className="text-base font-medium text-gray-900">Registros de Asistencia</h2>
            </div>
            <Button
              icon={<FileText className="w-4 h-4" />}
              onClick={() => setExportModalVisible(true)}
              className="btn-secondary"
            >
              Exportar Excel
            </Button>
          </div>

          {/* Indicador de fecha actual */}
          <div className="mb-4 px-4 py-2 bg-white border border-gray-200 rounded-lg">
            <span className="text-sm text-gray-700">
              <strong>Fecha mostrada:</strong> {filters.dia?.format('DD [de] MMMM, YYYY') || 'Cargando...'}
            </span>
          </div>

          <Table
            columns={columns}
            dataSource={registros}
            rowKey="id"
            loading={loading}
            pagination={{
              ...pagination,
              showSizeChanger: true,
              showQuickJumper: true,
              showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} registros`,
              className: 'custom-pagination',
            }}
            onChange={(pagination) => setPagination(pagination as any)}
            scroll={{ x: true }}
            className="custom-table"
          />
        </div>

        {/* Modals */}
        {currentRecord && (
          <ComentarioModal
            visible={isModalVisible}
            onCancel={handleModalCancel}
            onSave={handleCommentSave}
            recordId={currentRecord.id}
            initialComment={currentRecord.comentario || ''}
          />
        )}

        <ExportAsistenciasModal
          visible={exportModalVisible}
          onCancel={() => setExportModalVisible(false)}
          onExport={handleExportAsistencias}
          loading={exportLoading}
          users={users}
        />

        {selectedUserForHistory && users.find(u => u.id === selectedUserForHistory) && (
          <UserHistoryModal
            visible={showHistoryModal}
            onClose={handleCloseUserHistory}
            user={users.find(u => u.id === selectedUserForHistory)!}
            currentMonth={filters.mes || dayjs()}
            onCommentModalOpen={openCommentModal}
            onToggleUniforme={(record) => handleToggleUniforme(record.id, record.trajoUniforme || false)}
          />
        )}

        <DetallePermisoModal
          visible={showPermisoModal}
          onClose={() => setShowPermisoModal(false)}
          permisoInfo={selectedPermisoRecord?.permisoDelDia || null}
          userData={selectedPermisoRecord?.userData}
          fecha={(() => {
            const timestamp = selectedPermisoRecord?.timestamp;
            if (!timestamp) return new Date();
            if (timestamp instanceof Date) return timestamp;
            if (typeof (timestamp as any).toDate === 'function') {
              return (timestamp as any).toDate();
            }
            return new Date();
          })()}
        />

        {currentChequeosRecord && (
          <Modal
            title={`Editar Horarios de ${currentChequeosRecord.userData?.nombre || 'Usuario'} - ${dayjs(currentChequeosRecord.timestamp).format('DD/MM/YYYY')}`}
            open={isEditChequeosModalVisible}
            onOk={() => form.submit()}
            onCancel={handleEditChequeosCancel}
            okText="Guardar"
            cancelText="Cancelar"
            okButtonProps={{ className: 'bg-blue-600 hover:bg-blue-700 text-white' }}
            width={700}
          >
            <Form form={form} layout="vertical" onFinish={(values) => handleEditChequeosSave(currentChequeosRecord.id, values, currentChequeosRecord)}>
              <div className="space-y-4">
                <h3 className="text-lg font-medium text-gray-700 mb-4 flex items-center">
                  <Clock className="w-5 h-5 mr-2" />
                  Horarios
                </h3>

                {['entrada', 'inicioComida', 'finComida', 'salida'].map((tipo) => (
                  <div key={tipo} className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-medium text-gray-700 capitalize flex items-center">
                        {tipo === 'entrada' && <Clock className="w-4 h-4 mr-1 text-blue-500" />}
                        {tipo === 'inicioComida' && <Utensils className="w-4 h-4 mr-1 text-orange-400" />}
                        {tipo === 'finComida' && <Utensils className="w-4 h-4 mr-1 text-orange-400" />}
                        {tipo === 'salida' && <LogOut className="w-4 h-4 mr-1 text-blue-500" />}
                        {tipo === 'entrada' ? 'Entrada' : tipo === 'inicioComida' ? 'Inicio Comida' : tipo === 'finComida' ? 'Fin Comida' : 'Salida'}
                      </h4>
                      <Popconfirm
                        title={`¿Eliminar ${tipo === 'entrada' ? 'entrada' : tipo === 'inicioComida' ? 'inicio de comida' : tipo === 'finComida' ? 'fin de comida' : 'salida'}?`}
                        description="Esta acción no se puede deshacer."
                        onConfirm={() => handleDeleteChequeo(currentChequeosRecord.id, tipo)}
                        okText="Eliminar"
                        cancelText="Cancelar"
                        okButtonProps={{ danger: true }}
                      >
                        <Button danger size="small" icon={<Trash2 className="w-3 h-3" />} className="flex items-center">
                          Eliminar
                        </Button>
                      </Popconfirm>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <Form.Item name={[tipo, 'time']} label="Hora">
                        <TimePicker format="h:mm A" className="w-full" placeholder={`Seleccionar hora`} />
                      </Form.Item>
                      <Form.Item name={[tipo, 'ubicacionId']} label="Ubicación">
                        <Select allowClear placeholder="Seleccionar ubicación" className="w-full">
                          {ubicaciones.map((ubicacion) => (
                            <Option key={ubicacion.id} value={ubicacion.id}>
                              {ubicacion.nombre}
                            </Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </div>

                    {tipo === 'entrada' && (
                      <Form.Item name={[tipo, 'esRetardo']} valuePropName="checked" className="mt-3 mb-0">
                        <Checkbox className="text-orange-600">Marcar como retardo</Checkbox>
                      </Form.Item>
                    )}
                  </div>
                ))}
              </div>
            </Form>
          </Modal>
        )}
      </div>
    </div>
  );
};

export default AsistenciasAdmin;