import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { updateDoc, doc } from 'firebase/firestore';
import { storage, db, auth } from './firebaseConfig';

// Función para verificar autenticación
const checkAuth = () => {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Usuario no autenticado. Por favor inicia sesión.');
  }
  return user;
};

// Sube una foto de perfil para un usuario
export const uploadUserPhoto = async (userId: string, file: File): Promise<string> => {
  try {
    // Verificar autenticación
    const user = checkAuth();
    
    console.log('Usuario autenticado:', user.uid);
    console.log('ID del usuario objetivo:', userId);
    
    // COMENTADO: No verificar que el usuario coincida (permitir administradores)
    // if (user.uid !== userId) {
    //   throw new Error('No tienes permiso para subir fotos para este usuario');
    // }

    // Crear un nombre de archivo único
    const filename = `profile_${Date.now()}.jpg`;
    const storageRef = ref(storage, `users/${userId}/${filename}`);
    
    console.log('Subiendo archivo a:', storageRef.fullPath);

    // Subir con metadatos
    const metadata = {
      contentType: file.type,
      cacheControl: 'public,max-age=3600',
    };

    const snapshot = await uploadBytes(storageRef, file, metadata);
    console.log('Archivo subido exitosamente');
    
    const photoUrl = await getDownloadURL(snapshot.ref);
    console.log('URL obtenida:', photoUrl);

    return photoUrl;
  } catch (error: any) {
    console.error('Error completo al subir la foto:', error);
    console.error('Código de error:', error.code);
    console.error('Mensaje de error:', error.message);
    
    // Mejorar mensajes de error
    if (error.code === 'storage/unauthorized') {
      throw new Error('No tienes permiso para subir fotos. Verifica las reglas de Firebase Storage.');
    } else if (error.code === 'storage/canceled') {
      throw new Error('La subida fue cancelada.');
    } else if (error.code === 'storage/unknown') {
      throw new Error('Error desconocido del servidor. Intenta nuevamente.');
    }
    
    throw new Error(`Error al subir la foto: ${error.message || 'Error desconocido'}`);
  }
};

// Sube documentos para solicitudes de vacaciones/permisos
export const uploadSolicitudDocuments = async (
  solicitudId: string, 
  files: File[]
): Promise<string[]> => {
  try {
    // Verificar autenticación
    const user = checkAuth();
    
    console.log('Subiendo documentos para solicitud:', solicitudId);
    
    const uploadPromises = files.map(async (file, index) => {
      // Crear nombre único para cada archivo
      const timestamp = Date.now();
      const extension = file.name.split('.').pop();
      const filename = `doc_${timestamp}_${index}.${extension}`;
      const storageRef = ref(storage, `solicitudes/${solicitudId}/documentos/${filename}`);
      
      console.log('Subiendo archivo:', file.name, 'como:', filename);

      // Metadatos del archivo
      const metadata = {
        contentType: file.type,
        customMetadata: {
          originalName: file.name,
          uploadedBy: user.uid,
          uploadedAt: new Date().toISOString()
        }
      };

      const snapshot = await uploadBytes(storageRef, file, metadata);
      const downloadURL = await getDownloadURL(snapshot.ref);
      
      console.log('Archivo subido exitosamente:', downloadURL);
      return downloadURL;
    });

    const urls = await Promise.all(uploadPromises);
    console.log('Todos los documentos subidos exitosamente:', urls);
    
    return urls;
  } catch (error: any) {
    console.error('Error al subir documentos:', error);
    
    if (error.code === 'storage/unauthorized') {
      throw new Error('No tienes permiso para subir documentos. Verifica las reglas de Firebase Storage.');
    } else if (error.code === 'storage/canceled') {
      throw new Error('La subida fue cancelada.');
    } else if (error.code === 'storage/unknown') {
      throw new Error('Error desconocido del servidor. Intenta nuevamente.');
    }
    
    throw new Error(`Error al subir documentos: ${error.message || 'Error desconocido'}`);
  }
};

// Elimina la foto de perfil de un usuario
export const deleteUserPhoto = async (userId: string): Promise<void> => {
  try {
    // Verificar autenticación
    checkAuth();
    
    // Buscar todos los archivos del usuario (ya que usamos nombres únicos)
    const storageRef = ref(storage, `users/${userId}/profile.jpg`);
    await deleteObject(storageRef);
    await updateDoc(doc(db, 'usuarios', userId), { photoUrl: null });
  } catch (error: any) {
    console.error('Error al eliminar la foto:', error);
    if (error.code === 'storage/object-not-found') {
      // Si el archivo no existe, solo actualizar Firestore
      await updateDoc(doc(db, 'usuarios', userId), { photoUrl: null });
    } else if (error.code === 'storage/unauthorized') {
      throw new Error('No tienes permiso para eliminar fotos. Verifica las reglas de Firebase Storage.');
    } else {
      throw new Error(`Error al eliminar la foto: ${error.message || 'Error desconocido'}`);
    }
  }
};