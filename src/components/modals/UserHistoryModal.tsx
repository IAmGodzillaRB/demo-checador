import React, { useState, useEffect } from 'react';
import { Modal, Button, Badge, Tag, notification, Select, DatePicker } from 'antd';
import { Clock, MessageSquare, Utensils, LogOut, ShirtIcon } from 'lucide-react';
import { db, collection, getDocs, query, where, getDoc, doc, setDoc } from '../../services/firebaseConfig';
import { Timestamp } from 'firebase/firestore';
import { User } from '../../types/User';
import dayjs, { Dayjs } from 'dayjs';
import 'dayjs/locale/es'; // Import Spanish locale
import { formatTimeTo12Hour } from '../../utils/timeUtils'; // Import 12-hour format utility

dayjs.locale('es'); // Set dayjs to use Spanish locale

const { Option } = Select;

interface ChequeoSubcoleccion {
  id: string;
  tipo: string;
  fecha: Date;
  ubicacion?: string;
  ubicacionId?: string;
  esRetardo?: boolean;
  pendienteValidacionGeolocalizacion?: boolean;
  ubicacionNombre?: string;
}

interface RegistroAsistenciaNuevo {
  id: string;
  userId: string;
  ubicacionId: string;
  chequeos: ChequeoSubcoleccion[];
  timestamp: Date;
  comentario?: string | null;
  trajoUniforme?: boolean;
  userData?: User;
}

interface UserHistoryModalProps {
  visible: boolean;
  onClose: () => void;
  user: User;
  currentMonth: Dayjs;
  onCommentModalOpen: (record: RegistroAsistenciaNuevo) => void;
  onToggleUniforme: (record: RegistroAsistenciaNuevo) => void;
}

