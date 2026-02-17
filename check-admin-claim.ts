import admin from 'firebase-admin';
import { readFileSync } from 'fs';

// Leer el archivo firebase-config.json
const serviceAccount = JSON.parse(readFileSync('./firebase-config.json', 'utf8'));

// Inicializar Firebase Admin
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
});

async function checkUserClaims(email: string) {
  try {
    const user = await admin.auth().getUserByEmail(email);
    console.log(`Claims para ${email}:`, user.customClaims);
  } catch (error: any) {
    console.error(`Error al obtener claims para ${email}:`, error.message);
  }
}

// Verificar los claims para jorgesusbscripciones@gmail.com
checkUserClaims('recursos.humanos@contagramm.com');
