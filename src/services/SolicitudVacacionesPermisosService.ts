import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  startAt,
  endAt,
  doc,
  getDoc,
  updateDoc,
  runTransaction,
  Transaction,
  arrayUnion,
  deleteField,
  limit,
  startAfter,
  getCountFromServer,
  DocumentData
} from 'firebase/firestore';
import { db, auth } from './firebaseConfig';
import { vacationService } from './vacationService';
import { JerarquiaService } from './JerarquiaService';
import { notificationService } from './NotificationService';
import dayjs from 'dayjs';
import { isMexicoOfficialHoliday } from '../utils/dateUtils';
import {
  SolicitudVacacionPermiso,
  TipoSolicitud,
  EstadoSolicitud,
  DetalleVacacionesUsuario,
  FlujoAprobacionItem,
  HistorialSolicitudItem,
  CONFIGURACION_TIPOS_SOLICITUD
} from '../types/SolicitudVacacionesPermisos';

export class SolicitudVacacionesPermisosService {
  private static instance: SolicitudVacacionesPermisosService;
  private jerarquiaService = new JerarquiaService();

  private normalizarRolesUsuario(rawRoles: any): string[] {
    if (!rawRoles) return [];
    const rolesArray = Array.isArray(rawRoles) ? rawRoles : [rawRoles];
    return rolesArray
      .map((r: any) => (r || '').toString().trim())
      .filter((r: string) => !!r)
      .map((r: string) => {
        const upper = r.toUpperCase();
        if (upper === 'RRHH' || upper === 'HR' || upper === 'RECURSOS_HUMANOS' || upper === 'RECURSOS HUMANOS') {
          return 'recursos_humanos';
        }
        if (upper === 'ADMIN' || upper === 'ADMINISTRADOR' || upper === 'ADMINISTRACION' || upper === 'ADMINISTRACIÓN') {
          return 'administrador';
        }
        if (upper === 'JEFE' || upper === 'JEFE_DIRECTO' || upper === 'JEFE DIRECTO') {
          return 'jefe';
        }
        if (upper === 'DIRECCION' || upper === 'DIRECCIÓN' || upper === 'DIREC_GENERAL' || upper === 'DIRECTOR' || upper === 'DIRECTOR_GENERAL') {
          return 'direc_general';
        }
        return r.toLowerCase();
      });
  }

  private async esUsuarioRRHHOAdmin(userId: string): Promise<boolean> {
    try {
      const userDoc = await getDoc(doc(db, 'usuarios', userId));
      if (!userDoc.exists()) return false;
      const data: any = userDoc.data();
      const roles = this.normalizarRolesUsuario(data?.roles);
      return roles.includes('recursos_humanos') || roles.includes('administrador') || roles.includes('admin');
    } catch (error) {
      console.warn('Error al verificar rol RRHH/Admin:', error);
      return false;
    }
  }

  private async validarDiasLaborablesVacaciones(
    userId: string,
    fechaInicio: Date,
    fechaFin: Date,
    diasIndividuales?: Date[]
  ): Promise<{ ok: boolean; diasInvalidos: Date[] }> {
    try {
      const fechas: Date[] = [];

      if (diasIndividuales && diasIndividuales.length > 0) {
        for (const d of diasIndividuales) {
          const x = new Date(d);
          x.setHours(0, 0, 0, 0);
          fechas.push(x);
        }
      } else {
        const cursor = new Date(fechaInicio);
        cursor.setHours(0, 0, 0, 0);
        const fin = new Date(fechaFin);
        fin.setHours(0, 0, 0, 0);
        while (cursor <= fin) {
          fechas.push(new Date(cursor));
          cursor.setDate(cursor.getDate() + 1);
        }
      }

      let horariosUsuario: any[] = [];
      try {
        horariosUsuario = await this.getHorarioUsuario(userId);
      } catch {
        horariosUsuario = [];
      }

      const diasTrabajo = new Set<string>(
        (horariosUsuario || [])
          .map((h: any) => (h?.diaSemana || '').toString().trim())
          .filter((x: string) => !!x)
      );

      const diasInvalidos: Date[] = [];

      for (const d of fechas) {
        if (isMexicoOfficialHoliday(d)) {
          diasInvalidos.push(d);
          continue;
        }

        const nombreDia = this.getDayName(d.getDay());

        if (diasTrabajo.size > 0) {
          if (!diasTrabajo.has(nombreDia)) {
            diasInvalidos.push(d);
          }
        } else {
          // Fallback: lunes a viernes
          const dow = d.getDay();
          if (dow === 0 || dow === 6) {
            diasInvalidos.push(d);
          }
        }
      }

      return { ok: diasInvalidos.length === 0, diasInvalidos };
    } catch (error) {
      console.warn('Error al validar días laborables de vacaciones:', error);
      return { ok: true, diasInvalidos: [] };
    }
  }

  private normalizarEstadoSolicitud(raw: any): EstadoSolicitud {
    const v = (raw || '').toString().trim();
    const upper = v.toUpperCase();

    if (upper === 'CANCELADA' || upper === 'CANCELADO' || upper === 'CANCELADA ' || upper === 'CANCELADO ') {
      return 'CANCELADA';
    }
    if (upper === 'APROBADA' || upper === 'RECHAZADA' || upper === 'PENDIENTE') {
      return upper as EstadoSolicitud;
    }

    // legacy lowercase
    if (v === 'cancelada' || v === 'cancelado') return 'CANCELADA';
    if (v === 'aprobada') return 'APROBADA';
    if (v === 'rechazada') return 'RECHAZADA';
    if (v === 'pendiente') return 'PENDIENTE';

    return 'PENDIENTE';
  }

  public static getInstance(): SolicitudVacacionesPermisosService {
    if (!SolicitudVacacionesPermisosService.instance) {
      SolicitudVacacionesPermisosService.instance = new SolicitudVacacionesPermisosService();
    }
    return SolicitudVacacionesPermisosService.instance;
  }

  // async repararFlujoSolicitudesRechazadas(params?: { limite?: number }): Promise<{ revisadas: number; actualizadas: number }> {
  //   try {
  //     const ref = collection(db, 'solicitudesVacacionesPermisos');
  //     const q = query(ref, where('estado', '==', 'RECHAZADA'), orderBy('fechaSolicitud', 'desc'), limit(params?.limite ?? 200));
  //     const snap = await getDocs(q);
  //
  //     let actualizadas = 0;
  //
  //     for (const d of snap.docs) {
  //       const data: any = d.data();
  //       const flujo = Array.isArray(data?.flujoAprobacion) ? data.flujoAprobacion : [];
  //
  //       const tienePendientes = flujo.some((i: any) => i?.estado === 'PENDIENTE');
  //       if (!tienePendientes) continue;
  //
  //       const fechaFinal = (data?.fechaRespuesta?.toDate?.() || data?.fechaRespuesta) || new Date();
  //       const flujoActualizado = flujo.map((i: any) => {
  //         if (i?.estado === 'PENDIENTE') {
  //           return {
  //             ...i,
  //             estado: 'RECHAZADO',
  //             fechaRespuesta: fechaFinal,
  //             comentarios: i?.comentarios || 'Solicitud rechazada (cierre automático de flujo)'
  //           };
  //         }
  //         return i;
  //       });
  //
  //       await updateDoc(doc(db, 'solicitudesVacacionesPermisos', d.id), {
  //         flujoAprobacion: flujoActualizado
  //       } as any);
  //
  //       actualizadas += 1;
  //     }
  //
  //     return { revisadas: snap.docs.length, actualizadas };
  //   } catch (error) {
  //     console.error('Error al reparar flujo de solicitudes rechazadas:', error);
  //     throw error;
  //   }
  // }
  //
  // async previsualizarReparacionFlujoRechazadas(params?: { limite?: number }): Promise<{ revisadas: number; afectadas: SolicitudVacacionPermiso[] }> {
  //   try {
  //     const ref = collection(db, 'solicitudesVacacionesPermisos');
  //     const q = query(ref, where('estado', '==', 'RECHAZADA'), orderBy('fechaSolicitud', 'desc'), limit(params?.limite ?? 200));
  //     const snap = await getDocs(q);
  //
  //     const afectadas: SolicitudVacacionPermiso[] = [];
  //
  //     for (const d of snap.docs) {
  //       const data: any = d.data();
  //       const flujo = Array.isArray(data?.flujoAprobacion) ? data.flujoAprobacion : [];
  //       const tienePendientes = flujo.some((i: any) => i?.estado === 'PENDIENTE');
  //       if (!tienePendientes) continue;
  //
  //       afectadas.push({
  //         id: d.id,
  //         ...data,
  //         estado: this.normalizarEstadoSolicitud(data?.estado),
  //         fechaInicio: data.fechaInicio?.toDate?.() || data.fechaInicio,
  //         fechaFin: data.fechaFin?.toDate?.() || data.fechaFin,
  //         fechaSolicitud: data.fechaSolicitud?.toDate?.() || data.fechaSolicitud,
  //         fechaRespuesta: data.fechaRespuesta?.toDate?.() || data.fechaRespuesta,
  //         diasIndividuales: data.diasIndividuales?.map((dia: any) => dia?.toDate?.() || dia) || undefined,
  //         historial: data.historial?.map((item: any) => ({
  //           ...item,
  //           fecha: item.fecha?.toDate?.() || item.fecha
  //         })) || [],
  //         flujoAprobacion: data.flujoAprobacion?.map((item: any) => ({
  //           ...item,
  //           fechaRespuesta: item.fechaRespuesta?.toDate?.() || item.fechaRespuesta,
  //           fechaVisto: item.fechaVisto?.toDate?.() || item.fechaVisto,
  //           plazoMaximo: item.plazoMaximo?.toDate?.() || item.plazoMaximo
  //         })) || []
  //       } as SolicitudVacacionPermiso);
  //     }
  //
  //     return { revisadas: snap.docs.length, afectadas };
  //   } catch (error) {
  //     console.error('Error al previsualizar reparación de flujo (rechazadas):', error);
  //     throw error;
  //   }
  // }
  //
  // async previsualizarReparacionFlujoCanceladas(params?: { limite?: number }): Promise<{ revisadas: number; afectadas: SolicitudVacacionPermiso[] }> {
  //   try {
  //     const ref = collection(db, 'solicitudesVacacionesPermisos');
  //     const q = query(
  //       ref,
  //       where('estado', 'in', ['CANCELADA', 'CANCELADO', 'cancelada', 'cancelado'] as any),
  //       orderBy('fechaSolicitud', 'desc'),
  //       limit(params?.limite ?? 200)
  //     );
  //     const snap = await getDocs(q);
  //
  //     const afectadas: SolicitudVacacionPermiso[] = [];
  //
  //     for (const d of snap.docs) {
  //       const data: any = d.data();
  //       const flujo = Array.isArray(data?.flujoAprobacion) ? data.flujoAprobacion : [];
  //       const tienePendientes = flujo.some((i: any) => i?.estado === 'PENDIENTE');
  //       if (!tienePendientes) continue;
  //
  //       afectadas.push({
  //         id: d.id,
  //         ...data,
  //         estado: this.normalizarEstadoSolicitud(data?.estado),
  //         fechaInicio: data.fechaInicio?.toDate?.() || data.fechaInicio,
  //         fechaFin: data.fechaFin?.toDate?.() || data.fechaFin,
  //         fechaSolicitud: data.fechaSolicitud?.toDate?.() || data.fechaSolicitud,
  //         fechaRespuesta: data.fechaRespuesta?.toDate?.() || data.fechaRespuesta,
  //         diasIndividuales: data.diasIndividuales?.map((dia: any) => dia?.toDate?.() || dia) || undefined,
  //         historial: data.historial?.map((item: any) => ({
  //           ...item,
  //           fecha: item.fecha?.toDate?.() || item.fecha
  //         })) || [],
  //         flujoAprobacion: data.flujoAprobacion?.map((item: any) => ({
  //           ...item,
  //           fechaRespuesta: item.fechaRespuesta?.toDate?.() || item.fechaRespuesta,
  //           fechaVisto: item.fechaVisto?.toDate?.() || item.fechaVisto,
  //           plazoMaximo: item.plazoMaximo?.toDate?.() || item.plazoMaximo
  //         })) || []
  //       } as SolicitudVacacionPermiso);
  //     }
  //
  //     return { revisadas: snap.docs.length, afectadas };
  //   } catch (error) {
  //     console.error('Error al previsualizar reparación de flujo (canceladas):', error);
  //     throw error;
  //   }
  // }
  //
  // async repararFlujoSolicitudesCanceladas(params?: { limite?: number }): Promise<{ revisadas: number; actualizadas: number }> {
  //   try {
  //     const ref = collection(db, 'solicitudesVacacionesPermisos');
  //     const q = query(
  //       ref,
  //       where('estado', 'in', ['CANCELADA', 'CANCELADO', 'cancelada', 'cancelado'] as any),
  //       orderBy('fechaSolicitud', 'desc'),
  //       limit(params?.limite ?? 200)
  //     );
  //     const snap = await getDocs(q);
  //
  //     let actualizadas = 0;
  //
  //     for (const d of snap.docs) {
  //       const data: any = d.data();
  //       const flujo = Array.isArray(data?.flujoAprobacion) ? data.flujoAprobacion : [];
  //       const tienePendientes = flujo.some((i: any) => i?.estado === 'PENDIENTE');
  //       if (!tienePendientes) continue;
  //
  //       const fechaFinal = (data?.fechaRespuesta?.toDate?.() || data?.fechaRespuesta) || new Date();
  //       const flujoActualizado = flujo.map((i: any) => {
  //         if (i?.estado === 'PENDIENTE') {
  //           return {
  //             ...i,
  //             estado: 'CANCELADO',
  //             fechaRespuesta: fechaFinal,
  //             comentarios: i?.comentarios || 'Solicitud cancelada (cierre automático de flujo)'
  //           };
  //         }
  //         return i;
  //       });
  //
  //       await updateDoc(doc(db, 'solicitudesVacacionesPermisos', d.id), {
  //         flujoAprobacion: flujoActualizado
  //       } as any);
  //
  //       actualizadas += 1;
  //     }
  //
  //     return { revisadas: snap.docs.length, actualizadas };
  //   } catch (error) {
  //     console.error('Error al reparar flujo de solicitudes canceladas:', error);
  //     throw error;
  //   }
  // }

