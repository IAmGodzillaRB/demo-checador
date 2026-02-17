const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const serviceAccount = require('./credentials.json'); // Cambia la ruta a tu archivo de credenciales

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

async function migrarChequeosAntiguos() {
  const registrosSnapshot = await db.collection('registros_asistencia').get();
  for (const doc of registrosSnapshot.docs) {
    const data = doc.data();
    if (Array.isArray(data.chequeos)) {
      for (const chequeo of data.chequeos) {
        await db
          .collection('registros_asistencia')
          .doc(doc.id)
          .collection('chequeos')
          .doc(chequeo.tipo)
          .set(chequeo, { merge: true });
      }
      await doc.ref.update({ chequeos: FieldValue.delete() });
      console.log(`Migrado y limpiado: ${doc.id}`);
    }
  }
  console.log('¡Migración completada!');
}

migrarChequeosAntiguos().catch(console.error);