import admin from 'firebase-admin';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';

const argv = process.argv.slice(2);

const hasFlag = (flag: string) => argv.includes(flag);

const getArgValue = (name: string): string | undefined => {
  const eqPrefix = `${name}=`;
  const eqMatch = argv.find(a => a.startsWith(eqPrefix));
  if (eqMatch) return eqMatch.slice(eqPrefix.length);

  const idx = argv.findIndex(a => a === name);
  if (idx >= 0 && idx + 1 < argv.length) return argv[idx + 1];
  return undefined;
};

const dryRun = hasFlag('--dryRun') || hasFlag('--dry-run');
const print = hasFlag('--print') || hasFlag('--list');
const backup = hasFlag('--backup');
const backupDirArg = getArgValue('--backupDir');

const userIdArg = getArgValue('--userId') || getArgValue('--uid');
const limitArg = getArgValue('--limit');
const limit = limitArg ? Number.parseInt(limitArg, 10) : 0;

const defaultBackupDir = './backups/backfill-solicitudes-periodos';
const backupDir = backupDirArg || defaultBackupDir;

const serviceAccount = JSON.parse(readFileSync('./firebase-config.json', 'utf8'));

if (admin.apps.length === 0) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
  });
}

const db = admin.firestore();

const ensureDir = (dirPath: string) => {
  if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true });
  }
};

const formatDateForFilename = (d: Date) => d.toISOString().replace(/[:.]/g, '-');

const getUserIds = async (): Promise<string[]> => {
  if (userIdArg) return [userIdArg];

  let q: FirebaseFirestore.Query = db.collection('usuarios');
  if (Number.isFinite(limit) && limit > 0) {
    q = q.limit(limit);
  }

  const snap = await q.get();
  return snap.docs.map(d => d.id);
};

type AsignacionPeriodo = { periodo: number; dias: number; detalleId?: string };

type SolicitudAsignacion = {
  solicitudId: string;
  empleadoId: string;
  periodos: number[];
  asignaciones: AsignacionPeriodo[];
};

const dedupeNumbers = (nums: number[]) => [...new Set(nums)].sort((a, b) => a - b);

const mergeAsignaciones = (
  existentes: any[],
  nuevas: AsignacionPeriodo[]
): AsignacionPeriodo[] => {
  const safeExistentes: AsignacionPeriodo[] = Array.isArray(existentes)
    ? existentes
        .map((a: any) => ({
          periodo: a?.periodo,
          dias: a?.dias,
          detalleId: a?.detalleId,
        }))
        .filter((a: any) => typeof a.periodo === 'number' && typeof a.dias === 'number')
    : [];

  const byKey = new Map<string, AsignacionPeriodo>();

  for (const a of safeExistentes) {
    const key = a.detalleId ? `detalleId:${a.detalleId}` : `p:${a.periodo}-d:${a.dias}`;
    byKey.set(key, a);
  }

  for (const a of nuevas) {
    const key = a.detalleId ? `detalleId:${a.detalleId}` : `p:${a.periodo}-d:${a.dias}`;
    if (!byKey.has(key)) byKey.set(key, a);
  }

  return Array.from(byKey.values()).sort((a, b) => (a.periodo - b.periodo) || (a.dias - b.dias));
};

