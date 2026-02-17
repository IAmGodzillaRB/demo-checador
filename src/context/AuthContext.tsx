import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  getAuth,
  onAuthStateChanged,
  signOut,
  setPersistence,
  browserLocalPersistence,
  User as FirebaseUser,
} from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import CircularProgress from '@mui/material/CircularProgress';
import { User, UserRole } from '../types/User';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  logout: () => Promise<void>;
  // Funciones helper opcionales para roles
  hasRole: (role: UserRole) => boolean;
  hasAnyRole: (roles: UserRole[]) => boolean;
  getUserRoles: () => UserRole[];
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const USER_STORAGE_KEY = 'contagramm_user';

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const storedUser = localStorage.getItem(USER_STORAGE_KEY);
    return storedUser ? JSON.parse(storedUser) : null;
  });
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const auth = getAuth();
    const db = getFirestore();

    setPersistence(auth, browserLocalPersistence)
      .then(() => {
        const unsubscribe = onAuthStateChanged(auth, async (currentUser: FirebaseUser | null) => {
          console.log('onAuthStateChanged triggered, currentUser:', currentUser ? 'present' : 'null');

          if (currentUser) {
            // Verificar que el email no sea null
            if (!currentUser.email) {
              console.error('Usuario autenticado sin email, lo cual no debería ocurrir.');
              localStorage.removeItem(USER_STORAGE_KEY);
              setUser(null);
              setLoading(false);
              return;
            }

            try {
              const userRef = doc(db, 'usuarios', currentUser.uid);
              const userDoc = await getDoc(userRef);

              let userData: User = {
                id: currentUser.uid,
                email: currentUser.email,
                nombre: 'Usuario sin nombre',
                roles: ['usuario'],
                photoUrl: null,
                ubicacionesAsignadas: [],
                disabled: false,
                idPuesto: undefined,
                ignorarRetardo: false,
                fechaNacimiento: undefined,
              };

              if (userDoc.exists()) {
                const data = userDoc.data();
                userData = {
                  id: currentUser.uid,
                  email: currentUser.email,
                  nombre: data.nombre || 'Usuario sin nombre',
                  roles: Array.isArray(data.roles)
                    ? data.roles
                    : (data.rol ? [data.rol] : ['usuario']),
                  photoUrl: data.photoUrl || null,
                  ubicacionesAsignadas: data.ubicacionesAsignadas || [],
                  disabled: data.disabled || false,
                  idPuesto: data.idPuesto || undefined,
                  ignorarRetardo: data.ignorarRetardo || false,
                  fechaNacimiento: data.fechaNacimiento || null,
                  ...data,
                };
              } else {
                console.warn('El documento del usuario no existe en Firestore. Creando uno nuevo...');
                await setDoc(userRef, {
                  nombre: 'Usuario no registrado',
                  email: currentUser.email,
                  roles: ['usuario'],
                  photoUrl: null,
                  ubicacionesAsignadas: [],
                  disabled: false,
                  fechaNacimiento: null,
                });
                userData = {
                  id: currentUser.uid,
                  email: currentUser.email,
                  nombre: 'Usuario no registrado',
                  roles: ['usuario'],
                  photoUrl: null,
                  ubicacionesAsignadas: [],
                  disabled: false,
                  idPuesto: undefined,
                  ignorarRetardo: false,
                  fechaNacimiento: undefined,
                };
              }

              localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userData));
              setUser(userData);
            } catch (error) {
              console.error('Error al obtener el usuario de Firestore:', error);
              const storedUser = localStorage.getItem(USER_STORAGE_KEY);
              if (storedUser) {
                console.log('Recuperando usuario desde localStorage en modo offline');
                setUser(JSON.parse(storedUser));
              } else {
                console.error('No hay usuario en localStorage y no se pudo conectar a Firestore');
                setUser(null);
              }
            }
          } else {
            console.log('No hay usuario autenticado, limpiando estado');
            localStorage.removeItem(USER_STORAGE_KEY);
            setUser(null);
          }
          setLoading(false);
        }, (error) => {
          console.error('Error en onAuthStateChanged:', error);
          const storedUser = localStorage.getItem(USER_STORAGE_KEY);
          if (storedUser) {
            console.log('Recuperando usuario desde localStorage tras error en onAuthStateChanged');
            setUser(JSON.parse(storedUser));
          } else {
            setUser(null);
          }
          setLoading(false);
        });

        return () => unsubscribe();
      })
      .catch((error) => {
        console.error('Error al configurar la persistencia de sesión:', error);
        const storedUser = localStorage.getItem(USER_STORAGE_KEY);
        if (storedUser) {
          console.log('Recuperando usuario desde localStorage tras error en setPersistence');
          setUser(JSON.parse(storedUser));
        } else {
          setUser(null);
        }
        setLoading(false);
      });
  }, []);

  const logout = async (): Promise<void> => {
    const auth = getAuth();
    try {
      await signOut(auth);
      localStorage.removeItem(USER_STORAGE_KEY);
      setUser(null);
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };

  // Funciones helper opcionales para roles
  const getUserRoles = (): UserRole[] => {
    if (!user) return ['usuario'];
    return (user.roles || ['usuario']) as UserRole[];
  };

  const hasRole = (role: UserRole): boolean => {
    const roles = getUserRoles();
    return roles.includes(role);
  };

  const hasAnyRole = (roles: UserRole[]): boolean => {
    const userRoles = getUserRoles();
    return roles.some(role => userRoles.includes(role));
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      loading, 
      logout,
      hasRole,
      hasAnyRole,
      getUserRoles
    }}>
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
          <CircularProgress />
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }
  return context;
};