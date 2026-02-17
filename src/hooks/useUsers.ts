import { useState, useCallback, useEffect, useMemo } from 'react';
import { db, collection, doc, getDocs, updateDoc, setDoc, query, where, deleteDoc } from '../services/firebaseConfig';
import { uploadUserPhoto } from '../services/storageService';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { serverTimestamp } from 'firebase/firestore';
import dayjs from 'dayjs';
import { notification } from 'antd';
import { User } from '../types/User';
import { Ubicacion } from '../types/Ubicacion';
// import { RegistroVacacion } from '../types/Vacaciones'; // eliminado: no existe en tipos

export interface Puesto {
    id: string;
    nombrePuesto: string;
}

// Extender User
export interface UserWithPuesto extends User {
    idPuesto?: string;
    ignorarRetardo?: boolean;
    // fechaIngreso ya está en User con tipo compatible
    diasVacacionesAsignados?: number;
    vacacionesTomadas?: number;
}

// Caché global (persiste entre instancias del hook)
const usersCache = new Map<string, UserWithPuesto[]>();
const ubicacionesCache = new Map<string, Ubicacion[]>();
const puestosCache = new Map<string, Puesto[]>();

// Límites de caché
const MAX_CACHE_SIZE = 10;

const addToCache = <T,>(cache: Map<string, T[]>, key: string, data: T[]) => {
    if (cache.size >= MAX_CACHE_SIZE) {
        const firstKey = cache.keys().next().value;
        if (firstKey) cache.delete(firstKey);
    }
    cache.set(key, data);
};

