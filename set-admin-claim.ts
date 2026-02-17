import firebaseAdmin from 'firebase-admin';
import { readFileSync } from 'fs';

// Leer el archivo firebase-config.json
const serviceAccount = JSON.parse(readFileSync('./firebase-config.json', 'utf8'));

firebaseAdmin.initializeApp({
  credential: firebaseAdmin.credential.cert(serviceAccount as firebaseAdmin.ServiceAccount),
});

interface UserRole {
  email: string;
  role: 'admin' | 'editor'; // Permitir 'admin' o 'editor'
}

async function setRoleClaim({ email, role }: UserRole): Promise<void> {
  try {
    const user = await firebaseAdmin.auth().getUserByEmail(email).catch((error) => {
      if (error.code === 'auth/user-not-found') {
        console.error(`Usuario con email ${email} no encontrado en Firebase Authentication.`);
        return null;
      }
      throw error;
    });

    if (!user) {
      console.log(`No se procesará el rol para ${email} porque no existe.`);
      return;
    }

    // Establecer custom claims con 'role' y 'admin' (solo true para admin)
    await firebaseAdmin.auth().setCustomUserClaims(user.uid, {
      role,
      admin: role === 'admin',
    });

    // Verificar si el documento del usuario existe en Firestore
    const userDocRef = firebaseAdmin.firestore().collection('usuarios').doc(user.uid);
    const userDoc = await userDocRef.get();

    if (userDoc.exists) {
      // Actualizar el documento existente
      await userDocRef.update({
        rol: role,
        updatedAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
      });
    } else {
      // Crear un nuevo documento si no existe
      await userDocRef.set({
        email,
        rol: role,
        disabled: false,
        createdAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
      });
    }

    console.log(`Claim y rol de ${role} asignados al usuario con email: ${email} (UID: ${user.uid})`);
  } catch (error: any) {
    console.error(`Error al asignar claim o rol para ${email}:`, error.message);
  }
}

// Lista de correos electrónicos y roles
const userRoles: UserRole[] = [
  { email: 'jorgebenitoalavez@gmail.com', role: 'admin' },
  { email: 'recursos.humanos@contagramm.com', role: 'editor' }, 
  { email: 'jorgesusbscripciones@gmail.com', role: 'editor' },
];

// Ejecutar setRoleClaim para cada usuario
async function assignRoles() {
  for (const user of userRoles) {
    await setRoleClaim(user);
  }
  console.log('Todos los roles han sido asignados.');
  process.exit();
}

assignRoles();