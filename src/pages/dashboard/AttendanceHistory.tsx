import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { db, collection, query, where, getDocs, doc, getDoc } from '../../services/firebaseConfig';
import { useAuth } from '../../context/AuthContext';
import { Table, Select, notification, Button, Modal, Card, Badge, Tag, Statistic } from 'antd';
import { DateTime } from 'luxon';
import { ReloadOutlined } from '@ant-design/icons';
import { Clock, AlertTriangle, Calendar, MapPin, MessageSquare } from 'lucide-react';
import { RegistroAsistenciaExtended } from '../../types/RegistroAsistencia';
import { User } from '../../types/User';
import { Timestamp } from 'firebase/firestore';
import { getFortnightOptionsAndDates } from '../../utils/timeUtils';

// Opciones de meses
const buildMonthOptions = (year: number) => Array.from({ length: 12 }, (_, i) => {
  const month = DateTime.fromObject({ year, month: i + 1, day: 1 }).setZone('America/Mexico_City');
  return { value: i + 1, label: month.toFormat('MMMM yyyy', { locale: 'es' }) };
});

interface AttendanceStats {
  totalDays: number;
  totalRetardos: number;
  totalComentarios: number;
  promedioEntrada: string;
  promedioSalida: string;
  diasConRetardo: number;
  diasSinSalida: number;
}