const backfill = async () => {
  const userIds = await getUserIds();

  let usuariosProcesados = 0;
  let historialesEncontrados = 0;
  let solicitudesEncontradasEnHistorial = 0;
  let solicitudesActualizadas = 0;
  let asignacionesAgregadas = 0;
  let solicitudesNoEncontradasEnColeccion = 0;

  const solicitudesNoEncontradas: Array<{
    solicitudId: string;
    empleadoId?: string;
    periodosDetectados: number[];
    detalleIds: string[];
  }> = [];

  const asignacionesPorSolicitud = new Map<string, SolicitudAsignacion>();

  for (const uid of userIds) {
    usuariosProcesados++;

    try {
      const historialRef = db.doc(`usuarios/${uid}/vacaciones/historial`);
      const historialSnap = await historialRef.get();

      if (!historialSnap.exists) continue;
      historialesEncontrados++;

      const data = historialSnap.data() as any;
      const periodos = Array.isArray(data?.periodos) ? data.periodos : [];

      for (const periodo of periodos) {
        const periodoAsignado = periodo?.año;
        if (typeof periodoAsignado !== 'number') continue;

        const detalles = Array.isArray(periodo?.detallesDiasTomados) ? periodo.detallesDiasTomados : [];
        for (const detalle of detalles) {
          const detalleId = detalle?.id;
          if (typeof detalleId !== 'string') continue;
          if (!detalleId.startsWith('auto-')) continue;

          const idResto = detalleId.slice('auto-'.length);
          const solicitudId = idResto.split('-')[0];
          if (!solicitudId) continue;

          const dias =
            typeof detalle?.totalDias === 'number'
              ? detalle.totalDias
              : Array.isArray(detalle?.diasSeleccionados)
                ? detalle.diasSeleccionados.length
                : 0;

          const current = asignacionesPorSolicitud.get(solicitudId) || {
            solicitudId,
            empleadoId: uid,
            periodos: [],
            asignaciones: [],
          };

          current.empleadoId = current.empleadoId || uid;
          current.periodos.push(periodoAsignado);
          current.asignaciones.push({ periodo: periodoAsignado, dias, detalleId });

          asignacionesPorSolicitud.set(solicitudId, current);
        }
      }
    } catch (error) {
      console.error(`[backfill-solicitud-periodos-asignados] Error en usuario ${uid}:`, error);
    }
  }

  for (const item of asignacionesPorSolicitud.values()) {
    const solicitudId = item.solicitudId;
    const solicitudRef = db.doc(`solicitudesVacacionesPermisos/${solicitudId}`);

    try {
      const solicitudSnap = await solicitudRef.get();
      if (!solicitudSnap.exists) {
        solicitudesNoEncontradasEnColeccion++;

        const detalleIds = item.asignaciones
          .map((a) => a.detalleId)
          .filter((x): x is string => typeof x === 'string');
        const entry = {
          solicitudId,
          empleadoId: item.empleadoId,
          periodosDetectados: dedupeNumbers(item.periodos),
          detalleIds,
        };
        solicitudesNoEncontradas.push(entry);

        if (print) {
          console.warn('[backfill-solicitud-periodos-asignados] Solicitud NO encontrada en colección', entry);
        }
        continue;
      }

      solicitudesEncontradasEnHistorial++;

      const solicitudData = solicitudSnap.data() as any;

      const periodosAsignadosNuevos = dedupeNumbers(item.periodos);
      const asignacionesNuevas: AsignacionPeriodo[] = item.asignaciones
        .filter(a => typeof a.periodo === 'number' && typeof a.dias === 'number');

      const periodosExistentes = Array.isArray(solicitudData?.periodosAsignados)
        ? solicitudData.periodosAsignados.filter((p: any) => typeof p === 'number')
        : [];
      const asignacionesExistentes = Array.isArray(solicitudData?.asignacionesPeriodo)
        ? solicitudData.asignacionesPeriodo
        : [];

      const periodosActualizados = dedupeNumbers([...periodosExistentes, ...periodosAsignadosNuevos]);
      const asignacionesActualizadas = mergeAsignaciones(asignacionesExistentes, asignacionesNuevas);

      const changed =
        JSON.stringify(periodosActualizados) !== JSON.stringify(dedupeNumbers(periodosExistentes)) ||
        JSON.stringify(asignacionesActualizadas) !== JSON.stringify(mergeAsignaciones(asignacionesExistentes, []));

      if (!changed) continue;

      solicitudesActualizadas++;
      asignacionesAgregadas += Math.max(0, asignacionesActualizadas.length - (Array.isArray(asignacionesExistentes) ? asignacionesExistentes.length : 0));

      if (print) {
        console.log('[backfill-solicitud-periodos-asignados] Update', {
          solicitudId,
          empleadoId: solicitudData?.empleadoId || item.empleadoId,
          periodosAsignados: periodosActualizados,
        });
        console.table(asignacionesActualizadas);
      }

      if (!dryRun) {
        if (backup) {
          ensureDir(backupDir);
          const backupFile = `${backupDir}/${solicitudId}-${formatDateForFilename(new Date())}.json`;
          writeFileSync(
            backupFile,
            JSON.stringify(
              {
                solicitudId,
                docPath: solicitudRef.path,
                data: solicitudSnap.data(),
              },
              null,
              2
            ),
            'utf8'
          );
          console.log('[backfill-solicitud-periodos-asignados] Backup guardado', { solicitudId, backupFile });
        }

        await solicitudRef.update({
          periodosAsignados: periodosActualizados,
          asignacionesPeriodo: asignacionesActualizadas,
        });
      }
    } catch (error) {
      console.error(`[backfill-solicitud-periodos-asignados] Error en solicitud ${solicitudId}:`, error);
    }
  }

  console.log('[backfill-solicitud-periodos-asignados] Listo', {
    dryRun,
    usuariosProcesados,
    historialesEncontrados,
    solicitudesEncontradasEnHistorial,
    solicitudesActualizadas,
    asignacionesAgregadas,
    solicitudesNoEncontradasEnColeccion,
  });

  if (print && solicitudesNoEncontradas.length > 0) {
    console.log('[backfill-solicitud-periodos-asignados] Solicitudes NO encontradas (detalle auto-* huérfano):', {
      total: solicitudesNoEncontradas.length,
    });
    console.table(
      solicitudesNoEncontradas.map((x) => ({
        solicitudId: x.solicitudId,
        empleadoId: x.empleadoId ?? '-',
        periodosDetectados: x.periodosDetectados.join(','),
        detalleIds: x.detalleIds.join(','),
      }))
    );
  }
};

backfill()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[backfill-solicitud-periodos-asignados] Falló:', err);
    process.exit(1);
  });