const UserHistoryModal: React.FC<UserHistoryModalProps> = ({
  visible,
  onClose,
  user,
  currentMonth,
  onCommentModalOpen,
  onToggleUniforme,
}) => {
  const [historyData, setHistoryData] = useState<RegistroAsistenciaNuevo[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<'full' | 'first' | 'second'>('full');
  const [selectedMonth, setSelectedMonth] = useState<Dayjs>(currentMonth);

  const fetchUserHistory = async (userId: string, month: Dayjs, period: 'full' | 'first' | 'second') => {
    try {
      setLoading(true);

      let startDate: Timestamp;
      let endDate: Timestamp;

      if (period === 'full') {
        startDate = Timestamp.fromDate(month.startOf('month').toDate());
        endDate = Timestamp.fromDate(month.endOf('month').toDate());
      } else if (period === 'first') {
        startDate = Timestamp.fromDate(month.startOf('month').toDate());
        endDate = Timestamp.fromDate(month.date(15).endOf('day').toDate());
      } else {
        startDate = Timestamp.fromDate(month.date(16).startOf('day').toDate());
        endDate = Timestamp.fromDate(month.endOf('month').toDate());
      }

      const q = query(
        collection(db, 'registros_asistencia'),
        where('userId', '==', userId),
        where('timestamp', '>=', startDate),
        where('timestamp', '<=', endDate)
      );

      const querySnapshot = await getDocs(q);

      const promises = querySnapshot.docs.map(async (asistenciaDoc) => {
        const data = asistenciaDoc.data() as any;

        const chequeosSnapshot = await getDocs(collection(db, 'registros_asistencia', asistenciaDoc.id, 'chequeos'));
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
            } else if (chequeoData.ubicacion) {
              ubicacionNombre = chequeoData.ubicacion;
            }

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
              ubicacion: chequeoData.ubicacion,
              ubicacionId: chequeoData.ubicacionId,
              esRetardo: chequeoData.esRetardo,
              pendienteValidacionGeolocalizacion: chequeoData.pendienteValidacionGeolocalizacion,
              ubicacionNombre,
            } as ChequeoSubcoleccion;
          })
        );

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
          ubicacionId: data.ubicacionId || '',
          chequeos: chequeosWithUbicacionNombre,
          timestamp,
          comentario: data.comentario,
          trajoUniforme: data.trajoUniforme || false,
          userData: user,
        } as RegistroAsistenciaNuevo;
      });

      const results = await Promise.all(promises);
      setHistoryData(results.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()));
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo cargar el historial del usuario',
      });
      console.error('Error fetching user history:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible && user?.id && selectedMonth) {
      fetchUserHistory(user.id, selectedMonth, selectedPeriod);
    }
  }, [visible, user?.id, selectedMonth, selectedPeriod]);

  const handleToggleUniformeLocal = async (record: RegistroAsistenciaNuevo) => {
    try {
      const newValue = !record.trajoUniforme;

      await setDoc(
        doc(db, 'registros_asistencia', record.id),
        { trajoUniforme: newValue },
        { merge: true }
      );

      setHistoryData((prev) =>
        prev.map((item) =>
          item.id === record.id
            ? { ...item, trajoUniforme: newValue }
            : item
        )
      );

      onToggleUniforme(record);

      notification.success({
        message: 'Éxito',
        description: `Uniforme ${newValue ? 'marcado como traído' : 'marcado como no traído'}.`,
      });
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo actualizar el estado del uniforme.',
      });
      console.error('Error updating uniforme:', error);
    }
  };

  // Calcular estadísticas
  const totalDays = historyData.length;
  const daysWithUniform = historyData.filter(record => record.trajoUniforme).length;
  const totalDelays = historyData.reduce((acc, record) => 
    acc + record.chequeos.filter(c => c.esRetardo === true).length, 0
  );
  const daysWithComments = historyData.filter(record => record.comentario).length;

  return (
    <Modal
      title={
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-gradient-to-r from-purple-500 to-purple-600 rounded-lg flex items-center justify-center">
            <Clock className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-800">
              Historial de {user?.nombre}
            </h3>
            <p className="text-sm text-slate-600">
              {selectedMonth?.format('MMMM YYYY')}
            </p>
          </div>
        </div>
      }
      open={visible}
      onCancel={onClose}
      width={900}
      footer={[
        <Button key="close" onClick={onClose} className="rounded-lg">
          Cerrar
        </Button>
      ]}
      className="user-history-modal"
    >
      <div className="space-y-6">
        {/* Filtros */}
        <div className="flex items-center space-x-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">Mes</label>
            <DatePicker
              picker="month"
              format="MMMM YYYY"
              value={selectedMonth}
              onChange={(date) => setSelectedMonth(date || dayjs())}
              className="w-48 rounded-lg border-slate-200 hover:border-blue-300 focus:border-blue-500 transition-all duration-200"
              placeholder="Seleccionar mes"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">Período</label>
            <Select
              value={selectedPeriod}
              onChange={(value: 'full' | 'first' | 'second') => setSelectedPeriod(value)}
              className="w-48"
            >
              <Option value="full">Todo el mes</Option>
              <Option value="first">1ra Quincena (1-15)</Option>
              <Option value="second">2da Quincena (16-fin)</Option>
            </Select>
          </div>
        </div>

        {/* Estadísticas */}
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-blue-50 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-blue-600">{totalDays}</div>
            <div className="text-xs text-blue-500">Días registrados</div>
          </div>
          <div className="bg-green-50 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-green-600">{daysWithUniform}</div>
            <div className="text-xs text-green-500">Días con uniforme</div>
          </div>
          <div className="bg-orange-50 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-orange-600">{totalDelays}</div>
            <div className="text-xs text-orange-500">Total retardos</div>
          </div>
          <div className="bg-purple-50 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-purple-600">{daysWithComments}</div>
            <div className="text-xs text-purple-500">Días con comentarios</div>
          </div>
        </div>

        {/* Lista de registros */}
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin w-8 h-8 border-4 border-purple-200 border-t-purple-600 rounded-full"></div>
          </div>
        ) : historyData.length > 0 ? (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            <div className="grid grid-cols-9 gap-2 text-xs font-medium text-gray-600 mb-2 sticky top-0 bg-white border-b pb-2">
              <div>Día</div>
              <div>Entrada</div>
              <div>I. Comida</div>
              <div>F. Comida</div>
              <div>Salida</div>
              <div>Retardos</div>
              <div>Uniforme</div>
              <div>Comentario</div>
              <div>Acciones</div>
            </div>

            {historyData.map((record) => {
              const entrada = record.chequeos.find((c) => c.tipo === 'entrada');
              const inicioComida = record.chequeos.find((c) => c.tipo === 'inicioComida');
              const finComida = record.chequeos.find((c) => c.tipo === 'finComida');
              const salida = record.chequeos.find((c) => c.tipo === 'salida');
              const retardos = record.chequeos.filter((c) => c.esRetardo === true).length;

              return (
                <div key={record.id} className="grid grid-cols-9 gap-2 text-xs border border-gray-200 rounded-lg p-3 hover:bg-gray-50 transition-all duration-200">
                  <div className="font-medium flex items-center space-x-1">
                    <div className="w-6 h-6 bg-gray-100 rounded-full flex items-center justify-center">
                      <span className="text-xs font-bold text-gray-600">
                        {dayjs(record.timestamp).format('DD')}
                      </span>
                    </div>
                    <span className="text-gray-500">
                      {dayjs(record.timestamp).format('ddd')}
                    </span>
                  </div>

                  <div className="flex items-center">
                    {entrada ? (
                      <div className="flex items-center space-x-1">
                        <Clock className="w-3 h-3 text-blue-500" />
                        <span className="text-sm">{formatTimeTo12Hour(entrada.fecha)}</span>
                        <span className="text-[10px] text-gray-400">({entrada.ubicacionNombre || 'Sin ubicación'})</span>
                      </div>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </div>

                  <div className="flex items-center">
                    {inicioComida ? (
                      <div className="flex items-center space-x-1">
                        <Utensils className="w-3 h-3 text-orange-400" />
                        <span className="text-sm">{formatTimeTo12Hour(inicioComida.fecha)}</span>
                        <span className="text-[10px] text-gray-400">({inicioComida.ubicacionNombre || 'Sin ubicación'})</span>
                      </div>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </div>

                  <div className="flex items-center">
                    {finComida ? (
                      <div className="flex items-center space-x-1">
                        <Utensils className="w-3 h-3 text-orange-400" />
                        <span className="text-sm">{formatTimeTo12Hour(finComida.fecha)}</span>
                        <span className="text-[10px] text-gray-400">({finComida.ubicacionNombre || 'Sin ubicación'})</span>
                      </div>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </div>

                  <div className="flex items-center">
                    {salida ? (
                      <div className="flex items-center space-x-1">
                        <LogOut className="w-3 h-3 text-blue-500" />
                        <span className="text-sm">{formatTimeTo12Hour(salida.fecha)}</span>
                        <span className="text-[10px] text-gray-400">({salida.ubicacionNombre || 'Sin ubicación'})</span>
                      </div>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </div>

                  <div className="flex items-center">
                    {retardos > 0 ? (
                      <Tag color="orange" className="text-xs m-0">
                        {retardos}
                      </Tag>
                    ) : (
                      <span className="text-gray-400">0</span>
                    )}
                  </div>

                  <div className="flex items-center">
                    <Button
                      type="text"
                      onClick={() => handleToggleUniformeLocal(record)}
                      className={`text-xs p-1 h-6 rounded transition-all border-0 ${
                        record.trajoUniforme 
                          ? 'bg-green-100 text-green-700 hover:bg-green-200' 
                          : 'bg-red-100 text-red-700 hover:bg-red-200'
                      }`}
                    >
                      <div className="flex items-center space-x-1">
                        <ShirtIcon className="w-3 h-3" />
                        <span>{record.trajoUniforme ? 'Sí' : 'No'}</span>
                      </div>
                    </Button>
                  </div>

                  <div className="flex items-center">
                    {record.comentario ? (
                      <Badge count={1} size="small" offset={[-2, 2]}>
                        <Button
                          size="small"
                          icon={<MessageSquare className="w-3 h-3" />}
                          onClick={() => onCommentModalOpen(record)}
                          className="text-xs p-1 h-6 border-gray-200 hover:border-purple-300 hover:text-purple-600"
                        />
                      </Badge>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </div>

                  <div className="flex items-center space-x-1">
                    <div className="text-xs text-gray-500">
                      {record.chequeos.length} chequeos
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-8">
            <div className="w-16 h-16 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
              <Clock className="w-8 h-8 text-gray-400" />
            </div>
            <p className="text-gray-500 font-medium">No hay registros</p>
            <p className="text-sm text-gray-400">
              Este usuario no tiene registros en {selectedMonth?.format('MMMM YYYY')}{' '}
              {selectedPeriod === 'full' ? '' : selectedPeriod === 'first' ? '(1ra Quincena)' : '(2da Quincena)'}
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default UserHistoryModal;