export const useUsersManagement = () => {
    const [allUsers, setAllUsers] = useState<UserWithPuesto[]>([]);
    const [filteredActiveUsers, setFilteredActiveUsers] = useState<UserWithPuesto[]>([]);
    const [filteredDisabledUsers, setFilteredDisabledUsers] = useState<UserWithPuesto[]>([]);
    const [ubicaciones, setUbicaciones] = useState<Ubicacion[]>([]);
    const [puestos, setPuestos] = useState<Puesto[]>([]);
    const [loading, setLoading] = useState(false);
    const [modalLoading, setModalLoading] = useState(false);
    const [activeTab, setActiveTab] = useState<'active' | 'disabled'>('active');
    const [tablePageSize, setTablePageSize] = useState(10);

    // 🔥 Estados separados para cada modal
    const [selectedUserForHorarios, setSelectedUserForHorarios] = useState<UserWithPuesto | null>(null);
    const [selectedUserForPhoto, setSelectedUserForPhoto] = useState<UserWithPuesto | null>(null);

    const [userIdToDelete, setUserIdToDelete] = useState<string | null>(null);
    const [isDeleteConfirmModalOpen, setIsDeleteConfirmModalOpen] = useState(false);

    // ========================
    // FUNCIÓN PARA LIMPIAR CACHÉ Y RECARGAR
    // ========================
    const clearCacheAndReload = useCallback(async () => {
        // Limpiar todos los cachés
        usersCache.clear();
        ubicacionesCache.clear();
        puestosCache.clear();

        // Recargar los datos forzadamente
        await fetchUsers(true); // Forzar recarga
    }, []);

    // ========================
    // FUNCIÓN PARA ACTUALIZAR UN USUARIO LOCALMENTE
    // ========================
    const updateUserLocally = useCallback((updatedUser: UserWithPuesto) => {
        setAllUsers(prevUsers => {
            const newUsers = prevUsers.map(user =>
                user.id === updatedUser.id ? { ...user, ...updatedUser } : user
            );

            // Actualizar también los estados filtrados
            setFilteredActiveUsers(newUsers.filter(u => !u.disabled));
            setFilteredDisabledUsers(newUsers.filter(u => u.disabled));

            return newUsers;
        });
    }, []);

    // ========================
    // CARGA DE DATOS (con caché)
    // ========================

    const fetchUsers = useCallback(async (forceReload = false) => {
        const cacheKey = 'all';

        // Si no es recarga forzada y hay datos en caché, usar caché
        if (!forceReload && usersCache.has(cacheKey)) {
            const cached = usersCache.get(cacheKey)!;
            console.log('🟢 USANDO CACHÉ - Carga instantánea');
            setAllUsers(cached);
            setFilteredActiveUsers(cached.filter(u => !u.disabled));
            setFilteredDisabledUsers(cached.filter(u => u.disabled));
            return;
        }
        console.log('🔴 CONSULTANDO FIREBASE - Datos frescos');
        setLoading(true);
        try {
            const querySnapshot = await getDocs(collection(db, 'usuarios'));
            const usuarios: UserWithPuesto[] = querySnapshot.docs.map(doc => {
                const data = doc.data();

                const nombre = typeof data.nombre === 'string' ? data.nombre : 'Sin nombre';
                const email = typeof data.email === 'string' ? data.email : `sin-email-${doc.id}@empresa.com`;
                const roles = Array.isArray(data.roles) ? data.roles : [];

                // ✅ Normalizamos fechaNacimiento sin depender de window.firebase
                let fechaNacimiento: string | undefined = undefined;
                if (data.fechaNacimiento) {
                    try {
                        if (typeof data.fechaNacimiento === 'string') {
                            fechaNacimiento = data.fechaNacimiento;
                        } else if (typeof data.fechaNacimiento === 'object') {
                            const fn: any = data.fechaNacimiento;
                            if (typeof fn.toDate === 'function') {
                                // Timestamp de Firestore (modular SDK)
                                fechaNacimiento = dayjs(fn.toDate()).format('YYYY-MM-DD');
                            } else if ('seconds' in fn && 'nanoseconds' in fn) {
                                // Objeto tipo Timestamp serializado
                                const ms = fn.seconds * 1000 + Math.floor(fn.nanoseconds / 1e6);
                                fechaNacimiento = dayjs(ms).format('YYYY-MM-DD');
                            }
                        }
                    } catch (_) {
                        fechaNacimiento = undefined;
                    }
                }

                return {
                    id: doc.id,
                    nombre,
                    email,
                    roles,
                    photoUrl: data.photoUrl || null,
                    ubicacionesAsignadas: Array.isArray(data.ubicacionesAsignadas) ? data.ubicacionesAsignadas : [],
                    disabled: !!data.disabled,
                    disabledAt: data.disabledAt ?? null,
                    idPuesto: data.idPuesto?.id || (typeof data.idPuesto === 'string' ? data.idPuesto : undefined),
                    fechaIngreso: data.fechaIngreso,
                    ignorarRetardo: !!data.ignorarRetardo,
                    fechaNacimiento, // ✅ Ahora es string | undefined
                    jefeDirectoId: data.jefeDirectoId || null, // ✅ Asegúrate de que esté aquí
                    esJefe: !!data.esJefe, // ✅ Asegúrate de que esté aquí
                    // Empresa (multi-tenant)
                    empresaId: typeof data.empresaId === 'string'
                        ? data.empresaId
                        : (data.empresaId && typeof data.empresaId === 'object' && 'id' in data.empresaId
                            ? (data.empresaId as any).id
                            : data.empresaId ?? undefined),
                    empresaNombre: typeof data.empresaNombre === 'string' ? data.empresaNombre : undefined,
                    // Área / Dirección
                    areaDireccion: typeof data.areaDireccion === 'string' ? data.areaDireccion : undefined,
                    numeroColaboradorActual: (typeof data.numeroColaboradorActual === 'string' ? data.numeroColaboradorActual : null) ?? null,
                    historialNumeroColaborador: Array.isArray(data.historialNumeroColaborador)
                        ? data.historialNumeroColaborador.map((h: any) => ({
                            numero: String(h.numero),
                            fechaInicio: h?.fechaInicio ?? undefined,
                            fechaFin: h?.fechaFin ?? undefined,
                            motivo: typeof h?.motivo === 'string' ? h.motivo : undefined,
                            puestoId: typeof h?.puestoId === 'string' || h?.puestoId === null ? h.puestoId : undefined,
                            empresaId: typeof h?.empresaId === 'string' || h?.empresaId === null ? h.empresaId : undefined,
                        }))
                        : [],
                };
            });

            setAllUsers(usuarios);
            setFilteredActiveUsers(usuarios.filter(u => !u.disabled));
            setFilteredDisabledUsers(usuarios.filter(u => u.disabled));

            // Solo agregar al caché si es una recarga exitosa
            addToCache(usersCache, cacheKey, usuarios);
        } catch (error) {
            showNotification('error', 'Error', 'No se pudieron cargar los usuarios');
            console.error('Error fetching users:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchUbicaciones = useCallback(async () => {
        const cacheKey = 'all';
        if (ubicacionesCache.has(cacheKey)) {
            setUbicaciones(ubicacionesCache.get(cacheKey)!);
            return;
        }

        try {
            const snapshot = await getDocs(collection(db, 'ubicaciones'));
            const data: Ubicacion[] = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data() as Omit<Ubicacion, 'id'>,
            }));
            setUbicaciones(data);
            addToCache(ubicacionesCache, cacheKey, data);
        } catch (error) {
            showNotification('error', 'Error', 'No se pudieron cargar ubicaciones');
            console.error('Error fetching ubicaciones:', error);
        }
    }, []);

    const fetchPuestos = useCallback(async () => {
        const cacheKey = 'all';
        if (puestosCache.has(cacheKey)) {
            setPuestos(puestosCache.get(cacheKey)!);
            return;
        }

        try {
            const snapshot = await getDocs(collection(db, 'puestos'));
            const data: Puesto[] = snapshot.docs.map(doc => ({
                id: doc.id,
                nombrePuesto: doc.data().nombrePuesto || 'Sin nombre',
            }));
            setPuestos(data);
            addToCache(puestosCache, cacheKey, data);
        } catch (error) {
            showNotification('error', 'Error', 'No se pudieron cargar puestos');
            console.error('Error fetching puestos:', error);
        }
    }, []);

    // Cargar todo al inicio
    useEffect(() => {
        fetchUsers();
        fetchUbicaciones();
        fetchPuestos();
    }, [fetchUsers, fetchUbicaciones, fetchPuestos]);

    // ========================
    // BÚSQUEDA Y FILTROS
    // ========================

    const handleSearch = useCallback((searchTerm: string) => {
        const filtered = allUsers.filter(user =>
            (user.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
                user.email.toLowerCase().includes(searchTerm.toLowerCase())) &&
            (activeTab === 'active' ? !user.disabled : user.disabled)
        );

        if (activeTab === 'active') {
            setFilteredActiveUsers(filtered);
        } else {
            setFilteredDisabledUsers(filtered);
        }
    }, [allUsers, activeTab]);

    // ========================
    // CRUD DE USUARIOS
    // ========================

    const handleAddUser = useCallback(async (values: any) => {
        const { nombre, email, roles, photoFile, fechaNacimiento, idPuesto, ignorarRetardo } = values;
        setModalLoading(true);
        try {
            const functions = getFunctions();
            const createUser = httpsCallable(functions, 'createUserWithEmailLink');
            const result = await createUser({ email, nombre, roles });
            const data = result.data as { success: boolean; message: string; uid?: string };

            if (!data.success || !data.uid) throw new Error(data.message || 'Error al crear usuario');

            let photoUrl: string | null = null;
            if (photoFile) photoUrl = await uploadUserPhoto(data.uid, photoFile);

            await setDoc(doc(db, 'usuarios', data.uid), {
                email,
                nombre,
                roles,
                ubicacionesAsignadas: [],
                disabled: false,
                photoUrl,
                fechaNacimiento: fechaNacimiento ? dayjs(fechaNacimiento).format('YYYY-MM-DD') : null,
                idPuesto: idPuesto ? doc(db, 'puestos', idPuesto) : null,
                ignorarRetardo: !!ignorarRetardo,
            });

            await clearCacheAndReload();
            showNotification('success', 'Éxito', 'Usuario creado.');
        } catch (error: any) {
            const msg = error.code === 'functions/already-exists'
                ? 'El correo ya está en uso.'
                : error.message || 'Error al crear usuario';
            showNotification('error', 'Error', msg);
            throw error;
        } finally {
            setModalLoading(false);
        }
    }, [clearCacheAndReload]);

    const handleEditUser = useCallback(async (values: any) => {
        const { id, nombre, email, roles, photoFile, fechaNacimiento, idPuesto, ignorarRetardo } = values;
        setModalLoading(true);
        try {
            let updates: any = { nombre, email, roles };
            if (photoFile) updates.photoUrl = await uploadUserPhoto(id, photoFile);
            if (fechaNacimiento) updates.fechaNacimiento = fechaNacimiento;
            if (idPuesto) updates.idPuesto = doc(db, 'puestos', idPuesto);
            updates.ignorarRetardo = !!ignorarRetardo;

            await updateDoc(doc(db, 'usuarios', id), updates);
            await clearCacheAndReload();
            showNotification('success', 'Éxito', 'Usuario actualizado.');
        } catch (error: any) {
            showNotification('error', 'Error', error.message);
            throw error;
        } finally {
            setModalLoading(false);
        }
    }, [clearCacheAndReload]);

    const handleDisable = useCallback(async (id: string, disabledAt?: Date | null) => {
        setModalLoading(true);
        try {
            const functions = getFunctions();
            const result = await httpsCallable(functions, 'disableUser')({ userId: id });
            const data = result.data as { success: boolean; message: string };
            if (data.success) {
                await updateDoc(doc(db, 'usuarios', id), {
                    disabledAt: disabledAt ? disabledAt : serverTimestamp(),
                });
                await clearCacheAndReload();
                showNotification('success', 'Éxito', data.message);
            } else {
                throw new Error(data.message);
            }
        } catch (error: any) {
            const msg = error.code === 'functions/permission-denied'
                ? 'No tienes permisos.'
                : error.message || 'Error al inhabilitar';
            showNotification('error', 'Error', msg);
        } finally {
            setModalLoading(false);
        }
    }, [clearCacheAndReload]);

    const handleEnable = useCallback(async (id: string) => {
        setModalLoading(true);
        try {
            const functions = getFunctions();
            const result = await httpsCallable(functions, 'enableUser')({ userId: id });
            const data = result.data as { success: boolean; message: string };
            if (data.success) {
                await updateDoc(doc(db, 'usuarios', id), { disabledAt: null });
                await clearCacheAndReload();
                showNotification('success', 'Éxito', data.message);
            } else {
                throw new Error(data.message);
            }
        } catch (error: any) {
            const msg = error.code === 'functions/permission-denied'
                ? 'No tienes permisos.'
                : error.message || 'Error al habilitar';
            showNotification('error', 'Error', msg);
        } finally {
            setModalLoading(false);
        }
    }, [clearCacheAndReload]);
    const updateUser = useCallback(async (userId: string, updates: Partial<UserWithPuesto>) => {
        setModalLoading(true);
        try {
            // Preparar las actualizaciones para Firestore
            const firebaseUpdates: any = { ...updates };

            // Convertir fechaIngreso a formato correcto si está presente
            if (updates.fechaIngreso) {
                firebaseUpdates.fechaIngreso = updates.fechaIngreso;
            }

            // Convertir fechaNacimiento a string si está presente
            if (updates.fechaNacimiento) {
                if (updates.fechaNacimiento instanceof Date) {
                    firebaseUpdates.fechaNacimiento = dayjs(updates.fechaNacimiento).format('YYYY-MM-DD');
                } else if (typeof updates.fechaNacimiento === 'string') {
                    firebaseUpdates.fechaNacimiento = updates.fechaNacimiento;
                }
            }

            // Convertir idPuesto a referencia si está presente
            if (updates.idPuesto) {
                firebaseUpdates.idPuesto = doc(db, 'puestos', updates.idPuesto);
            }

            // Actualizar en Firestore
            await updateDoc(doc(db, 'usuarios', userId), firebaseUpdates);

            // Actualizar localmente
            updateUserLocally({ id: userId, ...updates } as UserWithPuesto);

            showNotification('success', 'Éxito', 'Usuario actualizado correctamente');
        } catch (error: any) {
            console.error('Error updating user:', error);
            showNotification('error', 'Error', error.message || 'No se pudo actualizar el usuario');
            throw error;
        } finally {
            setModalLoading(false);
        }
    }, [updateUserLocally]);

    const handleSendResetEmail = useCallback(async (email: string) => {
        setModalLoading(true);
        try {
            const result = await httpsCallable(getFunctions(), 'sendResetEmail')({ email });
            const data = result.data as { success: boolean; message: string };
            if (data.success) {
                showNotification('success', 'Éxito', data.message);
            } else {
                throw new Error(data.message);
            }
        } catch (error: any) {
            const msg = error.code === 'functions/not-found'
                ? 'Usuario no encontrado.'
                : error.message || 'Error al enviar correo';
            showNotification('error', 'Error', msg);
        } finally {
            setModalLoading(false);
        }
    }, []);

    const handleDelete = useCallback((id: string) => {
        setUserIdToDelete(id);
        setIsDeleteConfirmModalOpen(true);
    }, []);

    const handleConfirmDelete = useCallback(async () => {
        if (!userIdToDelete) return;
        setModalLoading(true);
        try {
            const result = await httpsCallable(getFunctions(), 'deleteUser')({ userId: userIdToDelete });
            const data = result.data as { success: boolean; message: string };
            if (!data.success) throw new Error(data.message);

            const horariosSnapshot = await getDocs(query(collection(db, 'horarios'), where('userId', '==', userIdToDelete)));
            await Promise.all(horariosSnapshot.docs.map(d => deleteDoc(d.ref)));

            await clearCacheAndReload();
            showNotification('success', 'Éxito', data.message);
        } catch (error: any) {
            const msg = error.code === 'functions/failed-precondition'
                ? 'El usuario debe estar inhabilitado antes de eliminar.'
                : error.message || 'Error al eliminar';
            showNotification('error', 'Error', msg);
        } finally {
            setModalLoading(false);
            setIsDeleteConfirmModalOpen(false);
            setUserIdToDelete(null);
        }
    }, [userIdToDelete, clearCacheAndReload]);

    const handleCloseDeleteModal = useCallback(() => {
        setIsDeleteConfirmModalOpen(false);
        setUserIdToDelete(null);
    }, []);

    // ========================
    // MODALES Y SELECCIÓN - 🔥 FUNCIONES SEPARADAS
    // ========================

    const openUserLocationHorarioModal = useCallback((user: UserWithPuesto) => {
        setSelectedUserForHorarios(user);
    }, []);

    const closeUserLocationHorarioModal = useCallback(() => {
        setSelectedUserForHorarios(null);
    }, []);

    const openPhotoModal = useCallback((user: UserWithPuesto) => {
        setSelectedUserForPhoto(user);
    }, []);

    const closePhotoModal = useCallback(() => {
        setSelectedUserForPhoto(null);
    }, []);

    const handleUploadPhoto = useCallback(async (user: UserWithPuesto, file: File | null) => {
        setModalLoading(true);
        try {
            let photoUrl: string | null = null;
            if (file) photoUrl = await uploadUserPhoto(user.id, file);
            await updateDoc(doc(db, 'usuarios', user.id), { photoUrl });
            await clearCacheAndReload();
            showNotification('success', 'Éxito', 'Foto actualizada.');
        } catch (error: any) {
            showNotification('error', 'Error', error.message);
        } finally {
            setModalLoading(false);
        }
    }, [clearCacheAndReload]);

    // ========================
    // NOTIFICACIONES
    // ========================

    const showNotification = (type: 'success' | 'error', message: string, description?: string) => {
        notification[type]({ message, description });
    };

    // ========================
    // DATOS ORDENADOS
    // ========================

    const sortedActiveUsers = useMemo(
        () => filteredActiveUsers.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)),
        [filteredActiveUsers]
    );

    const sortedDisabledUsers = useMemo(
        () => filteredDisabledUsers.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)),
        [filteredDisabledUsers]
    );

    return {
        // Estados
        allUsers,
        filteredActiveUsers,
        filteredDisabledUsers,
        ubicaciones,
        puestos,
        loading,
        modalLoading,
        activeTab,
        tablePageSize,
        selectedUserForHorarios,
        selectedUserForPhoto,
        isDeleteConfirmModalOpen,
        userIdToDelete,

        // Funciones
        setActiveTab,
        setTablePageSize,
        handleSearch,
        handleAddUser,
        handleEditUser,
        handleDisable,
        handleEnable,
        handleSendResetEmail,
        handleDelete,
        handleConfirmDelete,
        handleCloseDeleteModal,
        openUserLocationHorarioModal,
        closeUserLocationHorarioModal,
        openPhotoModal,
        updateUser,
        closePhotoModal,
        handleUploadPhoto,
        fetchUsers,
        clearCacheAndReload, // ✅ Exportar función de limpieza
        updateUserLocally, // ✅ Exportar función de actualización local

        // Datos procesados
        sortedActiveUsers,
        sortedDisabledUsers,
    };
};