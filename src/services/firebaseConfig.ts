import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  initializeFirestore, 
  persistentLocalCache, 
  query, 
  where, 
  getDocs, 
  setDoc, 
  collection, 
  deleteDoc, 
  doc, 
  addDoc, 
  updateDoc, 
  getDoc,
  orderBy,
  limit,
  collectionGroup
} from 'firebase/firestore';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { getStorage } from 'firebase/storage';
import { getMessaging, getToken, isSupported } from "firebase/messaging";

// Configuración de Firebase (Colaboradores)
const firebaseConfigColaboradores = {
  apiKey: import.meta.env.VITE_FIREBASE_COLAB_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_COLAB_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_COLAB_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_COLAB_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_COLAB_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_COLAB_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_COLAB_MEASUREMENT_ID,
};

// Configuración de la segunda base de datos (Inventario)
const firebaseConfigInventario = {
  apiKey: import.meta.env.VITE_FIREBASE_INV_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_INV_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_INV_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_INV_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_INV_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_INV_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_INV_MEASUREMENT_ID,
};

// Inicializa Firebase
const app = initializeApp(firebaseConfigColaboradores);

// Inicializar la segunda app (SECONDARY)
const app2 = !getApps().some((app) => app.name === "secondary")
  ? initializeApp(firebaseConfigInventario, "secondary")
  : getApp("secondary");

// Inicializa Firestore con soporte offline
const db = initializeFirestore(app, {
  localCache: persistentLocalCache(),
});

// Inicializar Firestore para la segunda app
const dbInventario = initializeFirestore(app2, {
  localCache: persistentLocalCache(),
});

// Inicializa Auth y Storage
const auth = getAuth(app);
const storage = getStorage(app);

// Inicializa Messaging después de definir 'app'
let messaging: any = null;
isSupported().then((supported) => {
  if (supported) {
    messaging = getMessaging(app);
  }
});

export const requestPermissionAndGetToken = async () => {
  try {
    const permission = await Notification.requestPermission();
    if (permission === "granted" && messaging) {
      const token = await getToken(messaging, { vapidKey: "BFrQiDrN44yVNJ0ZCEKPKSrGGlf_yj0ft4fMutUBcdoCL9vyZq8WnhV_kW2VKz8Q612UO8HkrZMIQuJsgfIO4B4" });
      console.log("Token FCM:", token);
      // Aquí puedes guardar el token en tu base de datos si lo deseas
      return token;
    } else {
      console.log("Permiso de notificaciones denegado o messaging no soportado");
      return null;
    }
  } catch (error) {
    console.error("Error obteniendo token FCM:", error);
    return null;
  }
};

export {
  db,
  dbInventario,
  query,
  where,
  getDocs,
  setDoc,
  collection,
  deleteDoc,
  doc,
  addDoc,
  updateDoc,
  getDoc,
  orderBy,
  limit,
  auth,
  signInWithEmailAndPassword,
  storage,
  collectionGroup
};