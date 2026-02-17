import React, { useState, useEffect, useCallback } from 'react';
import { Table, DatePicker, Select, Tag, Button, notification, Badge, Modal, Form, TimePicker, Checkbox } from 'antd';
import { Filter, RefreshCw, FileText, MessageSquare, MapPin } from 'lucide-react';
import { db, collection, getDocs, query, where, getDoc, doc, setDoc } from '../../services/firebaseConfig';
import { Timestamp } from 'firebase/firestore';
import { User } from '../../types/User';
import dayjs, { Dayjs } from 'dayjs';
import { Clock, LogOut } from 'lucide-react';
import { exportAsistenciasCampoToExcel } from '../../utils/excelExport';
import ComentarioModal from '../../components/modals/ComentarioModal';
import ExportAsistenciasModal from '../../components/ExportAsistenciasModal';
import { RegistroAsistenciaExtended } from '../../types/RegistroAsistencia';
import { auth } from '../../services/firebaseConfig';

const { Option } = Select;

// Tipo para las ubicaciones
interface Ubicacion {
  id: string;
  nombre: string;
}

// Tipo para los chequeos de campo de la subcolección
interface ChequeoCampoSubcoleccion {
  id: string;
  tipo: 'entrada1' | 'salida1' | 'entrada2' | 'salida2';
  fecha: Date;
  ubicacionId?: string;
  esRetardo?: boolean;
  pendienteValidacionGeolocalizacion?: boolean;
  ubicacionNombre?: string;
}

// Tipo extendido para trabajar con la estructura de campo
interface RegistroAsistenciaCampo {
  id: string;
  userId: string;
  chequeos: ChequeoCampoSubcoleccion[];
  timestamp: Date;
  comentario?: string | null;
  userData?: User;
}

const diasInhabiles = [
  '2025-05-01', // ejemplo: 1 de mayo de 2025
  // Agrega aquí más fechas si lo deseas
];

