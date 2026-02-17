import React, { useEffect, useMemo, useState } from 'react';
import { 
  Card, Row, Col, Typography, Alert, Space, Select, Input, Tag, Button, Table, Tooltip, Drawer, Modal, message
} from 'antd';
import { 
  TeamOutlined, EyeOutlined, CheckCircleOutlined, CloseCircleOutlined, ClockCircleOutlined,
  ReloadOutlined, DownloadOutlined, InfoCircleOutlined, NumberOutlined, FilePdfOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import 'dayjs/locale/es';
import isBetween from 'dayjs/plugin/isBetween';
import { useAuth } from '../../context/AuthContext';
import { solicitudVacacionesPermisosService } from '../../services/SolicitudVacacionesPermisosService';
import { VacationService } from '../../services/vacationService';
import { VacationPDFSelector } from '../../services/VacationPDFSelector';
import { 
  SolicitudVacacionPermiso, CONFIGURACION_TIPOS_SOLICITUD, TipoSolicitud
} from '../../types/SolicitudVacacionesPermisos';
import { User } from '../../types/User';
import { collection, doc, getDoc, getDocs, orderBy, query, where } from 'firebase/firestore';
import { db } from '../../services/firebaseConfig';

const { Text } = Typography;

// Extensiones de dayjs
dayjs.extend(isBetween);
dayjs.locale('es');

type EstadoItem = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'TODOS';

interface PanelRRHHSolicitudesProps {
  solicitudSeleccionadaId?: string | null;
}

const PanelRRHHSolicitudes: React.FC<PanelRRHHSolicitudesProps> = ({ 
  solicitudSeleccionadaId = null 
}) => {
  const getTipoConfigSafe = (tipo: any) => {
    const safeTipo = (tipo || 'OTRO').toString();
    return (CONFIGURACION_TIPOS_SOLICITUD as any)[safeTipo] || { nombre: safeTipo, color: '#8c8c8c' };
  };

  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [loadingBusquedaFolio, setLoadingBusquedaFolio] = useState(false);
  const [generatingPDF, setGeneratingPDF] = useState<Set<string>>(new Set());
  const [generatingAllPDF, setGeneratingAllPDF] = useState(false);
  const [resultadosBusquedaFolio, setResultadosBusquedaFolio] = useState<SolicitudVacacionPermiso[]>([]);
  const vacationService = VacationService.getInstance();

  const limpiarBusquedaFolioGlobal = () => {
    setResultadosBusquedaFolio([]);
    setBusqueda('');
  };

  const simularAsignacionesPeriodo = (
    datosVacaciones: any,
    diasAsignados: number,
    diasSeleccionados: number[]
  ): Array<{ periodo: number; dias: number }> => {
    const periodosDisponibles = (datosVacaciones.historial?.periodos && Array.isArray(datosVacaciones.historial.periodos))
      ? [...datosVacaciones.historial.periodos]
      : [];

    if (periodosDisponibles.length === 0) return [];

    const periodosOrdenados = periodosDisponibles.sort((a: any, b: any) => {
      const fa = a?.fechaVencimiento ? new Date(a.fechaVencimiento).getTime() : Number.POSITIVE_INFINITY;
      const fb = b?.fechaVencimiento ? new Date(b.fechaVencimiento).getTime() : Number.POSITIVE_INFINITY;
      if (fa !== fb) return fa - fb;
      return (a?.año ?? 0) - (b?.año ?? 0);
    });

    const getDisponibles = (p: any): number => {
      if (typeof p?.diasDisponibles === 'number') return p.diasDisponibles;
      const diasTomados = typeof p?.diasTomados === 'number' ? p.diasTomados : 0;
      const diasCorresponden = typeof p?.diasCorresponden === 'number' ? p.diasCorresponden : 0;
      return diasCorresponden - diasTomados;
    };

    let restantes = diasAsignados;
    const asignaciones: Array<{ periodo: number; dias: number }> = [];
    let cursorDias = 0;

    for (const periodo of periodosOrdenados) {
      if (restantes <= 0) break;
      const disponibles = getDisponibles(periodo);
      if (!(disponibles > 0)) continue;

      const usar = Math.min(disponibles, restantes);
      if (!(usar > 0)) continue;

      const countDias = Math.min(diasSeleccionados.length - cursorDias, Math.ceil(usar));
      cursorDias += Math.max(0, countDias);

      asignaciones.push({ periodo: periodo.año, dias: usar });
      restantes = restantes - usar;
    }

    return asignaciones;
  };

  const abrirConfirmacionAprobar = async (solicitud: SolicitudVacacionPermiso) => {
    if (!solicitud?.empleadoId) {
      message.error('No se encontró empleado en la solicitud');
      return;
    }

    setLoading(true);
    try {
      const datosVacaciones = await vacationService.getDatosVacaciones(solicitud.empleadoId);
      const configuracion = datosVacaciones?.configuracion;

      const saldoAntes = {
        disponibles: typeof configuracion?.diasDisponibles === 'number' ? configuracion.diasDisponibles : 0,
        vencidos: typeof configuracion?.diasVencidos === 'number' ? configuracion.diasVencidos : 0,
        tomados: typeof configuracion?.diasTomados === 'number' ? configuracion.diasTomados : 0,
      };

      const fechasSeleccionadas = (() => {
        const fa = (solicitud as any).fechasAprobadas;
        if (Array.isArray(fa) && fa.length > 0) {
          const fechas = fa
            .map((x: any) => toDateSafe(x))
            .filter((d: Date | null): d is Date => d instanceof Date && !Number.isNaN(d.getTime()));
          if (fechas.length > 0) return fechas;
        }

        const di = (solicitud as any).diasIndividuales;
        if (Array.isArray(di) && di.length > 0) {
          const fechas = di
            .map((x: any) => toDateSafe(x))
            .filter((d: Date | null): d is Date => d instanceof Date && !Number.isNaN(d.getTime()));
          if (fechas.length > 0) return fechas;
        }

        return undefined;
      })();

      const diasAprobar = solicitud.esMedioDia
        ? (typeof solicitud.diasSolicitados === 'number' ? solicitud.diasSolicitados : 0)
        : (Array.isArray(fechasSeleccionadas) ? fechasSeleccionadas.length : (typeof solicitud.diasSolicitados === 'number' ? solicitud.diasSolicitados : 0));

      const usarVencidos = Math.min(saldoAntes.vencidos, diasAprobar);
      const usarDisponibles = Math.max(0, diasAprobar - usarVencidos);

      const saldoDespues = {
        disponibles: saldoAntes.disponibles - usarDisponibles,
        vencidos: saldoAntes.vencidos - usarVencidos,
        tomados: saldoAntes.tomados + diasAprobar,
      };

      const diasSeleccionados: number[] = (() => {
        const fechas = Array.isArray(fechasSeleccionadas) ? fechasSeleccionadas : [];
        if (fechas.length > 0) {
          return fechas.map((f: Date) => dayjs(f).date()).filter((d: number) => !isNaN(d) && d >= 1 && d <= 31);
        }

        const fechaInicio = dayjs(toDateSafe(solicitud.fechaInicio) || solicitud.fechaInicio);
        const fechaFin = dayjs(toDateSafe(solicitud.fechaFin) || solicitud.fechaFin);
        const dias: number[] = [];
        let fechaActual = fechaInicio;
        while (fechaActual.isSameOrBefore(fechaFin)) {
          if (fechaActual.day() !== 0 && fechaActual.day() !== 6) {
            dias.push(fechaActual.date());
          }
          fechaActual = fechaActual.add(1, 'day');
        }
        return dias;
      })();

      const asignaciones = simularAsignacionesPeriodo(datosVacaciones, diasAprobar, diasSeleccionados);

      setConfirmAprobarSolicitud(solicitud);
      setConfirmAprobarPreview({
        diasAprobar,
        saldoAntes,
        saldoDespues,
        descuento: { disponibles: usarDisponibles, vencidos: usarVencidos },
        asignaciones,
      });
      setConfirmAprobarVisible(true);
    } catch (e) {
      console.error(e);
      message.error('No se pudo calcular el impacto de la aprobación');
    } finally {
      setLoading(false);
    }
  };

  const toDateSafe = (value: any): Date | null => {
    if (!value) return null;
    if (value instanceof Date) return value;
    if (value && typeof value === 'object') {
      if (typeof (value as any).toDate === 'function') return (value as any).toDate();
      const seconds = (value as any).seconds ?? (value as any)._seconds;
      const nanoseconds = (value as any).nanoseconds ?? (value as any)._nanoseconds;
      if (typeof seconds === 'number') {
        const ms = seconds * 1000 + Math.floor((typeof nanoseconds === 'number' ? nanoseconds : 0) / 1e6);
        return new Date(ms);
      }
    }
    const d = new Date(value);
    if (d instanceof Date && !Number.isNaN(d.getTime())) return d;
    try {
      const dj = dayjs(value);
      if (dj.isValid()) return dj.toDate();
    } catch {
      // ignore
    }
    return null;
  };

  const buscarPorFolioGlobal = async (valor?: string) => {
    const q = (valor ?? busqueda ?? '').trim();
    if (!q) {
      setResultadosBusquedaFolio([]);
      return;
    }
    try {
      setLoadingBusquedaFolio(true);
      const lista = await solicitudVacacionesPermisosService.getSolicitudesPorFolioQuery(q, 50);
      if (!lista || lista.length === 0) {
        setResultadosBusquedaFolio([]);
        message.info('No se encontró una solicitud con ese folio.');
        return;
      }
      setResultadosBusquedaFolio(lista);
    } catch (err) {
      console.error(err);
      message.error('No se pudo buscar la solicitud');
    } finally {
      setLoadingBusquedaFolio(false);
    }
  };

  const abrirDocumento = (url: string) => {
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Función para generar folio si no existe
  const generarFolio = (solicitud: SolicitudVacacionPermiso): string => {
    if (solicitud.folio) {
      return solicitud.folio;
    }
    
    // Generar folio basado en fecha y tipo
    const fecha = solicitud.fechaSolicitud instanceof Date 
      ? solicitud.fechaSolicitud 
      : new Date(solicitud.fechaSolicitud);
    
    const año = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    
    // Obtener las primeras 3 letras del tipo
    const tipoAbrev = solicitud.tipo.substring(0, 3);
    
    // Últimos 4 caracteres del ID
    const idCorto = solicitud.id.slice(-4).toUpperCase();
    
    return `${tipoAbrev}-${año}${mes}${dia}-${idCorto}`;
  };

  // Función para generar PDF de vacaciones
  const handleGenerarPDF = async (solicitud: SolicitudVacacionPermiso) => {
    try {
      setGeneratingPDF(prev => new Set([...prev, solicitud.id]));

      // Validar que empleadoId sea un string válido
      if (!solicitud.empleadoId || typeof solicitud.empleadoId !== 'string') {
        throw new Error('ID de empleado inválido');
      }

      // Obtener datos completos del empleado
      const empleadoDoc = await getDoc(doc(db, 'usuarios', solicitud.empleadoId));
      if (!empleadoDoc.exists()) {
        throw new Error('Empleado no encontrado');
      }

      const empleado = { id: empleadoDoc.id, ...empleadoDoc.data() } as User;
      
      // Validar datos del empleado
      if (!empleado.nombre) {
        throw new Error('Datos del empleado incompletos');
      }
      
      // Obtener nombre del puesto (para PDF dejamos vacío si no hay dato, para que se pueda llenar a mano)
      let puestoNombre = '';
      const rawPuesto: any = (empleado as any).idPuesto;
      let puestoId: string | null = null;

      if (typeof rawPuesto === 'string') {
        puestoId = rawPuesto;
      } else if (rawPuesto && typeof rawPuesto.id === 'string') {
        // Soportar referencia de Firestore: /puestos/{id}
        puestoId = rawPuesto.id;
      }

      if (puestoId) {
        try {
          const puestoDoc = await getDoc(doc(db, 'puestos', puestoId));
          if (puestoDoc.exists()) {
            puestoNombre = puestoDoc.data().nombrePuesto || '';
          }
        } catch (error) {
          console.warn('Error al obtener puesto:', error);
          puestoNombre = '';
        }
      }

      // Generar el PDF usando el selector automático de plantillas
      await VacationPDFSelector.generarConstanciaVacaciones(
        solicitud,
        empleado,
        puestoNombre,
        empleado.areaDireccion || ''
      );

      message.success('PDF generado correctamente');
    } catch (error) {
      console.error('Error al generar PDF:', error);
      message.error(String(error));
    } finally {
      setGeneratingPDF(prev => {
        const newSet = new Set(prev);
        newSet.delete(solicitud.id);
        return newSet;
      });
    }
  };

  // Función para formatear fechas de solicitud (días individuales vs rango)
  const formatearFechasSolicitud = (solicitud: SolicitudVacacionPermiso): { desde: string; hasta: string; esRango: boolean } => {
    // Si tiene días individuales, mostrar esos días específicos
    if (solicitud.diasIndividuales && solicitud.diasIndividuales.length > 0) {
      try {
        const diasValidos = solicitud.diasIndividuales
          .filter((dia: any) => {
            if (!dia) return false;
            const fecha = dayjs(toDateSafe(dia) || dia);
            return fecha.isValid();
          })
          .map((dia: any) => dayjs(toDateSafe(dia) || dia))
          .sort((a: dayjs.Dayjs, b: dayjs.Dayjs) => a.valueOf() - b.valueOf());
        
        if (diasValidos.length > 0) {
          if (diasValidos.length <= 5) {
            // Si son pocos días, mostrar todos
            const diasTexto = diasValidos.map((dia: dayjs.Dayjs) => dia.format('D [de] MMMM')).join(', ');
            return { desde: diasTexto, hasta: '', esRango: false };
          } else {
            // Si son muchos días, mostrar los primeros y últimos
            const primeros = diasValidos.slice(0, 2).map((dia: dayjs.Dayjs) => dia.format('D [de] MMMM'));
            const ultimos = diasValidos.slice(-2).map((dia: dayjs.Dayjs) => dia.format('D [de] MMMM'));
            const diasTexto = `${primeros.join(', ')} ... ${ultimos.join(', ')} (${diasValidos.length} días)`;
            return { desde: diasTexto, hasta: '', esRango: false };
          }
        }
      } catch (error) {
        console.warn('Error al formatear días individuales:', error);
      }
    }
    
    // Si no tiene días individuales o hubo error, mostrar el rango normal
    try {
      const fechaInicio = dayjs(solicitud.fechaInicio);
      const fechaFin = dayjs(solicitud.fechaFin);
      
      if (fechaInicio.isValid() && fechaFin.isValid()) {
        return {
          desde: fechaInicio.format('D [de] MMMM [del] YYYY'),
          hasta: fechaFin.format('D [de] MMMM [del] YYYY'),
          esRango: true
        };
      }
    } catch (error) {
      console.warn('Error al formatear fechas:', error);
    }
    
    // Último recurso
    return { desde: 'Ver detalles', hasta: '', esRango: false };
  };

  // Listas base de solicitudes (similar al patrón de AprobacionSolicitudesPanel)
  const [solicitudes, setSolicitudes] = useState<SolicitudVacacionPermiso[]>([]);
  const [solPendientes, setSolPendientes] = useState<SolicitudVacacionPermiso[]>([]);
  const [solPendientesConJefe, setSolPendientesConJefe] = useState<SolicitudVacacionPermiso[]>([]);
  const [solAprobadas, setSolAprobadas] = useState<SolicitudVacacionPermiso[]>([]);
  const [solRechazadas, setSolRechazadas] = useState<SolicitudVacacionPermiso[]>([]);
  const [solCanceladas, setSolCanceladas] = useState<SolicitudVacacionPermiso[]>([]);
  const [tipo, setTipo] = useState<TipoSolicitud | 'TODOS'>('TODOS');
  const [estadoGlobal, setEstadoGlobal] = useState<'TODOS' | 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CANCELADA'>('PENDIENTE');
  const [estadoRRHH, setEstadoRRHH] = useState<EstadoItem>('PENDIENTE');
  const [busqueda, setBusqueda] = useState('');
  const [detalle, setDetalle] = useState<SolicitudVacacionPermiso | null>(null);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [pendientesRRHH, setPendientesRRHH] = useState<number>(0);
  const [vista, setVista] = useState<'PENDIENTES' | 'PENDIENTES_JEFE' | 'APROBADAS' | 'RECHAZADAS' | 'CANCELADAS' | 'TODAS'>('PENDIENTES');

  useEffect(() => {
    const q = (busqueda || '').trim();

    if (!q) {
      setLoadingBusquedaFolio(false);
      return;
    }

    if (q.length < 2) {
      return;
    }

    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        setLoadingBusquedaFolio(true);
        const lista = await solicitudVacacionesPermisosService.getSolicitudesPorFolioQuery(q, 50);
        if (cancelled) return;
        setResultadosBusquedaFolio(Array.isArray(lista) ? lista : []);
      } catch {
        if (cancelled) return;
        setResultadosBusquedaFolio([]);
      } finally {
        if (cancelled) return;
        setLoadingBusquedaFolio(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [busqueda]);
  const [procesandoRevertir, setProcesandoRevertir] = useState<string | null>(null);
  const [procesandoAprobar, setProcesandoAprobar] = useState<string | null>(null);
  const [procesandoRechazar, setProcesandoRechazar] = useState<string | null>(null);
  const [procesandoCambiarTipo, setProcesandoCambiarTipo] = useState<string | null>(null);
  const [procesandoMasivo, setProcesandoMasivo] = useState(false);
  const [kpisServer, setKpisServer] = useState<{ total: number; pendientes: number; aprobadas: number; rechazadas: number; canceladas: number } | null>(null);
  const [pageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);
  const [pageCursors, setPageCursors] = useState<Record<number, any>>({});

  const [confirmAprobarVisible, setConfirmAprobarVisible] = useState(false);
  const [confirmAprobarSolicitud, setConfirmAprobarSolicitud] = useState<SolicitudVacacionPermiso | null>(null);
  const [confirmAprobarPreview, setConfirmAprobarPreview] = useState<{
    diasAprobar: number;
    saldoAntes: { disponibles: number; vencidos: number; tomados: number };
    saldoDespues: { disponibles: number; vencidos: number; tomados: number };
    descuento: { disponibles: number; vencidos: number };
    asignaciones: Array<{ periodo: number; dias: number }>;
  } | null>(null);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [bulkRejectVisible, setBulkRejectVisible] = useState(false);
  const [bulkRejectReason, setBulkRejectReason] = useState('');
  const [changeTypeVisible, setChangeTypeVisible] = useState(false);
  const [changeTypeSolicitud, setChangeTypeSolicitud] = useState<SolicitudVacacionPermiso | null>(null);
  const [newTipoSolicitud, setNewTipoSolicitud] = useState<TipoSolicitud>('VACACIONES');
  
  // Nuevos filtros avanzados
  const [empleadoSeleccionado, setEmpleadoSeleccionado] = useState<string>('TODOS');
  const [mesSeleccionado, setMesSeleccionado] = useState<string>('TODOS');
  const [rangoDias] = useState<string>('TODOS');
  const [jefeSeleccionado] = useState<string>('TODOS');
  const [diasPaternidadDetalle, setDiasPaternidadDetalle] = useState<Date[] | null>(null);

  const usarPaginacionRemota = useMemo(() => {
    if (vista === 'PENDIENTES') return false;
    if (vista === 'PENDIENTES_JEFE') return false;
    if (resultadosBusquedaFolio.length > 0) return false;
    return empleadoSeleccionado === 'TODOS';
  }, [empleadoSeleccionado, resultadosBusquedaFolio.length, vista]);

  const handleGenerarTodosPDF = async () => {
    try {
      const aprobadasVacaciones = solicitudesFiltradas.filter((r) => {
        const rrhhItem = r.flujoAprobacion.find(
          (i) => (i.tipoAprobador || '').toUpperCase() === 'RRHH'
        );
        const rrhhAprobado = rrhhItem?.estado === 'APROBADO';
        return rrhhAprobado && r.tipo === 'VACACIONES';
      });

      if (aprobadasVacaciones.length === 0) {
        message.info('No hay solicitudes de vacaciones aprobadas para generar PDF.');
        return;
      }

      setGeneratingAllPDF(true);
      for (const solicitud of aprobadasVacaciones) {
        await handleGenerarPDF(solicitud);
      }
      message.success(`Se generaron ${aprobadasVacaciones.length} PDF(s) de vacaciones aprobadas.`);
    } catch (error) {
      console.error('Error al generar todos los PDF:', error);
      message.error('Ocurrió un error al generar todos los PDF. Revisa la consola para más detalles.');
    } finally {
      setGeneratingAllPDF(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    if (vista !== 'PENDIENTES' && resultadosBusquedaFolio.length === 0 && empleadoSeleccionado !== 'TODOS') {
      (async () => {
        setLoading(true);
        try {
          const lista = await solicitudVacacionesPermisosService.getSolicitudesUsuario(empleadoSeleccionado);
          setSolicitudes(Array.isArray(lista) ? lista : []);
          setSolAprobadas([]);
          setSolRechazadas([]);
          setSolCanceladas([]);
          setPage(1);
          setPageCursors({});
        } catch (e) {
          console.error(e);
          setSolicitudes([]);
        } finally {
          setLoading(false);
        }
      })();
      return;
    }

    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, vista, empleadoSeleccionado]);

  useEffect(() => {
    if (vista !== 'TODAS') return;
    if (!user?.id) return;
    if (resultadosBusquedaFolio.length === 0 && empleadoSeleccionado !== 'TODOS') return;
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estadoGlobal]);

  // Cargar detalle de días hábiles para solicitudes de paternidad en el Drawer
  useEffect(() => {
    const cargarDiasPaternidad = async () => {
      if (!detalle) {
        setDiasPaternidadDetalle(null);
        return;
      }

      if (detalle.tipo === 'MATERNIDAD') {
        setDiasPaternidadDetalle(null);
        return;
      }

      try {
        const dias = await solicitudVacacionesPermisosService.obtenerDiasHabilesEntreFechas(
          detalle.empleadoId,
          new Date(detalle.fechaInicio),
          new Date(detalle.fechaFin)
        );
        setDiasPaternidadDetalle(dias);
      } catch (error) {
        console.error('Error al obtener días de paternidad para detalle RRHH:', error);
        setDiasPaternidadDetalle(null);
      }
    };

    cargarDiasPaternidad();
  }, [detalle]);

  // Efecto para manejar solicitud seleccionada desde notificación
  useEffect(() => {
    if (solicitudSeleccionadaId && solicitudes.length > 0) {
      const solicitudEncontrada = solicitudes.find(s => s.id === solicitudSeleccionadaId);
      if (solicitudEncontrada) {
        setDetalle(solicitudEncontrada);
        setDrawerVisible(true);
        
        // Remover el resaltado después de 3 segundos
        setTimeout(() => {
          // Limpiar el parámetro de la URL sin recargar la página
          const url = new URL(window.location.href);
          url.searchParams.delete('solicitud');
          window.history.replaceState({}, '', url.toString());
        }, 3000);
      }
    }
  }, [solicitudSeleccionadaId, solicitudes]);

  const cargar = async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const uid = user.id;

      const conteosPromise = solicitudVacacionesPermisosService.getConteosSolicitudesRRHH();

      // Cargar listas separadas por estado del ítem en el flujo (patrón similar a AprobacionSolicitudesPanel)
      const [pendientes, conteos] = await Promise.all([
        solicitudVacacionesPermisosService.getSolicitudesPendientesAprobacion(uid),
        conteosPromise
      ]);

      setSolPendientes(pendientes);
      setPendientesRRHH(pendientes.length);
      setKpisServer(conteos);

      try {
        const snap = await getDocs(
          query(
            collection(db, 'solicitudesVacacionesPermisos'),
            where('estado', '==', 'PENDIENTE'),
            orderBy('fechaSolicitud', 'asc')
          )
        );

        const allPendientes = snap.docs.map((d) => {
          const data: any = d.data();
          return {
            id: d.id,
            ...data,
            fechaInicio: data.fechaInicio?.toDate?.() || data.fechaInicio,
            fechaFin: data.fechaFin?.toDate?.() || data.fechaFin,
            fechaSolicitud: data.fechaSolicitud?.toDate?.() || data.fechaSolicitud,
            fechaRespuesta: data.fechaRespuesta?.toDate?.() || data.fechaRespuesta,
            diasIndividuales: data.diasIndividuales?.map((dia: any) => dia?.toDate?.() || dia) || undefined,
            historial: data.historial?.map((item: any) => ({
              ...item,
              fecha: item.fecha?.toDate?.() || item.fecha
            })) || [],
            flujoAprobacion: data.flujoAprobacion?.map((item: any) => ({
              ...item,
              fechaRespuesta: item.fechaRespuesta?.toDate?.() || item.fechaRespuesta,
              fechaVisto: item.fechaVisto?.toDate?.() || item.fechaVisto,
              plazoMaximo: item.plazoMaximo?.toDate?.() || item.plazoMaximo
            })) || []
          } as SolicitudVacacionPermiso;
        });

        const pendientesConJefe = allPendientes.filter((s) => {
          const rrhhItem = s.flujoAprobacion.find((i) => (i.tipoAprobador || '').toUpperCase() === 'RRHH');
          if (!rrhhItem || rrhhItem.estado !== 'PENDIENTE') return false;

          const jefeItem = s.flujoAprobacion.find((i) => (i.tipoAprobador || '').toUpperCase() === 'JEFE_DIRECTO');
          if (!jefeItem) return false;

          return jefeItem.estado !== 'APROBADO';
        });

        setSolPendientesConJefe(pendientesConJefe);

        // Si el usuario ya está en esta vista, usar la lista calculada localmente
        // para evitar depender del setState (que es async)
        if (vista === 'PENDIENTES_JEFE') {
          setSolAprobadas([]);
          setSolRechazadas([]);
          setSolCanceladas([]);
          setSolicitudes([...pendientesConJefe]);
        }
      } catch (e) {
        console.error(e);
        setSolPendientesConJefe([]);
      }

      setPage(1);
      setPageCursors({});

      const cargarPaginaVista = async () => {
        if (vista === 'PENDIENTES') {
          setSolAprobadas([]);
          setSolRechazadas([]);
          setSolCanceladas([]);
          setSolicitudes([...pendientes]);
          return;
        }

        if (vista === 'PENDIENTES_JEFE') {
          setSolAprobadas([]);
          setSolRechazadas([]);
          setSolCanceladas([]);
          setSolicitudes([...solPendientesConJefe]);
          return;
        }

        const estado = vista === 'APROBADAS'
          ? 'APROBADA'
          : vista === 'RECHAZADAS'
            ? 'RECHAZADA'
            : vista === 'CANCELADAS'
              ? 'CANCELADA'
              : (vista === 'TODAS' && estadoGlobal !== 'TODOS' && estadoGlobal !== 'PENDIENTE')
                ? estadoGlobal
                : undefined;

        const { items, lastDoc } = await solicitudVacacionesPermisosService.getSolicitudesPage({
          estado,
          startAfterDoc: null,
          pageSize,
          orden: 'desc'
        });

        setPageCursors(prev => ({ ...prev, 1: lastDoc }));

        if (vista === 'APROBADAS') {
          setSolAprobadas(items);
          setSolRechazadas([]);
          setSolCanceladas([]);
          setSolicitudes(items);
        } else if (vista === 'RECHAZADAS') {
          setSolRechazadas(items);
          setSolAprobadas([]);
          setSolCanceladas([]);
          setSolicitudes(items);
        } else if (vista === 'CANCELADAS') {
          setSolCanceladas(items);
          setSolAprobadas([]);
          setSolRechazadas([]);
          setSolicitudes(items);
        } else {
          setSolicitudes(items);
          setSolAprobadas([]);
          setSolRechazadas([]);
          setSolCanceladas([]);
        }
      };

      await cargarPaginaVista();
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const tableTotal = useMemo(() => {
    const aprobadas = kpisServer?.aprobadas ?? solAprobadas.length;
    const rechazadas = kpisServer?.rechazadas ?? solRechazadas.length;
    const canceladas = kpisServer?.canceladas ?? solCanceladas.length;
    const total = kpisServer?.total ?? solicitudes.length;

    if (vista === 'APROBADAS') return aprobadas;
    if (vista === 'RECHAZADAS') return rechazadas;
    if (vista === 'CANCELADAS') return canceladas;
    if (vista === 'TODAS') return total;
    return solPendientes.length;
  }, [kpisServer, solAprobadas.length, solRechazadas.length, solCanceladas.length, solicitudes.length, solPendientes.length, vista]);

  const onTableChangeLocal = (pagination: any) => {
    const nextPage = pagination?.current ?? 1;
    if (nextPage === page) return;
    setPage(nextPage);
  };

  const onTableChange = async (pagination: any) => {
    if (vista === 'PENDIENTES') return;
    const nextPage = pagination?.current ?? 1;
    if (!user?.id) return;

    if (nextPage === page) return;
    if (nextPage < 1) return;

    if (nextPage !== page + 1 && nextPage !== page - 1) {
      message.info('Para paginación por cursor, navega solo con Anterior/Siguiente.');
      return;
    }

    try {
      setLoading(true);

      const estado = vista === 'APROBADAS'
        ? 'APROBADA'
        : vista === 'RECHAZADAS'
          ? 'RECHAZADA'
          : vista === 'CANCELADAS'
            ? 'CANCELADA'
            : (vista === 'TODAS' && estadoGlobal !== 'TODOS' && estadoGlobal !== 'PENDIENTE')
              ? estadoGlobal
              : undefined;

      const startAfterDoc = nextPage <= 1 ? null : pageCursors[nextPage - 1] ?? null;

      const { items, lastDoc } = await solicitudVacacionesPermisosService.getSolicitudesPage({
        estado,
        startAfterDoc,
        pageSize,
        orden: 'desc'
      });

      setPage(nextPage);
      setPageCursors(prev => ({ ...prev, [nextPage]: lastDoc }));

      if (vista === 'APROBADAS') {
        setSolAprobadas(items);
        setSolicitudes(items);
      } else if (vista === 'RECHAZADAS') {
        setSolRechazadas(items);
        setSolicitudes(items);
      } else if (vista === 'CANCELADAS') {
        setSolCanceladas(items);
        setSolicitudes(items);
      } else {
        setSolicitudes(items);
      }
    } catch (err) {
      console.error(err);
      message.error('No se pudo cargar la página');
    } finally {
      setLoading(false);
    }
  };

  const confirmBulkReject = async () => {
    if (!user?.id || selectedRowKeys.length === 0) return;
    if (!bulkRejectReason.trim()) {
      message.warning('Indica el motivo del rechazo');
      return;
    }
    try {
      setProcesandoMasivo(true);
      for (const key of selectedRowKeys) {
        await solicitudVacacionesPermisosService.procesarSolicitud(String(key), 'RECHAZADA', user.id, bulkRejectReason.trim());
      }
      message.success(`Rechazadas ${selectedRowKeys.length} solicitudes`);
      setSelectedRowKeys([]);
      setBulkRejectVisible(false);
      setBulkRejectReason('');
      await cargar();
    } catch (err) {
      console.error(err);
      message.error('No se pudo completar el rechazo masivo');
    } finally {
      setProcesandoMasivo(false);
    }
  };

  // Función para asignar automáticamente días de vacaciones a partir de una solicitud aprobada
  const asignarVacacionesAutomaticamente = async (solicitud: SolicitudVacacionPermiso) => {
    try {
      if (!solicitud.empleadoId) {
        return;
      }

      const { doc, getDoc } = await import('firebase/firestore');
      const { db } = await import('../../services/firebaseConfig');

      const solicitudRef = doc(db, 'solicitudesVacacionesPermisos', solicitud.id);
      const solicitudSnap = await getDoc(solicitudRef);
      const solicitudDb = solicitudSnap.exists() ? (solicitudSnap.data() as any) : null;

      const diasAsignados = (solicitudDb?.esAprobacionParcial && typeof solicitudDb?.diasAprobados === 'number')
        ? solicitudDb.diasAprobados
        : solicitud.diasSolicitados;

      console.log('🔄 [RRHH] Iniciando asignación automática para solicitud:', solicitud.id);
      console.log('🔍 [RRHH] Datos de la solicitud:', {
        id: solicitud.id,
        empleadoId: solicitud.empleadoId,
        tipo: solicitud.tipo,
        fechaInicio: solicitud.fechaInicio,
        fechaFin: solicitud.fechaFin,
        diasSolicitados: solicitud.diasSolicitados,
        folio: solicitud.folio
      });
      
      // Obtener datos de vacaciones del empleado
      const datosVacaciones = await vacationService.getDatosVacaciones(solicitud.empleadoId);
      console.log('🔍 [RRHH] Datos de vacaciones obtenidos:', datosVacaciones);
      
      if (!datosVacaciones?.configuracion) {
        console.warn('⚠️ [RRHH] No se encontraron datos de vacaciones para el empleado');
        return;
      }

      // Verificar si ya está asignada
      const solicitudesAsignadas = datosVacaciones?.solicitudesAsignadas || [];
      console.log('🔍 [RRHH] Solicitudes ya asignadas:', solicitudesAsignadas);
      if (solicitudesAsignadas.includes(solicitud.id)) {
        console.log('✅ [RRHH] Solicitud ya asignada previamente');
        return;
      }

      // Crear detalle de vacación
      const fechaInicio = dayjs(toDateSafe(solicitud.fechaInicio) || solicitud.fechaInicio);
      const fechaFin = dayjs(toDateSafe(solicitud.fechaFin) || solicitud.fechaFin);
      
      // Calcular días específicos o usar días laborables
      let diasSeleccionados: number[] = [];
      
      const diasIndividualesRaw = (solicitud as any).diasIndividuales;
      const fechasAprobadasRaw = (solicitud as any).fechasAprobadas;
      const fuenteDias = Array.isArray(fechasAprobadasRaw) && fechasAprobadasRaw.length > 0
        ? fechasAprobadasRaw
        : (Array.isArray(diasIndividualesRaw) ? diasIndividualesRaw : []);

      if (Array.isArray(fuenteDias) && fuenteDias.length > 0) {
        diasSeleccionados = fuenteDias
          .map((dia: any) => {
            const raw = (dia && typeof dia === 'object' && 'fecha' in dia) ? (dia as any).fecha : dia;
            const dt = toDateSafe(raw);
            if (dt) return dayjs(dt).date();
            if (typeof raw === 'string' && dayjs(raw).isValid()) return dayjs(raw).date();
            return typeof raw === 'number' ? raw : parseInt(raw);
          })
          .filter((dia: number) => !isNaN(dia) && dia >= 1 && dia <= 31);
      }

      if (diasSeleccionados.length === 0) {
        // Calcular días laborables del rango
        let fechaActual = fechaInicio;
        while (fechaActual.isSameOrBefore(fechaFin)) {
          if (fechaActual.day() !== 0 && fechaActual.day() !== 6) {
            diasSeleccionados.push(fechaActual.date());
          }
          fechaActual = fechaActual.add(1, 'day');
        }
      }

      const periodosDisponibles = (datosVacaciones.historial?.periodos && Array.isArray(datosVacaciones.historial.periodos))
        ? [...datosVacaciones.historial.periodos]
        : [];

      if (periodosDisponibles.length === 0) {
        console.warn('⚠️ [RRHH] No se encontró estructura de períodos en el historial');
        return;
      }

      const periodosOrdenados = periodosDisponibles.sort((a: any, b: any) => {
        const fa = a?.fechaVencimiento ? new Date(a.fechaVencimiento).getTime() : Number.POSITIVE_INFINITY;
        const fb = b?.fechaVencimiento ? new Date(b.fechaVencimiento).getTime() : Number.POSITIVE_INFINITY;
        if (fa !== fb) return fa - fb;
        return (a?.año ?? 0) - (b?.año ?? 0);
      });

      const getDisponibles = (p: any): number => {
        if (typeof p?.diasDisponibles === 'number') return p.diasDisponibles;
        const diasTomados = typeof p?.diasTomados === 'number' ? p.diasTomados : 0;
        const diasCorresponden = typeof p?.diasCorresponden === 'number' ? p.diasCorresponden : 0;
        return diasCorresponden - diasTomados;
      };

      let restantes = diasAsignados;
      const asignaciones: Array<{ periodo: number; dias: number; detalleId: string; diasSeleccionados: number[] }> = [];
      let cursorDias = 0;

      for (const periodo of periodosOrdenados) {
        if (restantes <= 0) break;
        const disponibles = getDisponibles(periodo);
        if (!(disponibles > 0)) continue;

        const usar = Math.min(disponibles, restantes);
        if (!(usar > 0)) continue;

        const countDias = Math.min(diasSeleccionados.length - cursorDias, Math.ceil(usar));
        const diasSegmento = diasSeleccionados.slice(cursorDias, cursorDias + countDias);
        cursorDias += countDias;

        const detalleId = asignaciones.length === 0 ? `auto-${solicitud.id}` : `auto-${solicitud.id}-${asignaciones.length + 1}`;
        asignaciones.push({ periodo: periodo.año, dias: usar, detalleId, diasSeleccionados: diasSegmento });

        restantes = restantes - usar;
      }

      if (restantes > 0) {
        console.warn('⚠️ [RRHH] No hay días suficientes en periodos para asignar toda la solicitud');
        return;
      }

      const historialActualizado = { ...datosVacaciones.historial };
      const periodosActualizados = [...(historialActualizado.periodos || [])];

      for (const asignacion of asignaciones) {
        const idx = periodosActualizados.findIndex((p: any) => p?.año === asignacion.periodo);
        if (idx === -1) continue;

        const periodoActualizado: any = { ...periodosActualizados[idx] };
        const detallesExistentes = Array.isArray(periodoActualizado?.detallesDiasTomados) ? periodoActualizado.detallesDiasTomados : [];

        const detalle = {
          numero: detallesExistentes.length + 1,
          año: fechaInicio.year(),
          mes: fechaInicio.month() + 1,
          diasSeleccionados: asignacion.diasSeleccionados,
          quincena: Math.floor((fechaInicio.month()) * 2) + (fechaInicio.date() <= 15 ? 1 : 2),
          totalDias: asignacion.dias,
          periodoAsignado: asignacion.periodo,
          comentarios: `Folio: #${solicitud.folio || solicitud.id.substring(0, 8)}`,
          id: asignacion.detalleId
        };

        periodoActualizado.diasTomados = (periodoActualizado.diasTomados || 0) + asignacion.dias;
        periodoActualizado.detallesDiasTomados = [...detallesExistentes, detalle];
        periodosActualizados[idx] = periodoActualizado;
      }

      historialActualizado.periodos = periodosActualizados;

      const { updateDoc } = await import('firebase/firestore');
      await updateDoc(doc(db, 'usuarios', solicitud.empleadoId, 'vacaciones', 'historial'), historialActualizado);
      console.log('💾 [RRHH] Historial actualizado directamente en Firebase');

      try {
        const solicitudSnap2 = await getDoc(solicitudRef);
        const solicitudData2 = solicitudSnap2.exists() ? (solicitudSnap2.data() as any) : {};

        const periodosAsignadosExistentes = Array.isArray(solicitudData2?.periodosAsignados) ? solicitudData2.periodosAsignados : [];
        const asignacionesExistentes = Array.isArray(solicitudData2?.asignacionesPeriodo) ? solicitudData2.asignacionesPeriodo : [];

        const periodosAsignadosNuevos = asignaciones.map(a => a.periodo);
        const periodosAsignadosActualizados = [...new Set([...periodosAsignadosExistentes, ...periodosAsignadosNuevos])];

        const asignacionesNuevas = asignaciones.map(a => ({ periodo: a.periodo, dias: a.dias, detalleId: a.detalleId }));
        const asignacionesPeriodoActualizadas = [...asignacionesExistentes];
        for (const a of asignacionesNuevas) {
          const yaExiste = asignacionesPeriodoActualizadas.some((x: any) => x?.detalleId === a.detalleId);
          if (!yaExiste) asignacionesPeriodoActualizadas.push(a);
        }

        await updateDoc(solicitudRef, {
          periodosAsignados: periodosAsignadosActualizados,
          asignacionesPeriodo: asignacionesPeriodoActualizadas,
        });
      } catch (error) {
        console.error('❌ [RRHH] Error al guardar asignación de período en la solicitud:', error);
      }

      console.log('💾 [RRHH] Datos guardados en Firebase exitosamente');

      // Guardar ID de solicitud asignada
      await vacationService.guardarSolicitudesAsignadas(solicitud.empleadoId, [solicitud.id]);

      console.log('✅ [RRHH] Vacaciones asignadas automáticamente', asignaciones.map(a => ({ periodo: a.periodo, dias: a.dias })));
      console.log('✅ [RRHH] ID de solicitud guardado para prevenir duplicados');
      
    } catch (error) {
      console.error('❌ [RRHH] Error al asignar vacaciones automáticamente:', error);
      // No lanzar error para no interrumpir la aprobación
    }
  };

  // Función para revertir una aprobación y eliminar asignación automática
  const revertirAprobacion = async (solicitud: SolicitudVacacionPermiso) => {
    try {
      await solicitudVacacionesPermisosService.revertirAprobacionSolicitud(solicitud.id);
    } catch (error) {
      console.error('❌ [RRHH] Error al revertir aprobación:', error);
      throw error;
    }
  };

  const approveRequest = async (id: string) => {
    if (!user?.id) return;
    try {
      setProcesandoAprobar(id);
      
      // Obtener la solicitud antes de aprobarla
      const solicitud = solicitudes.find(s => s.id === id);
      const fechasSeleccionadas = (() => {
        if (!solicitud) return undefined;

        const fa = (solicitud as any).fechasAprobadas;
        if (Array.isArray(fa) && fa.length > 0) {
          const fechas = fa
            .map((x: any) => toDateSafe(x))
            .filter((d: Date | null): d is Date => d instanceof Date && !Number.isNaN(d.getTime()));
          if (fechas.length > 0) return fechas;
        }

        const di = (solicitud as any).diasIndividuales;
        if (Array.isArray(di) && di.length > 0) {
          const fechas = di
            .map((x: any) => toDateSafe(x))
            .filter((d: Date | null): d is Date => d instanceof Date && !Number.isNaN(d.getTime()));
          if (fechas.length > 0) return fechas;
        }

        return undefined;
      })();

      const configAntes = solicitud?.empleadoId
        ? await vacationService.getConfiguracionVacaciones(solicitud.empleadoId)
        : null;
      
      // Aprobar la solicitud
      await solicitudVacacionesPermisosService.procesarSolicitud(id, 'APROBADA', user.id, undefined, fechasSeleccionadas);

      // Verificación defensiva: si por alguna razón el descuento no actualizó vacaciones/datos,
      // aplicarlo aquí (sin duplicar) usando los campos diasVencidosUtilizados/diasDisponiblesUtilizados.
      if (solicitud?.empleadoId) {
        const configDespues = await vacationService.getConfiguracionVacaciones(solicitud.empleadoId);

        const sinCambiosEnConfig = !!(configAntes && configDespues) &&
          configAntes.diasDisponibles === configDespues.diasDisponibles &&
          configAntes.diasVencidos === configDespues.diasVencidos &&
          configAntes.diasTomados === configDespues.diasTomados;

        if (sinCambiosEnConfig) {
          try {
            const solicitudRef = doc(db, 'solicitudesVacacionesPermisos', id);
            const snap = await getDoc(solicitudRef);
            const sData = snap.exists() ? (snap.data() as any) : null;

            const diasVencidosUtilizados = typeof sData?.diasVencidosUtilizados === 'number' ? sData.diasVencidosUtilizados : 0;
            const diasDisponiblesUtilizados = typeof sData?.diasDisponiblesUtilizados === 'number' ? sData.diasDisponiblesUtilizados : 0;
            const diasAprobados = typeof sData?.diasAprobados === 'number' ? sData.diasAprobados : (typeof sData?.diasSolicitados === 'number' ? sData.diasSolicitados : 0);

            if (diasAprobados > 0 && (diasVencidosUtilizados > 0 || diasDisponiblesUtilizados > 0)) {
              await vacationService.setConfiguracionVacaciones(
                solicitud.empleadoId,
                {
                  diasDisponibles: Math.max(0, (configDespues?.diasDisponibles ?? 0) - diasDisponiblesUtilizados),
                  diasVencidos: Math.max(0, (configDespues?.diasVencidos ?? 0) - diasVencidosUtilizados),
                  diasTomados: (configDespues?.diasTomados ?? 0) + diasAprobados,
                },
                true
              );
              console.log('🔧 [RRHH] Configuración de vacaciones ajustada (fallback):', {
                diasDisponiblesUtilizados,
                diasVencidosUtilizados,
                diasAprobados
              });
            }
          } catch (error) {
            console.error('❌ [RRHH] Error en ajuste fallback de vacaciones:', error);
          }
        }

        message.success('Solicitud aprobada');
      }

      await cargar();
    } catch (err) {
      console.error(err);
      message.error('No se pudo aprobar la solicitud');
    } finally {
      setProcesandoAprobar(null);
    }
  };

  const revertApprovalRequest = async (id: string) => {
    if (!user?.id) return;
    try {
      console.log('🎯 [RRHH] Botón Revertir clickeado para solicitud:', id);
      setProcesandoRevertir(id);
      
      // Obtener la solicitud si está en memoria (puede no estar por paginación/filtros)
      const solicitudLocal = solicitudes.find(s => s.id === id) || resultadosBusquedaFolio.find(s => s.id === id);
      let tipoSolicitud: any = solicitudLocal?.tipo;

      if (!tipoSolicitud) {
        try {
          const snap = await getDoc(doc(db, 'solicitudesVacacionesPermisos', id));
          if (snap.exists()) {
            const data: any = snap.data();
            tipoSolicitud = data?.tipo;
          }
        } catch (error) {
          console.warn('⚠️ [RRHH] No se pudo leer la solicitud para determinar tipo (continuando):', error);
        }
      }

      await solicitudVacacionesPermisosService.revertirAprobacionSolicitud(id);
      
      if (tipoSolicitud === 'VACACIONES') {
        message.success('Aprobación revertida y días de vacaciones devueltos');
      } else {
        message.success('Aprobación revertida');
      }
      
      await cargar();
    } catch (err) {
      console.error(err);
      message.error('No se pudo revertir la aprobación');
    } finally {
      setProcesandoRevertir(null);
    }
  };

  const openRejectModal = (id: string) => {
    setRejectId(id);
    setRejectReason('');
    setShowReject(true);
  };

  const confirmReject = async () => {
    if (!user?.id || !rejectId) return;
    if (!rejectReason.trim()) {
      message.warning('Indica el motivo del rechazo');
      return;
    }
    try {
      setProcesandoRechazar(rejectId);
      await solicitudVacacionesPermisosService.procesarSolicitud(rejectId, 'RECHAZADA', user.id, rejectReason.trim());
      message.success('Solicitud rechazada');
      setShowReject(false);
      setRejectId(null);
      setRejectReason('');
      await cargar();
    } catch (err) {
      console.error(err);
      message.error('No se pudo rechazar la solicitud');
    } finally {
      setProcesandoRechazar(null);
    }
  };

  const confirmChangeType = async () => {
    if (!changeTypeSolicitud || !user?.id) return;
    
    try {
      setProcesandoCambiarTipo(changeTypeSolicitud.id);
      
      // Si cambia de SIN_GOCE_SUELDO a VACACIONES, necesitamos descontar días
      if (changeTypeSolicitud.tipo === 'SIN_GOCE_SUELDO' && newTipoSolicitud === 'VACACIONES') {
        // Verificar que tenga días disponibles
        const diasDisponibles = await vacationService.calcularVacacionesDisponibles(changeTypeSolicitud.empleadoId);
        if (diasDisponibles < changeTypeSolicitud.diasSolicitados) {
          message.error(`El empleado solo tiene ${diasDisponibles} días disponibles, pero solicita ${changeTypeSolicitud.diasSolicitados}`);
          return;
        }
        
        // Obtener configuración actual para calcular desglose manualmente
        const configuracionActual = await vacationService.getConfiguracionVacaciones(changeTypeSolicitud.empleadoId);
        if (!configuracionActual) {
          message.error('No se pudo obtener la configuración de vacaciones del empleado');
          return;
        }
        
        // Calcular desglose manualmente (usar días vencidos primero)
        const diasVencidosAUsar = Math.min(changeTypeSolicitud.diasSolicitados, configuracionActual.diasVencidos);
        const diasDisponiblesAUsar = changeTypeSolicitud.diasSolicitados - diasVencidosAUsar;
        
        // Actualizar configuración descontando días
        const nuevaConfiguracion = {
          ...configuracionActual,
          diasDisponibles: Math.max(0, configuracionActual.diasDisponibles - diasDisponiblesAUsar),
          diasTomados: configuracionActual.diasTomados + changeTypeSolicitud.diasSolicitados,
          diasVencidos: Math.max(0, configuracionActual.diasVencidos - diasVencidosAUsar)
        };
        
        await vacationService.setConfiguracionVacaciones(changeTypeSolicitud.empleadoId, nuevaConfiguracion, true);
        
        // Actualizar la solicitud con el desglose calculado
        const { doc: docRef, updateDoc } = await import('firebase/firestore');
        const { db } = await import('../../services/firebaseConfig');
        
        await updateDoc(docRef(db, 'solicitudesVacacionesPermisos', changeTypeSolicitud.id), {
          diasVencidosUtilizados: diasVencidosAUsar,
          diasDisponiblesUtilizados: diasDisponiblesAUsar
        });
        
        // Asignar automáticamente al historial
        await asignarVacacionesAutomaticamente(changeTypeSolicitud);
      }
      
      // Si cambia de VACACIONES a SIN_GOCE_SUELDO, necesitamos devolver días
      if (changeTypeSolicitud.tipo === 'VACACIONES' && newTipoSolicitud === 'SIN_GOCE_SUELDO') {
        // Revertir la asignación de vacaciones
        await revertirAprobacion(changeTypeSolicitud);
      }
      
      // Actualizar el tipo en Firebase
      const { doc, updateDoc } = await import('firebase/firestore');
      const { db } = await import('../../services/firebaseConfig');
      
      await updateDoc(doc(db, 'solicitudesVacacionesPermisos', changeTypeSolicitud.id), {
        tipo: newTipoSolicitud,
        descontarVacaciones: newTipoSolicitud === 'VACACIONES'
      });
      
      message.success(`Tipo cambiado de ${changeTypeSolicitud.tipo} a ${newTipoSolicitud}`);
      setChangeTypeVisible(false);
      setChangeTypeSolicitud(null);
      await cargar();
      
    } catch (error) {
      console.error('Error al cambiar tipo:', error);
      message.error('No se pudo cambiar el tipo de solicitud');
    } finally {
      setProcesandoCambiarTipo(null);
    }
  };

  const solicitudesFiltradas = useMemo(() => {
    // Base de datos según la vista principal para reducir trabajo de filtrado
    let base: SolicitudVacacionPermiso[];
    if (vista === 'PENDIENTES') {
      base = solPendientes;
    } else if (vista === 'PENDIENTES_JEFE') {
      base = solPendientesConJefe;
    } else if (!usarPaginacionRemota) {
      base = solicitudes;
    } else if (vista === 'APROBADAS') {
      base = solAprobadas;
    } else if (vista === 'RECHAZADAS') {
      base = solRechazadas;
    } else if (vista === 'CANCELADAS') {
      base = solCanceladas;
    } else {
      base = solicitudes;
    }

    let list = [...base];
    
    // Filtros básicos existentes
    if (tipo !== 'TODOS') list = list.filter(s => s.tipo === tipo);
    if (vista === 'PENDIENTES') {
      // Mostrar solo pendientes con RRHH pendiente
      list = list.filter(s => s.estado === 'PENDIENTE');
      list = list.filter(s => s.flujoAprobacion.some(i => (i.tipoAprobador || '').toUpperCase() === 'RRHH' && i.estado === 'PENDIENTE'));
    } else if (vista === 'PENDIENTES_JEFE') {
      list = list.filter(s => s.estado === 'PENDIENTE');
      list = list.filter(s => {
        const rrhhItem = s.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'RRHH');
        if (!rrhhItem || rrhhItem.estado !== 'PENDIENTE') return false;
        const jefeItem = s.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'JEFE_DIRECTO');
        if (!jefeItem) return false;
        return jefeItem.estado !== 'APROBADO';
      });
    } else if (vista === 'APROBADAS') {
      list = list.filter(s => s.estado === 'APROBADA');
    } else if (vista === 'RECHAZADAS') {
      list = list.filter(s => s.estado === 'RECHAZADA');
    } else if (vista === 'CANCELADAS') {
      list = list.filter(s => {
        const e = (s as any)?.estado;
        const upper = (e || '').toString().toUpperCase();
        return upper === 'CANCELADA' || upper === 'CANCELADO' || e === 'cancelada' || e === 'cancelado';
      });
    } else {
      // Vista TODAS: si el usuario cambió estadoGlobal/estadoRRHH (desde banner), respétalo
      if (estadoGlobal !== 'TODOS') list = list.filter(s => s.estado === estadoGlobal);
      if (estadoRRHH !== 'TODOS') list = list.filter(s => s.flujoAprobacion.some(i => (i.tipoAprobador || '').toUpperCase() === 'RRHH' && i.estado === estadoRRHH));
    }

    // Nuevos filtros avanzados
    
    // Filtro por empleado específico
    if (empleadoSeleccionado !== 'TODOS') {
      list = list.filter(s => s.empleadoId === empleadoSeleccionado);
    }
    
    // Filtro por mes
    if (mesSeleccionado !== 'TODOS') {
      const [año, mes] = mesSeleccionado.split('-');
      list = list.filter(s => {
        const fechaInicio = dayjs(s.fechaInicio);
        return fechaInicio.year() === parseInt(año) && fechaInicio.month() === parseInt(mes) - 1;
      });
    }
    
    
    // Filtro por rango de días solicitados
    if (rangoDias !== 'TODOS') {
      switch (rangoDias) {
        case '1':
          list = list.filter(s => s.diasSolicitados <= 1);
          break;
        case '2-3':
          list = list.filter(s => s.diasSolicitados >= 2 && s.diasSolicitados <= 3);
          break;
        case '4-7':
          list = list.filter(s => s.diasSolicitados >= 4 && s.diasSolicitados <= 7);
          break;
        case '8+':
          list = list.filter(s => s.diasSolicitados >= 8);
          break;
      }
    }
    
    // Nota: la búsqueda por folio es global (Enter/lupa) para que funcione con paginación remota.

    // Ordenar siempre por folio descendente (mayor a menor)
    list.sort((a, b) => {
      const folioA = generarFolio(a);
      const folioB = generarFolio(b);
      return folioB.localeCompare(folioA);
    });

    return list;
  }, [
    solicitudes,
    solPendientes,
    solPendientesConJefe,
    solAprobadas,
    solRechazadas,
    solCanceladas,
    tipo,
    estadoGlobal,
    estadoRRHH,
    vista,
    busqueda,
    empleadoSeleccionado,
    mesSeleccionado,
    rangoDias,
    jefeSeleccionado,
    usarPaginacionRemota
  ]);

  const tableDataSource = useMemo(() => {
    if (resultadosBusquedaFolio.length > 0) return resultadosBusquedaFolio;
    return solicitudesFiltradas;
  }, [resultadosBusquedaFolio, solicitudesFiltradas]);

  const kpis = useMemo(() => {
    const pendientes = solPendientes.length;
    const pendientesConJefe = solPendientesConJefe.length;
    const aprobadas = kpisServer?.aprobadas ?? solAprobadas.length;
    const rechazadas = kpisServer?.rechazadas ?? solRechazadas.length;
    const canceladas = kpisServer?.canceladas ?? solCanceladas.length;
    const total = pendientes + pendientesConJefe + aprobadas + rechazadas + canceladas;
    return { total, pendientes, pendientesConJefe, aprobadas, rechazadas, canceladas };
  }, [kpisServer, solPendientes.length, solPendientesConJefe.length, solAprobadas.length, solRechazadas.length, solCanceladas.length]);

  const columns = [
    {
      title: 'Folio',
      key: 'folio',
      width: 140,
      render: (r: SolicitudVacacionPermiso) => (
        <Tag color="blue" icon={<NumberOutlined />} className="font-mono text-xs">
          {generarFolio(r)}
        </Tag>
      )
    },
    {
      title: 'Empleado',
      key: 'empleado',
      width: 220,
      render: (r: SolicitudVacacionPermiso) => (
        <div>
          <div className="font-semibold">{r.empleadoNombre}</div>
          <div className="text-xs text-gray-500">Solicitada: {dayjs(r.fechaSolicitud).format('D [de] MMMM [del] YYYY [a las] HH:mm')}</div>
        </div>
      )
    },
    {
      title: 'Tipo',
      key: 'tipo',
      width: 140,
      render: (r: SolicitudVacacionPermiso) => {
        const cfg = getTipoConfigSafe(r?.tipo);
        return (
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cfg.color }} />
            <span>{cfg.nombre}</span>
          </div>
        );
      }
    },
    {
      title: 'Fechas',
      key: 'fechas',
      width: 160,
      render: (r: SolicitudVacacionPermiso) => {
        const fechasFormateadas = formatearFechasSolicitud(r);
        return (
          <div>
            <div>
              {fechasFormateadas.esRango 
                ? `${fechasFormateadas.desde} - ${fechasFormateadas.hasta}`
                : fechasFormateadas.desde
              }
            </div>
            <div className="text-xs text-blue-600">{r.diasSolicitados % 1 === 0 ? r.diasSolicitados : r.diasSolicitados.toFixed(1)} días</div>
          </div>
        );
      }
    },
    {
      title: 'Jefe Directo',
      key: 'jefe',
      width: 200,
      render: (r: SolicitudVacacionPermiso) => {
        const item = r.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'JEFE_DIRECTO');
        const color = item?.estado === 'APROBADO' ? 'green' : item?.estado === 'RECHAZADO' ? 'red' : 'gold';
        const texto = item ? (item.estado === 'APROBADO' ? 'Aprobado' : item.estado === 'RECHAZADO' ? 'Rechazado' : 'Pendiente') : 'Sin Jefe';
        return (
          <div>
            <Tag color={color}>{texto}</Tag>
            {item?.fechaRespuesta && <div className="text-xs text-gray-500">{dayjs(item.fechaRespuesta).format('D [de] MMM')}</div>}
            {item?.comentarios && (
              <Tooltip title={item.comentarios}>
                <div className="text-xs text-gray-600 mt-1 truncate max-w-[180px]">
                  💬 {item.comentarios}
                </div>
              </Tooltip>
            )}
          </div>
        );
      }
    },
    {
      title: 'RRHH',
      key: 'rrhh',
      width: 120,
      render: (r: SolicitudVacacionPermiso) => {
        const item = r.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'RRHH');
        const color = item?.estado === 'APROBADO' ? 'green' : item?.estado === 'RECHAZADO' ? 'red' : 'gold';
        const texto = item ? (item.estado === 'APROBADO' ? 'Aprobado' : item.estado === 'RECHAZADO' ? 'Rechazado' : 'Pendiente') : '—';
        return <Tag color={color}>{texto}</Tag>;
      }
    },
    {
      title: 'Acciones',
      key: 'acciones',
      fixed: 'right' as const,
      width: 260,
      render: (r: SolicitudVacacionPermiso) => {
        const rrhhItem = r.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'RRHH');
        const rrhhPendiente = rrhhItem?.estado === 'PENDIENTE';
        const rrhhAprobado = rrhhItem?.estado === 'APROBADO';
        const jefeItem = r.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'JEFE_DIRECTO');
        const jefeAprobado = jefeItem?.estado === 'APROBADO';
        const jefeRechazado = jefeItem?.estado === 'RECHAZADO';
        // RRHH solo puede actuar si está pendiente, jefe aprobó (o no hay jefe) y jefe no rechazó
        const puedeActuar = r.estado === 'PENDIENTE' && rrhhPendiente && (jefeAprobado || !jefeItem) && !jefeRechazado;
        const puedeRevertir = rrhhAprobado && r.estado === 'APROBADA';
        const puedePDF = rrhhAprobado && r.tipo === 'VACACIONES';
        
        return (
          <Space>
            <Button size="small" icon={<EyeOutlined />} onClick={() => { setDetalle(r); setDrawerVisible(true); }}>Ver</Button>
            {puedeActuar && (
              <>
                <Button loading={procesandoAprobar === r.id} size="small" type="primary" onClick={() => abrirConfirmacionAprobar(r)}>Aprobar</Button>
                <Button loading={procesandoRechazar === r.id} size="small" danger onClick={() => openRejectModal(r.id!)}>Rechazar</Button>
              </>
            )}
            {puedeRevertir && (
              <Button
                size="small"
                danger
                ghost
                loading={procesandoRevertir === r.id}
                onClick={() => revertApprovalRequest(r.id!)}
              >
                Revertir
              </Button>
            )}
            {puedePDF && (
              <Button
                size="small"
                type="primary"
                icon={<FilePdfOutlined />}
                loading={generatingPDF.has(r.id)}
                onClick={() => handleGenerarPDF(r)}
              >
                PDF
              </Button>
            )}
          </Space>
        );
      }
    }
  ];

  const exportarCSV = () => {
    const headers = ['Empleado','Tipo','FechaInicio','FechaFin','Dias','Estado','Jefe','RRHH','Direccion'];
    const rows = solicitudesFiltradas.map(s => {
      const jefe = s.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'JEFE_DIRECTO')?.estado || '';
      const rrhh = s.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'RRHH')?.estado || '';
      const dir = s.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'DIRECCION')?.estado || '';
      return [
        s.empleadoNombre,
        getTipoConfigSafe(s.tipo).nombre,
        dayjs(s.fechaInicio).format('D [de] MMMM [del] YYYY'),
        dayjs(s.fechaFin).format('D [de] MMMM [del] YYYY'),
        s.diasSolicitados,
        s.estado,
        jefe,
        rrhh,
        dir
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `solicitudes_rrhh_${dayjs().format('YYYYMMDD_HHmm')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6" style={{ backgroundColor: '#f7f8fa', padding: 16, borderRadius: 12 }}>
      {/* Header RRHH */}
      <Card
        bordered={false}
        style={{
          background: 'linear-gradient(135deg, #0ea5e9 0%, #10b981 100%)',
          color: 'white',
          borderRadius: 16,
          boxShadow: '0 10px 24px rgba(139,92,246,0.25)'
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="flex items-center justify-center w-12 h-12 bg-white/20 rounded-xl">
              <TeamOutlined className="text-white text-xl" />
            </div>
            <div>
              <div className="text-white" style={{ fontSize: 22, fontWeight: 700 }}>Panel de Recursos Humanos</div>
              <div className="text-white/80" style={{ marginTop: 2 }}>Gestión visual con calendario, acciones masivas y auditoría</div>
            </div>
          </div>
          <Space>
            <Button ghost icon={<ReloadOutlined />} onClick={cargar}>Actualizar</Button>
            <Button
              ghost
              icon={<FilePdfOutlined />}
              onClick={handleGenerarTodosPDF}
              loading={generatingAllPDF}
            >
              Generar todos los PDF
            </Button>
            <Button ghost icon={<DownloadOutlined />} onClick={exportarCSV}>Exportar CSV</Button>
          </Space>
        </div>
      </Card>

      {/* Banner de pendientes RRHH */}
      <Alert
        type={pendientesRRHH > 0 ? 'warning' : 'success'}
        showIcon
        message={
          pendientesRRHH > 0 ? (
            <Space>
              <span>
                <b>Tienes {pendientesRRHH} solicitudes pendientes</b> para RRHH.
              </span>
              <Button
                size="small"
                onClick={() => {
                  setVista('PENDIENTES');
                  setEstadoGlobal('PENDIENTE');
                  setEstadoRRHH('PENDIENTE');
                }}
              >
                Ver pendientes RRHH
              </Button>
            </Space>
          ) : (
            <span>
              No tienes pendientes en RRHH en este momento. <i>Tip:</i> usa los filtros para
              explorar el histórico.
            </span>
          )
        }
      />

      {/* KPI cards */}
      <Row gutter={[8, 8]}>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card
            size="small"
            hoverable
            onClick={() => {
              setVista('PENDIENTES');
              setEstadoGlobal('PENDIENTE');
              setEstadoRRHH('PENDIENTE');
            }}
            style={{
              borderRadius: 12,
              background: '#fff7e6',
              cursor: 'pointer',
              boxShadow: vista === 'PENDIENTES' ? '0 0 0 2px #faad14' : undefined
            }}
            bodyStyle={{ padding: 12 }}
          >
            <Space>
              <ClockCircleOutlined style={{ color: '#faad14' }} />
              <div>
                <div className="text-xs text-gray-500">Pendientes Recursos Humanos</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#d48806' }}>{kpis.pendientes}</div>
              </div>
            </Space>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card
            size="small"
            hoverable
            onClick={() => {
              setVista('PENDIENTES_JEFE');
              setEstadoGlobal('PENDIENTE');
              setEstadoRRHH('PENDIENTE');
            }}
            style={{
              borderRadius: 12,
              background: '#e6f7ff',
              cursor: 'pointer',
              boxShadow: vista === 'PENDIENTES_JEFE' ? '0 0 0 2px #1890ff' : undefined
            }}
            bodyStyle={{ padding: 12 }}
          >
            <Space>
              <TeamOutlined style={{ color: '#1890ff' }} />
              <div>
                <div className="text-xs text-gray-500">Pendientes con Jefe</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#096dd9' }}>{kpis.pendientesConJefe}</div>
              </div>
            </Space>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card
            size="small"
            hoverable
            onClick={() => {
              setVista('APROBADAS');
              setEstadoGlobal('APROBADA');
              setEstadoRRHH('TODOS');
            }}
            style={{
              borderRadius: 12,
              background: '#f6ffed',
              cursor: 'pointer',
              boxShadow: vista === 'APROBADAS' ? '0 0 0 2px #52c41a' : undefined
            }}
            bodyStyle={{ padding: 12 }}
          >
            <Space>
              <CheckCircleOutlined style={{ color: '#52c41a' }} />
              <div>
                <div className="text-xs text-gray-500">Aprobadas</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#389e0d' }}>{kpis.aprobadas}</div>
              </div>
            </Space>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card
            size="small"
            hoverable
            onClick={() => {
              setVista('RECHAZADAS');
              setEstadoGlobal('RECHAZADA');
              setEstadoRRHH('TODOS');
            }}
            style={{
              borderRadius: 12,
              background: '#fff1f0',
              cursor: 'pointer',
              boxShadow: vista === 'RECHAZADAS' ? '0 0 0 2px #ff4d4f' : undefined
            }}
            bodyStyle={{ padding: 12 }}
          >
            <Space>
              <CloseCircleOutlined style={{ color: '#ff4d4f' }} />
              <div>
                <div className="text-xs text-gray-500">Rechazadas</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#cf1322' }}>{kpis.rechazadas}</div>
              </div>
            </Space>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card
            size="small"
            hoverable
            onClick={() => {
              setVista('CANCELADAS');
              setEstadoGlobal('CANCELADA');
              setEstadoRRHH('TODOS');
            }}
            style={{
              borderRadius: 12,
              background: '#f9f0ff',
              cursor: 'pointer',
              boxShadow: vista === 'CANCELADAS' ? '0 0 0 2px #722ed1' : undefined
            }}
            bodyStyle={{ padding: 12 }}
          >
            <Space>
              <CloseCircleOutlined style={{ color: '#722ed1' }} />
              <div>
                <div className="text-xs text-gray-500">Canceladas</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#531dab' }}>{kpis.canceladas}</div>
              </div>
            </Space>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card
            size="small"
            hoverable
            onClick={() => {
              setVista('TODAS');
              setEstadoGlobal('TODOS');
              setEstadoRRHH('TODOS');
            }}
            style={{
              borderRadius: 12,
              background: '#f5f5f5',
              cursor: 'pointer',
              boxShadow: vista === 'TODAS' ? '0 0 0 2px #1890ff' : undefined
            }}
            bodyStyle={{ padding: 12 }}
          >
            <Space>
              <InfoCircleOutlined style={{ color: '#595959' }} />
              <div>
                <div className="text-xs text-gray-500">Total</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#262626' }}>{kpis.total}</div>
              </div>
            </Space>
          </Card>
        </Col>
      </Row>

      {/* Filtros compactos debajo de KPIs: Nombre, Mes, Tipo de permiso */}
      <Card size="small" style={{ borderRadius: 12 }}>
        <Text strong style={{ marginBottom: 8, display: 'block' }}>🔍 Filtros</Text>
        <Row gutter={[12, 12]}>
          <Col xs={24} sm={6}>
            <Select
              placeholder="Todos los empleados"
              value={empleadoSeleccionado}
              onChange={(v) => {
                setEmpleadoSeleccionado(v);
                setPage(1);
                setPageCursors({});
              }}
              style={{ width: '100%' }}
              showSearch
              optionFilterProp="label"
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={[
                { label: 'Todos los empleados', value: 'TODOS' },
                ...Array.from(
                  new Map(solicitudes.map(s => [s.empleadoId, s.empleadoNombre])).entries()
                )
                  .map(([id, nombre]) => ({ label: nombre as string, value: id }))
                  .sort((a, b) => a.label.localeCompare(b.label))
              ]}
            />
          </Col>
          <Col xs={24} sm={6}>
            <Select
              placeholder="Todos los meses"
              value={mesSeleccionado}
              onChange={setMesSeleccionado}
              style={{ width: '100%' }}
              options={[
                { label: 'Todos los meses', value: 'TODOS' },
                { label: 'Enero 2025', value: '2025-1' },
                { label: 'Febrero 2025', value: '2025-2' },
                { label: 'Marzo 2025', value: '2025-3' },
                { label: 'Abril 2025', value: '2025-4' },
                { label: 'Mayo 2025', value: '2025-5' },
                { label: 'Junio 2025', value: '2025-6' },
                { label: 'Julio 2025', value: '2025-7' },
                { label: 'Agosto 2025', value: '2025-8' },
                { label: 'Septiembre 2025', value: '2025-9' },
                { label: 'Octubre 2025', value: '2025-10' },
                { label: 'Noviembre 2025', value: '2025-11' },
                { label: 'Diciembre 2025', value: '2025-12' },
              ]}
            />
          </Col>
          <Col xs={24} sm={6}>
            <Select
              placeholder="Todos los tipos de permiso"
              value={tipo}
              onChange={setTipo as any}
              style={{ width: '100%' }}
              options={[{ label: 'Todos los tipos', value: 'TODOS' }, ...Object.keys(CONFIGURACION_TIPOS_SOLICITUD).map(k => ({ label: getTipoConfigSafe(k as TipoSolicitud).nombre, value: k }))]}
            />
          </Col>
          <Col xs={24} sm={6}>
            <Input.Search
              allowClear
              placeholder={'Buscar por folio (Enter/lupa)'}
              value={busqueda}
              loading={loadingBusquedaFolio}
              onChange={e => {
                const v = e.target.value;
                setBusqueda(v);
                if (!v.trim()) {
                  setResultadosBusquedaFolio([]);
                }
              }}
              onSearch={buscarPorFolioGlobal}
            />
            {resultadosBusquedaFolio.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <Space>
                  <Tag color="blue">Mostrando {resultadosBusquedaFolio.length} resultado(s)</Tag>
                  <Button size="small" onClick={limpiarBusquedaFolioGlobal}>Volver a la lista</Button>
                </Space>
              </div>
            )}
          </Col>
        </Row>
        {vista !== 'PENDIENTES' && (
          <div style={{ marginTop: 10 }}>
            <Alert
              type="info"
              showIcon
              message="La búsqueda por folio (Enter/lupa) busca en todo el histórico. Al filtrar por empleado, se cargan todas sus solicitudes y la tabla pagina localmente."
            />
          </div>
        )}
      </Card>

      {/* Tabla principal (única vista) */}
      <Card bordered style={{ borderRadius: 12 }}>
        <Table
          columns={columns as any}
          dataSource={tableDataSource}
          rowKey="id"
          loading={loading || loadingBusquedaFolio || procesandoMasivo}
          scroll={{ x: 1000 }}
          onChange={
            resultadosBusquedaFolio.length > 0
              ? undefined
              : (
                vista === 'PENDIENTES'
                  ? undefined
                  : (usarPaginacionRemota ? (onTableChange as any) : (onTableChangeLocal as any))
              )
          }
          pagination={
            resultadosBusquedaFolio.length > 0
              ? { pageSize, showSizeChanger: false }
              : (
                vista === 'PENDIENTES'
                  ? { pageSize, showSizeChanger: false }
                  : (usarPaginacionRemota ? {
                    current: page,
                    pageSize,
                    total: tableTotal,
                    showSizeChanger: false,
                    showQuickJumper: false,
                    showLessItems: true,
                    itemRender: (p: number, type: any, original: any) => {
                      if (type !== 'page') return original;
                      if (p === page) return original;
                      return <span style={{ padding: '0 8px', color: '#bfbfbf' }}>{p}</span>;
                    }
                  } : {
                    current: page,
                    pageSize,
                    total: tableDataSource.length,
                    showSizeChanger: false
                  })
              )
          }
        />
      </Card>

      {/* Modal de rechazo */}
      <Modal
        title="Rechazar solicitud"
        open={showReject}
        okText="Rechazar"
        okButtonProps={{ danger: true, loading: procesandoRechazar !== null }}
        onOk={confirmReject}
        onCancel={() => setShowReject(false)}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <Text>Indica el motivo del rechazo:</Text>
          <Input.TextArea rows={4} maxLength={300} showCount value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
        </Space>
      </Modal>

      {/* Modal de confirmación de aprobación (preview) */}
      <Modal
        title="Confirmar aprobación"
        open={confirmAprobarVisible}
        okText="Confirmar y Aprobar"
        cancelText="Cancelar"
        okButtonProps={{
          type: 'primary',
          loading: !!procesandoAprobar,
          disabled: !confirmAprobarSolicitud || !confirmAprobarPreview
        }}
        onOk={async () => {
          if (!confirmAprobarSolicitud) return;
          const id = confirmAprobarSolicitud.id;
          setConfirmAprobarVisible(false);
          setConfirmAprobarSolicitud(null);
          setConfirmAprobarPreview(null);
          await approveRequest(id);
        }}
        onCancel={() => {
          setConfirmAprobarVisible(false);
          setConfirmAprobarSolicitud(null);
          setConfirmAprobarPreview(null);
        }}
        width={680}
      >
        {confirmAprobarSolicitud && confirmAprobarPreview && (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            <Alert
              type="info"
              showIcon
              message={`Empleado: ${confirmAprobarSolicitud.empleadoNombre}`}
              description={
                <div>
                  <div><strong>Folio:</strong> {confirmAprobarSolicitud.folio || confirmAprobarSolicitud.id.slice(-8)}</div>
                  <div><strong>Días a aprobar:</strong> {confirmAprobarPreview.diasAprobar}</div>
                </div>
              }
            />

            <Card size="small" title="Saldo de vacaciones">
              <Row gutter={12}>
                <Col xs={24} sm={8}>
                  <div className="text-xs text-gray-500">Antes</div>
                  <div><strong>Disponibles:</strong> {confirmAprobarPreview.saldoAntes.disponibles}</div>
                  <div><strong>Vencidos:</strong> {confirmAprobarPreview.saldoAntes.vencidos}</div>
                  <div><strong>Tomados:</strong> {confirmAprobarPreview.saldoAntes.tomados}</div>
                </Col>
                <Col xs={24} sm={8}>
                  <div className="text-xs text-gray-500">Descuento</div>
                  <div><strong>Disponibles:</strong> {confirmAprobarPreview.descuento.disponibles}</div>
                  <div><strong>Vencidos:</strong> {confirmAprobarPreview.descuento.vencidos}</div>
                </Col>
                <Col xs={24} sm={8}>
                  <div className="text-xs text-gray-500">Después</div>
                  <div><strong>Disponibles:</strong> {confirmAprobarPreview.saldoDespues.disponibles}</div>
                  <div><strong>Vencidos:</strong> {confirmAprobarPreview.saldoDespues.vencidos}</div>
                  <div><strong>Tomados:</strong> {confirmAprobarPreview.saldoDespues.tomados}</div>
                </Col>
              </Row>
            </Card>

            <Card size="small" title="Asignación a periodos">
              {confirmAprobarPreview.asignaciones.length === 0 ? (
                <Alert
                  type="warning"
                  showIcon
                  message="No se pudo determinar la asignación a periodos"
                  description="Revisa que el empleado tenga periodos de vacaciones configurados."
                />
              ) : (
                <div className="space-y-2">
                  {confirmAprobarPreview.asignaciones.map((a, idx) => (
                    <div key={idx} className="flex items-center justify-between p-2 border rounded">
                      <div>
                        <strong>Periodo:</strong> {a.periodo}
                      </div>
                      <Tag color="blue">{a.dias} día(s)</Tag>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </Space>
        )}
      </Modal>

      {/* Modal rechazo masivo */}
      <Modal
        title="Rechazar solicitudes seleccionadas"
        open={bulkRejectVisible}
        okText="Rechazar"
        okButtonProps={{ danger: true, loading: procesandoMasivo }}
        onOk={confirmBulkReject}
        onCancel={() => setBulkRejectVisible(false)}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <Text>Indica el motivo del rechazo para <b>{selectedRowKeys.length}</b> solicitudes:</Text>
          <Input.TextArea rows={4} maxLength={300} showCount value={bulkRejectReason} onChange={(e) => setBulkRejectReason(e.target.value)} />
        </Space>
      </Modal>

      {/* Modal cambio de tipo */}
      <Modal
        title="Cambiar tipo de solicitud"
        open={changeTypeVisible}
        okText="Cambiar Tipo"
        okButtonProps={{ loading: procesandoCambiarTipo !== null }}
        onOk={confirmChangeType}
        onCancel={() => setChangeTypeVisible(false)}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          {changeTypeSolicitud && (
            <>
              <div>
                <strong>Solicitud:</strong> {changeTypeSolicitud.empleadoNombre} - Folio #{changeTypeSolicitud.folio}
              </div>
              <div>
                <strong>Tipo actual:</strong> <Tag color="blue">{changeTypeSolicitud.tipo}</Tag>
              </div>
              <div>
                <strong>Nuevo tipo:</strong>
                <Select
                  value={newTipoSolicitud}
                  onChange={setNewTipoSolicitud}
                  style={{ width: '100%', marginTop: 8 }}
                >
                  <Select.Option value="VACACIONES">
                    <Tag color="green">VACACIONES</Tag> - Descuenta días de vacaciones
                  </Select.Option>
                  <Select.Option value="SIN_GOCE_SUELDO">
                    <Tag color="orange">SIN GOCE DE SUELDO</Tag> - No descuenta días
                  </Select.Option>
                </Select>
              </div>
              
              {/* Advertencias */}
              {changeTypeSolicitud.tipo === 'SIN_GOCE_SUELDO' && newTipoSolicitud === 'VACACIONES' && (
                <Alert
                  type="warning"
                  showIcon
                  message="⚠️ Cambio a Vacaciones"
                  description="Se descontarán días de vacaciones del empleado. Verificaremos que tenga días disponibles."
                />
              )}
              
              {changeTypeSolicitud.tipo === 'VACACIONES' && newTipoSolicitud === 'SIN_GOCE_SUELDO' && (
                <Alert
                  type="info"
                  showIcon
                  message="ℹ️ Cambio a Sin Goce"
                  description="Se devolverán los días de vacaciones al empleado."
                />
              )}
            </>
          )}
        </Space>
      </Modal>

      {/* Drawer de detalle */}
      <Drawer
        title={detalle ? (
          <div className="space-y-1">
            <div className="font-semibold">{detalle.empleadoNombre}</div>
            <div className="text-xs text-gray-500">{getTipoConfigSafe(detalle.tipo).nombre} • {(() => {
              const fechasFormateadas = formatearFechasSolicitud(detalle);
              if (fechasFormateadas.esRango) {
                return `${fechasFormateadas.desde} - ${fechasFormateadas.hasta}`;
              } else {
                return fechasFormateadas.desde;
              }
            })()}</div>
          </div>
        ) : 'Detalle'}
        open={drawerVisible}
        onClose={() => setDrawerVisible(false)}
        width={520}
      >
        {detalle && (
          <div className="space-y-4">
            {/* Estado y Información Básica */}
            <Alert
              type={detalle.estado === 'APROBADA' ? 'success' : detalle.estado === 'RECHAZADA' ? 'error' : 'warning'}
              message={`Solicitud ${detalle.estado} - ${getTipoConfigSafe(detalle.tipo).nombre}`}
              description={
                <div className="space-y-1">
                  <div><strong>Empleado:</strong> {detalle.empleadoNombre}</div>
                  <div><strong>Folio:</strong> {generarFolio(detalle)} • <strong>Solicitada:</strong> {dayjs(detalle.fechaSolicitud).format('D [de] MMMM [del] YYYY')}</div>
                </div>
              }
            />

            {/* Detalles Principales */}
            <Card size="small" title="📋 Detalles de la Solicitud">
              <div className="space-y-3">
                {(() => {
                  const fechasFormateadas = formatearFechasSolicitud(detalle);
                  if (fechasFormateadas.esRango) {
                    return (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <strong>Desde:</strong> {fechasFormateadas.desde}
                        </div>
                        <div>
                          <strong>Hasta:</strong> {fechasFormateadas.hasta}
                        </div>
                      </div>
                    );
                  } else {
                    return (
                      <div>
                        <strong>Días solicitados:</strong> {fechasFormateadas.desde}
                      </div>
                    );
                  }
                })()}
                
                <div className="flex items-center space-x-4">
                  <div><strong>Días:</strong> {detalle.diasSolicitados % 1 === 0 ? detalle.diasSolicitados : detalle.diasSolicitados.toFixed(1)}</div>
                  {detalle.esMedioDia && (
                    <Tag color="blue">
                      🕐 Medio día - {detalle.tipoMedioDia === 'MAÑANA' ? 'Mañana (9:00 AM - 1:00 PM)' : 'Tarde (2:00 PM - 6:00 PM)'}
                    </Tag>
                  )}
                </div>

                {detalle.tipo !== 'MATERNIDAD' &&
                  (() => {
                    const diasExplicitos: Date[] = [];

                    const fa = (detalle as any).fechasAprobadas;
                    if (Array.isArray(fa) && fa.length > 0) {
                      fa.forEach((x: any) => {
                        const d = toDateSafe(x);
                        if (d) diasExplicitos.push(d);
                      });
                    } else if (Array.isArray(detalle.diasIndividuales) && detalle.diasIndividuales.length > 0) {
                      detalle.diasIndividuales.forEach((x: any) => {
                        const d = toDateSafe(x);
                        if (d) diasExplicitos.push(d);
                      });
                    }

                    const diasQueSeTomaran = diasExplicitos.length > 0
                      ? diasExplicitos.sort((a, b) => a.getTime() - b.getTime())
                      : (diasPaternidadDetalle || []);

                    if (diasQueSeTomaran.length === 0) return null;

                    return (
                    <div className="mt-1 text-xs text-gray-700">
                      <div>Días que se tomarán:</div>
                      <ul className="list-disc list-inside mt-1">
                        {diasQueSeTomaran.map((d: Date, idx: number) => (
                          <li key={idx}>{dayjs(d).format('dddd DD/MM/YYYY')}</li>
                        ))}
                      </ul>
                    </div>
                    );
                  })()}

                {/* Horario específico para comisiones */}
                {detalle.tipo === 'COMISION' && detalle.tieneHorarioEspecifico && detalle.horaInicio && detalle.horaFin && (
                  <Alert
                    type="info"
                    showIcon
                    message="Horario de comisión"
                    description={`Desde: ${detalle.horaInicio} - Hasta: ${detalle.horaFin}`}
                  />
                )}
              </div>
            </Card>

            {/* Motivo */}
            <Card size="small" title="📝 Motivo">
              <div className="bg-gray-50 p-3 rounded">
                {detalle.motivo || 'No se proporcionó motivo específico'}
              </div>
            </Card>

            {Array.isArray((detalle as any).documentacion) && (detalle as any).documentacion.length > 0 && (
              <Card size="small" title="📎 Documentación">
                <Space direction="vertical" style={{ width: '100%' }}>
                  {(detalle as any).documentacion.map((url: string, idx: number) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2 border rounded"
                    >
                      <div className="text-sm text-gray-700 truncate" style={{ maxWidth: 360 }}>
                        Archivo {idx + 1}
                      </div>
                      <Space>
                        <Button size="small" onClick={() => abrirDocumento(url)}>
                          Ver
                        </Button>
                        <Button size="small" icon={<DownloadOutlined />} onClick={() => abrirDocumento(url)}>
                          Descargar
                        </Button>
                      </Space>
                    </div>
                  ))}
                </Space>
              </Card>
            )}

            {/* Flujo de Aprobación Simplificado */}
            <Card size="small" title="✅ Aprobaciones">
              <div className="space-y-2">
                {detalle.flujoAprobacion.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 border rounded">
                    <div>
                      <div className="font-medium">
                        {item.tipoAprobador === 'JEFE_DIRECTO' ? '👨‍💼 Jefe Directo' : 
                         item.tipoAprobador === 'RRHH' ? '🏢 RRHH' : 
                         '🎯 Dirección'}
                      </div>
                      <div className="text-sm text-gray-600">{item.aprobadorNombre || 'No asignado'}</div>
                    </div>
                    <div className="text-right">
                      <Tag color={item.estado === 'APROBADO' ? 'green' : item.estado === 'RECHAZADO' ? 'red' : 'gold'}>
                        {item.estado}
                      </Tag>
                      {item.fechaRespuesta && (
                        <div className="text-xs text-gray-500">{dayjs(item.fechaRespuesta).format('D MMM')}</div>
                      )}
                    </div>
                  </div>
                ))}
                
                {/* Comentarios del jefe si existen */}
                {detalle.flujoAprobacion.some(item => item.comentarios) && (
                  <div className="mt-3 p-2 bg-blue-50 rounded">
                    <strong>💬 Comentarios:</strong>
                    {detalle.flujoAprobacion.map((item, idx) => 
                      item.comentarios ? (
                        <div key={idx} className="text-sm mt-1">
                          <strong>{item.tipoAprobador === 'JEFE_DIRECTO' ? 'Jefe' : item.tipoAprobador}:</strong> {item.comentarios}
                        </div>
                      ) : null
                    )}
                  </div>
                )}
              </div>
            </Card>
          </div>
        )}
      </Drawer>
    </div>
  );
};

export default PanelRRHHSolicitudes;
