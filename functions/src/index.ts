import * as admin from 'firebase-admin';
import * as crypto from 'crypto';
import { onCall, CallableRequest } from 'firebase-functions/v2/https';
import { onDocumentCreated, onDocumentUpdated, FirestoreEvent, Change } from 'firebase-functions/v2/firestore';
import { QueryDocumentSnapshot } from 'firebase-admin/firestore';

admin.initializeApp();

interface DisableUserRequest {
  userId: string;
}

interface EnableUserRequest {
  userId: string;
}

interface DeleteUserRequest {
  userId: string;
}

interface CreateUserRequest {
  email: string;
  nombre: string;
  roles: string[];
}

interface SendResetEmailRequest {
  email: string;
}

interface UserResponse {
  success: boolean;
  message: string;
  uid?: string;
}

export const disableUser = onCall(
  async (request: CallableRequest<DisableUserRequest>): Promise<UserResponse> => {
    if (!request.auth || !['admin', 'editor'].includes(request.auth.token.role)) {
      throw new Error('Debes ser administrador o editor para inhabilitar usuarios.');
    }

    const { userId } = request.data;
    if (!userId) {
      throw new Error('Se requiere un ID de usuario.');
    }

    try {
      const userRecord = await admin.auth().getUser(userId).catch(() => null);
      if (!userRecord) {
        throw new Error('Usuario no encontrado en Authentication.');
      }

      await admin.auth().updateUser(userId, { disabled: true });
      await admin.firestore().collection('usuarios').doc(userId).update({ disabled: true });

      return { success: true, message: 'Usuario inhabilitado correctamente.' };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error desconocido';
      throw new Error(`Error al inhabilitar usuario: ${message}`);
    }
  }
);