const ControlAsistenciaInventarios: React.FC = () => {
  const [registros, setRegistros] = useState<RegistroAsistenciaCampo[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterLoading, setFilterLoading] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  const [filters, setFilters] = useState({
    mes: dayjs() as Dayjs | null,
    dia: dayjs() as Dayjs | null,
    userId: undefined as string | undefined,
  });
  const [selectedUserForHistory, setSelectedUserForHistory] = useState<string | undefined>(undefined);
  const [showUserHistory, setShowUserHistory] = useState(false);
  const [userHistoryData, setUserHistoryData] = useState<RegistroAsistenciaCampo[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [ubicaciones, setUbicaciones] = useState<Ubicacion[]>([]);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<RegistroAsistenciaExtended | null>(null);
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [isEditChequeosModalVisible, setIsEditChequeosModalVisible] = useState(false);
  const [currentChequeosRecord, setCurrentChequeosRecord] = useState<RegistroAsistenciaCampo | null>(null);
  const [_userRole, setUserRole] = useState<string | null>(null);
  const [form] = Form.useForm();

  // Verificar el rol del usuario autenticado
  const fetchUserRole = useCallback(async () => {
    try {
      const user = auth.currentUser;
      if (user) {
        const idTokenResult = await user.getIdTokenResult();
        const role = idTokenResult.claims.role as string | undefined;
        setUserRole(role || null);
      } else {
        setUserRole(null);
      }
    } catch (error) {
      console.error('Error fetching user role:', error);
      setUserRole(null);
    }
  }, []);

  // Fetch ubicaciones
  const fetchUbicaciones = useCallback(async () => {
    try {
      const querySnapshot = await getDocs(collection(db, 'ubicaciones'));
      const ubicacionesData = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        nombre: doc.data().nombre || '',
      })) as Ubicacion[];
      setUbicaciones(ubicacionesData);
    } catch (error) {
      console.error('Error fetching ubicaciones:', error);
    }
  }, []);

  // Fetch asistencias de campo with filters
  const fetchAsistenciasCampo = useCallback(async () => {
    try {
      setLoading(true);

      if (!filters.mes) {
        notification.error({
          message: 'Error',
          description: 'Por favor selecciona un mes para filtrar.',
        });
        return;
      }

      const startDate = filters.dia
        ? Timestamp.fromDate(filters.dia.startOf('day').toDate())
        : Timestamp.fromDate(filters.mes.startOf('month').toDate());
      const endDate = filters.dia
        ? Timestamp.fromDate(filters.dia.endOf('day').toDate())
        : Timestamp.fromDate(filters.mes.endOf('month').toDate());

      let q = query(
        collection(db, 'registros_asistencia_campo'),
        where('timestamp', '>=', startDate),
        where('timestamp', '<=', endDate)
      );

      if (filters.userId) {
        q = query(q, where('userId', '==', filters.userId));
      }

      const querySnapshot = await getDocs(q);

      const promises = querySnapshot.docs.map(async (asistenciaDoc) => {
        const data = asistenciaDoc.data();

        // Fetch user data
        let userData: User | undefined = undefined;
        if (data.userId) {
          try {
            const userDoc = await getDoc(doc(db, 'usuarios', data.userId));
            userData = userDoc.exists() ? { id: userDoc.id, ...userDoc.data() } as User : undefined;
          } catch (error) {
            console.error('Error fetching user:', error);
            userData = undefined;
          }
        }

        // Obtener chequeos de la subcolección
        const chequeosSnapshot = await getDocs(collection(db, 'registros_asistencia_campo', asistenciaDoc.id, 'chequeos'));
        const chequeosWithUbicacionNombre = await Promise.all(
          chequeosSnapshot.docs.map(async (chequeoDoc) => {
            const chequeoData = chequeoDoc.data();
            let ubicacionNombre = '';

            if (chequeoData.ubicacionId) {
              try {
                const ubicacionDoc = await getDoc(doc(db, 'ubicaciones', chequeoData.ubicacionId));
                const ubicacionData = ubicacionDoc.data();
                ubicacionNombre = ubicacionDoc.exists() ? (ubicacionData?.nombre || '') : '';
              } catch {
                ubicacionNombre = '';
              }
            }

            // Convertir fecha a Date si es necesario
            let fecha: Date;
            if (chequeoData.fecha instanceof Timestamp) {
              fecha = chequeoData.fecha.toDate();
            } else if (chequeoData.fecha instanceof Date) {
              fecha = chequeoData.fecha;
            } else {
              fecha = new Date();
            }

            return {
              id: chequeoDoc.id,
              tipo: chequeoData.tipo || '',
              fecha,
              ubicacionId: chequeoData.ubicacionId,
              esRetardo: chequeoData.esRetardo,
              pendienteValidacionGeolocalizacion: chequeoData.pendienteValidacionGeolocalizacion,
              ubicacionNombre,
            } as ChequeoCampoSubcoleccion;
          })
        );

        // Convertir timestamp a Date si es necesario
        let timestamp: Date;
        if (data.timestamp instanceof Timestamp) {
          timestamp = data.timestamp.toDate();
        } else if (data.timestamp instanceof Date) {
          timestamp = data.timestamp;
        } else {
          timestamp = new Date();
        }

        return {
          id: asistenciaDoc.id,
          userId: data.userId || '',
          chequeos: chequeosWithUbicacionNombre,
          timestamp,
          comentario: data.comentario,
          userData,
        } as RegistroAsistenciaCampo;
      });

      const results = await Promise.all(promises);
      setRegistros(results);
      setPagination((prev) => ({ ...prev, total: results.length }));
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudieron cargar los registros de asistencia de campo',
      });
      console.error('Error fetching asistencias campo:', error);
    } finally {
      setLoading(false);
    }
  }, [filters.mes, filters.dia, filters.userId]);

  // Fetch users for filter (solo usuarios de campo)
  const fetchUsers = useCallback(async () => {
    try {
      const querySnapshot = await getDocs(collection(db, 'usuarios'));
      const usersData = querySnapshot.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as User[];

      // Filtrar solo usuarios de campo
      const usuariosCampo = usersData.filter(user => user.roles?.includes('usuario_campo'));
      setUsers(usuariosCampo);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  }, []);

  // Apply filters
  const handleFilter = () => {
    setFilterLoading(true);
    fetchAsistenciasCampo().finally(() => setFilterLoading(false));
  };

  // Reset filters
  const resetFilters = () => {
    setFilters({
      mes: dayjs(),
      dia: dayjs(),
      userId: undefined,
    });
  };

  // Open comment modal
  const openCommentModal = (record: RegistroAsistenciaCampo) => {
    // Asegura que el record tenga ubicacionId (usando el primer chequeo si es necesario)
    let ubicacionId = (record as any).ubicacionId;
    if (!ubicacionId && record.chequeos && record.chequeos.length > 0) {
      ubicacionId = record.chequeos[0].ubicacionId || '';
    }
    const recordForModal: RegistroAsistenciaExtended = {
      ...record,
      ubicacionId: ubicacionId || '',
    };
    setCurrentRecord(recordForModal);
    setIsModalVisible(true);
  };

  // Handle comment save
  const handleCommentSave = async (comment: string) => {
    if (!currentRecord || !currentRecord.id) return;

    try {
      await setDoc(
        doc(db, 'registros_asistencia_campo', currentRecord.id),
        { comentario: comment.trim() || null },
        { merge: true }
      );

      setRegistros((prev) =>
        prev.map((item) =>
          item.id === currentRecord.id
            ? { ...item, comentario: comment.trim() || null }
            : item
        )
      );

      notification.success({
        message: 'Éxito',
        description: 'Comentario guardado correctamente.',
      });
      setIsModalVisible(false);
      setCurrentRecord(null);
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo guardar el comentario.',
      });
      console.error('Error saving comment:', error);
    }
  };

  // Handle modal cancel
  const handleModalCancel = () => {
    setIsModalVisible(false);
    setCurrentRecord(null);
  };

  // Open edit chequeos modal
  /*const openEditChequeosModal = (record: RegistroAsistenciaCampo) => {
    setCurrentChequeosRecord(record);
    setIsEditChequeosModalVisible(true);
    const entrada1 = record.chequeos.find((c) => c.tipo === 'entrada1');
    const salida1 = record.chequeos.find((c) => c.tipo === 'salida1');
    const entrada2 = record.chequeos.find((c) => c.tipo === 'entrada2');
    const salida2 = record.chequeos.find((c) => c.tipo === 'salida2');
    
    form.setFieldsValue({
      entrada1: {
        time: entrada1 ? dayjs(entrada1.fecha) : null,
        esRetardo: entrada1?.esRetardo === true,
        ubicacionId: entrada1?.ubicacionId || null,
      },
      salida1: {
        time: salida1 ? dayjs(salida1.fecha) : null,
        ubicacionId: salida1?.ubicacionId || null,
      },
      entrada2: {
        time: entrada2 ? dayjs(entrada2.fecha) : null,
        ubicacionId: entrada2?.ubicacionId || null,
      },
      salida2: {
        time: salida2 ? dayjs(salida2.fecha) : null,
        ubicacionId: salida2?.ubicacionId || null,
      },
    });
  };
*/
  // Handle edit chequeos save
  const handleEditChequeosSave = async (values: any) => {
    if (!currentChequeosRecord || !currentChequeosRecord.id) return;

    try {
      const chequeosRef = collection(db, 'registros_asistencia_campo', currentChequeosRecord.id, 'chequeos');
      const chequeosSnapshot = await getDocs(chequeosRef);
      const existingChequeos = chequeosSnapshot.docs.reduce((acc, doc) => ({
        ...acc,
        [doc.data().tipo]: doc.id,
      }), {} as { [key: string]: string });

      const updates = [
        { tipo: 'entrada1', data: values.entrada1 },
        { tipo: 'salida1', data: values.salida1 },
        { tipo: 'entrada2', data: values.entrada2 },
        { tipo: 'salida2', data: values.salida2 },
      ];

      for (const { tipo, data } of updates) {
        if (data?.time) {
          const fecha = dayjs(currentChequeosRecord.timestamp)
            .set('hour', data.time.hour())
            .set('minute', data.time.minute())
            .toDate();

          const chequeoData: any = {
            tipo,
            fecha: Timestamp.fromDate(fecha),
            ubicacionId: data.ubicacionId || currentChequeosRecord.chequeos.find((c) => c.tipo === tipo)?.ubicacionId || '',
            pendienteValidacionGeolocalizacion: currentChequeosRecord.chequeos.find((c) => c.tipo === tipo)?.pendienteValidacionGeolocalizacion || false,
          };

          // Solo agregar esRetardo para entrada1
          if (tipo === 'entrada1') {
            chequeoData.esRetardo = data.esRetardo === true;
          }

          if (existingChequeos[tipo]) {
            await setDoc(doc(db, 'registros_asistencia_campo', currentChequeosRecord.id, 'chequeos', existingChequeos[tipo]), chequeoData);
          } else {
            await setDoc(doc(chequeosRef), chequeoData);
          }
        } else if (existingChequeos[tipo]) {
          await setDoc(doc(db, 'registros_asistencia_campo', currentChequeosRecord.id, 'chequeos', existingChequeos[tipo]), { deleted: true }, { merge: true });
        }
      }

      await fetchAsistenciasCampo();
      notification.success({
        message: 'Éxito',
        description: 'Horarios de campo actualizados correctamente.',
      });
      setIsEditChequeosModalVisible(false);
      setCurrentChequeosRecord(null);
      form.resetFields();
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudieron actualizar los horarios de campo.',
      });
      console.error('Error updating chequeos campo:', error);
    }
  };

  // Handle edit chequeos modal cancel
  const handleEditChequeosCancel = () => {
    setIsEditChequeosModalVisible(false);
    setCurrentChequeosRecord(null);
    form.resetFields();
  };

  // Fetch user history
  const fetchUserHistory = useCallback(async (userId: string, month: Dayjs) => {
    try {
      setHistoryLoading(true);

      const startDate = Timestamp.fromDate(month.startOf('month').toDate());
      const endDate = Timestamp.fromDate(month.endOf('month').toDate());

      const q = query(
        collection(db, 'registros_asistencia_campo'),
        where('userId', '==', userId),
        where('timestamp', '>=', startDate),
        where('timestamp', '<=', endDate)
      );

      const querySnapshot = await getDocs(q);

      const promises = querySnapshot.docs.map(async (asistenciaDoc) => {
        const data = asistenciaDoc.data();

        // Fetch user data
        let userData: User | undefined = undefined;
        try {
          const userDoc = await getDoc(doc(db, 'usuarios', data.userId));
          userData = userDoc.exists() ? { id: userDoc.id, ...userDoc.data() } as User : undefined;
        } catch (error) {
          console.error('Error fetching user:', error);
          userData = undefined;
        }

        // Obtener chequeos de la subcolección
        const chequeosSnapshot = await getDocs(collection(db, 'registros_asistencia_campo', asistenciaDoc.id, 'chequeos'));
        const chequeosWithUbicacionNombre = await Promise.all(
          chequeosSnapshot.docs.map(async (chequeoDoc) => {
            const chequeoData = chequeoDoc.data();
            let ubicacionNombre = '';

            if (chequeoData.ubicacionId) {
              try {
                const ubicacionDoc = await getDoc(doc(db, 'ubicaciones', chequeoData.ubicacionId));
                const ubicacionData = ubicacionDoc.data();
                ubicacionNombre = ubicacionDoc.exists() ? (ubicacionData?.nombre || '') : '';
              } catch {
                ubicacionNombre = '';
              }
            }

            // Convertir fecha a Date si es necesario
            let fecha: Date;
            if (chequeoData.fecha instanceof Timestamp) {
              fecha = chequeoData.fecha.toDate();
            } else if (chequeoData.fecha instanceof Date) {
              fecha = chequeoData.fecha;
            } else {
              fecha = new Date();
            }

            return {
              id: chequeoDoc.id,
              tipo: chequeoData.tipo || '',
              fecha,
              ubicacionId: chequeoData.ubicacionId,
              esRetardo: chequeoData.esRetardo,
              pendienteValidacionGeolocalizacion: chequeoData.pendienteValidacionGeolocalizacion,
              ubicacionNombre,
            } as ChequeoCampoSubcoleccion;
          })
        );

        // Convertir timestamp a Date si es necesario
        let timestamp: Date;
        if (data.timestamp instanceof Timestamp) {
          timestamp = data.timestamp.toDate();
        } else if (data.timestamp instanceof Date) {
          timestamp = data.timestamp;
        } else {
          timestamp = new Date();
        }

        return {
          id: asistenciaDoc.id,
          userId: data.userId || '',
          chequeos: chequeosWithUbicacionNombre,
          timestamp,
          comentario: data.comentario,
          userData,
        } as RegistroAsistenciaCampo;
      });

      const results = await Promise.all(promises);
      setUserHistoryData(results);
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo cargar el historial del usuario',
      });
      console.error('Error fetching user history:', error);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  // Handle view user history
  const handleViewUserHistory = async () => {
    if (!selectedUserForHistory || !filters.mes) {
      notification.error({
        message: 'Error',
        description: 'Por favor selecciona un usuario y un mes',
      });
      return;
    }

    await fetchUserHistory(selectedUserForHistory, filters.mes);
    setShowUserHistory(true);
  };

  // Handle close user history
  const handleCloseUserHistory = () => {
    setShowUserHistory(false);
    setSelectedUserForHistory(undefined);
    setUserHistoryData([]);
  };

  // Nueva función para obtener registros de asistencia de campo por rango de fechas
  async function fetchAsistenciasCampoPorRango({ fechaInicio, fechaFin, userId }: { fechaInicio: any; fechaFin: any; userId?: string }) {
    const { db, collection, getDocs, query, where, getDoc, doc } = await import('../../services/firebaseConfig');
    const { Timestamp } = await import('firebase/firestore');

    const startDate = Timestamp.fromDate(fechaInicio.startOf('day').toDate());
    const endDate = Timestamp.fromDate(fechaFin.endOf('day').toDate());

    let q = query(
      collection(db, 'registros_asistencia_campo'),
      where('timestamp', '>=', startDate),
      where('timestamp', '<=', endDate)
    );
    if (userId) {
      q = query(q, where('userId', '==', userId));
    }
    const querySnapshot = await getDocs(q);
    const results = await Promise.all(querySnapshot.docs.map(async (asistenciaDoc) => {
      const data = asistenciaDoc.data();
      // Fetch user data
      // Dentro de fetchAsistenciasCampoPorRango
      let userData = undefined;
      if (data.userId) {
        try {
          const userDoc = await getDoc(doc(db, 'usuarios', data.userId));
          if (userDoc.exists()) {
            const d = userDoc.data();
            userData = {
              id: userDoc.id,
              nombre: d?.nombre || '',
              email: d?.email || '',
              roles: Array.isArray(d?.roles) ? d.roles : [],
              ubicacionesAsignadas: Array.isArray(d?.ubicacionesAsignadas) ? d.ubicacionesAsignadas : [],
              // Añade cualquier otro campo obligatorio según tu tipo User
            };
          }
        } catch {
          userData = undefined;
        }
      }
      // Obtener chequeos de la subcolección
      const chequeosSnapshot = await getDocs(collection(db, 'registros_asistencia_campo', asistenciaDoc.id, 'chequeos'));
      const chequeosWithUbicacionNombre = await Promise.all(
        chequeosSnapshot.docs.map(async (chequeoDoc) => {
          const chequeoData = chequeoDoc.data();
          let ubicacionNombre = '';
          if (chequeoData.ubicacionId) {
            try {
              const ubicacionDoc = await getDoc(doc(db, 'ubicaciones', chequeoData.ubicacionId));
              const ubicacionData = ubicacionDoc.data();
              ubicacionNombre = ubicacionDoc.exists() ? (ubicacionData?.nombre || '') : '';
            } catch {
              ubicacionNombre = '';
            }
          }
          let fecha;
          if (chequeoData.fecha instanceof Timestamp) {
            fecha = chequeoData.fecha.toDate();
          } else if (chequeoData.fecha instanceof Date) {
            fecha = chequeoData.fecha;
          } else {
            fecha = new Date();
          }
          return {
            id: chequeoDoc.id,
            tipo: chequeoData.tipo || '',
            fecha,
            ubicacionId: chequeoData.ubicacionId,
            esRetardo: chequeoData.esRetardo,
            pendienteValidacionGeolocalizacion: chequeoData.pendienteValidacionGeolocalizacion,
            ubicacionNombre,
          };
        })
      );
      let timestamp;
      if (data.timestamp instanceof Timestamp) {
        timestamp = data.timestamp.toDate();
      } else if (data.timestamp instanceof Date) {
        timestamp = data.timestamp;
      } else {
        timestamp = new Date();
      }
      return {
        id: asistenciaDoc.id,
        userId: data.userId || '',
        chequeos: chequeosWithUbicacionNombre,
        timestamp,
        comentario: data.comentario,
        userData,
      };
    }));
    return results;
  }

  // Nueva función para exportar con opciones y consulta a Firestore
  const exportarAsistencias = async (options: {
    fechaInicio: Dayjs;
    fechaFin: Dayjs;
    usuarios: 'todos' | 'conRegistros' | 'soloUsuario';
    userId?: string;
  }) => {
    setExportLoading(true);
    try {
      let registrosExportar: any[] = [];
      const rango = { fechaInicio: options.fechaInicio, fechaFin: options.fechaFin };

      if (options.usuarios === 'soloUsuario') {
        if (!options.userId) {
          notification.error({
            message: 'Error',
            description: 'Selecciona un usuario para exportar.',
          });
          return;
        }
        registrosExportar = await fetchAsistenciasCampoPorRango({ ...rango, userId: options.userId });
      } else {
        const todos = await fetchAsistenciasCampoPorRango(rango);
        registrosExportar = options.usuarios === 'todos' ? todos : todos;
      }

      exportAsistenciasCampoToExcel(registrosExportar, {
        fechaInicio: options.fechaInicio,
        fechaFin: options.fechaFin,
        usuarios: options.usuarios,
        diasInhabiles,
        userId: options.userId,
      } as any);

      notification.success({
        message: 'Éxito',
        description: 'Archivo Excel exportado correctamente.',
      });
      setExportModalVisible(false);
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo exportar el archivo Excel.',
      });
      console.error('Error exporting to Excel:', error);
    } finally {
      setExportLoading(false);
    }
  };

  const handleExportAsistencias = (options: {
    fechaInicio: Dayjs;
    fechaFin: Dayjs;
    usuarios: 'todos' | 'conRegistros' | 'soloUsuario';
    userId?: string;
  }) => {
    void exportarAsistencias(options);
  };

  // Table columns
  const columns = [
    {
      title: 'Usuario',
      key: 'userName',
      render: (_: any, record: RegistroAsistenciaCampo) => (
        <span className="font-medium text-gray-800">
          {record.userData?.nombre || 'Usuario no encontrado'}
        </span>
      ),
    },
    {
      title: 'Fecha',
      key: 'date',
      render: (_: any, record: RegistroAsistenciaCampo) => (
        <span className="text-gray-600">{dayjs(record.timestamp).format('DD/MM/YYYY')}</span>
      ),
    },
    {
      title: 'Comentario',
      key: 'comentario',
      render: (_: any, record: RegistroAsistenciaCampo) => (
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
          <Clock className="w-4 h-4 text-blue-500" />
          <span>Primera Entrada</span>
        </div>
      ),
      key: 'entrada1',
      render: (_: any, record: RegistroAsistenciaCampo) => {
        const entrada1 = record.chequeos.find((c) => c.tipo === 'entrada1');
        if (!entrada1) return <span className="text-gray-400">—</span>;

        const entradaFecha = entrada1.fecha instanceof Date ? entrada1.fecha : new Date();
        return (
          <div className="flex items-center space-x-1">
            <span className="text-gray-600">{dayjs(entradaFecha).format('HH:mm')}</span>
            <span className="text-gray-400 text-xs">({entrada1.ubicacionNombre || 'Sin ubicación'})</span>
            {/* ✅ Ahora usamos esRetardo del backend, no cálculo frontend */}
            {entrada1.esRetardo === true && <Tag color="orange" className="ml-1 text-xs">Retardo</Tag>}
          </div>
        );
      },
    },
    {
      title: (
        <div className="flex items-center space-x-1">
          <LogOut className="w-4 h-4 text-red-500" />
          <span>Primera Salida</span>
        </div>
      ),
      key: 'salida1',
      render: (_: any, record: RegistroAsistenciaCampo) => {
        const salida1 = record.chequeos.find((c) => c.tipo === 'salida1');
        if (!salida1) return <span className="text-gray-400">—</span>;

        return (
          <div className="flex items-center space-x-1">
            <span className="text-gray-600">{dayjs(salida1.fecha instanceof Timestamp ? salida1.fecha.toDate() : salida1.fecha).format('HH:mm')}</span>
            <span className="text-gray-400 text-xs">
              ({salida1.ubicacionNombre || 'Sin ubicación'})
            </span>
          </div>
        );
      },
    },
    {
      title: (
        <div className="flex items-center space-x-1">
          <Clock className="w-4 h-4 text-green-500" />
          <span>Segunda Entrada</span>
        </div>
      ),
      key: 'entrada2',
      render: (_: any, record: RegistroAsistenciaCampo) => {
        const entrada2 = record.chequeos.find((c) => c.tipo === 'entrada2');
        if (!entrada2) return <span className="text-gray-400">—</span>;

        return (
          <div className="flex items-center space-x-1">
            <span className="text-gray-600">{dayjs(entrada2.fecha instanceof Timestamp ? entrada2.fecha.toDate() : entrada2.fecha).format('HH:mm')}</span>
            <span className="text-gray-400 text-xs">
              ({entrada2.ubicacionNombre || 'Sin ubicación'})
            </span>
          </div>
        );
      },
    },
    {
      title: (
        <div className="flex items-center space-x-1">
          <LogOut className="w-4 h-4 text-red-500" />
          <span>Segunda Salida</span>
        </div>
      ),
      key: 'salida2',
      render: (_: any, record: RegistroAsistenciaCampo) => {
        const salida2 = record.chequeos.find((c) => c.tipo === 'salida2');
        if (!salida2) return <span className="text-gray-400">—</span>;

        return (
          <div className="flex items-center space-x-1">
            <span className="text-gray-600">{dayjs(salida2.fecha instanceof Timestamp ? salida2.fecha.toDate() : salida2.fecha).format('HH:mm')}</span>
            <span className="text-gray-400 text-xs">
              ({salida2.ubicacionNombre || 'Sin ubicación'})
            </span>
          </div>
        );
      },
    },
    /*{
      title: 'Acciones',
      key: 'acciones',
      render: (_: any, record: RegistroAsistenciaCampo) => (
        <div className="flex space-x-2">
          {userRole === 'admin' && (
            <Button
              icon={<Edit className="w-4 h-4" />}
              onClick={() => openEditChequeosModal(record)}
              className="border-gray-200 text-gray-600 hover:bg-gray-100 rounded-md flex items-center"
            >
              Editar Horarios
            </Button>
          )}
        </div>
      ),
    },*/
  ];

  // Initial data fetch
  useEffect(() => {
    fetchUsers();
    fetchAsistenciasCampo();
    fetchUserRole();
    fetchUbicaciones();
  }, [fetchUsers, fetchAsistenciasCampo, fetchUserRole, fetchUbicaciones]);

  return (
    <div className="min-h-screen bg-white p-4">
      <div className="max-w-full mx-auto">
        {/* Header Section */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-4">
              <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-green-500 to-green-600 rounded-xl shadow-lg">
                <MapPin className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-slate-800">Control de Asistencia - Inventarios</h1>
                <p className="text-slate-600 mt-1">Gestiona y revisa los registros de asistencia de campo</p>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <div className="text-right">
                <div className="text-2xl font-bold text-slate-800">{registros.length}</div>
                <div className="text-sm text-slate-600">Registros</div>
              </div>
              <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center">
                <FileText className="w-6 h-6 text-green-600" />
              </div>
            </div>
          </div>
        </div>

        {/* Filters Section */}
        <div className="bg-white border border-gray-200 rounded-lg p-4 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <Filter className="w-5 h-5 text-slate-600" />
              <h2 className="text-lg font-semibold text-slate-800">Filtros</h2>
            </div>
            <div className="flex items-center space-x-3">
              <Button
                icon={<RefreshCw className="w-4 h-4" />}
                onClick={resetFilters}
                className="border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg flex items-center transition-all duration-200"
              >
                Limpiar
              </Button>
              <Button
                type="primary"
                icon={<Filter className="w-4 h-4" />}
                loading={filterLoading}
                onClick={handleFilter}
                className="bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 border-0 rounded-lg flex items-center transition-all duration-200 shadow-lg hover:shadow-xl"
              >
                Aplicar Filtros
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">Día Específico</label>
              <DatePicker
                format="DD/MM/YYYY"
                value={filters.dia}
                onChange={(date) => setFilters({ ...filters, dia: date, mes: date ? date : filters.mes })}
                className="w-full rounded-lg border-slate-200 hover:border-green-300 focus:border-green-500 transition-all duration-200"
                allowClear={false}
                placeholder="Seleccionar día"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">Mes</label>
              <DatePicker
                picker="month"
                format="MM/YYYY"
                value={filters.mes}
                onChange={(date) => setFilters({ ...filters, mes: date, dia: null })}
                className="w-full rounded-lg border-slate-200 hover:border-green-300 focus:border-green-500 transition-all duration-200"
                placeholder="Seleccionar mes"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">Usuario de Campo</label>
              <Select
                allowClear
                showSearch
                placeholder="Buscar y seleccionar usuario"
                className="w-full"
                value={filters.userId}
                onChange={(value) => setFilters({ ...filters, userId: value })}
                dropdownClassName="rounded-lg border-slate-200"
                filterOption={(input, option) => {
                  const user = users.find(u => u.id === option?.value);
                  return user?.nombre?.toLowerCase().includes(input.toLowerCase()) || false;
                }}
                optionFilterProp="children"
                notFoundContent={
                  <div className="p-3 text-center text-gray-500">
                    <div className="w-8 h-8 mx-auto mb-2 bg-gray-100 rounded-full flex items-center justify-center">
                      <span className="text-sm">🔍</span>
                    </div>
                    <p className="text-sm">No se encontraron usuarios de campo</p>
                  </div>
                }
              >
                {users.map((user) => (
                  <Option key={user.id} value={user.id}>
                    <div className="flex items-center space-x-2">
                      <div className="w-6 h-6 bg-green-100 rounded-full flex items-center justify-center">
                        <span className="text-xs font-medium text-green-600">
                          {user.nombre?.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <span className="font-medium">{user.nombre}</span>
                      {user.email && (
                        <span className="text-xs text-gray-500">({user.email})</span>
                      )}
                    </div>
                  </Option>
                ))}
              </Select>
            </div>
          </div>
        </div>

        {/* User History Section */}
        <div className="bg-white border border-gray-200 rounded-lg p-4 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center">
                <Clock className="w-4 h-4 text-purple-600" />
              </div>
              <h2 className="text-lg font-semibold text-slate-800">Historial de Usuario</h2>
            </div>
            <div className="flex items-center space-x-3">
              <Select
                allowClear
                showSearch
                placeholder="Seleccionar usuario para historial"
                className="w-64"
                value={selectedUserForHistory}
                onChange={(value) => setSelectedUserForHistory(value)}
                dropdownClassName="rounded-lg border-slate-200"
                filterOption={(input, option) => {
                  const user = users.find(u => u.id === option?.value);
                  return user?.nombre?.toLowerCase().includes(input.toLowerCase()) || false;
                }}
                optionFilterProp="children"
              >
                {users.map((user) => (
                  <Option key={user.id} value={user.id}>
                    <div className="flex items-center space-x-2">
                      <div className="w-6 h-6 bg-purple-100 rounded-full flex items-center justify-center">
                        <span className="text-xs font-medium text-purple-600">
                          {user.nombre?.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <span className="font-medium">{user.nombre}</span>
                    </div>
                  </Option>
                ))}
              </Select>
              <Button
                type="primary"
                icon={<Clock className="w-4 h-4" />}
                loading={historyLoading}
                onClick={handleViewUserHistory}
                disabled={!selectedUserForHistory || !filters.mes}
                className="bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 border-0 rounded-lg flex items-center transition-all duration-200 shadow-lg hover:shadow-xl"
              >
                Ver Historial
              </Button>
            </div>
          </div>

          {showUserHistory && userHistoryData.length > 0 && (
            <div className="mt-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2">
                  <span className="text-sm font-medium text-gray-600">
                    Historial de {users.find(u => u.id === selectedUserForHistory)?.nombre} - {filters.mes?.format('MMMM YYYY')}
                  </span>
                  <Badge count={userHistoryData.length} className="bg-purple-500" />
                </div>
                <Button
                  size="small"
                  onClick={handleCloseUserHistory}
                  className="text-gray-500 hover:text-gray-700"
                >
                  Cerrar
                </Button>
              </div>

              <div className="bg-gray-50 rounded-lg p-3">
                <div className="grid grid-cols-8 gap-2 text-xs font-medium text-gray-600 mb-2">
                  <div>Día</div>
                  <div>Entrada 1</div>
                  <div>Salida 1</div>
                  <div>Entrada 2</div>
                  <div>Salida 2</div>
                  <div>Retardos</div>
                  <div>Comentario</div>
                  <div>Turnos</div>
                </div>

                {userHistoryData.map((record) => {
                  const entrada1 = record.chequeos.find((c) => c.tipo === 'entrada1');
                  const salida1 = record.chequeos.find((c) => c.tipo === 'salida1');
                  const entrada2 = record.chequeos.find((c) => c.tipo === 'entrada2');
                  const salida2 = record.chequeos.find((c) => c.tipo === 'salida2');
                  const retardos = record.chequeos.filter((c) => c.esRetardo === true).length;
                  const turnos = record.chequeos.length;

                  return (
                    <div key={record.id} className="grid grid-cols-8 gap-2 text-xs border-b border-gray-200 py-2">
                      <div className="font-medium">
                        {dayjs(record.timestamp instanceof Timestamp ? record.timestamp.toDate() : record.timestamp).format('DD/MM')}
                      </div>
                      <div>
                        {entrada1 ? dayjs(entrada1.fecha instanceof Timestamp ? entrada1.fecha.toDate() : entrada1.fecha).format('HH:mm') : '—'}
                      </div>
                      <div>
                        {salida1 ? dayjs(salida1.fecha instanceof Timestamp ? salida1.fecha.toDate() : salida1.fecha).format('HH:mm') : '—'}
                      </div>
                      <div>
                        {entrada2 ? dayjs(entrada2.fecha instanceof Timestamp ? entrada2.fecha.toDate() : entrada2.fecha).format('HH:mm') : '—'}
                      </div>
                      <div>
                        {salida2 ? dayjs(salida2.fecha instanceof Timestamp ? salida2.fecha.toDate() : salida2.fecha).format('HH:mm') : '—'}
                      </div>
                      <div>
                        {retardos > 0 ? (
                          <Tag color="orange" className="text-xs">{retardos}</Tag>
                        ) : (
                          <span className="text-gray-400">0</span>
                        )}
                      </div>
                      <div>
                        {record.comentario ? (
                          <Button
                            size="small"
                            icon={<MessageSquare className="w-3 h-3" />}
                            onClick={() => openCommentModal(record)}
                            className="text-xs p-1 h-6"
                          />
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </div>
                      <div>
                        <Tag color={turnos >= 4 ? "green" : turnos >= 2 ? "blue" : "gray"} className="text-xs">
                          {turnos}/4
                        </Tag>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Table Section */}
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                <FileText className="w-4 h-4 text-green-600" />
              </div>
              <h2 className="text-lg font-semibold text-slate-800">Registros de Asistencia de Campo</h2>
            </div>
            <Button
              icon={<FileText className="w-4 h-4" />}
              onClick={() => setExportModalVisible(true)}
              className="bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 border-0 rounded-lg flex items-center transition-all duration-200 shadow-lg hover:shadow-xl text-white"
            >
              Exportar Excel
            </Button>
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
              className: "custom-pagination"
            }}
            onChange={(pagination) => setPagination(pagination as any)}
            scroll={{ x: true }}
            className="custom-table"
            rowClassName="hover:bg-slate-50 transition-all duration-200 border-b border-slate-100"
          />
        </div>

        {/* Modal de comentarios */}
        {currentRecord && (
          <ComentarioModal
            visible={isModalVisible}
            onCancel={handleModalCancel}     // ✅ Correcto: ahora coincide con el nombre esperado
            onSave={handleCommentSave}
            recordId={currentRecord.id}
            initialComment={currentRecord.comentario || ''}
          />
        )}

        {/* Modal de exportación */}
        <ExportAsistenciasModal
          visible={exportModalVisible}
          onCancel={() => setExportModalVisible(false)}
          onExport={handleExportAsistencias}
          loading={exportLoading}
          users={users}
        />

        {/* Modal para editar chequeos de campo */}
        {currentChequeosRecord && (
          <Modal
            title={`Editar Horarios de Campo - ${currentChequeosRecord.userData?.nombre || 'Usuario'} - ${dayjs(currentChequeosRecord.timestamp).format('DD/MM/YYYY')}`}
            open={isEditChequeosModalVisible}
            onOk={() => form.submit()}
            onCancel={handleEditChequeosCancel}
            okText="Guardar"
            cancelText="Cancelar"
            okButtonProps={{ className: 'bg-green-600 hover:bg-green-700 text-white' }}
            width={600}
          >
            <Form
              form={form}
              layout="vertical"
              onFinish={handleEditChequeosSave}
            >
              {['entrada1', 'salida1', 'entrada2', 'salida2'].map((tipo) => (
                <div key={tipo} className="mb-4">
                  <h3 className="text-sm font-medium text-gray-700 capitalize">
                    {tipo === 'entrada1' ? 'Primera Entrada' :
                      tipo === 'salida1' ? 'Primera Salida' :
                        tipo === 'entrada2' ? 'Segunda Entrada' : 'Segunda Salida'}
                  </h3>
                  <div className="grid grid-cols-2 gap-4 mt-2">
                    <Form.Item
                      name={[tipo, 'time']}
                      label="Hora"
                    >
                      <TimePicker
                        format="HH:mm"
                        className="w-full"
                        placeholder={`Seleccionar hora de ${tipo === 'entrada1' ? 'primera entrada' :
                          tipo === 'salida1' ? 'primera salida' :
                            tipo === 'entrada2' ? 'segunda entrada' : 'segunda salida'}`}
                      />
                    </Form.Item>
                    <Form.Item
                      name={[tipo, 'ubicacionId']}
                      label="Ubicación"
                    >
                      <Select
                        allowClear
                        placeholder="Seleccionar ubicación"
                        className="w-full"
                      >
                        {ubicaciones.map((ubicacion) => (
                          <Option key={ubicacion.id} value={ubicacion.id}>
                            {ubicacion.nombre}
                          </Option>
                        ))}
                      </Select>
                    </Form.Item>
                  </div>
                  {/* Solo mostrar el checkbox de retardo para la primera entrada */}
                  {tipo === 'entrada1' && (
                    <Form.Item
                      name={[tipo, 'esRetardo']}
                      valuePropName="checked"
                      className="mt-2"
                    >
                      <Checkbox>Marcar como retardo</Checkbox>
                    </Form.Item>
                  )}
                </div>
              ))}
            </Form>
          </Modal>
        )}
      </div>
    </div>
  );
};

export default ControlAsistenciaInventarios;