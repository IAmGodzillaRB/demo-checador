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
const restoreBackupArg = getArgValue('--restoreBackup') || getArgValue('--restore');
const userIdArg = getArgValue('--userId') || getArgValue('--uid');
const limitArg = getArgValue('--limit');
const limit = limitArg ? Number.parseInt(limitArg, 10) : 0;

const defaultBackupDir = './backups/backfill-periodo-asignado';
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

const restoreBackup = async () => {
  if (!restoreBackupArg) return false;

  const backupJson = JSON.parse(readFileSync(restoreBackupArg, 'utf8')) as any;
  const uid = (backupJson?.uid as string | undefined) || userIdArg;
  const docPath = (backupJson?.docPath as string | undefined) || (uid ? `usuarios/${uid}/vacaciones/historial` : undefined);
  const data = backupJson?.data;

  if (!uid || !docPath || !data) {
    throw new Error('Backup inválido. Requiere uid/docPath/data en el JSON (o --userId para uid).');
  }

  console.log('[backfill-periodo-asignado] Restore solicitado', {
    dryRun,
    restoreBackup: restoreBackupArg,
    uid,
    docPath,
  });

  if (!dryRun) {
    await db.doc(docPath).set(data, { merge: false });
  }

  console.log('[backfill-periodo-asignado] Restore listo');
  return true;
};

const getUserIds = async (): Promise<string[]> => {
  if (userIdArg) return [userIdArg];

  let q: FirebaseFirestore.Query = db.collection('usuarios');
  if (Number.isFinite(limit) && limit > 0) {
    q = q.limit(limit);
  }

  const snap = await q.get();
  return snap.docs.map(d => d.id);
};

const backfill = async () => {
  const restored = await restoreBackup();
  if (restored) return;

  const userIds = await getUserIds();

  let usuariosProcesados = 0;
  let historialesEncontrados = 0;
  let historialesActualizados = 0;
  let detallesActualizados = 0;

  for (const uid of userIds) {
    usuariosProcesados++;

    try {
      const historialRef = db.doc(`usuarios/${uid}/vacaciones/historial`);
      const historialSnap = await historialRef.get();

      if (!historialSnap.exists) {
        continue;
      }

      historialesEncontrados++;
      const data = historialSnap.data() as any;
      const periodos = Array.isArray(data?.periodos) ? data.periodos : [];

      let changed = false;
      const missingDetalles: any[] = [];

      const updatedPeriodos = periodos.map((periodo: any) => {
        const periodoAsignado = periodo?.año;
        if (typeof periodoAsignado !== 'number') return periodo;

        const detalles = Array.isArray(periodo?.detallesDiasTomados) ? periodo.detallesDiasTomados : null;
        if (!detalles) return periodo;

        const updatedDetalles = detalles.map((detalle: any) => {
          if (detalle && (detalle.periodoAsignado === undefined || detalle.periodoAsignado === null)) {
            changed = true;
            detallesActualizados++;
            if (print) {
              missingDetalles.push({
                periodoAsignado,
                id: detalle?.id,
                numero: detalle?.numero,
                año: detalle?.año,
                mes: detalle?.mes,
                diasSeleccionados: detalle?.diasSeleccionados,
                totalDias: detalle?.totalDias,
                comentarios: detalle?.comentarios,
              });
            }
            return { ...detalle, periodoAsignado };
          }
          return detalle;
        });

        return { ...periodo, detallesDiasTomados: updatedDetalles };
      });

      if (!changed) {
        continue;
      }

      historialesActualizados++;

      if (print && missingDetalles.length > 0) {
        console.log(`[backfill-periodo-asignado] uid=${uid} detalles_sin_periodoAsignado=${missingDetalles.length}`);
        console.table(missingDetalles);
      }

      if (!dryRun) {
        if (backup) {
          ensureDir(backupDir);
          const backupFile = `${backupDir}/${uid}-${formatDateForFilename(new Date())}.json`;
          writeFileSync(
            backupFile,
            JSON.stringify(
              {
                uid,
                docPath: historialRef.path,
                data: historialSnap.data(),
              },
              null,
              2
            ),
            'utf8'
          );
          console.log('[backfill-periodo-asignado] Backup guardado', { uid, backupFile });
        }

        await historialRef.update({
          periodos: updatedPeriodos,
        });
      }
    } catch (error) {
      console.error(`[backfill-periodo-asignado] Error en usuario ${uid}:`, error);
    }
  }

  console.log('[backfill-periodo-asignado] Listo', {
    dryRun,
    usuariosProcesados,
    historialesEncontrados,
    historialesActualizados,
    detallesActualizados,
  });
};

backfill()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[backfill-periodo-asignado] Falló:', err);
    process.exit(1);
  });