  /**
   * MIGRACIÓN: Backfill de periodoVacacionalLabel para solicitudes antiguas aprobadas
   *
   * Recorre solicitudes de tipo VACACIONES con estado APROBADA que aún no tengan
   * periodoVacacionalLabel y calcula la etiqueta usando la misma lógica que
   * descontarDiasVacaciones (historial.periodos + calcularPeriodosAfectados).
   *
   * Esta función está pensada para ejecutarse de forma controlada (por ejemplo,
   * desde una consola/admin) y no se llama automáticamente desde la UI.
   */
  async backfillPeriodoVacacionalLabel(): Promise<void> {
    try {
      const solicitudesRef = collection(db, 'solicitudesVacacionesPermisos');
      const q = query(
        solicitudesRef,
        where('tipo', '==', 'VACACIONES'),
        where('estado', '==', 'APROBADA')
      );

      const snapshot = await getDocs(q);

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data() as any;

        // Si ya tiene periodoVacacionalLabel, no hacer nada
        if (data.periodoVacacionalLabel) {
          continue;
        }

        const solicitud = {
          id: docSnap.id,
          ...data,
        } as SolicitudVacacionPermiso;

        if (!solicitud.empleadoId || !solicitud.fechaInicio || !solicitud.fechaFin) {
          continue;
        }

        // Asegurar fechas como Date
        const fechaInicio = solicitud.fechaInicio instanceof Date
          ? solicitud.fechaInicio
          : new Date(solicitud.fechaInicio as any);
        const fechaFin = solicitud.fechaFin instanceof Date
          ? solicitud.fechaFin
          : new Date(solicitud.fechaFin as any);

        const historial = await vacationService.getHistorialVacaciones(solicitud.empleadoId);
        if (!historial || !historial.periodos || historial.periodos.length === 0) {
          continue;
        }

        const periodosAfectados = await this.calcularPeriodosAfectados(
          fechaInicio,
          fechaFin,
          solicitud.empleadoId
        );

        if (!periodosAfectados || periodosAfectados.length === 0) {
          continue;
        }

        const periodosOrdenados = [...historial.periodos].sort((a, b) => a.año - b.año);

        const periodosDesdeSolicitud: number[] = Array.isArray((data as any).periodosAsignados)
          ? (data as any).periodosAsignados
              .filter((p: any) => typeof p === 'number' && Number.isFinite(p))
          : [];

        const periodosBase = (periodosDesdeSolicitud.length > 0)
          ? periodosDesdeSolicitud
          : periodosAfectados.map(p => p.año);

        const uniquePeriodos = Array.from(new Set(periodosBase))
          .filter((p) => typeof p === 'number' && Number.isFinite(p))
          .sort((a, b) => a - b);

        const mapa: Record<number, string> = {
          1: 'PRIMER',
          2: 'SEGUNDO',
          3: 'TERCER',
          4: 'CUARTO',
          5: 'QUINTO',
        };

        const labels = uniquePeriodos
          .map((periodoAnio) => {
            const index = periodosOrdenados.findIndex(p => p.año === periodoAnio);
            const numeroPeriodo = index >= 0 ? index + 1 : null;
            if (!numeroPeriodo) return null;
            return mapa[numeroPeriodo] ?? `${numeroPeriodo}°`;
          })
          .filter(Boolean) as string[];

        const periodoVacacionalLabel = labels.length > 0
          ? labels.join(' + ')
          : undefined;

        if (periodoVacacionalLabel) {
          await updateDoc(doc(db, 'solicitudesVacacionesPermisos', docSnap.id), {
            periodoVacacionalLabel,
          });
        }
      }
    } catch (error) {
      console.error('Error en backfillPeriodoVacacionalLabel:', error);
      throw error;
    }
  }

  async getConteosSolicitudesRRHH(): Promise<{ total: number; pendientes: number; aprobadas: number; rechazadas: number; canceladas: number }> {
    try {
      const ref = collection(db, 'solicitudesVacacionesPermisos');

      const canceladasQuery = query(
        ref,
        where('estado', 'in', ['CANCELADA', 'CANCELADO', 'cancelada', 'cancelado'] as any)
      );

      const [pendientesSnap, aprobadasSnap, rechazadasSnap, canceladasSnap] = await Promise.all([
        getCountFromServer(query(ref, where('estado', '==', 'PENDIENTE'))),
        getCountFromServer(query(ref, where('estado', '==', 'APROBADA'))),
        getCountFromServer(query(ref, where('estado', '==', 'RECHAZADA'))),
        getCountFromServer(canceladasQuery)
      ]);

      const pendientes = pendientesSnap.data().count;
      const aprobadas = aprobadasSnap.data().count;
      const rechazadas = rechazadasSnap.data().count;
      const canceladas = canceladasSnap.data().count;
      const total = pendientes + aprobadas + rechazadas + canceladas;

      return { total, pendientes, aprobadas, rechazadas, canceladas };
    } catch (error) {
      console.error('Error al obtener conteos RRHH:', error);
      throw error;
    }
  }

  async getSolicitudesPage(params: {
    estado?: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CANCELADA';
    startAfterDoc?: any;
    pageSize: number;
    orden?: 'asc' | 'desc';
  }): Promise<{ items: SolicitudVacacionPermiso[]; lastDoc: any | null } > {
    try {
      const solicitudesRef = collection(db, 'solicitudesVacacionesPermisos');

      const estadoWhere = (() => {
        if (!params.estado) return [] as any[];
        if (params.estado !== 'CANCELADA') return [where('estado', '==', params.estado)];
        // Soportar datos legacy
        return [where('estado', 'in', ['CANCELADA', 'CANCELADO', 'cancelada', 'cancelado'] as any)];
      })();

      const parts: any[] = [
        solicitudesRef,
        ...estadoWhere,
        orderBy('fechaSolicitud', params.orden ?? 'desc'),
        ...(params.startAfterDoc ? [startAfter(params.startAfterDoc)] : []),
        limit(params.pageSize)
      ];

      const snap: any = await getDocs(query(...(parts as [any, ...any[]])));
      const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;

      const items = (snap.docs as any[]).map((d: any) => {
        const dataRaw = d.data();
        const data: Record<string, any> = (dataRaw && typeof dataRaw === 'object') ? (dataRaw as any) : {};

        const result: Record<string, any> = { id: d.id };
        Object.assign(result, data);

        result.estado = this.normalizarEstadoSolicitud(data.estado);

        result.fechaInicio = data.fechaInicio?.toDate?.() || data.fechaInicio;
        result.fechaFin = data.fechaFin?.toDate?.() || data.fechaFin;
        result.fechaSolicitud = data.fechaSolicitud?.toDate?.() || data.fechaSolicitud;
        result.fechaRespuesta = data.fechaRespuesta?.toDate?.() || data.fechaRespuesta;
        result.diasIndividuales = data.diasIndividuales?.map((dia: any) => dia?.toDate?.() || dia) || undefined;
        result.fechasAprobadas = data.fechasAprobadas?.map((dia: any) => dia?.toDate?.() || dia) || undefined;
        result.historial = data.historial?.map((item: any) => ({
          ...item,
          fecha: item.fecha?.toDate?.() || item.fecha
        })) || [];
        result.flujoAprobacion = data.flujoAprobacion?.map((item: any) => ({
          ...item,
          fechaRespuesta: item.fechaRespuesta?.toDate?.() || item.fechaRespuesta,
          fechaVisto: item.fechaVisto?.toDate?.() || item.fechaVisto,
          plazoMaximo: item.plazoMaximo?.toDate?.() || item.plazoMaximo
        })) || [];

        return result as SolicitudVacacionPermiso;
      });

      return { items, lastDoc };
    } catch (error) {
      console.error('Error al obtener solicitudes paginadas:', error);
      throw error;
    }
  }

  async getSolicitudPorFolioOId(busqueda: string): Promise<SolicitudVacacionPermiso | null> {
    try {
      const q = (busqueda || '').trim();
      if (!q) return null;

      const solicitudesRef = collection(db, 'solicitudesVacacionesPermisos');
      const buscarPorFolio = async (valor: any) => {
        const snap: any = await getDocs(query(solicitudesRef, where('folio', '==', valor), limit(1)));
        return snap?.docs?.[0] ?? null;
      };

      const buscarPorPrefijoFolio = async (prefijo: string) => {
        const p = (prefijo || '').trim();
        if (!p) return null;
        const upperBound = `${p}\uf8ff`;
        const snap: any = await getDocs(
          query(
            solicitudesRef,
            orderBy('folio', 'asc'),
            startAt(p),
            endAt(upperBound),
            limit(1)
          )
        );
        return snap?.docs?.[0] ?? null;
      };

      const mapDoc = (docSnap: any): SolicitudVacacionPermiso => {
        const dataRaw = docSnap.data();
        const data: Record<string, any> = (dataRaw && typeof dataRaw === 'object') ? (dataRaw as any) : {};

        const result: Record<string, any> = { id: docSnap.id };
        Object.assign(result, data);

        result.fechaInicio = data.fechaInicio?.toDate?.() || data.fechaInicio;
        result.fechaFin = data.fechaFin?.toDate?.() || data.fechaFin;
        result.fechaSolicitud = data.fechaSolicitud?.toDate?.() || data.fechaSolicitud;
        result.fechaRespuesta = data.fechaRespuesta?.toDate?.() || data.fechaRespuesta;
        result.diasIndividuales = data.diasIndividuales?.map((dia: any) => dia?.toDate?.() || dia) || undefined;
        result.fechasAprobadas = data.fechasAprobadas?.map((dia: any) => dia?.toDate?.() || dia) || undefined;
        result.historial = data.historial?.map((item: any) => ({
          ...item,
          fecha: item.fecha?.toDate?.() || item.fecha
        })) || [];
        result.flujoAprobacion = data.flujoAprobacion?.map((item: any) => ({
          ...item,
          fechaRespuesta: item.fechaRespuesta?.toDate?.() || item.fechaRespuesta,
          fechaVisto: item.fechaVisto?.toDate?.() || item.fechaVisto,
          plazoMaximo: item.plazoMaximo?.toDate?.() || item.plazoMaximo
        })) || [];

        return result as SolicitudVacacionPermiso;
      };

      // 1) Coincidencia exacta (string)
      let d = await buscarPorFolio(q);

      // 2) Variantes numéricas comunes (p.ej. guardar sin ceros a la izquierda)
      if (!d && /^\d+$/.test(q)) {
        const n = Number(q);
        const sinCeros = String(n);
        const conCeros = sinCeros.padStart(4, '0');

        d = await buscarPorFolio(conCeros);
        if (!d) d = await buscarPorFolio(sinCeros);

        // 2.1) Prefijo (por si el folio trae algún formato adicional pero empieza igual)
        if (!d) d = await buscarPorPrefijoFolio(conCeros);
        if (!d) d = await buscarPorPrefijoFolio(sinCeros);

        // 3) Legacy: folio guardado como number
        if (!d && Number.isFinite(n)) {
          try {
            d = await buscarPorFolio(n);
          } catch {
            // ignore
          }
        }
      }

      // 3) Prefijo general (string libre)
      if (!d) {
        d = await buscarPorPrefijoFolio(q);
      }

      if (d) return mapDoc(d);

      const byId = await getDoc(doc(db, 'solicitudesVacacionesPermisos', q));
      if (byId.exists()) {
        return mapDoc(byId);
      }

      return null;
    } catch (error) {
      console.error('Error al buscar solicitud por folio/id:', error);
      throw error;
    }
  }

  async getSolicitudesPorFolioQuery(busqueda: string, limiteResultados: number = 25): Promise<SolicitudVacacionPermiso[]> {
    try {
      const q = (busqueda || '').trim();
      if (!q) return [];

      const solicitudesRef = collection(db, 'solicitudesVacacionesPermisos');

      const mapDoc = (docSnap: any): SolicitudVacacionPermiso => {
        const dataRaw = docSnap.data();
        const data: Record<string, any> = (dataRaw && typeof dataRaw === 'object') ? (dataRaw as any) : {};

        const result: Record<string, any> = { id: docSnap.id };
        Object.assign(result, data);

        result.fechaInicio = data.fechaInicio?.toDate?.() || data.fechaInicio;
        result.fechaFin = data.fechaFin?.toDate?.() || data.fechaFin;
        result.fechaSolicitud = data.fechaSolicitud?.toDate?.() || data.fechaSolicitud;
        result.fechaRespuesta = data.fechaRespuesta?.toDate?.() || data.fechaRespuesta;
        result.diasIndividuales = data.diasIndividuales?.map((dia: any) => dia?.toDate?.() || dia) || undefined;
        result.fechasAprobadas = data.fechasAprobadas?.map((dia: any) => dia?.toDate?.() || dia) || undefined;
        result.historial = data.historial?.map((item: any) => ({
          ...item,
          fecha: item.fecha?.toDate?.() || item.fecha
        })) || [];
        result.flujoAprobacion = data.flujoAprobacion?.map((item: any) => ({
          ...item,
          fechaRespuesta: item.fechaRespuesta?.toDate?.() || item.fechaRespuesta,
          fechaVisto: item.fechaVisto?.toDate?.() || item.fechaVisto,
          plazoMaximo: item.plazoMaximo?.toDate?.() || item.plazoMaximo
        })) || [];

        return result as SolicitudVacacionPermiso;
      };

      const resultados = new Map<string, SolicitudVacacionPermiso>();

      const pushDocs = (snap: any) => {
        (snap?.docs || []).forEach((d: any) => {
          if (!d) return;
          const mapped = mapDoc(d);
          if (mapped?.id) resultados.set(mapped.id, mapped);
        });
      };

      const buscarExacto = async (valor: any) => {
        const snap: any = await getDocs(query(solicitudesRef, where('folio', '==', valor), limit(limiteResultados)));
        pushDocs(snap);
      };

      const buscarPrefijo = async (prefijo: string) => {
        const p = (prefijo || '').trim();
        if (!p) return;
        const upperBound = `${p}\uf8ff`;
        const snap: any = await getDocs(
          query(
            solicitudesRef,
            orderBy('folio', 'asc'),
            startAt(p),
            endAt(upperBound),
            limit(limiteResultados)
          )
        );
        pushDocs(snap);
      };

      const variaciones: string[] = [q];
      if (/^\d+$/.test(q)) {
        const n = Number(q);
        const sinCeros = String(n);
        const conCeros = sinCeros.padStart(4, '0');
        [sinCeros, conCeros].forEach(v => {
          if (!variaciones.includes(v)) variaciones.push(v);
        });

        // Legacy: folio guardado como number
        if (Number.isFinite(n)) {
          try {
            await buscarExacto(n);
          } catch {
            // ignore
          }
        }
      }

      // 1) Exactos primero
      for (const v of variaciones) {
        await buscarExacto(v);
      }

      // 2) Prefijo para cada variación (para traer múltiples coincidencias)
      for (const v of variaciones) {
        await buscarPrefijo(v);
      }

      // 3) Si parece id, también incluir el doc por id
      try {
        const byId = await getDoc(doc(db, 'solicitudesVacacionesPermisos', q));
        if (byId.exists()) {
          const mapped = mapDoc(byId);
          if (mapped?.id) resultados.set(mapped.id, mapped);
        }
      } catch {
        // ignore
      }

      const list = Array.from(resultados.values());

      list.sort((a, b) => {
        const fa = String((a as any).folio ?? '');
        const fb = String((b as any).folio ?? '');
        const cmp = fb.localeCompare(fa);
        if (cmp !== 0) return cmp;
        const da: any = (a as any).fechaSolicitud;
        const dbb: any = (b as any).fechaSolicitud;
        const ta = da instanceof Date ? da.getTime() : 0;
        const tb = dbb instanceof Date ? dbb.getTime() : 0;
        return tb - ta;
      });

      return list.slice(0, limiteResultados);
    } catch (error) {
      console.error('Error al buscar solicitudes por folio:', error);
      throw error;
    }
  }

  async revertirAprobacionSolicitud(busqueda: string): Promise<void> {
    try {
      const q = (busqueda || '').trim();
      if (!q) {
        throw new Error('Debes proporcionar un id o folio');
      }

      const solicitud = await this.getSolicitudPorFolioOId(q);
      if (!solicitud?.id) {
        throw new Error('No se encontró la solicitud');
      }

      if (solicitud.tipo === 'VACACIONES' && solicitud.empleadoId) {
        const datosVacaciones = await vacationService.getDatosVacaciones(solicitud.empleadoId);

        if (datosVacaciones?.historial?.periodos) {
          const prefix = `auto-${solicitud.id}`;
          let totalEliminado = 0;
          const historialActualizado = { ...datosVacaciones.historial } as any;
          const periodosActualizados = [...(historialActualizado.periodos || [])];
          let huboCambios = false;

          for (let i = 0; i < periodosActualizados.length; i++) {
            const periodo: any = { ...periodosActualizados[i] };
            const detallesDiasTomados = Array.isArray(periodo?.detallesDiasTomados) ? periodo.detallesDiasTomados : [];
            if (detallesDiasTomados.length === 0) continue;

            const detallesAEliminar = detallesDiasTomados.filter((d: any) => typeof d?.id === 'string' && d.id.startsWith(prefix));
            if (detallesAEliminar.length === 0) continue;

            const nuevosDetalles = detallesDiasTomados.filter((d: any) => !(typeof d?.id === 'string' && d.id.startsWith(prefix)));
            const diasEliminadosPeriodo = detallesAEliminar.reduce((acc: number, d: any) => {
              const v = typeof d?.totalDias === 'number' ? d.totalDias : 0;
              return acc + v;
            }, 0);

            totalEliminado += diasEliminadosPeriodo;
            periodo.diasTomados = Math.max(0, (periodo.diasTomados || 0) - diasEliminadosPeriodo);
            periodo.detallesDiasTomados = nuevosDetalles;
            periodosActualizados[i] = periodo;
            huboCambios = true;
          }

          if (huboCambios) {
            historialActualizado.periodos = periodosActualizados;
            await updateDoc(doc(db, 'usuarios', solicitud.empleadoId, 'vacaciones', 'historial'), historialActualizado);

            const diasVencidosUtilizados = (solicitud as any).diasVencidosUtilizados || 0;
            const diasDisponiblesUtilizados = (solicitud as any).diasDisponiblesUtilizados || 0;

            const configuracionActual = await vacationService.getConfiguracionVacaciones(solicitud.empleadoId);
            if (configuracionActual) {
              const nuevaConfiguracion = {
                ...configuracionActual,
                diasDisponibles: configuracionActual.diasDisponibles + diasDisponiblesUtilizados,
                diasTomados: Math.max(0, configuracionActual.diasTomados - totalEliminado),
                diasVencidos: configuracionActual.diasVencidos + diasVencidosUtilizados
              };
              await vacationService.setConfiguracionVacaciones(solicitud.empleadoId, nuevaConfiguracion, true);
            }

            const solicitudesAsignadas = datosVacaciones.solicitudesAsignadas || [];
            const nuevasSolicitudes = solicitudesAsignadas.filter(id => id !== solicitud.id);
            await vacationService.guardarSolicitudesAsignadas(solicitud.empleadoId, nuevasSolicitudes);
          }
        }
      }

      const flujoActualizadoBruto = (solicitud.flujoAprobacion || []).map(item => {
        if (item.tipoAprobador === 'RRHH' && item.estado === 'APROBADO') {
          const actualizado: any = {
            ...item,
            estado: 'PENDIENTE' as any
          };
          return actualizado;
        }
        return item;
      });

      const flujoActualizado = flujoActualizadoBruto.map((item: any) => {
        const limpio: any = {};
        Object.keys(item || {}).forEach(key => {
          const value = item[key];
          if (value !== undefined) {
            limpio[key] = value;
          }
        });
        return limpio;
      });

      await updateDoc(doc(db, 'solicitudesVacacionesPermisos', solicitud.id), {
        estado: 'PENDIENTE',
        flujoAprobacion: flujoActualizado,
        fechaRespuesta: deleteField(),
        periodosAsignados: deleteField(),
        asignacionesPeriodo: deleteField()
      });
    } catch (error) {
      console.error('❌ Error al revertir aprobación (service):', error);
      throw error;
    }
  }

  /**
   * Obtiene el horario de un usuario desde la colección horarios
   */
  async getHorarioUsuario(userId: string): Promise<any[]> {
    try {
      const horariosQuery = query(
        collection(db, 'horarios'),
        where('userId', '==', userId)
      );
      const snapshot = await getDocs(horariosQuery);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      console.error('Error al obtener horario del usuario:', error);
      return [];
    }
  }

  /**
   * Obtiene el detalle completo de vacaciones de un usuario
   */
  async getDetalleVacacionesUsuario(userId: string): Promise<DetalleVacacionesUsuario> {
    try {
      // Obtener datos de vacaciones del servicio existente
      const configuracion = await vacationService.getConfiguracionVacaciones(userId);
      const historial = await vacationService.getHistorialVacaciones(userId);

      // Si no hay configuración de vacaciones, devolver valores por defecto
      if (!configuracion) {
        console.log(`Usuario ${userId} no tiene configuración de vacaciones - devolviendo valores por defecto`);
        return {
          diasDisponibles: 0,
          diasVencidos: 0,
          diasTomados: 0,
          proximoVencimiento: undefined,
          solicitudesPendientes: [],
          solicitudesRecientes: [],
          periodos: []
        };
      }

      // Obtener solicitudes pendientes y recientes
      const solicitudesPendientes = await this.getSolicitudesUsuario(userId, { estado: 'PENDIENTE' });
      const solicitudesRecientes = await this.getSolicitudesUsuario(userId, { limite: 5 });

      // Calcular días vencidos solo si hay configuración
      const diasVencidos = await this.calcularDiasVencidos(userId);

      return {
        diasDisponibles: configuracion.diasDisponibles || 0,
        diasVencidos,
        diasTomados: configuracion.diasTomados || 0,
        proximoVencimiento: this.calcularProximoVencimiento(historial?.periodos || []),
        solicitudesPendientes,
        solicitudesRecientes,
        periodos: historial?.periodos?.map(p => ({
          año: p.año,
          diasCorresponden: p.diasCorresponden,
          diasTomados: p.diasTomados,
          diasVencidos: p.diasVencidos,
          diasDisponibles: Math.max(0, p.diasCorresponden - p.diasTomados - p.diasVencidos),
          fechaVencimiento: p.fechaVencimiento instanceof Date ? p.fechaVencimiento : new Date(p.fechaVencimiento),
          solicitudesIds: p.solicitudesIds
        })) || []
      };
    } catch (error) {
      console.error('Error al obtener detalle de vacaciones:', error);
      // En caso de error, devolver valores por defecto en lugar de lanzar excepción
      return {
        diasDisponibles: 0,
        diasVencidos: 0,
        diasTomados: 0,
        proximoVencimiento: undefined,
        solicitudesPendientes: [],
        solicitudesRecientes: [],
        periodos: []
      };
    }
  }

  /**
   * Crea una nueva solicitud de vacaciones o permiso
   */
  async crearSolicitud(solicitudData: {
    empleadoId: string;
    empleadoNombre: string;
    tipo: TipoSolicitud;
    fechaInicio: Date;
    fechaFin: Date;
    motivo: string;
    documentacion?: string[];
    esMedioDia?: boolean;
    tipoMedioDia?: 'MAÑANA' | 'TARDE';
    tieneHorarioEspecifico?: boolean;
    horaInicio?: string;
    horaFin?: string;
    diasIndividuales?: Date[];
    esPracticante?: boolean;
    descontarVacaciones?: boolean;
    excepcionAnticipacion?: boolean;
    justificacionExcepcion?: string;
    creadoPorId?: string;
  }): Promise<void> {
    console.log('🚀 [CREAR SOLICITUD] Iniciando creación de solicitud:', {
      empleado: solicitudData.empleadoNombre,
      tipo: solicitudData.tipo,
      fechas: `${solicitudData.fechaInicio.toLocaleDateString()} - ${solicitudData.fechaFin.toLocaleDateString()}`
    });

    try {
      if (solicitudData.tipo === 'VACACIONES') {
        const creadorId = solicitudData.creadoPorId || auth.currentUser?.uid || solicitudData.empleadoId;
        const creadorEsRRHH = await this.esUsuarioRRHHOAdmin(creadorId);
        const bypassAnticipacion = creadorEsRRHH && solicitudData.excepcionAnticipacion === true;
        if (bypassAnticipacion && !solicitudData.justificacionExcepcion?.trim()) {
          throw new Error('Para usar excepción por urgencia, la justificación es obligatoria.');
        }

        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const minInicio = new Date(hoy);
        minInicio.setDate(minInicio.getDate() + 7);
        const inicioSinHoras = new Date(solicitudData.fechaInicio);
        inicioSinHoras.setHours(0, 0, 0, 0);
        if (!bypassAnticipacion && inicioSinHoras < minInicio) {
          throw new Error('Las solicitudes de vacaciones deben realizarse con al menos 7 días de anticipación.');
        }

        const valDias = await this.validarDiasLaborablesVacaciones(
          solicitudData.empleadoId,
          solicitudData.fechaInicio,
          solicitudData.fechaFin,
          solicitudData.diasIndividuales
        );
        if (!valDias.ok) {
          throw new Error('Las vacaciones solo se pueden solicitar en días laborables (según el horario del colaborador).');
        }
      }

      const diasSolicitados = await this.calcularDiasHabiles(
        solicitudData.fechaInicio,
        solicitudData.fechaFin,
        solicitudData.esMedioDia,
        solicitudData.empleadoId,
        solicitudData.diasIndividuales
      );

      // Para vacaciones y "Otro Motivo" (si no es practicante), calcular desglose de días utilizados
      let diasVencidosUtilizados = 0;
      let diasDisponiblesUtilizados = 0;

      const debeDescontarVacaciones = solicitudData.tipo === 'VACACIONES';

      if (debeDescontarVacaciones) {
        const desglose = await this.calcularDesgloseVacaciones(solicitudData.empleadoId, diasSolicitados);
        diasVencidosUtilizados = desglose.diasVencidosUtilizados;
        diasDisponiblesUtilizados = desglose.diasDisponiblesUtilizados;
      }

      // Generar folio único
      const folio = await this.generarFolio();

      // Generar flujo de aprobación
      const flujoAprobacion = await this.generarFlujoAprobacion(solicitudData.empleadoId, solicitudData.tipo);

      // Crear objeto base de solicitud
      const solicitudBase: any = {
        folio,
        empleadoId: solicitudData.empleadoId,
        empleadoNombre: solicitudData.empleadoNombre,
        tipo: solicitudData.tipo,
        fechaInicio: solicitudData.fechaInicio,
        fechaFin: solicitudData.fechaFin,
        motivo: solicitudData.motivo,
        diasSolicitados,
        diasVencidosUtilizados,
        diasDisponiblesUtilizados,
        estado: 'PENDIENTE',
        fechaSolicitud: new Date(),
        flujoAprobacion,
        documentacion: solicitudData.documentacion || [],
        esMedioDia: solicitudData.esMedioDia || false
      };

      if (solicitudData.creadoPorId) {
        solicitudBase.creadoPorId = solicitudData.creadoPorId;
      }
      if (solicitudData.excepcionAnticipacion) {
        solicitudBase.excepcionAnticipacion = true;
      }
      if (solicitudData.justificacionExcepcion?.trim()) {
        solicitudBase.justificacionExcepcion = solicitudData.justificacionExcepcion.trim();
      }

      // Solo agregar diasIndividuales si existe y tiene elementos
      if (solicitudData.diasIndividuales && solicitudData.diasIndividuales.length > 0) {
        solicitudBase.diasIndividuales = solicitudData.diasIndividuales;
      }

      // Para medio día
      if (solicitudData.esMedioDia) {
        solicitudBase.esMedioDia = true;
        solicitudBase.tipoMedioDia = solicitudData.tipoMedioDia;
      }

      // Para horario específico en comisiones
      if (solicitudData.tieneHorarioEspecifico) {
        solicitudBase.tieneHorarioEspecifico = true;
        // Solo agregar las horas si están definidas
        if (solicitudData.horaInicio) {
          solicitudBase.horaInicio = solicitudData.horaInicio;
        }
        if (solicitudData.horaFin) {
          solicitudBase.horaFin = solicitudData.horaFin;
        }
      }

      console.log('✅ [CREAR SOLICITUD] Creando documento en Firestore...');
      // Crear documento en Firestore
      const docRef = await addDoc(collection(db, 'solicitudesVacacionesPermisos'), solicitudBase);
      console.log('✅ [CREAR SOLICITUD] Documento creado con ID:', docRef.id);

      // Verificar si la solicitud debe ser auto-aprobada
      const config = CONFIGURACION_TIPOS_SOLICITUD[solicitudData.tipo];
      console.log('🔍 [CREAR SOLICITUD] Configuración del tipo:', {
        tipo: solicitudData.tipo,
        requiereAprobacion: config.requiereAprobacion,
        nombre: config.nombre
      });

      if (config.requiereAprobacion === false) {
        console.log('🤖 [CREAR SOLICITUD] Auto-aprobando solicitud...');
        await this.procesarSolicitud(docRef.id, 'APROBADA', 'SISTEMA', `Auto-aprobado por ${config.nombre.toLowerCase()}`);
      } else {
        console.log('📧 [CREAR SOLICITUD] Enviando notificaciones...');
        console.log('🔍 [CREAR SOLICITUD] Llamando a enviarNotificacionesNuevaSolicitud con ID:', docRef.id);
        try {
          // Enviar notificaciones para solicitudes que requieren aprobación
          await this.enviarNotificacionesNuevaSolicitud(docRef.id);
          console.log('✅ [CREAR SOLICITUD] Notificaciones enviadas correctamente');
        } catch (notificationError) {
          console.error('❌ [CREAR SOLICITUD] Error al enviar notificaciones:', notificationError);
          // No lanzamos el error para que la solicitud se cree aunque fallen las notificaciones
        }
      }

      console.log('🎉 [CREAR SOLICITUD] Solicitud creada exitosamente con ID:', docRef.id);
    } catch (error) {
      console.error('❌ [CREAR SOLICITUD] Error al crear solicitud:', error);
      throw error;
    }
  }

  /**
   * Enviar notificaciones para nueva solicitud
   */
  private async enviarNotificacionesNuevaSolicitud(solicitudId: string): Promise<void> {
    try {
      console.log('🔔 [NOTIFICACIONES] Iniciando envío de notificaciones para solicitud:', solicitudId);

      const solicitudDoc = await getDoc(doc(db, 'solicitudesVacacionesPermisos', solicitudId));
      if (!solicitudDoc.exists()) {
        console.log('❌ [NOTIFICACIONES] Solicitud no encontrada:', solicitudId);
        return;
      }

      const solicitud = { id: solicitudDoc.id, ...solicitudDoc.data() } as SolicitudVacacionPermiso;
      console.log('✅ [NOTIFICACIONES] Solicitud obtenida:', {
        id: solicitud.id,
        empleado: solicitud.empleadoNombre,
        tipo: solicitud.tipo
      });

      // Obtener datos del empleado
      console.log('👤 [NOTIFICACIONES] Obteniendo datos del empleado:', solicitud.empleadoId);
      const empleadoDoc = await getDoc(doc(db, 'usuarios', solicitud.empleadoId));
      if (!empleadoDoc.exists()) {
        console.log('❌ [NOTIFICACIONES] Empleado no encontrado:', solicitud.empleadoId);
        return;
      }
      const empleado = { id: empleadoDoc.id, ...empleadoDoc.data() } as any;
      console.log('✅ [NOTIFICACIONES] Empleado obtenido:', empleado.nombre);

      // Obtener jefe directo usando el método existente
      console.log('👔 [NOTIFICACIONES] Determinando jefe efectivo...');
      const jefeId = await this.jerarquiaService.determinarJefeEfectivo({ id: solicitud.empleadoId });
      if (!jefeId) {
        console.log('❌ [NOTIFICACIONES] No se encontró jefe efectivo para:', solicitud.empleadoId);
        return;
      }
      console.log('✅ [NOTIFICACIONES] Jefe efectivo determinado:', jefeId);

      const jefeDoc = await getDoc(doc(db, 'usuarios', jefeId));
      if (!jefeDoc.exists()) {
        console.log('❌ [NOTIFICACIONES] Documento del jefe no encontrado:', jefeId);
        return;
      }
      const jefe = { id: jefeDoc.id, ...jefeDoc.data() } as any;
      console.log('✅ [NOTIFICACIONES] Jefe obtenido:', jefe.nombre);

      // Obtener usuarios de RRHH
      console.log('🏢 [NOTIFICACIONES] Obteniendo usuarios RRHH...');
      const usuariosRRHHIds = await this.jerarquiaService.obtenerUsuariosRRHH();
      console.log('📋 [NOTIFICACIONES] IDs de usuarios RRHH:', usuariosRRHHIds);

      const usuariosRRHH = [];

      for (const rrhhId of usuariosRRHHIds) {
        console.log('🔍 [NOTIFICACIONES] Obteniendo usuario RRHH:', rrhhId);
        const rrhhDoc = await getDoc(doc(db, 'usuarios', rrhhId));
        if (rrhhDoc.exists()) {
          const rrhhUser = { id: rrhhDoc.id, ...rrhhDoc.data() } as any;
          usuariosRRHH.push(rrhhUser);
          console.log('✅ [NOTIFICACIONES] Usuario RRHH agregado:', rrhhUser.nombre);
        } else {
          console.log('❌ [NOTIFICACIONES] Usuario RRHH no encontrado:', rrhhId);
        }
      }

      // Enviar notificaciones
      console.log('🔔 [NOTIFICACIONES] Enviando notificaciones para nueva solicitud:', {
        solicitudId: solicitud.id,
        empleado: empleado.nombre,
        jefe: jefe.nombre,
        rrhhCount: usuariosRRHH.length,
        usuariosRRHH: usuariosRRHH.map(u => u.nombre)
      });

      await notificationService.notificarNuevaSolicitud(solicitud, empleado, jefe, usuariosRRHH);

      console.log('✅ [NOTIFICACIONES] Notificaciones enviadas exitosamente');
    } catch (error) {
      console.error('❌ [NOTIFICACIONES] Error al enviar notificaciones de nueva solicitud:', error);
    }
  }

  /**
   * Calcula el desglose de días de vacaciones (vencidos primero, luego disponibles)
   */
  private async calcularDesgloseVacaciones(userId: string, diasSolicitados: number): Promise<{
    diasVencidosUtilizados: number;
    diasDisponiblesUtilizados: number;
    esValido: boolean;
    error?: string;
  }> {
    try {
      console.log(`🔍 [DESGLOSE] Calculando desglose para usuario ${userId}, días solicitados: ${diasSolicitados}`);

      const diasVencidos = await this.calcularDiasVencidos(userId);
      const diasDisponibles = await vacationService.calcularVacacionesDisponibles(userId);

      console.log(`📊 [DESGLOSE] Días obtenidos:`, {
        userId,
        diasVencidos,
        diasDisponibles,
        diasSolicitados
      });

      const totalDisponible = diasVencidos + diasDisponibles;

      if (diasSolicitados > totalDisponible) {
        const errorMsg = `Solo tienes ${totalDisponible} días disponibles (${diasVencidos} vencidos + ${diasDisponibles} disponibles)`;
        console.warn(`⚠️ [DESGLOSE] ${errorMsg}`);
        return {
          diasVencidosUtilizados: 0,
          diasDisponiblesUtilizados: 0,
          esValido: false,
          error: errorMsg
        };
      }

      // Usar primero días vencidos
      const diasVencidosUtilizados = Math.min(diasSolicitados, diasVencidos);
      const diasDisponiblesUtilizados = diasSolicitados - diasVencidosUtilizados;

      console.log(`✅ [DESGLOSE] Desglose calculado:`, {
        diasVencidosUtilizados,
        diasDisponiblesUtilizados,
        esValido: true
      });

      return {
        diasVencidosUtilizados,
        diasDisponiblesUtilizados,
        esValido: true
      };
    } catch (error) {
      console.error(`❌ [DESGLOSE] Error al calcular desglose de vacaciones para usuario ${userId}:`, error);

      // Proporcionar información más detallada sobre el error
      const errorMsg = `Error al verificar días disponibles: ${(error as Error)?.message || 'Error desconocido'}`;

      return {
        diasVencidosUtilizados: 0,
        diasDisponiblesUtilizados: 0,
        esValido: false,
        error: errorMsg
      };
    }
  }

  /**
   * Genera un folio único secuencial para las solicitudes
   */
  private async generarFolio(): Promise<string> {
    try {
      const contadorRef = doc(db, 'configuracion', 'contadorFolios');

      // Usar transacción para garantizar unicidad
      const folio = await runTransaction(db, async (transaction: Transaction) => {
        const contadorDoc = await transaction.get(contadorRef);

        let siguienteNumero = 1;
        if (contadorDoc.exists()) {
          siguienteNumero = (contadorDoc.data().ultimo || 0) + 1;
        }

        // Actualizar contador
        transaction.set(contadorRef, { ultimo: siguienteNumero }, { merge: true });

        // Formatear folio con ceros a la izquierda (0001, 0002, etc.)
        return siguienteNumero.toString().padStart(4, '0');
      });

      return folio;
    } catch (error) {
      console.error('Error al generar folio:', error);
      // Fallback: usar timestamp si falla la transacción
      return Date.now().toString().slice(-4).padStart(4, '0');
    }
  }

  /**
   * Genera el flujo de aprobación según el tipo de solicitud
   */
  private async generarFlujoAprobacion(empleadoId: string, tipo: TipoSolicitud): Promise<FlujoAprobacionItem[]> {
    try {
      const flujo: FlujoAprobacionItem[] = [];
      const config = CONFIGURACION_TIPOS_SOLICITUD[tipo];

      if (!config.requiereAprobacion) {
        return flujo;
      }

      // 1. Jefe directo (siempre primero si requiere aprobación)
      const jefeId = await this.jerarquiaService.determinarJefeEfectivo({ id: empleadoId });
      if (jefeId) {
        const jefeData = await getDoc(doc(db, 'usuarios', jefeId));
        if (jefeData.exists()) {
          flujo.push({
            nivel: 1,
            aprobadorId: jefeId,
            aprobadorNombre: jefeData.data().nombre || 'Jefe Directo',
            tipoAprobador: 'JEFE_DIRECTO',
            estado: 'PENDIENTE',
            plazoMaximo: this.calcularPlazoMaximo(3) // 3 días para jefe directo
          });
        }
      }

      // 2. RRHH (para tipos que lo requieren)
      if (config.requiereRRHH) {
        const usuariosRRHH = await this.jerarquiaService.obtenerUsuariosRRHH();
        if (usuariosRRHH.length > 0) {
          // Buscar un usuario de RRHH que no sea el mismo que el jefe directo
          let rrhhSeleccionado = usuariosRRHH[0];

          // Si el primer usuario de RRHH es el mismo que el jefe, buscar otro
          if (jefeId && rrhhSeleccionado === jefeId && usuariosRRHH.length > 1) {
            rrhhSeleccionado = usuariosRRHH.find(id => id !== jefeId) || usuariosRRHH[0];
          }

          // Solo agregar el nivel de RRHH si es diferente al jefe directo
          if (!jefeId || rrhhSeleccionado !== jefeId) {
            const rrhhData = await getDoc(doc(db, 'usuarios', rrhhSeleccionado));
            if (rrhhData.exists()) {
              flujo.push({
                nivel: 2,
                aprobadorId: rrhhSeleccionado,
                aprobadorNombre: rrhhData.data().nombre || 'Recursos Humanos',
                tipoAprobador: 'RRHH',
                estado: 'PENDIENTE',
                plazoMaximo: this.calcularPlazoMaximo(5) // 5 días para RRHH
              });
            }
          }
        }
      }

      // 3. Dirección (para casos especiales)
      if (config.requiereDireccion) {
        const usuariosDireccion = await this.jerarquiaService.obtenerUsuariosDireccion();
        if (usuariosDireccion.length > 0) {
          const direccionData = await getDoc(doc(db, 'usuarios', usuariosDireccion[0]));
          if (direccionData.exists()) {
            flujo.push({
              nivel: 3,
              aprobadorId: usuariosDireccion[0],
              aprobadorNombre: direccionData.data().nombre || 'Dirección',
              tipoAprobador: 'DIRECCION',
              estado: 'PENDIENTE',
              plazoMaximo: this.calcularPlazoMaximo(7) // 7 días para dirección
            });
          }
        }
      }

      return flujo;
    } catch (error) {
      console.error('Error al generar flujo de aprobación:', error);
      return [];
    }
  }

  /**
   * Marcar solicitud como vista por un aprobador
   */
  async marcarComoVisto(solicitudId: string, aprobadorId: string): Promise<void> {
    try {
      const docRef = doc(db, 'solicitudesVacacionesPermisos', solicitudId);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        throw new Error('Solicitud no encontrada');
      }

      const solicitud = { id: docSnap.id, ...docSnap.data() } as SolicitudVacacionPermiso;

      // Actualizar el flujo de aprobación para marcar como visto
      const flujoActualizado = solicitud.flujoAprobacion.map(item => {
        if (item.aprobadorId === aprobadorId && item.estado === 'PENDIENTE') {
          return {
            ...item,
            fechaVisto: new Date()
          };
        }
        return item;
      });

      await updateDoc(docRef, {
        flujoAprobacion: flujoActualizado
      });
    } catch (error) {
      console.error('Error al marcar como visto:', error);
      throw error;
    }
  }

  async cancelarSolicitudUsuario(
    solicitudId: string,
    solicitanteId: string,
    motivo?: string
  ): Promise<void> {
    try {
      const docRef = doc(db, 'solicitudesVacacionesPermisos', solicitudId);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        throw new Error('Solicitud no encontrada');
      }

      const solicitud = { id: docSnap.id, ...docSnap.data() } as SolicitudVacacionPermiso;

      if (solicitud.empleadoId !== solicitanteId) {
        throw new Error('No tienes permisos para cancelar esta solicitud');
      }

      if (solicitud.estado !== 'PENDIENTE') {
        throw new Error('Esta solicitud no se puede cancelar en su estado actual');
      }

      const jefeItem = solicitud.flujoAprobacion?.find(
        i => (i.tipoAprobador || '').toUpperCase() === 'JEFE_DIRECTO'
      );

      if (jefeItem?.estado === 'APROBADO') {
        throw new Error('No se puede cancelar: ya fue aprobada por el jefe');
      }

      const comentarioCancelacion = motivo && motivo.trim() !== ''
        ? `Cancelada por el solicitante: ${motivo.trim()}`
        : 'Cancelada por el solicitante';

      const flujoActualizado = (solicitud.flujoAprobacion || []).map((item: any) => {
        if (item?.estado === 'PENDIENTE') {
          return {
            ...item,
            estado: 'CANCELADO',
            fechaRespuesta: new Date(),
            comentarios: comentarioCancelacion,
          };
        }
        return item;
      });

      const historialPrevio = Array.isArray((solicitud as any).historial) ? (solicitud as any).historial : [];
      const nuevoHistorial: HistorialSolicitudItem = {
        fecha: new Date(),
        accion: 'Solicitud cancelada por el solicitante',
        usuario: solicitanteId,
        usuarioNombre: 'Sistema',
      };

      if (motivo && motivo.trim() !== '') {
        nuevoHistorial.comentario = motivo.trim();
      }

      await updateDoc(docRef, {
        estado: 'CANCELADA',
        fechaRespuesta: new Date(),
        aprobadoPor: deleteField(),
        comentarios: deleteField(),
        flujoAprobacion: flujoActualizado,
        historial: [...historialPrevio, nuevoHistorial],
      } as any);
    } catch (error) {
      console.error('Error al cancelar solicitud (usuario):', error);
      throw error;
    }
  }

  /**
   * Procesar una solicitud (aprobar/rechazar)
   */
  async procesarSolicitud(
    solicitudId: string,
    estado: 'APROBADA' | 'RECHAZADA',
    aprobadoPor: string,
    comentarios?: string,
    fechasSeleccionadas?: Date[]
  ): Promise<void> {
    try {
      const solicitudDoc = await getDoc(doc(db, 'solicitudesVacacionesPermisos', solicitudId));

      if (!solicitudDoc.exists()) {
        throw new Error('Solicitud no encontrada');
      }

      const solicitud = { id: solicitudDoc.id, ...solicitudDoc.data() } as SolicitudVacacionPermiso;

      const toDateSafe = (value: any): Date => {
        if (!value) return new Date(NaN);
        if (value instanceof Date) return value;
        if (typeof value?.toDate === 'function') return value.toDate();
        const d = new Date(value);
        return d;
      };

      const fechaInicioDate = toDateSafe((solicitud as any).fechaInicio);
      const fechaFinDate = toDateSafe((solicitud as any).fechaFin);

      // Manejar aprobación parcial
      const tieneFechasSeleccionadas = Array.isArray(fechasSeleccionadas) && fechasSeleccionadas.length > 0;
      let diasAprobadosReales = solicitud.diasSolicitados;
      let fechasAprobadas: Date[] = [];

      if (estado === 'APROBADA' && tieneFechasSeleccionadas) {
        // Aprobación parcial - solo los días seleccionados
        diasAprobadosReales = (fechasSeleccionadas as Date[]).length;
        fechasAprobadas = fechasSeleccionadas as Date[];
      } else if (estado === 'APROBADA') {
        // Aprobación completa - todos los días
        fechasAprobadas = await this.calcularFechasHabiles(fechaInicioDate, fechaFinDate, solicitud.empleadoId);

        // Si el rango cae completamente en festivo/inhábil, puede aprobarse como justificante
        // (0 días hábiles) sin forzar una fecha aprobada artificial.
        if (!Array.isArray(fechasAprobadas) || fechasAprobadas.length === 0) {
          fechasAprobadas = [];
        }

        if (!solicitud.esMedioDia) {
          diasAprobadosReales = fechasAprobadas.length;
        } else {
          // Para medio día: si no hay fecha hábil, también debe ser 0.
          diasAprobadosReales = fechasAprobadas.length > 0 ? solicitud.diasSolicitados : 0;
        }
      }

      // Actualizar historial
      const esAprobacionParcial = estado === 'APROBADA' && tieneFechasSeleccionadas && diasAprobadosReales < solicitud.diasSolicitados;
      const nuevoHistorial: HistorialSolicitudItem = {
        fecha: new Date(),
        accion: estado === 'APROBADA' ?
          (esAprobacionParcial ?
            `Solicitud aprobada parcialmente (${diasAprobadosReales} de ${solicitud.diasSolicitados} días)` :
            (diasAprobadosReales === 0 ? 'Solicitud aprobada como justificante (0 días hábiles)' : 'Solicitud aprobada completamente')) :
          'Solicitud rechazada',
        usuario: aprobadoPor,
        usuarioNombre: 'Sistema' // Se puede mejorar obteniendo el nombre del usuario
      };

      // Solo agregar comentario si existe y no es string vacío
      if (comentarios && comentarios.trim() !== '') {
        nuevoHistorial.comentario = comentarios;
      }

      // Agregar comentario automático para aprobaciones parciales
      if (esAprobacionParcial) {
        const fechasAprobadasTexto = fechasSeleccionadas?.map(fecha =>
          fecha.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
        ).join(', ');

        const comentarioAprobacionParcial = `📅 Días aprobados: ${fechasAprobadasTexto}. Los días no aprobados quedan disponibles para una nueva solicitud.`;

        if (nuevoHistorial.comentario) {
          nuevoHistorial.comentario += ` | ${comentarioAprobacionParcial}`;
        } else {
          nuevoHistorial.comentario = comentarioAprobacionParcial;
        }
      }

      // Actualizar el flujo de aprobación
      const flujoActualizado = solicitud.flujoAprobacion.map(item => {
        if (item.aprobadorId === aprobadoPor) {
          return {
            ...item,
            estado: estado === 'APROBADA' ? 'APROBADO' : 'RECHAZADO',
            fechaRespuesta: new Date(),
            comentarios: comentarios || ''
          };
        }
        return item;
      });

      // Verificar si el flujo está completamente aprobado
      const flujoCompleto = flujoActualizado.every(item => item.estado === 'APROBADO');
      const estadoFinal = estado === 'RECHAZADA' ? 'RECHAZADA' : (flujoCompleto ? 'APROBADA' : 'PENDIENTE');

      // Solo descontar días si el flujo está completamente aprobado y es de vacaciones o "Otro Motivo" (no practicante)
      const debeDescontarDias = estadoFinal === 'APROBADA' && diasAprobadosReales > 0 && solicitud.tipo === 'VACACIONES';

      if (debeDescontarDias) {
        // Recalcular desglose para los días realmente aprobados
        const desgloseAprobado = await this.calcularDesgloseVacaciones(solicitud.empleadoId, diasAprobadosReales);

        // Crear una copia de la solicitud con los días realmente aprobados
        const solicitudParaDescuento = {
          ...solicitud,
          diasSolicitados: diasAprobadosReales,
          diasVencidosUtilizados: desgloseAprobado.diasVencidosUtilizados,
          diasDisponiblesUtilizados: desgloseAprobado.diasDisponiblesUtilizados,
          fechasAprobadas
        };
        await this.descontarDiasVacaciones(solicitudParaDescuento);
      }

      const updateData: any = {
        estado: estadoFinal,
        fechaRespuesta: new Date(),
        aprobadoPor,
        flujoAprobacion: flujoActualizado,
        historial: [...(solicitud.historial || []), nuevoHistorial]
      };

      // Solo agregar comentarios si no es undefined y no es string vacío
      if (comentarios !== undefined && comentarios !== null && comentarios.trim() !== '') {
        updateData.comentarios = comentarios;
      }

      if (estadoFinal === 'APROBADA') {
        updateData.diasAprobados = diasAprobadosReales;
        updateData.fechasAprobadas = fechasAprobadas;
        updateData.esAprobacionParcial = esAprobacionParcial;
      } else {
        updateData.diasAprobados = deleteField();
        updateData.fechasAprobadas = deleteField();
        updateData.esAprobacionParcial = deleteField();
      }

      await updateDoc(doc(db, 'solicitudesVacacionesPermisos', solicitudId), updateData);

      // Enviar notificaciones después de procesar la solicitud
      await this.enviarNotificacionesProcesamiento(solicitudId, estado, aprobadoPor, estadoFinal);

    } catch (error) {
      console.error('Error al procesar solicitud:', error);
      throw error;
    }
  }

  /**
   * Enviar notificaciones después de procesar una solicitud
   */
  private async enviarNotificacionesProcesamiento(
    solicitudId: string,
    estado: 'APROBADA' | 'RECHAZADA',
    aprobadoPor: string,
    estadoFinal: string
  ): Promise<void> {
    try {
      console.log('🔔 Enviando notificaciones de procesamiento:', {
        solicitudId,
        estado,
        aprobadoPor,
        estadoFinal
      });

      const solicitudDoc = await getDoc(doc(db, 'solicitudesVacacionesPermisos', solicitudId));
      if (!solicitudDoc.exists()) {
        console.error('❌ Solicitud no encontrada para notificaciones:', solicitudId);
        return;
      }

      const solicitud = { id: solicitudDoc.id, ...solicitudDoc.data() } as SolicitudVacacionPermiso;

      // Obtener datos del empleado
      console.log('🔍 Buscando empleado con ID:', solicitud.empleadoId);
      const empleadoDoc = await getDoc(doc(db, 'usuarios', solicitud.empleadoId));
      if (!empleadoDoc.exists()) {
        console.error('❌ Empleado no encontrado:', solicitud.empleadoId);
        console.error('📋 Datos de la solicitud:', {
          id: solicitud.id,
          empleadoId: solicitud.empleadoId,
          fechaSolicitud: solicitud.fechaSolicitud
        });

        // Intentar notificar al aprobador sobre el problema
        try {
          await notificationService.crearNotificacion({
            usuarioId: aprobadoPor,
            tipo: 'SOLICITUD_RECHAZADA_RRHH',
            titulo: 'Error al procesar solicitud',
            mensaje: `No se pudo encontrar los datos del empleado para la solicitud ${solicitud.id}. Contacta al administrador.`,
            metadata: {
              solicitudId: solicitud.id
            }
          });
        } catch (error) {
          console.error('❌ Error al crear notificación de error:', error);
        }
        return;
      }
      const empleado = { id: empleadoDoc.id, ...empleadoDoc.data() } as any;
      console.log('👤 Empleado encontrado:', empleado.nombre || empleado.email);

      // Obtener datos del aprobador
      const aprobadorDoc = await getDoc(doc(db, 'usuarios', aprobadoPor));
      if (!aprobadorDoc.exists()) {
        console.error('❌ Aprobador no encontrado:', aprobadoPor);
        return;
      }
      const aprobador = { id: aprobadorDoc.id, ...aprobadorDoc.data() } as any;
      console.log('👔 Aprobador encontrado:', aprobador.nombre || aprobador.email);

      // Determinar el tipo de notificación basado en el flujo
      const flujoAprobacion = solicitud.flujoAprobacion || [];
      const aprobadorActual = flujoAprobacion.find(item => item.aprobadorId === aprobadoPor);
      const esJefe = aprobadorActual?.tipoAprobador === 'JEFE_DIRECTO';
      const esRRHH = aprobadorActual?.tipoAprobador === 'RRHH';

      console.log('📋 Información del flujo:', {
        aprobadorActual,
        esJefe,
        esRRHH,
        tipoAprobador: aprobadorActual?.tipoAprobador
      });

      console.log('🎯 Iniciando lógica de notificaciones...');

      if (estado === 'APROBADA') {
        console.log('✅ Estado: APROBADA, estadoFinal:', estadoFinal);
        if (estadoFinal === 'APROBADA') {
          // Solicitud completamente aprobada
          console.log('🎉 Solicitud completamente aprobada - notificando aprobación final');
          await notificationService.notificarAprobacionFinal(solicitud, empleado, aprobador);
        } else {
          // Aprobación parcial - notificar al empleado y siguiente aprobador
          console.log('⏳ Aprobación parcial - continuando flujo');
          if (esJefe) {
            // Aprobada por jefe, pendiente RRHH
            console.log('✅ Enviando notificación de aprobación por jefe al empleado:', empleado.id);
            const usuariosRRHHIds = await this.jerarquiaService.obtenerUsuariosRRHH();
            const usuariosRRHH = [];

            for (const rrhhId of usuariosRRHHIds) {
              const rrhhDoc = await getDoc(doc(db, 'usuarios', rrhhId));
              if (rrhhDoc.exists()) {
                usuariosRRHH.push({ id: rrhhDoc.id, ...rrhhDoc.data() } as any);
              }
            }

            console.log('📤 Notificando a RRHH:', usuariosRRHH.map(u => u.id));
            await notificationService.notificarAprobacionJefe(solicitud, empleado, aprobador, usuariosRRHH);
          } else if (esRRHH) {
            // Aprobada por RRHH, notificar al empleado
            await notificationService.crearNotificacion({
              usuarioId: empleado.id,
              tipo: 'SOLICITUD_APROBADA_RRHH',
              titulo: 'Solicitud aprobada por RRHH',
              mensaje: `RRHH ha aprobado tu solicitud. Está pendiente de aprobación final.`,
              metadata: {
                solicitudId: solicitud.id,
                empleadoId: empleado.id,
                empleadoNombre: empleado.nombre || empleado.email,
                rrhhId: aprobador.id,
                rrhhNombre: aprobador.nombre || aprobador.email,
                fechasSolicitud: `${solicitud.fechaInicio.toLocaleDateString()} - ${solicitud.fechaFin.toLocaleDateString()}`,
                diasSolicitados: solicitud.diasSolicitados
              }
            });
          }
        }
      } else if (estado === 'RECHAZADA') {
        if (esJefe) {
          await notificationService.notificarRechazoJefe(solicitud, empleado, aprobador);
        } else if (esRRHH) {
          await notificationService.notificarRechazoRRHH(solicitud, empleado, aprobador);
        }
      }
    } catch (error) {
      console.error('Error al enviar notificaciones de procesamiento:', error);
    }
  }

  /**
   * Descuenta días de vacaciones cuando se aprueba una solicitud
   */
  private async descontarDiasVacaciones(solicitud: SolicitudVacacionPermiso): Promise<void> {
    try {
      // Ensure dates are properly converted to Date objects
      const fechaInicio = solicitud.fechaInicio instanceof Date ? solicitud.fechaInicio : new Date(solicitud.fechaInicio);
      const fechaFin = solicitud.fechaFin instanceof Date ? solicitud.fechaFin : new Date(solicitud.fechaFin);

      // Create a copy of the solicitud with properly converted dates
      const solicitudWithDates = {
        ...solicitud,
        fechaInicio,
        fechaFin
      };

      const configuracion = await vacationService.getConfiguracionVacaciones(solicitud.empleadoId);
      if (!configuracion) return;

      // Calcular días realmente aprobados (considerando medio día y aprobaciones parciales)
      let diasRealesAprobados = solicitud.diasSolicitados;

      // Si hay aprobación parcial, usar los días aprobados
      if (solicitud.esAprobacionParcial && solicitud.diasAprobados) {
        diasRealesAprobados = solicitud.diasAprobados;
      }

      // Los días ya están calculados correctamente en calcularDiasHabiles()
      // No necesitamos multiplicar por 0.5 aquí para medio día

      // Algoritmo de descuento: usar primero días vencidos, luego disponibles
      let diasVencidosAUsar = 0;
      let diasDisponiblesAUsar = 0;

      if (configuracion.diasVencidos > 0) {
        // Usar días vencidos primero
        diasVencidosAUsar = Math.min(diasRealesAprobados, configuracion.diasVencidos);
        diasDisponiblesAUsar = diasRealesAprobados - diasVencidosAUsar;
      } else {
        // Solo usar días disponibles
        diasDisponiblesAUsar = diasRealesAprobados;
      }

      const nuevaConfiguracion = {
        ...configuracion,
        diasDisponibles: Math.max(0, configuracion.diasDisponibles - diasDisponiblesAUsar),
        diasTomados: configuracion.diasTomados + diasRealesAprobados,
        diasVencidos: Math.max(0, configuracion.diasVencidos - diasVencidosAUsar)
      };

      await vacationService.setConfiguracionVacaciones(solicitud.empleadoId, nuevaConfiguracion, true);

      // Actualizar historial de vacaciones
      const historial = await vacationService.getHistorialVacaciones(solicitud.empleadoId);
      if (historial) {
        const periodosDisponibles = Array.isArray(historial.periodos) ? [...historial.periodos] : [];
        if (periodosDisponibles.length === 0) return;

        const periodosOrdenados = periodosDisponibles
          .sort((a: any, b: any) => {
            const fa = a?.fechaVencimiento ? new Date(a.fechaVencimiento).getTime() : Number.POSITIVE_INFINITY;
            const fb = b?.fechaVencimiento ? new Date(b.fechaVencimiento).getTime() : Number.POSITIVE_INFINITY;
            if (fa !== fb) return fa - fb;
            return (a?.año ?? 0) - (b?.año ?? 0);
          });

        const detallesYaExisten = periodosOrdenados.some((p: any) => {
          const detalles = Array.isArray(p?.detallesDiasTomados) ? p.detallesDiasTomados : [];
          return detalles.some((d: any) => typeof d?.id === 'string' && d.id.startsWith(`auto-${solicitud.id}`));
        });

        const fechasFuenteRaw: any[] = Array.isArray((solicitud as any).fechasAprobadas) && (solicitud as any).fechasAprobadas.length > 0
          ? (solicitud as any).fechasAprobadas
          : (Array.isArray((solicitud as any).diasIndividuales) ? (solicitud as any).diasIndividuales : []);

        let fechasAprobadasDetalle: Date[] = fechasFuenteRaw
          .map((x: any) => (x?.toDate?.() ? x.toDate() : x))
          .map((x: any) => (x instanceof Date ? x : new Date(x)))
          .filter((d: Date) => d instanceof Date && !Number.isNaN(d.getTime()));

        if (fechasAprobadasDetalle.length === 0) {
          fechasAprobadasDetalle = await this.calcularFechasHabiles(solicitudWithDates.fechaInicio, solicitudWithDates.fechaFin, solicitud.empleadoId);
        }

        fechasAprobadasDetalle = fechasAprobadasDetalle.sort((a, b) => a.getTime() - b.getTime());

        type DiaDetalle = { date: Date; year: number; month: number; day: number };
        const diasDetalle: DiaDetalle[] = fechasAprobadasDetalle.map(d => ({
          date: d,
          year: d.getFullYear(),
          month: d.getMonth() + 1,
          day: d.getDate(),
        }));

        let restantes = diasRealesAprobados;
        let cursorDias = 0;
        let contadorDetalleGlobal = 0;
        const periodosAsignados: number[] = [];
        const asignacionesPeriodo: Array<{ periodo: number; dias: number; detalleId?: string }> = [];

        const getDisponibles = (p: any): number => {
          const diasTomados = typeof p?.diasTomados === 'number' ? p.diasTomados : 0;
          const diasCorresponden = typeof p?.diasCorresponden === 'number' ? p.diasCorresponden : 0;
          return Math.max(0, diasCorresponden - diasTomados);
        };

        for (const periodo of periodosOrdenados) {
          if (!(restantes > 0)) break;

          const disponibles = getDisponibles(periodo);
          if (!(disponibles > 0)) continue;

          const usar = Math.min(disponibles, restantes);
          if (!(usar > 0)) continue;

          const countDias = Math.min(diasDetalle.length - cursorDias, Math.max(1, Math.ceil(usar)));
          const chunk = diasDetalle.slice(cursorDias, cursorDias + countDias);
          cursorDias += countDias;

          if (!detallesYaExisten) {
            const grupos = new Map<string, { year: number; month: number; days: number[] }>();
            for (const dia of chunk) {
              const key = `${dia.year}-${dia.month}`;
              const existing = grupos.get(key);
              if (existing) {
                existing.days.push(dia.day);
              } else {
                grupos.set(key, { year: dia.year, month: dia.month, days: [dia.day] });
              }
            }

            const gruposOrdenados = Array.from(grupos.values()).sort((a, b) => (a.year - b.year) || (a.month - b.month));
            let restanteParaDetalle = usar;
            const detallesExistentes = Array.isArray((periodo as any).detallesDiasTomados) ? (periodo as any).detallesDiasTomados : [];
            let numeroDetalle = detallesExistentes.length;
            const nuevosDetalles = [...detallesExistentes];

            for (const g of gruposOrdenados) {
              if (!(restanteParaDetalle > 0)) break;
              const totalDiasDetalle = Math.min(g.days.length, restanteParaDetalle);
              if (!(totalDiasDetalle > 0)) continue;

              const detalleId = contadorDetalleGlobal === 0 ? `auto-${solicitud.id}` : `auto-${solicitud.id}-${contadorDetalleGlobal + 1}`;
              contadorDetalleGlobal++;
              numeroDetalle++;

              const primerDia = Math.min(...g.days);
              const quincena = Math.floor((g.month - 1) * 2) + (primerDia <= 15 ? 1 : 2);

              nuevosDetalles.push({
                numero: numeroDetalle,
                año: g.year,
                mes: g.month,
                diasSeleccionados: g.days,
                quincena,
                totalDias: totalDiasDetalle,
                periodoAsignado: (periodo as any).año,
                comentarios: `Folio: #${solicitud.folio || solicitud.id.substring(0, 8)} - ${solicitud.tipo}`,
                id: detalleId,
              });

              asignacionesPeriodo.push({ periodo: (periodo as any).año, dias: totalDiasDetalle, detalleId });
              restanteParaDetalle = restanteParaDetalle - totalDiasDetalle;
            }

            (periodo as any).detallesDiasTomados = nuevosDetalles;
          }

          (periodo as any).diasTomados = (typeof (periodo as any).diasTomados === 'number' ? (periodo as any).diasTomados : 0) + usar;
          (periodo as any).solicitudesIds = Array.isArray((periodo as any).solicitudesIds) ? (periodo as any).solicitudesIds : [];
          if (!(periodo as any).solicitudesIds.includes(solicitud.id)) {
            (periodo as any).solicitudesIds.push(solicitud.id);
          }

          periodosAsignados.push((periodo as any).año);
          restantes = restantes - usar;
        }

        let periodoVacacionalLabel: string | undefined;

        if (periodosAsignados.length > 0 && historial.periodos && historial.periodos.length > 0) {
          const periodosPorNumero = [...historial.periodos].sort((a, b) => a.año - b.año);
          const uniquePeriodos = Array.from(new Set(periodosAsignados)).sort((a, b) => a - b);

          const mapa: Record<number, string> = {
            1: 'PRIMER',
            2: 'SEGUNDO',
            3: 'TERCER',
            4: 'CUARTO',
            5: 'QUINTO'
          };

          const labels = uniquePeriodos
            .map((periodoAnio) => {
              const index = periodosPorNumero.findIndex(p => p.año === periodoAnio);
              const numeroPeriodo = index >= 0 ? index + 1 : null;
              if (!numeroPeriodo) return null;
              return mapa[numeroPeriodo] ?? `${numeroPeriodo}°`;
            })
            .filter(Boolean) as string[];

          if (labels.length > 0) {
            periodoVacacionalLabel = labels.join(' + ');
          }
        }

        // Actualizar resumen (usar días realmente aprobados)
        historial.resumenActual.totalTomadas += diasRealesAprobados;
        historial.resumenActual.totalDisponibles = nuevaConfiguracion.diasDisponibles;
        historial.resumenActual.totalVencidas = nuevaConfiguracion.diasVencidos;
        historial.resumenActual.ultimaActualizacion = new Date();

        // Guardar historial actualizado
        historial.periodos = periodosOrdenados as any;
        await updateDoc(doc(db, 'usuarios', solicitud.empleadoId, 'vacaciones', 'historial'), historial as any);

        // Marcar solicitud como asignada para prevenir duplicados en otros flujos/UI
        try {
          await vacationService.guardarSolicitudesAsignadas(solicitud.empleadoId, [solicitud.id]);
        } catch (error) {
          console.warn('⚠️ No se pudo guardar solicitudesAsignadas (no bloqueante):', error);
        }

        // Guardar etiqueta de período en la solicitud (si se calculó)
        if (periodoVacacionalLabel) {
          await updateDoc(doc(db, 'solicitudesVacacionesPermisos', solicitud.id), {
            periodoVacacionalLabel
          });
        }

        // Guardar asignaciones por período (si se generaron detalles)
        if (!detallesYaExisten && asignacionesPeriodo.length > 0) {
          try {
            await updateDoc(doc(db, 'solicitudesVacacionesPermisos', solicitud.id), {
              periodosAsignados: Array.from(new Set(periodosAsignados)),
              asignacionesPeriodo
            } as any);
          } catch (error) {
            console.warn('⚠️ No se pudo guardar asignacionesPeriodo en la solicitud (no bloqueante):', error);
          }
        }
      }
    } catch (error) {
      console.error('Error al descontar días de vacaciones:', error);
      throw error;
    }
  }

  /**
   * Obtiene solicitudes de un usuario con filtros opcionales
   */
  async getSolicitudesUsuario(
    userId: string,
    filtros?: {
      estado?: EstadoSolicitud;
      tipo?: TipoSolicitud;
      fechaDesde?: Date;
      fechaHasta?: Date;
      limite?: number;
    }
  ): Promise<SolicitudVacacionPermiso[]> {
    try {
      let q = query(
        collection(db, 'solicitudesVacacionesPermisos'),
        where('empleadoId', '==', userId),
        orderBy('fechaSolicitud', 'desc')
      );

      const querySnapshot = await getDocs(q);
      let solicitudes = querySnapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          estado: this.normalizarEstadoSolicitud((data as any)?.estado),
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

      // Aplicar filtros
      if (filtros?.estado) {
        solicitudes = solicitudes.filter(s => s.estado === filtros.estado);
      }

      if (filtros?.tipo) {
        solicitudes = solicitudes.filter(s => s.tipo === filtros.tipo);
      }

      if (filtros?.fechaDesde) {
        solicitudes = solicitudes.filter(s => s.fechaInicio >= filtros.fechaDesde!);
      }

      if (filtros?.fechaHasta) {
        solicitudes = solicitudes.filter(s => s.fechaFin <= filtros.fechaHasta!);
      }

      if (filtros?.limite) {
        solicitudes = solicitudes.slice(0, filtros.limite);
      }

      return solicitudes;
    } catch (error) {
      console.error('Error al obtener solicitudes:', error);
      throw error;
    }
  }

  /**
   * Devuelve cuántos días a la semana trabaja un usuario y qué días son
   * Ejemplo de resultado: { dias: ['Lunes','Martes','Miércoles','Jueves','Viernes'], total: 5 }
   */
  async getDiasTrabajoSemana(userId: string): Promise<{ dias: string[]; total: number }> {
    const horarios = await this.getHorarioUsuario(userId);

    if (!horarios || horarios.length === 0) {
      return { dias: [], total: 0 };
    }

    const diasUnicos = Array.from(
      new Set(
        horarios
          .map((h: any) => h.diaSemana)
          .filter((d: any) => typeof d === 'string' && d.trim().length > 0)
      )
    ) as string[];

    // Ordenar los días en orden calendario estándar
    const orden = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    diasUnicos.sort((a, b) => orden.indexOf(a) - orden.indexOf(b));

    return {
      dias: diasUnicos,
      total: diasUnicos.length
    };
  }

  /**
   * Obtiene todas las solicitudes pendientes de aprobación para un aprobador
   */
  async getSolicitudesPendientesAprobacion(aprobadorId: string): Promise<SolicitudVacacionPermiso[]> {
    try {
      const querySnapshot = await getDocs(
        query(
          collection(db, 'solicitudesVacacionesPermisos'),
          where('estado', '==', 'PENDIENTE'),
          orderBy('fechaSolicitud', 'asc')
        )
      );

      const solicitudes = querySnapshot.docs
        .map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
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
        })
        .filter(solicitud => {
          // Verificar si este aprobador tiene una tarea pendiente en el flujo
          const tieneTareaPendiente = solicitud.flujoAprobacion.some(
            item => item.aprobadorId === aprobadorId && item.estado === 'PENDIENTE'
          );

          // Verificar que sea su turno (no hay niveles anteriores pendientes)
          if (tieneTareaPendiente) {
            const miItem = solicitud.flujoAprobacion.find(item => item.aprobadorId === aprobadorId);
            if (miItem) {
              // Verificar que todos los niveles anteriores estén aprobados
              const nivelesAnteriores = solicitud.flujoAprobacion.filter(item => item.nivel < miItem.nivel);
              const todosAnterioresAprobados = nivelesAnteriores.every(item => item.estado === 'APROBADO');
              return todosAnterioresAprobados;
            }
          }

          return false;
        });

      return solicitudes;
    } catch (error) {
      console.error('Error al obtener solicitudes pendientes:', error);
      throw error;
    }
  }

  /**
   * Obtiene solicitudes donde RRHH está pendiente y el paso de JEFE_DIRECTO aún no está aprobado.
   * Usado para el panel de override del Administrador (aprobar solo el nivel del jefe).
   */
  async getSolicitudesPendientesJefeParaAdmin(): Promise<SolicitudVacacionPermiso[]> {
    try {
      const querySnapshot = await getDocs(
        query(
          collection(db, 'solicitudesVacacionesPermisos'),
          where('estado', '==', 'PENDIENTE'),
          orderBy('fechaSolicitud', 'asc')
        )
      );

      const solicitudes = querySnapshot.docs
        .map(docSnap => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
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
        })
        .filter(s => {
          const rrhhItem = s.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'RRHH');
          if (!rrhhItem || rrhhItem.estado !== 'PENDIENTE') return false;

          const jefeItem = s.flujoAprobacion.find(i => (i.tipoAprobador || '').toUpperCase() === 'JEFE_DIRECTO');
          if (!jefeItem) return false;
          return jefeItem.estado === 'PENDIENTE';
        });

      return solicitudes;
    } catch (error) {
      console.error('Error al obtener solicitudes pendientes del jefe para admin:', error);
      throw error;
    }
  }

  /**
   * Override: el Administrador marca como APROBADO el paso de JEFE_DIRECTO.
   * RRHH debe seguir aprobando; el estado global permanece PENDIENTE.
   */
  async aprobarJefePorAdministrador(solicitudId: string, adminId: string): Promise<void> {
    try {
      const docRef = doc(db, 'solicitudesVacacionesPermisos', solicitudId);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) throw new Error('Solicitud no encontrada');

      const solicitud = { id: docSnap.id, ...docSnap.data() } as SolicitudVacacionPermiso;
      const flujo = Array.isArray(solicitud.flujoAprobacion) ? solicitud.flujoAprobacion : [];

      const jefeItem = flujo.find(i => (i.tipoAprobador || '').toUpperCase() === 'JEFE_DIRECTO');
      const rrhhItem = flujo.find(i => (i.tipoAprobador || '').toUpperCase() === 'RRHH');
      if (!jefeItem) throw new Error('La solicitud no tiene paso de JEFE_DIRECTO');
      if (!rrhhItem) throw new Error('La solicitud no tiene paso de RRHH');

      if (jefeItem.estado === 'APROBADO') return;
      if (rrhhItem.estado !== 'PENDIENTE') {
        throw new Error('RRHH ya no está pendiente para esta solicitud');
      }

      const flujoActualizado = flujo.map(item => {
        if ((item.tipoAprobador || '').toUpperCase() === 'JEFE_DIRECTO') {
          return {
            ...item,
            estado: 'APROBADO',
            fechaRespuesta: new Date(),
            comentarios: 'Aprobado por Administrador'
          };
        }
        return item;
      });

      const historialPrevio = Array.isArray((solicitud as any).historial) ? (solicitud as any).historial : [];
      const nuevoHistorial: HistorialSolicitudItem = {
        fecha: new Date(),
        accion: 'Aprobación del jefe marcada por administrador',
        usuario: adminId,
        usuarioNombre: 'Sistema',
        comentario: 'Aprobado por Administrador'
      };

      await updateDoc(docRef, {
        flujoAprobacion: flujoActualizado,
        estado: 'PENDIENTE',
        historial: [...historialPrevio, nuevoHistorial]
      });

      // Notificar usando el mecanismo existente para que RRHH reciba aviso de que el paso del jefe quedó aprobado.
      // Enviamos como "aprobadoPor" el aprobador del paso de jefe (aunque el comentario indique el override por admin).
      await this.enviarNotificacionesProcesamiento(solicitudId, 'APROBADA', jefeItem.aprobadorId, 'PENDIENTE');
    } catch (error) {
      console.error('Error al aprobar jefe por administrador:', error);
      throw error;
    }
  }

  /**
   * Obtiene permisos/vacaciones aprobados para un día específico
   * Útil para integrar con el sistema de asistencias
   */
  async getPermisosDelDia(fecha: Date): Promise<SolicitudVacacionPermiso[]> {
    try {
      console.log('🔍 [getPermisosDelDia] Buscando permisos para:', fecha.toDateString());

      // Crear rango del día (00:00:00 a 23:59:59)
      const inicioDia = new Date(fecha);
      inicioDia.setHours(0, 0, 0, 0);

      const finDia = new Date(fecha);
      finDia.setHours(23, 59, 59, 999);

      // Buscar solicitudes aprobadas que incluyan esta fecha
      const querySnapshot = await getDocs(
        query(
          collection(db, 'solicitudesVacacionesPermisos'),
          where('estado', '==', 'APROBADA'),
          orderBy('fechaInicio', 'asc')
        )
      );

      const permisos = querySnapshot.docs
        .map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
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
        })
        .filter(solicitud => {
          // Si tiene días individuales, verificar si la fecha está en esa lista
          if (solicitud.diasIndividuales && solicitud.diasIndividuales.length > 0) {
            console.log('🔍 [getPermisosDelDia] Verificando días individuales para solicitud:', solicitud.folio);
            console.log('🔍 [getPermisosDelDia] Días individuales:', solicitud.diasIndividuales.map(d => new Date(d).toDateString()));
            console.log('🔍 [getPermisosDelDia] Fecha a verificar:', fecha.toDateString());

            return solicitud.diasIndividuales.some(dia => {
              const diaIndividual = new Date(dia);
              diaIndividual.setHours(0, 0, 0, 0);
              const fechaVerificar = new Date(fecha);
              fechaVerificar.setHours(0, 0, 0, 0);

              const coincide = diaIndividual.getTime() === fechaVerificar.getTime();
              console.log('🔍 [getPermisosDelDia] Comparando:', diaIndividual.toDateString(), 'vs', fechaVerificar.toDateString(), '=', coincide);
              return coincide;
            });
          }

          // Si no tiene días individuales, usar el rango de fechas (comportamiento original)
          const fechaInicio = new Date(solicitud.fechaInicio);
          const fechaFin = new Date(solicitud.fechaFin);

          // Normalizar fechas para comparación (solo día, mes, año)
          fechaInicio.setHours(0, 0, 0, 0);
          fechaFin.setHours(23, 59, 59, 999);

          console.log('🔍 [getPermisosDelDia] Verificando rango para solicitud:', solicitud.folio, 'desde', fechaInicio.toDateString(), 'hasta', fechaFin.toDateString());

          return fecha >= fechaInicio && fecha <= fechaFin;
        });

      console.log('✅ [getPermisosDelDia] Encontrados:', permisos.length, 'permisos para', fecha.toDateString());

      return permisos;
    } catch (error) {
      console.error('❌ [getPermisosDelDia] Error:', error);
      return [];
    }
  }

  /**
   * Obtiene información resumida de permisos por usuario para un día específico
   * Útil para mostrar en la tabla de asistencias
   */
  async getResumenPermisosDelDia(fecha: Date): Promise<Map<string, {
    tipo: string;
    esMedioDia: boolean;
    horaInicio?: string;
    horaFin?: string;
    motivo: string;
    folio: string;
    color: string;
  }>> {
    try {
      const permisos = await this.getPermisosDelDia(fecha);
      const resumen = new Map();

      permisos.forEach(permiso => {
        const config = CONFIGURACION_TIPOS_SOLICITUD[permiso.tipo];
        const esMedioDia = permiso.esMedioDia || false;

        // Función auxiliar para convertir timestamp a string de hora
        const formatHora = (timestamp: any): string | undefined => {
          if (!timestamp) return undefined;
          try {
            // Si es un Timestamp de Firestore
            if (timestamp.toDate && typeof timestamp.toDate === 'function') {
              return dayjs(timestamp.toDate()).format('HH:mm');
            }
            // Si ya es un Date o string válido
            return dayjs(timestamp).format('HH:mm');
          } catch (error) {
            console.error('Error al formatear hora:', error);
            return undefined;
          }
        };

        resumen.set(permiso.empleadoId, {
          tipo: config.nombre,
          esMedioDia,
          horaInicio: formatHora(permiso.horaInicio),
          horaFin: formatHora(permiso.horaFin),
          motivo: permiso.motivo,
          folio: permiso.folio,
          color: config.color
        });
      });

      return resumen;
    } catch (error) {
      console.error('❌ [getResumenPermisosDelDia] Error:', error);
      return new Map();
    }
  }

  /**
   * Obtiene solicitudes relacionadas a un aprobador, filtrando por estado del ítem en el flujo
   * Permite construir historiales de: Aprobadas por mí, Rechazadas por mí, Pendientes (mi turno), Vistas
   */
  async getSolicitudesPorAprobador(
    aprobadorId: string,
    opciones?: { estadoItem?: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO'; soloVistas?: boolean; limite?: number; sinVentanaTiempo?: boolean; fechaDesde?: Date; estadoSolicitud?: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CANCELADA' }
  ): Promise<SolicitudVacacionPermiso[]> {
    try {
      const limite = opciones?.limite ?? 200;

      // Ventana de tiempo: por defecto, últimos 12 meses para evitar traer todo el historial.
      // Para dashboards administrativos (RRHH) se puede desactivar con sinVentanaTiempo.
      const ahora = new Date();
      const hace12Meses = new Date(ahora.getFullYear(), ahora.getMonth() - 12, ahora.getDate());

      const debeFiltrarPorFecha = !opciones?.sinVentanaTiempo;
      const fechaDesde = opciones?.fechaDesde ?? hace12Meses;

      const queryParts: any[] = [
        collection(db, 'solicitudesVacacionesPermisos'),
        ...(opciones?.estadoSolicitud ? [where('estado', '==', opciones.estadoSolicitud)] : []),
        ...(debeFiltrarPorFecha ? [where('fechaSolicitud', '>=', fechaDesde)] : []),
        orderBy('fechaSolicitud', 'desc'),
        ...(opciones?.limite ? [limit(limite * 2)] : [])
      ];

      const baseQuery = query(...(queryParts as [any, ...any[]]));

      const querySnapshot = await getDocs(baseQuery);

      let solicitudes = querySnapshot.docs.map(doc => {
        const data = doc.data() as DocumentData;
        return {
          id: doc.id,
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

      // Filtrar a solo solicitudes donde el aprobador existe en el flujo
      solicitudes = solicitudes.filter(s => s.flujoAprobacion?.some(i => i.aprobadorId === aprobadorId));

      // Filtrar por estado del ítem si se solicita
      if (opciones?.estadoItem) {
        solicitudes = solicitudes.filter(s => s.flujoAprobacion.some(i => i.aprobadorId === aprobadorId && i.estado === opciones.estadoItem));
      }

      // Filtrar por "vistas" (tiene fechaVisto, sigue PENDIENTE)
      if (opciones?.soloVistas) {
        solicitudes = solicitudes.filter(s => s.flujoAprobacion.some(i => i.aprobadorId === aprobadorId && i.estado === 'PENDIENTE' && !!i.fechaVisto));
      }

      // Limitar resultados en memoria por seguridad adicional
      return opciones?.limite ? solicitudes.slice(0, limite) : solicitudes;
    } catch (error) {
      console.error('Error al obtener solicitudes por aprobador:', error);
      throw error;
    }
  }

  /**
   * Valida si una solicitud es válida antes de crearla
   */
  async validarSolicitud(
    userId: string,
    tipo: TipoSolicitud,
    fechaInicio: Date,
    fechaFin: Date,
    diasIndividuales?: Date[],
    esMedioDiaNuevo?: boolean,
    tipoMedioDiaNuevo?: 'MAÑANA' | 'TARDE',
    excepcionAnticipacion?: boolean,
    justificacionExcepcion?: string,
    solicitanteId?: string
  ): Promise<{ esValida: boolean; errores: string[]; advertencias: string[] }> {
    try {
      const errores: string[] = [];
      const advertencias: string[] = [];
      const config = CONFIGURACION_TIPOS_SOLICITUD[tipo];

      // Validar fechas
      const hoy = new Date();
      hoy.setHours(0, 0, 0, 0); // Resetear horas para comparar solo fechas

      const fechaInicioSinHoras = new Date(fechaInicio);
      fechaInicioSinHoras.setHours(0, 0, 0, 0);

      if (tipo === 'VACACIONES') {
        const creadorId = solicitanteId || userId;
        const creadorEsRRHH = await this.esUsuarioRRHHOAdmin(creadorId);
        const bypassAnticipacion = creadorEsRRHH && excepcionAnticipacion === true;
        if (bypassAnticipacion && !justificacionExcepcion?.trim()) {
          errores.push('Para usar excepción por urgencia, la justificación es obligatoria');
        }

        const minInicio = new Date(hoy);
        minInicio.setDate(minInicio.getDate() + 7);
        if (!bypassAnticipacion && fechaInicioSinHoras < minInicio) {
          errores.push('Las solicitudes de vacaciones deben realizarse con al menos 7 días de anticipación');
        }

        const valDias = await this.validarDiasLaborablesVacaciones(userId, fechaInicio, fechaFin, diasIndividuales);
        if (!valDias.ok) {
          errores.push('Las vacaciones solo se pueden solicitar en días laborables (según tu horario)');
        }
      }

      // Permitir fechas pasadas para solicitudes retroactivas (ej: enfermedad)
      // if (fechaInicioSinHoras < hoy) {
      //   errores.push('La fecha de inicio no puede ser anterior a hoy');
      // }

      if (fechaFin < fechaInicio) {
        errores.push('La fecha de fin no puede ser anterior a la fecha de inicio');
      }

      const diasSolicitados = await this.calcularDiasHabiles(fechaInicio, fechaFin, false, userId, diasIndividuales);

      // Validar días máximos
      if (config.diasMaximos && diasSolicitados > config.diasMaximos) {
        errores.push(`El máximo de días para ${config.nombre} es ${config.diasMaximos}`);
      }

      // Para vacaciones, validar días disponibles
      if (tipo === 'VACACIONES') {
        try {
          const desglose = await this.calcularDesgloseVacaciones(userId, diasSolicitados);
          if (!desglose.esValido) {
            // Si hay error, ejecutar diagnóstico para más información
            const diagnostico = await this.diagnosticarConfiguracionVacaciones(userId);

            let errorDetallado = desglose.error || 'No tienes suficientes días de vacaciones';

            if (diagnostico.errores.length > 0) {
              errorDetallado += '. Problemas detectados: ' + diagnostico.errores.join(', ');
            }

            errores.push(errorDetallado);
          } else if (desglose.diasVencidosUtilizados > 0) {
            advertencias.push(`Se utilizarán ${desglose.diasVencidosUtilizados} días vencidos y ${desglose.diasDisponiblesUtilizados} días disponibles`);
          }
        } catch (error) {
          console.error(`❌ [VALIDACION] Error al validar vacaciones para ${userId}:`, error);
          errores.push(`Error al verificar días de vacaciones: ${(error as Error)?.message}`);
        }
      }

      // Verificar solapamientos
      const solapamientos = await this.verificarSolapamientos(
        userId,
        fechaInicio,
        fechaFin,
        tipo,            
        diasIndividuales, 
        esMedioDiaNuevo,
        tipoMedioDiaNuevo
      );
      if (solapamientos.length > 0) {
        errores.push('Ya tienes solicitudes aprobadas que se solapan con estas fechas');
      }

      return {
        esValida: errores.length === 0,
        errores,
        advertencias
      };
    } catch (error) {
      console.error('Error al validar solicitud:', error);
      throw error;
    }
  }

  // ===== VACACIONES SEMANALES =====

  /**
   * Función de debug para verificar todas las solicitudes de vacaciones
   */
  async debugTodasLasSolicitudes(): Promise<void> {
    try {
      console.log(`🔍 [DEBUG] Verificando todas las solicitudes de vacaciones...`);

      const todasQuery = query(
        collection(db, 'solicitudesVacacionesPermisos'),
        where('tipo', '==', 'VACACIONES')
      );

      const snapshot = await getDocs(todasQuery);
      console.log(`🔍 [DEBUG] Total de solicitudes de vacaciones:`, snapshot.size);

      snapshot.docs.forEach((doc, index) => {
        const data = doc.data();
        console.log(`🔍 [DEBUG] Solicitud ${index + 1}:`, {
          id: doc.id,
          empleadoNombre: data.empleadoNombre,
          empleadoId: data.empleadoId,
          tipo: data.tipo,
          estado: data.estado,
          fechaInicio: data.fechaInicio?.toDate?.() || data.fechaInicio,
          fechaFin: data.fechaFin?.toDate?.() || data.fechaFin,
          diasSolicitados: data.diasSolicitados,
          fechaCreacion: data.fechaCreacion?.toDate?.() || data.fechaCreacion
        });
      });

      // Verificar solicitudes aprobadas específicamente
      const aprobadasQuery = query(
        collection(db, 'solicitudesVacacionesPermisos'),
        where('tipo', '==', 'VACACIONES'),
        where('estado', '==', 'APROBADA')
      );

      const aprobadasSnapshot = await getDocs(aprobadasQuery);
      console.log(`✅ [DEBUG] Solicitudes APROBADAS:`, aprobadasSnapshot.size);

    } catch (error) {
      console.error(`❌ [DEBUG] Error al verificar solicitudes:`, error);
    }
  }

  /**
   * Obtiene todas las vacaciones aprobadas para la semana actual
   */
  async getVacacionesSemanaActual(): Promise<{
    empleados: Array<{
      usuario: any;
      solicitud: SolicitudVacacionPermiso;
      diasEnSemana: Date[];
    }>;
    fechaInicio: Date;
    fechaFin: Date;
  }> {
    try {
      const hoy = new Date();
      const inicioSemana = this.getInicioSemana(hoy);
      const finSemana = this.getFinSemana(inicioSemana);

      console.log(`📅 [SEMANA] Obteniendo vacaciones del ${inicioSemana.toDateString()} al ${finSemana.toDateString()}`);

      return await this.getVacacionesPorRango(inicioSemana, finSemana);
    } catch (error) {
      console.error('❌ [SEMANA] Error al obtener vacaciones de la semana:', error);
      throw error;
    }
  }

  /**
   * Obtiene vacaciones para un rango de fechas específico
   */
  async getVacacionesPorRango(fechaInicio: Date, fechaFin: Date): Promise<{
    empleados: Array<{
      usuario: any;
      solicitud: SolicitudVacacionPermiso;
      diasEnSemana: Date[];
    }>;
    fechaInicio: Date;
    fechaFin: Date;
  }> {
    try {
      console.log(`🔍 [DEBUG SEMANA] Buscando vacaciones entre:`, {
        fechaInicio: fechaInicio.toISOString(),
        fechaFin: fechaFin.toISOString(),
        fechaInicioLocal: fechaInicio.toDateString(),
        fechaFinLocal: fechaFin.toDateString()
      });

      // Obtener todas las solicitudes aprobadas que se solapan con el rango (todos los tipos)
      const solicitudesQuery = query(
        collection(db, 'solicitudesVacacionesPermisos'),
        where('estado', '==', 'APROBADA'),
        where('fechaInicio', '<=', fechaFin),
        where('fechaFin', '>=', fechaInicio)
      );

      console.log(`🔍 [DEBUG SEMANA] Query construido, ejecutando...`);
      const solicitudesSnapshot = await getDocs(solicitudesQuery);
      console.log(`🔍 [DEBUG SEMANA] Documentos encontrados:`, solicitudesSnapshot.size);

      const empleadosDeVacaciones: Array<{
        usuario: any;
        solicitud: SolicitudVacacionPermiso;
        diasEnSemana: Date[];
      }> = [];

      // Debug: Mostrar todas las solicitudes encontradas
      solicitudesSnapshot.docs.forEach((doc, index) => {
        const data = doc.data();
        console.log(`🔍 [DEBUG SEMANA] Solicitud ${index + 1}:`, {
          id: doc.id,
          empleadoNombre: data.empleadoNombre,
          tipo: data.tipo,
          estado: data.estado,
          fechaInicio: data.fechaInicio?.toDate?.() || data.fechaInicio,
          fechaFin: data.fechaFin?.toDate?.() || data.fechaFin,
          diasSolicitados: data.diasSolicitados
        });
      });

      for (const doc of solicitudesSnapshot.docs) {
        const solicitud = { id: doc.id, ...doc.data() } as SolicitudVacacionPermiso;

        console.log(`🔍 [DEBUG SEMANA] Procesando solicitud:`, {
          id: solicitud.id,
          empleadoId: solicitud.empleadoId,
          empleadoNombre: solicitud.empleadoNombre
        });

        // Obtener datos del usuario
        const usuario = await this.getUserData(solicitud.empleadoId);

        if (usuario) {
          console.log(`✅ [DEBUG SEMANA] Usuario encontrado:`, {
            id: usuario.id,
            nombre: usuario.nombre,
            apellido: usuario.apellido
          });

          // Calcular qué días de la solicitud caen en el rango
          const diasEnRango = this.calcularDiasEnRango(
            solicitud.fechaInicio,
            solicitud.fechaFin,
            fechaInicio,
            fechaFin,
            solicitud.diasIndividuales // Pasar días individuales si existen
          );

          console.log(`📅 [DEBUG SEMANA] Días en rango calculados:`, {
            solicitudInicio: solicitud.fechaInicio,
            solicitudFin: solicitud.fechaFin,
            rangoInicio: fechaInicio,
            rangoFin: fechaFin,
            diasEnRango: diasEnRango.length,
            dias: diasEnRango.map(d => d.toDateString())
          });

          if (diasEnRango.length > 0) {
            empleadosDeVacaciones.push({
              usuario,
              solicitud,
              diasEnSemana: diasEnRango
            });
            console.log(`✅ [DEBUG SEMANA] Empleado agregado a la lista`);
          } else {
            console.log(`⚠️ [DEBUG SEMANA] No hay días en el rango para este empleado`);
          }
        } else {
          console.log(`❌ [DEBUG SEMANA] Usuario no encontrado para empleadoId:`, solicitud.empleadoId);
        }
      }

      console.log(`🏖️ [SEMANA] Encontrados ${empleadosDeVacaciones.length} empleados de vacaciones`);

      return {
        empleados: empleadosDeVacaciones,
        fechaInicio,
        fechaFin
      };
    } catch (error) {
      console.error('❌ [SEMANA] Error al obtener vacaciones por rango:', error);
      throw error;
    }
  }

  /**
   * Obtiene el inicio de la semana (lunes)
   */
  private getInicioSemana(fecha: Date): Date {
    const dia = fecha.getDay();
    const diff = fecha.getDate() - dia + (dia === 0 ? -6 : 1); // Ajustar para que lunes sea el primer día
    const inicioSemana = new Date(fecha.setDate(diff));
    inicioSemana.setHours(0, 0, 0, 0);
    return inicioSemana;
  }

  /**
   * Obtiene el fin de la semana (domingo)
   */
  private getFinSemana(inicioSemana: Date): Date {
    const finSemana = new Date(inicioSemana);
    finSemana.setDate(inicioSemana.getDate() + 6);
    finSemana.setHours(23, 59, 59, 999);
    return finSemana;
  }

  /**
   * Calcula qué días de una solicitud caen dentro de un rango
   * Si la solicitud tiene días individuales, solo retorna esos días que caen en el rango
   * Si no tiene días individuales, retorna todos los días del rango continuo
   */
  private calcularDiasEnRango(
    solicitudInicio: any,
    solicitudFin: any,
    rangoInicio: Date,
    rangoFin: Date,
    diasIndividuales?: any[]
  ): Date[] {
    const dias: Date[] = [];

    // Si tiene días individuales, usar solo esos días
    if (diasIndividuales && diasIndividuales.length > 0) {
      console.log(`🔍 [DEBUG DIAS] Solicitud con días individuales:`, diasIndividuales.length);

      for (const diaIndividual of diasIndividuales) {
        // Convertir a Date
        let fecha: Date;
        if (diaIndividual && typeof (diaIndividual as any).toDate === 'function') {
          fecha = (diaIndividual as any).toDate();
        } else if (diaIndividual instanceof Date) {
          fecha = diaIndividual;
        } else {
          fecha = new Date(diaIndividual);
        }

        // Normalizar a medianoche para comparación
        fecha.setHours(0, 0, 0, 0);
        const rangoInicioNorm = new Date(rangoInicio);
        rangoInicioNorm.setHours(0, 0, 0, 0);
        const rangoFinNorm = new Date(rangoFin);
        rangoFinNorm.setHours(23, 59, 59, 999);

        // Verificar si el día individual cae en el rango
        if (fecha >= rangoInicioNorm && fecha <= rangoFinNorm) {
          dias.push(new Date(fecha));
          console.log(`✅ [DEBUG DIAS] Día individual en rango:`, fecha.toDateString());
        }
      }

      console.log(`🔍 [DEBUG DIAS] Días individuales en rango:`, dias.map(d => d.toDateString()));
      return dias;
    }

    // Si NO tiene días individuales, usar lógica de rango continuo
    console.log(`🔍 [DEBUG DIAS] Solicitud de rango continuo`);

    // Convertir a Date si son timestamps de Firestore
    let inicio: Date;
    let fin: Date;

    if (solicitudInicio && typeof (solicitudInicio as any).toDate === 'function') {
      inicio = (solicitudInicio as any).toDate();
    } else if (solicitudInicio instanceof Date) {
      inicio = solicitudInicio;
    } else {
      inicio = new Date(solicitudInicio);
    }

    if (solicitudFin && typeof (solicitudFin as any).toDate === 'function') {
      fin = (solicitudFin as any).toDate();
    } else if (solicitudFin instanceof Date) {
      fin = solicitudFin;
    } else {
      fin = new Date(solicitudFin);
    }

    console.log(`🔍 [DEBUG DIAS] Calculando días en rango:`, {
      solicitudInicio: inicio.toDateString(),
      solicitudFin: fin.toDateString(),
      rangoInicio: rangoInicio.toDateString(),
      rangoFin: rangoFin.toDateString()
    });

    const fechaActual = new Date(Math.max(inicio.getTime(), rangoInicio.getTime()));
    const fechaLimite = new Date(Math.min(fin.getTime(), rangoFin.getTime()));

    console.log(`🔍 [DEBUG DIAS] Fechas calculadas:`, {
      fechaActual: fechaActual.toDateString(),
      fechaLimite: fechaLimite.toDateString(),
      esValido: fechaActual <= fechaLimite
    });

    while (fechaActual <= fechaLimite) {
      dias.push(new Date(fechaActual));
      fechaActual.setDate(fechaActual.getDate() + 1);
    }

    console.log(`🔍 [DEBUG DIAS] Días calculados:`, dias.map(d => d.toDateString()));

    return dias;
  }

  /**
   * Obtiene datos básicos de un usuario
   */
  private async getUserData(userId: string): Promise<any> {
    try {
      const userDoc = await getDoc(doc(db, 'usuarios', userId));
      if (userDoc.exists()) {
        return { id: userDoc.id, ...userDoc.data() };
      }
      return null;
    } catch (error) {
      console.error(`Error al obtener datos del usuario ${userId}:`, error);
      return null;
    }
  }

  // ===== MÉTODOS DE DIAGNÓSTICO =====

  /**
   * Diagnostica problemas de configuración de vacaciones para un usuario
   */
  async diagnosticarConfiguracionVacaciones(userId: string): Promise<{
    tieneConfiguracion: boolean;
    tieneHistorial: boolean;
    diasDisponibles: number;
    diasVencidos: number;
    errores: string[];
    advertencias: string[];
  }> {
    const errores: string[] = [];
    const advertencias: string[] = [];

    try {
      console.log(`🔍 [DIAGNOSTICO] Iniciando diagnóstico para usuario: ${userId}`);

      // Verificar configuración
      const configuracion = await vacationService.getConfiguracionVacaciones(userId);
      const tieneConfiguracion = !!configuracion;

      if (!tieneConfiguracion) {
        errores.push('El usuario no tiene configuración de vacaciones en Firestore');
        errores.push('Ruta esperada: usuarios/{userId}/vacaciones/datos');
      }

      // Verificar historial
      const historial = await vacationService.getHistorialVacaciones(userId);
      const tieneHistorial = !!historial;

      if (!tieneHistorial) {
        advertencias.push('El usuario no tiene historial de vacaciones');
      }

      // Calcular días disponibles y vencidos
      let diasDisponibles = 0;
      let diasVencidos = 0;

      try {
        diasDisponibles = await vacationService.calcularVacacionesDisponibles(userId);
      } catch (error) {
        errores.push(`Error al calcular días disponibles: ${(error as Error)?.message}`);
      }

      try {
        diasVencidos = await this.calcularDiasVencidos(userId);
      } catch (error) {
        errores.push(`Error al calcular días vencidos: ${(error as Error)?.message}`);
      }

      // Validaciones adicionales
      if (tieneConfiguracion && configuracion) {
        if (!configuracion.fechaIngreso) {
          errores.push('La configuración no tiene fecha de ingreso');
        }

        if (configuracion.fechaIngreso && new Date(configuracion.fechaIngreso) > new Date()) {
          advertencias.push('La fecha de ingreso es futura');
        }
      }

      const resultado = {
        tieneConfiguracion,
        tieneHistorial,
        diasDisponibles,
        diasVencidos,
        errores,
        advertencias
      };

      console.log(`📊 [DIAGNOSTICO] Resultado para ${userId}:`, resultado);

      return resultado;
    } catch (error) {
      console.error(`❌ [DIAGNOSTICO] Error en diagnóstico para ${userId}:`, error);
      errores.push(`Error general en diagnóstico: ${(error as Error)?.message}`);

      return {
        tieneConfiguracion: false,
        tieneHistorial: false,
        diasDisponibles: 0,
        diasVencidos: 0,
        errores,
        advertencias
      };
    }
  }

  // ===== MÉTODOS AUXILIARES =====

  private async calcularDiasHabiles(fechaInicio: Date, fechaFin: Date, esMedioDia?: boolean, userId?: string, diasIndividuales?: Date[]): Promise<number> {
    // Si tenemos días individuales, calcular solo esos días
    if (diasIndividuales && diasIndividuales.length > 0) {
      console.log('🔢 [CALC] Calculando días individuales:', diasIndividuales.map(d => d.toDateString()));

      let diasHabiles = 0;

      // Si tenemos userId, obtener sus horarios para cálculo preciso
      let horariosUsuario: any[] = [];
      if (userId) {
        try {
          horariosUsuario = await this.getHorarioUsuario(userId);
        } catch (error) {
          console.warn('No se pudieron cargar horarios del usuario, usando cálculo estándar');
        }
      }

      // Contar solo los días individuales seleccionados
      for (const fecha of diasIndividuales) {
        if (isMexicoOfficialHoliday(fecha)) continue;
        const diaSemana = fecha.getDay();
        const nombreDia = this.getDayName(diaSemana);

        // Si tenemos horarios del usuario, verificar si trabaja ese día
        if (horariosUsuario.length > 0) {
          const trabajaEsteDia = horariosUsuario.some(horario =>
            horario.diaSemana === nombreDia
          );
          if (trabajaEsteDia) {
            diasHabiles++;
          }
        } else {
          // Cálculo estándar: excluir sábado (6) y domingo (0)
          if (diaSemana !== 0 && diaSemana !== 6) {
            diasHabiles++;
          }
        }
      }

      console.log('🔢 [CALC] Días hábiles calculados (individuales):', diasHabiles);
      return diasHabiles;
    }

    // Lógica original para rangos de fechas
    let diasHabiles = 0;
    const fecha = new Date(fechaInicio);

    // Si tenemos userId, obtener sus horarios para cálculo preciso
    let horariosUsuario: any[] = [];
    if (userId) {
      try {
        horariosUsuario = await this.getHorarioUsuario(userId);
      } catch (error) {
        console.warn('No se pudieron cargar horarios del usuario, usando cálculo estándar');
      }
    }

    // Para medio día, necesitamos calcular basado en las horas del día específico
    if (esMedioDia && horariosUsuario.length > 0) {
      if (isMexicoOfficialHoliday(fechaInicio)) return 0;
      const diaSemana = fechaInicio.getDay();
      const nombreDia = this.getDayName(diaSemana);

      // Buscar el horario específico para este día
      const horarioDia = horariosUsuario.find(horario =>
        horario.diaSemana === nombreDia
      );

      if (horarioDia) {
        // Para medio día, siempre es 0.5 del día laboral independientemente de las horas
        // Ya sea sábado (9-2 = 5 horas) o día normal (9-6 = 8 horas)
        return 0.5;
      }

      // Si no encontramos horario específico, usar 0.5 por defecto
      return 0.5;
    }

    // Para días completos, calcular normalmente
    while (fecha <= fechaFin) {
      if (isMexicoOfficialHoliday(fecha)) {
        fecha.setDate(fecha.getDate() + 1);
        continue;
      }
      const diaSemana = fecha.getDay();
      const nombreDia = this.getDayName(diaSemana);

      // Si tenemos horarios del usuario, verificar si trabaja ese día
      if (horariosUsuario.length > 0) {
        const trabajaEsteDia = horariosUsuario.some(horario =>
          horario.diaSemana === nombreDia
        );
        if (trabajaEsteDia) {
          diasHabiles++;
        }
      } else {
        // Cálculo estándar: excluir sábado (6) y domingo (0)
        if (diaSemana !== 0 && diaSemana !== 6) {
          diasHabiles++;
        }
      }

      fecha.setDate(fecha.getDate() + 1);
    }

    return diasHabiles;
  }


  private getDayName(dayNumber: number): string {
    const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    return days[dayNumber];
  }

  private async calcularFechasHabiles(fechaInicio: Date, fechaFin: Date, userId?: string): Promise<Date[]> {
    const fechas: Date[] = [];
    const fecha = new Date(fechaInicio);

    // Si tenemos userId, obtener sus horarios para cálculo preciso
    let horariosUsuario: any[] = [];
    if (userId) {
      try {
        horariosUsuario = await this.getHorarioUsuario(userId);
      } catch (error) {
        console.warn('No se pudieron cargar horarios del usuario, usando cálculo estándar');
      }
    }

    while (fecha <= fechaFin) {
      if (isMexicoOfficialHoliday(fecha)) {
        fecha.setDate(fecha.getDate() + 1);
        continue;
      }
      const diaSemana = fecha.getDay();
      const nombreDia = this.getDayName(diaSemana);

      // Si tenemos horarios del usuario, verificar si trabaja ese día
      if (horariosUsuario.length > 0) {
        const trabajaEsteDia = horariosUsuario.some(horario =>
          horario.diaSemana === nombreDia
        );
        if (trabajaEsteDia) {
          fechas.push(new Date(fecha));
        }
      } else {
        // Cálculo estándar: no incluir sábados y domingos
        if (diaSemana !== 0 && diaSemana !== 6) {
          fechas.push(new Date(fecha));
        }
      }

      fecha.setDate(fecha.getDate() + 1);
    }

    return fechas;
  }

  // Método público para obtener días hábiles entre dos fechas según el horario del usuario
  async obtenerDiasHabilesEntreFechas(userId: string, fechaInicio: Date, fechaFin: Date): Promise<Date[]> {
    return this.calcularFechasHabiles(fechaInicio, fechaFin, userId);
  }

  private async calcularPeriodosAfectados(fechaInicio: Date, fechaFin: Date, userId?: string): Promise<Array<{ año: number, diasUtilizados: number }>> {
    const periodos: Array<{ año: number, diasUtilizados: number }> = [];

    // Ensure dates are properly converted to Date objects
    const fechaInicioDate = fechaInicio instanceof Date ? fechaInicio : new Date(fechaInicio);
    const fechaFinDate = fechaFin instanceof Date ? fechaFin : new Date(fechaFin);

    const añoInicio = fechaInicioDate.getFullYear();
    const añoFin = fechaFinDate.getFullYear();

    if (añoInicio === añoFin) {
      const dias = await this.calcularDiasHabiles(fechaInicioDate, fechaFinDate, false, userId);
      periodos.push({ año: añoInicio, diasUtilizados: dias });
    } else {
      // Si cruza años, dividir por períodos
      const finAñoInicio = new Date(añoInicio, 11, 31);
      const inicioAñoFin = new Date(añoFin, 0, 1);

      const diasAñoInicio = await this.calcularDiasHabiles(fechaInicioDate, finAñoInicio, false, userId);
      const diasAñoFin = await this.calcularDiasHabiles(inicioAñoFin, fechaFinDate, false, userId);

      periodos.push({ año: añoInicio, diasUtilizados: diasAñoInicio });
      periodos.push({ año: añoFin, diasUtilizados: diasAñoFin });
    }

    return periodos;
  }

  private async calcularDiasVencidos(userId: string): Promise<number> {
    try {
      console.log(`🔍 [VENCIDOS] Calculando días vencidos para usuario: ${userId}`);
      const configuracion = await vacationService.getConfiguracionVacaciones(userId);

      const diasVencidos = configuracion?.diasVencidos || 0;
      console.log(`📊 [VENCIDOS] Días vencidos obtenidos:`, {
        userId,
        tieneConfiguracion: !!configuracion,
        diasVencidos
      });

      return diasVencidos;
    } catch (error) {
      console.error(`❌ [VENCIDOS] Error al calcular días vencidos para ${userId}:`, error);
      return 0;
    }
  }

  private calcularProximoVencimiento(periodos: any[]): Date | undefined {
    const ahora = new Date();
    const proximosPeriodos = periodos
      .filter(p => {
        const fechaVencimiento = p.fechaVencimiento instanceof Date ? p.fechaVencimiento : new Date(p.fechaVencimiento);
        return fechaVencimiento > ahora;
      })
      .sort((a, b) => {
        const fechaA = a.fechaVencimiento instanceof Date ? a.fechaVencimiento : new Date(a.fechaVencimiento);
        const fechaB = b.fechaVencimiento instanceof Date ? b.fechaVencimiento : new Date(b.fechaVencimiento);
        return fechaA.getTime() - fechaB.getTime();
      });

    if (proximosPeriodos.length > 0) {
      const proximoPeriodo = proximosPeriodos[0];
      return proximoPeriodo.fechaVencimiento instanceof Date
        ? proximoPeriodo.fechaVencimiento
        : new Date(proximoPeriodo.fechaVencimiento);
    }

    return undefined;
  }

  private calcularPlazoMaximo(dias: number): Date {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + dias);
    return fecha;
  }

  private async verificarSolapamientos(
    userId: string,
    fechaInicio: Date,
    fechaFin: Date,
    tipoNuevo: TipoSolicitud,
    diasIndividualesNuevos?: Date[],
    esMedioDiaNuevo?: boolean,
    tipoMedioDiaNuevo?: 'MAÑANA' | 'TARDE'
  ): Promise<SolicitudVacacionPermiso[]> {
    try {
      // Si la nueva solicitud es una comisión, permitir siempre (no se considera solapamiento)
      if (tipoNuevo === 'COMISION') {
        return [];
      }

      const esMismoDia = (a: Date, b: Date) => {
        const da = new Date(a);
        const db = new Date(b);
        da.setHours(0, 0, 0, 0);
        db.setHours(0, 0, 0, 0);
        return da.getTime() === db.getTime();
      };

      const esMedioDiaComplementario = (solicitudExistente: SolicitudVacacionPermiso, fecha: Date): boolean => {
        if (!esMedioDiaNuevo || !tipoMedioDiaNuevo) return false;
        if (!solicitudExistente.esMedioDia || !solicitudExistente.tipoMedioDia) return false;
        // Solo aplica cuando es el mismo día (medio día no puede abarcar rangos)
        if (!esMismoDia(fechaInicio, fechaFin)) return false;
        if (!esMismoDia(solicitudExistente.fechaInicio, solicitudExistente.fechaFin)) return false;
        if (!esMismoDia(fecha, solicitudExistente.fechaInicio)) return false;

        return (
          (tipoMedioDiaNuevo === 'MAÑANA' && solicitudExistente.tipoMedioDia === 'TARDE') ||
          (tipoMedioDiaNuevo === 'TARDE' && solicitudExistente.tipoMedioDia === 'MAÑANA')
        );
      };

      const solicitudes = await this.getSolicitudesUsuario(userId, { estado: 'APROBADA' });

      return solicitudes.filter(solicitud => {
        // Si la solicitud existente tiene días individuales, verificar solapamiento específico
        if (solicitud.diasIndividuales && solicitud.diasIndividuales.length > 0) {
          const diasExistentes = solicitud.diasIndividuales.map(dia => {
            // Convertir a Date si es Timestamp de Firestore
            const fecha = dia instanceof Date ? dia : (dia as any).toDate();
            fecha.setHours(0, 0, 0, 0);
            return fecha;
          });

          // Si la nueva solicitud también tiene días individuales, comparar día por día
          if (diasIndividualesNuevos && diasIndividualesNuevos.length > 0) {
            const diasNuevos = diasIndividualesNuevos.map(dia => {
              const fecha = new Date(dia);
              fecha.setHours(0, 0, 0, 0);
              return fecha;
            });

            // Verificar si hay días que coinciden exactamente
            return diasExistentes.some(diaExistente => {
              return diasNuevos.some(diaNuevo => {
                if (diaExistente.getTime() !== diaNuevo.getTime()) return false;
                // Excepción: permitir medio día complementario el mismo día
                if (esMedioDiaComplementario(solicitud, diaNuevo)) return false;
                return true;
              });
            });
          } else {
            // Nueva solicitud es un rango, verificar si algún día individual cae en el rango
            const inicioSinHoras = new Date(fechaInicio);
            inicioSinHoras.setHours(0, 0, 0, 0);
            const finSinHoras = new Date(fechaFin);
            finSinHoras.setHours(0, 0, 0, 0);

            const hayCoincidencia = diasExistentes.some(diaExistente => {
              if (!(diaExistente >= inicioSinHoras && diaExistente <= finSinHoras)) return false;
              // Excepción: permitir medio día complementario el mismo día
              if (esMedioDiaComplementario(solicitud, diaExistente)) return false;
              return true;
            });

            return hayCoincidencia;
          }
        } else {
          // Solicitud existente es un rango continuo
          if (diasIndividualesNuevos && diasIndividualesNuevos.length > 0) {
            // Nueva solicitud tiene días individuales, verificar si alguno cae en el rango existente
            const inicioExistente = new Date(solicitud.fechaInicio);
            inicioExistente.setHours(0, 0, 0, 0);
            const finExistente = new Date(solicitud.fechaFin);
            finExistente.setHours(0, 0, 0, 0);

            return diasIndividualesNuevos.some(diaNuevo => {
              const fecha = new Date(diaNuevo);
              fecha.setHours(0, 0, 0, 0);
              if (!(fecha >= inicioExistente && fecha <= finExistente)) return false;
              // Excepción: permitir medio día complementario el mismo día
              if (esMedioDiaComplementario(solicitud, fecha)) return false;
              return true;
            });
          } else {
            // Ambas son rangos continuos - usar lógica original, con excepción para medio día complementario
            const solapaFechas =
              (fechaInicio <= solicitud.fechaFin && fechaFin >= solicitud.fechaInicio) ||
              (solicitud.fechaInicio <= fechaFin && solicitud.fechaFin >= fechaInicio);

            if (!solapaFechas) return false;

            // Excepción: permitir dos medios días el mismo día si son MAÑANA y TARDE
            if (esMedioDiaComplementario(solicitud, fechaInicio)) {
              return false;
            }

            return true;
          }
        }
      });
    } catch (error) {
      console.error('Error al verificar solapamientos:', error);
      return [];
    }
  }

  /**
   * Actualizar la documentación de una solicitud existente
   */
  async actualizarDocumentacionSolicitud(solicitudId: string, documentacionUrls: string[]): Promise<void> {
    try {
      console.log(`📄 [DOCUMENTACION] Actualizando documentación para solicitud ${solicitudId}:`, documentacionUrls);

      const solicitudRef = doc(db, 'solicitudesVacacionesPermisos', solicitudId);

      await updateDoc(solicitudRef, {
        documentacion: documentacionUrls,
        fechaActualizacion: new Date()
      });

      console.log(`✅ [DOCUMENTACION] Documentación actualizada exitosamente para solicitud ${solicitudId}`);

      // Agregar entrada al historial
      const historialEntry = {
        fecha: new Date(),
        accion: 'DOCUMENTACION_ACTUALIZADA',
        usuario: auth.currentUser?.uid || 'sistema',
        usuarioNombre: auth.currentUser?.displayName || auth.currentUser?.email || 'Usuario',
        comentario: `Documentación actualizada: ${documentacionUrls.length} archivo(s)`
      };

      await updateDoc(solicitudRef, {
        historial: arrayUnion(historialEntry)
      });

    } catch (error) {
      console.error(`❌ [DOCUMENTACION] Error al actualizar documentación para solicitud ${solicitudId}:`, error);
      throw new Error(`Error al actualizar documentación: ${(error as Error)?.message}`);
    }
  }
}

// Exportar instancia singleton
export const solicitudVacacionesPermisosService = new SolicitudVacacionesPermisosService();

// Función utilitaria para administradores - disponible en consola del navegador
// Uso: await window.diagnosticarVacacionesUsuario('userId')
if (typeof window !== 'undefined') {
  (window as any).diagnosticarVacacionesUsuario = async (userId: string) => {
    try {
      console.log(`🔍 Iniciando diagnóstico completo para usuario: ${userId}`);

      const diagnostico = await solicitudVacacionesPermisosService.diagnosticarConfiguracionVacaciones(userId);

      console.log('📊 RESULTADO DEL DIAGNÓSTICO:');
      console.log('================================');
      console.log(`Usuario ID: ${userId}`);
      console.log(`Tiene configuración: ${diagnostico.tieneConfiguracion ? '✅' : '❌'}`);
      console.log(`Tiene historial: ${diagnostico.tieneHistorial ? '✅' : '❌'}`);
      console.log(`Días disponibles: ${diagnostico.diasDisponibles}`);
      console.log(`Días vencidos: ${diagnostico.diasVencidos}`);

      if (diagnostico.errores.length > 0) {
        console.log('\n❌ ERRORES ENCONTRADOS:');
        diagnostico.errores.forEach((error, index) => {
          console.log(`${index + 1}. ${error}`);
        });
      }

      if (diagnostico.advertencias.length > 0) {
        console.log('\n⚠️ ADVERTENCIAS:');
        diagnostico.advertencias.forEach((advertencia, index) => {
          console.log(`${index + 1}. ${advertencia}`);
        });
      }

      if (diagnostico.errores.length === 0) {
        console.log('\n✅ No se encontraron errores críticos');
      }

      console.log('================================');

      return diagnostico;
    } catch (error) {
      console.error('❌ Error en diagnóstico:', error);
      throw error;
    }
  };

  console.log('🔧 Función de diagnóstico disponible: window.diagnosticarVacacionesUsuario("userId")');

  (window as any).backfillPeriodoVacacionalLabel = async () => {
    try {
      console.log('🚀 Iniciando backfillPeriodoVacacionalLabel...');
      await solicitudVacacionesPermisosService.backfillPeriodoVacacionalLabel();
      console.log('✅ Backfill completado: periodoVacacionalLabel asignado donde hacía falta');
    } catch (error) {
      console.error('❌ Error en backfillPeriodoVacacionalLabel:', error);
      throw error;
    }
  };

  console.log('🔧 Funciones disponibles:');
}
