const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const serviceAccount = require('./credentials.json'); // Cambia la ruta a tu archivo de credenciales

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

async function migrarRolesTodos() {
  const usuariosSnap = await db.collection('usuarios').get();
  let migrados = 0;
  for (const doc of usuariosSnap.docs) {
    const userData = doc.data();
    let roles = [];

    // Si ya tiene roles como array, no hace nada (pero limpia campos viejos si existen)
    if (Array.isArray(userData.roles)) {
      roles = userData.roles;
    } else {
      // Agrega el rol principal si existe
      if (userData.rol) roles.push(userData.rol);
      // Agrega los roles adicionales si existen
      if (Array.isArray(userData.rolesAdicionales)) {
        for (const r of userData.rolesAdicionales) {
          if (!roles.includes(r)) roles.push(r);
        }
      }
      // Si no hay roles, asigna 'usuario' por defecto
      if (roles.length === 0) roles = ['usuario'];
    }

    // Actualiza el documento
    await doc.ref.update({
      roles,
      rol: FieldValue.delete(),
      rolesAdicionales: FieldValue.delete(),
    });
    migrados++;
    console.log(`Migrado: ${doc.id} => [${roles.join(', ')}]`);
  }
  console.log(`\n¡Migración completada! Usuarios actualizados: ${migrados}`);
}

migrarRolesTodos().catch(console.error);