export const enableUser = onCall(
  async (request: CallableRequest<EnableUserRequest>): Promise<UserResponse> => {
    console.log('Solicitud recibida para enableUser:', {
      userId: request.data.userId,
      authUid: request.auth?.uid,
      authRole: request.auth?.token.role,
    });

    if (!request.auth || !['admin', 'editor'].includes(request.auth.token.role)) {
      console.error('Permiso denegado: Usuario no es admin ni editor', {
        uid: request.auth?.uid,
        role: request.auth?.token.role,
      });
      throw new Error('Debes ser administrador o editor para habilitar usuarios.');
    }

    const { userId } = request.data;
    if (!userId || typeof userId !== 'string' || userId.trim() === '') {
      console.error('ID de usuario inválido:', userId);
      throw new Error('Se requiere un ID de usuario válido.');
    }

    try {
      const userRecord = await admin.auth().getUser(userId).catch((error) => {
        console.error(`Error al obtener usuario ${userId}:`, error.message);
        return null;
      });
      if (!userRecord) {
        throw new Error('Usuario no encontrado en Authentication.');
      }

      console.log(`Habilitando usuario ${userId} en Authentication`);
      await admin.auth().updateUser(userId, { disabled: false });

      console.log(`Actualizando documento en Firestore para ${userId}`);
      const userDocRef = admin.firestore().collection('usuarios').doc(userId);
      const userDoc = await userDocRef.get();
      if (!userDoc.exists) {
        console.warn(`Documento no encontrado en Firestore para ${userId}, creando uno nuevo`);
        await userDocRef.set({
          email: userRecord.email || '',
          nombre: userRecord.displayName || 'Usuario',
          roles: userRecord.customClaims?.roles || ['user'],
          disabled: false,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      } else {
        await userDocRef.update({ disabled: false });
      }

      return {
        success: true,
        message: 'Usuario habilitado correctamente.',
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error desconocido';
      console.error(`Error al habilitar usuario ${userId}:`, message);
      throw new Error(`Error al habilitar usuario: ${message}`);
    }
  }
);

export const deleteUser = onCall(
  async (request: CallableRequest<DeleteUserRequest>): Promise<UserResponse> => {
    if (!request.auth || !['admin', 'editor'].includes(request.auth.token.role)) {
      throw new Error('Debes ser administrador o editor para eliminar usuarios.');
    }

    const { userId } = request.data;
    if (!userId) {
      throw new Error('Se requiere un ID de usuario.');
    }

    try {
      const userRecord = await admin.auth().getUser(userId).catch(() => null);
      if (!userRecord) {
        throw new Error('Usuario no encontrado en Authentication.');
      }

      if (!userRecord.disabled) {
        throw new Error(
          'El usuario debe estar inhabilitado antes de ser eliminado permanentemente.'
        );
      }

      await admin.auth().deleteUser(userId);
      const userDoc = await admin.firestore().collection('usuarios').doc(userId).get();
      if (userDoc.exists) {
        await userDoc.ref.delete();
      }

      return { success: true, message: 'Usuario eliminado permanentemente.' };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error desconocido';
      throw new Error(`Error al eliminar usuario: ${message}`);
    }
  }
);

export const createUserWithEmailLink = onCall(
  async (request: CallableRequest<CreateUserRequest>): Promise<UserResponse> => {
    if (!request.auth || !['admin', 'editor'].includes(request.auth.token.role)) {
      throw new Error('Debes ser administrador o editor para crear usuarios.');
    }

    const { email, nombre, roles } = request.data;

    if (!email || !nombre || !roles || !Array.isArray(roles) || roles.length === 0) {
      throw new Error('Faltan datos requeridos: email, nombre o roles.');
    }

    const rol = roles[0]; // Tomar el primer rol (o ajustar según tu lógica)

    try {
      const tempPassword = crypto.randomBytes(8).toString('hex');
      const userRecord = await admin.auth().createUser({
        email: email,
        displayName: nombre,
        password: tempPassword,
      });

      const actionCodeSettings = {
        url: 'https://empleado-contagramm.web.app/set-password',
        handleCodeInApp: true,
      };

      const resetLink = await admin.auth().generatePasswordResetLink(email, actionCodeSettings);

      console.log(`Enlace de restablecimiento enviado a ${email}: ${resetLink}`);

      // Establecer custom claim y crear documento en Firestore
      await admin.auth().setCustomUserClaims(userRecord.uid, { role: rol, admin: rol === 'admin' });
      await admin.firestore().collection('usuarios').doc(userRecord.uid).set({
        email,
        nombre,
        roles,
        disabled: false,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      }, { merge: true });

      return {
        success: true,
        message: 'Usuario creado y enlace de configuración de contraseña enviado.',
        uid: userRecord.uid,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error desconocido';
      console.error('Error creando usuario:', { error, email, nombre, roles });
      if (error instanceof Error && error.message.includes('auth/email-already-exists')) {
        throw new Error('El correo electrónico ya está en uso.');
      }
      throw new Error(`Error al crear usuario: ${message}`);
    }
  }
);

export const sendResetEmail = onCall(
  async (request: CallableRequest<SendResetEmailRequest>): Promise<UserResponse> => {
    if (!request.auth || !['admin', 'editor'].includes(request.auth.token.role)) {
      throw new Error('Debes ser administrador o editor para enviar correos de restablecimiento.');
    }

    const { email } = request.data;

    if (!email) {
      throw new Error('Se requiere un correo electrónico.');
    }

    try {
      const userRecord = await admin.auth().getUserByEmail(email).catch(() => null);
      if (!userRecord) {
        throw new Error('Usuario no encontrado en Authentication.');
      }

      const actionCodeSettings = {
        url: 'https://empleado-contagramm.web.app/set-password',
        handleCodeInApp: true,
      };

      const resetLink = await admin.auth().generatePasswordResetLink(email, actionCodeSettings);

      console.log(`Enlace de restablecimiento enviado a ${email}: ${resetLink}`);

      return {
        success: true,
        message: 'Correo de restablecimiento de contraseña enviado correctamente.',
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Error desconocido';
      console.error('Error enviando correo de restablecimiento:', { error });
      if (error instanceof Error && error.message.includes('auth/user-not-found')) {
        throw new Error('Usuario no encontrado.');
      }
      throw new Error(`Error al enviar correo de restablecimiento: ${message}`);
    }
  }
);

export const notifyOnSolicitudCreated = onDocumentCreated(
  'solicitudes/{solicitudId}',
  async (_event: FirestoreEvent<QueryDocumentSnapshot | undefined>) => {
    // Trigger sin notificación push
    return null;
  }
);

export const notifyOnSolicitudStatusChange = onDocumentUpdated(
  'solicitudes/{solicitudId}',
  async (_event: FirestoreEvent<Change<QueryDocumentSnapshot> | undefined>) => {
    // Trigger sin notificación push
    return null;
  }
);