const AttendanceHistory: React.FC = () => {
  const { user } = useAuth();
  const [records, setRecords] = useState<RegistroAsistenciaExtended[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<RegistroAsistenciaExtended[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [month, setMonth] = useState<number>(DateTime.now().setZone('America/Mexico_City').month);
  const [year, setYear] = useState<number>(DateTime.now().setZone('America/Mexico_City').year);
  const [fortnight, setFortnight] = useState<'full' | 'first' | 'second' | null>('full');

  const [stats, setStats] = useState<AttendanceStats>({
    totalDays: 0,
    totalRetardos: 0,
    totalComentarios: 0,
    promedioEntrada: '--:--',
    promedioSalida: '--:--',
    diasConRetardo: 0,
    diasSinSalida: 0,
  });
  const [retardosModalVisible, setRetardosModalVisible] = useState(false);
  const [retardosData, setRetardosData] = useState<RegistroAsistenciaExtended[]>([]);

  const yearOptions = useMemo(() => {
    const currentYear = DateTime.now().setZone('America/Mexico_City').year;
    const minYear = 2025;
    const start = Math.max(minYear, Math.min(year, currentYear));
    const list: number[] = [];
    for (let y = currentYear; y >= minYear; y--) list.push(y);
    if (!list.includes(start)) list.push(start);
    list.sort((a, b) => b - a);
    return list.map((y) => ({ value: y, label: String(y) }));
  }, [year]);

  const monthOptions = useMemo(() => buildMonthOptions(year), [year]);

  // Obtener registros de asistencia con el nuevo formato
  const fetchRecords = useCallback(async () => {
    if (!user) {
      console.log('No hay usuario autenticado');
      setRecords([]);
      setFilteredRecords([]);
      setLoading(false);
      return;
    }

    console.log('Iniciando consulta para usuario:', user.id);
    setLoading(true);

    try {
      const { getDates } = getFortnightOptionsAndDates(month, year);
      const { startDate, endDate } = getDates(fortnight || 'full');

      const q = query(
        collection(db, 'registros_asistencia'),
        where('userId', '==', user.id),
        where('timestamp', '>=', startDate),
        where('timestamp', '<=', endDate)
      );

      console.log('Ejecutando consulta...');
      const querySnapshot = await getDocs(q);
      console.log('Registros encontrados:', querySnapshot.size);

      const fetchedRecords = await Promise.all(querySnapshot.docs.map(async (docSnapshot) => {
        const data = docSnapshot.data();
        console.log('Documento:', docSnapshot.id, data);

        // Fetch user data
        let userData: User | undefined = undefined;
        if (data.userId) {
          try {
            const userDoc = await getDoc(doc(db, 'usuarios', data.userId));
            if (userDoc.exists()) {
              const userDocData = userDoc.data();
              userData = {
                id: userDoc.id,
                email: userDocData.email || null,
                nombre: userDocData.nombre || 'Usuario sin nombre',
                roles: Array.isArray(userDocData.roles)
                  ? userDocData.roles
                  : (userDocData.rol ? [userDocData.rol] : ['usuario']),
                photoUrl: userDocData.photoUrl || null,
                ubicacionesAsignadas: userDocData.ubicacionesAsignadas || [],
                disabled: userDocData.disabled || false,
                idPuesto: userDocData.idPuesto || undefined,
                ignorarRetardo: userDocData.ignorarRetardo || false,
                fechaNacimiento: userDocData.fechaNacimiento || undefined,
              };
            } else {
              console.warn(`Usuario ${data.userId} no encontrado en Firestore`);
              userData = undefined;
            }
          } catch (error) {
            console.error('Error fetching user:', error);
            userData = undefined;
          }
        }

        // Obtener chequeos de la subcolección
        const chequeosSnapshot = await getDocs(collection(db, 'registros_asistencia', docSnapshot.id, 'chequeos'));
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
              ubicacion: chequeoData.ubicacion,
              ubicacionId: chequeoData.ubicacionId,
              esRetardo: chequeoData.esRetardo,
              pendienteValidacionGeolocalizacion: chequeoData.pendienteValidacionGeolocalizacion,
              ubicacionNombre,
            };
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
          id: docSnapshot.id,
          userId: data.userId || '',
          ubicacionId: data.ubicacionId || '',
          chequeos: chequeosWithUbicacionNombre,
          timestamp,
          comentario: data.comentario,
          userData,
        } as RegistroAsistenciaExtended;
      }));

      console.log('Registros procesados:', fetchedRecords.length);
      setRecords(fetchedRecords);
      setFilteredRecords(fetchedRecords);

      // Calcular estadísticas
      calculateStats(fetchedRecords);
    } catch (error) {
      console.error('Error fetching records:', error);
      notification.error({
        message: 'Error al cargar registros',
        description: error instanceof Error ? error.message : 'Error desconocido',
      });
    } finally {
      setLoading(false);
    }
  }, [user, month, year, fortnight]);

  // Calcular estadísticas
  const calculateStats = (records: RegistroAsistenciaExtended[]) => {
    const totalDays = records.length;
    let totalRetardos = 0;
    let totalComentarios = 0;
    let diasConRetardo = 0;
    let diasSinSalida = 0;
    const horasEntrada: number[] = [];
    const horasSalida: number[] = [];

    records.forEach(record => {
      const entrada = record.chequeos.find(c => c.tipo === 'entrada');
      const salida = record.chequeos.find(c => c.tipo === 'salida');

      if (entrada && entrada.esRetardo === true) {
        totalRetardos++;
        diasConRetardo++;
      }

      if (record.comentario) {
        totalComentarios++;
      }

      if (!salida) {
        diasSinSalida++;
      }

      if (entrada && entrada.fecha) {
        const entradaDate = entrada.fecha instanceof Timestamp ? entrada.fecha.toDate() : entrada.fecha;
        if (entradaDate instanceof Date) {
          horasEntrada.push(entradaDate.getHours() * 60 + entradaDate.getMinutes());
        }
      }

      if (salida && salida.fecha) {
        const salidaDate = salida.fecha instanceof Timestamp ? salida.fecha.toDate() : salida.fecha;
        if (salidaDate instanceof Date) {
          horasSalida.push(salidaDate.getHours() * 60 + salidaDate.getMinutes());
        }
      }
    });

    const promedioEntrada = horasEntrada.length > 0
      ? `${Math.floor(horasEntrada.reduce((a, b) => a + b, 0) / horasEntrada.length / 60)}:${String(Math.floor((horasEntrada.reduce((a, b) => a + b, 0) / horasEntrada.length) % 60)).padStart(2, '0')}`
      : '--:--';

    const promedioSalida = horasSalida.length > 0
      ? `${Math.floor(horasSalida.reduce((a, b) => a + b, 0) / horasSalida.length / 60)}:${String(Math.floor((horasSalida.reduce((a, b) => a + b, 0) / horasSalida.length) % 60)).padStart(2, '0')}`
      : '--:--';

    setStats({
      totalDays,
      totalRetardos,
      totalComentarios,
      promedioEntrada,
      promedioSalida,
      diasConRetardo,
      diasSinSalida,
    });
  };

  // Cargar registros al montar el componente
  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  // Mostrar modal de retardos
  const showRetardosModal = () => {
    const retardosRecords = records.filter(record =>
      record.chequeos.some(chequeo => chequeo.tipo === 'entrada' && chequeo.esRetardo === true)
    );
    setRetardosData(retardosRecords);
    setRetardosModalVisible(true);
  };

  // Columnas de la tabla
  const columns = [
    {
      title: 'Fecha',
      key: 'fecha',
      render: (record: RegistroAsistenciaExtended) => {
        if (!record.timestamp) return '-';
        const fecha =
          record.timestamp instanceof Timestamp
            ? record.timestamp.toDate()
            : (record.timestamp instanceof Date ? record.timestamp : null);
        if (!fecha) return '-';
        const date = DateTime.fromJSDate(fecha);
        return date.toFormat('d MMMM yyyy', { locale: 'es' });
      },
    },
    {
      title: 'Entrada',
      key: 'entrada',
      render: (record: RegistroAsistenciaExtended) => {
        const chequeo = record.chequeos.find((c) => c.tipo === 'entrada');
        if (!chequeo) return '-';
        let hora = '-';
        let entradaDate: Date | null = null;
        if (chequeo.fecha instanceof Timestamp) {
          entradaDate = chequeo.fecha.toDate();
        } else if (chequeo.fecha instanceof Date) {
          entradaDate = chequeo.fecha;
        }
        if (entradaDate) {
          hora = entradaDate.toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          });
        }

        return (
          <div className="flex flex-col sm:flex-row sm:items-center space-y-1 sm:space-y-0 sm:space-x-2">
            <span className="font-medium">{hora}</span>
            <span className="text-gray-500 text-xs">({chequeo.ubicacionNombre || 'Sin ubicación'})</span>
            {chequeo.esRetardo === true && <Tag color="orange" className="text-xs">Retardo</Tag>}
          </div>
        );
      },
    },
    {
      title: 'Inicio Comida',
      key: 'inicioComida',
      render: (record: RegistroAsistenciaExtended) => {
        const chequeo = record.chequeos.find((c) => c.tipo === 'inicioComida');
        if (!chequeo) return '-';
        let hora = '-';
        let inicioComidaDate: Date | null = null;
        if (chequeo.fecha instanceof Timestamp) {
          inicioComidaDate = chequeo.fecha.toDate();
        } else if (chequeo.fecha instanceof Date) {
          inicioComidaDate = chequeo.fecha;
        }
        if (inicioComidaDate) {
          hora = inicioComidaDate.toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          });
        }

        return (
          <div className="flex flex-col sm:flex-row sm:items-center space-y-1 sm:space-y-0 sm:space-x-2">
            <span>{hora}</span>
            <span className="text-gray-500 text-xs">({chequeo.ubicacionNombre || 'Sin ubicación'})</span>
          </div>
        );
      },
    },
    {
      title: 'Fin Comida',
      key: 'finComida',
      render: (record: RegistroAsistenciaExtended) => {
        const chequeo = record.chequeos.find((c) => c.tipo === 'finComida');
        if (!chequeo) return '-';
        let hora = '-';
        let finComidaDate: Date | null = null;
        if (chequeo.fecha instanceof Timestamp) {
          finComidaDate = chequeo.fecha.toDate();
        } else if (chequeo.fecha instanceof Date) {
          finComidaDate = chequeo.fecha;
        }
        if (finComidaDate) {
          hora = finComidaDate.toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          });
        }

        return (
          <div className="flex flex-col sm:flex-row sm:items-center space-y-1 sm:space-y-0 sm:space-x-2">
            <span>{hora}</span>
            <span className="text-gray-500 text-xs">({chequeo.ubicacionNombre || 'Sin ubicación'})</span>
          </div>
        );
      },
    },
    {
      title: 'Salida',
      key: 'salida',
      render: (record: RegistroAsistenciaExtended) => {
        const chequeo = record.chequeos.find((c) => c.tipo === 'salida');
        if (!chequeo) return '-';
        let hora = '-';
        let fechaSalida: Date | null = null;
        if (chequeo.fecha instanceof Timestamp) {
          fechaSalida = chequeo.fecha.toDate();
        } else if (chequeo.fecha instanceof Date) {
          fechaSalida = chequeo.fecha;
        }
        if (fechaSalida) {
          hora = fechaSalida.toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          });
        }

        return (
          <div className="flex flex-col sm:flex-row sm:items-center space-y-1 sm:space-y-0 sm:space-x-2">
            <span>{hora}</span>
            <span className="text-gray-500 text-xs">({chequeo.ubicacionNombre || 'Sin ubicación'})</span>
          </div>
        );
      },
    },
    {
      title: 'Comentario',
      key: 'comentario',
      render: (record: RegistroAsistenciaExtended) => {
        if (!record.comentario) return '-';
        return (
          <div className="flex items-center space-x-1">
            <MessageSquare className="w-4 h-4 text-blue-500" />
            <span className="text-sm">{record.comentario}</span>
          </div>
        );
      },
    },
  ];

  return (
    <div className="min-h-screen bg-white p-2 sm:p-4">
      <div className="max-w-full mx-auto">
        {/* Header */}
        <div className="mb-4 sm:mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 space-y-4 sm:space-y-0">
            <div className="flex items-center space-x-4">
              <div className="flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-r from-blue-500 to-blue-600 rounded-xl shadow-lg">
                <Calendar className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">Mi Historial de Asistencia</h1>
                <p className="text-slate-600 mt-1 text-sm sm:text-base">Consulta tus registros y estadísticas de asistencia</p>
              </div>
            </div>
          </div>
        </div>

        {/* Estadísticas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-4 sm:mb-6">
          <Card className="bg-gradient-to-r from-blue-500 to-blue-600 text-white">
            <Statistic
              title={<span className="text-white text-sm">Días Registrados</span>}
              value={stats.totalDays}
              prefix={<Calendar className="w-4 h-4" />}
              valueStyle={{ color: 'white' }}
            />
          </Card>

          <Card
            className="bg-gradient-to-r from-orange-500 to-orange-600 text-white cursor-pointer hover:shadow-lg transition-shadow"
            onClick={showRetardosModal}
          >
            <Statistic
              title={<span className="text-white text-sm">Retardos</span>}
              value={stats.totalRetardos}
              prefix={<AlertTriangle className="w-4 h-4" />}
              valueStyle={{ color: 'white' }}
            />
          </Card>

          <Card className="bg-gradient-to-r from-green-500 to-green-600 text-white">
            <Statistic
              title={<span className="text-white text-sm">Promedio Entrada</span>}
              value={stats.promedioEntrada}
              prefix={<Clock className="w-4 h-4" />}
              valueStyle={{ color: 'white' }}
            />
          </Card>

          <Card className="bg-gradient-to-r from-purple-500 to-purple-600 text-white">
            <Statistic
              title={<span className="text-white text-sm">Promedio Salida</span>}
              value={stats.promedioSalida}
              prefix={<Clock className="w-4 h-4" />}
              valueStyle={{ color: 'white' }}
            />
          </Card>
        </div>

        {/* Tabla con Filtros y Botón de Recargar */}
        <div className="bg-white border border-gray-200 rounded-lg p-3 sm:p-4">
          {/* Filtros y Botón de Recargar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 space-y-3 sm:space-y-0">
            <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-4">
              <Select
                placeholder="Seleccionar año"
                options={yearOptions}
                value={year}
                onChange={(value) => {
                  setYear(value);
                  setFortnight('full');
                }}
                className="w-full sm:w-32"
              />
              <Select
                placeholder="Seleccionar mes"
                options={monthOptions}
                value={month}
                onChange={(value) => {
                  setMonth(value);
                  setFortnight('full');
                }}
                className="w-full sm:w-48"
              />
              <Select
                placeholder="Seleccionar quincena"
                options={getFortnightOptionsAndDates(month, year).options}
                value={fortnight}
                onChange={setFortnight}
                allowClear
                className="w-full sm:w-48"
              />
            </div>

            <Button
              type="primary"
              icon={<ReloadOutlined />}
              onClick={fetchRecords}
              disabled={loading}
              className="bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 border-0"
              size="small"
            >
              Recargar
            </Button>
          </div>

          {/* Encabezado de la Tabla */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 space-y-2 sm:space-y-0">
            <h2 className="text-lg font-semibold text-slate-800">Registros de Asistencia</h2>
            <div className="flex items-center space-x-2">
              <Badge count={filteredRecords.length} className="bg-blue-500" />
              <span className="text-sm text-gray-600">registros encontrados</span>
            </div>
          </div>

          {/* Tabla */}
          {!loading && filteredRecords.length === 0 ? (
            <div className="text-center py-8 sm:py-12">
              <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Calendar className="w-8 h-8 text-blue-500" />
              </div>
              <h3 className="text-lg font-semibold text-gray-700 mb-2">No hay registros</h3>
              <p className="text-gray-500 mb-4 text-sm sm:text-base">
                No se encontraron registros de asistencia para el período seleccionado.
              </p>
              <Button
                type="primary"
                onClick={fetchRecords}
                icon={<ReloadOutlined />}
                size="small"
              >
                Intentar de nuevo
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table
                dataSource={filteredRecords}
                columns={columns}
                rowKey="id"
                pagination={{
                  pageSize: 10,
                  showSizeChanger: true,
                  pageSizeOptions: ['10', '15', '20'],
                  showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} registros`,
                  size: 'small',
                }}
                scroll={{ x: 800 }}
                loading={loading}
                className="w-full"
                rowClassName="hover:bg-slate-50 transition-all duration-200"
                size="small"
              />
            </div>
          )}
        </div>

        {/* Modal de Retardos */}
        <Modal
          title={
            <div className="flex items-center space-x-2">
              <AlertTriangle className="w-5 h-5 text-orange-500" />
              <span>Detalle de Retardos</span>
            </div>
          }
          open={retardosModalVisible}
          onCancel={() => setRetardosModalVisible(false)}
          footer={null}
          width="90%"
          style={{ maxWidth: 800 }}
        >
          <div className="space-y-4">
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
              <div className="flex items-center space-x-2 mb-2">
                <AlertTriangle className="w-5 h-5 text-orange-500" />
                <span className="font-semibold text-orange-800">
                  Total de retardos: {retardosData.length}
                </span>
              </div>
              <p className="text-orange-700 text-sm">
                Se muestran los días en los que registraste entrada con retardo.
              </p>
            </div>

            <div className="overflow-x-auto">
              <Table
                dataSource={retardosData}
                columns={[
                  {
                    title: 'Fecha',
                    key: 'fecha',
                    render: (record: RegistroAsistenciaExtended) => {
                      if (!record.timestamp) return '-';
                      const fecha =
                        record.timestamp instanceof Timestamp
                          ? record.timestamp.toDate()
                          : (record.timestamp instanceof Date ? record.timestamp : null);
                      if (!fecha) return '-';
                      const date = DateTime.fromJSDate(fecha as Date);
                      return date.toFormat('d MMMM yyyy', { locale: 'es' });
                    },
                  },
                  {
                    title: 'Hora de Entrada',
                    key: 'entrada',
                    render: (record: RegistroAsistenciaExtended) => {
                      const chequeo = record.chequeos.find((c) => c.tipo === 'entrada');
                      if (!chequeo) return '-';
                      const entradaDate = chequeo.fecha instanceof Timestamp
                        ? chequeo.fecha.toDate()
                        : (chequeo.fecha instanceof Date ? chequeo.fecha : null);
                      const hora = entradaDate
                        ? entradaDate.toLocaleTimeString('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                        })
                        : '-';

                      return (
                        <div className="flex items-center space-x-2">
                          <span className="font-medium">{hora}</span>
                          <Tag color="orange" className="text-xs">Retardo</Tag>
                        </div>
                      );
                    },
                  },
                  {
                    title: 'Ubicación',
                    key: 'ubicacion',
                    render: (record: RegistroAsistenciaExtended) => {
                      const chequeo = record.chequeos.find((c) => c.tipo === 'entrada');
                      return (
                        <div className="flex items-center space-x-1">
                          <MapPin className="w-4 h-4 text-gray-500" />
                          <span>{chequeo?.ubicacionNombre || 'Sin ubicación'}</span>
                        </div>
                      );
                    },
                  },
                  {
                    title: 'Comentario',
                    key: 'comentario',
                    render: (record: RegistroAsistenciaExtended) => record.comentario || '-',
                  },
                ]}
                rowKey="id"
                pagination={false}
                size="small"
                scroll={{ x: 600 }}
              />
            </div>
          </div>
        </Modal>
      </div>
    </div>
  );
};

export default AttendanceHistory;