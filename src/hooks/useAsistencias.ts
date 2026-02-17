// src/hooks/useAsistencias.ts

import { useState, useEffect, useCallback } from 'react';
import { notification } from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { db, collection, getDocs, getDoc, doc } from '../services/firebaseConfig';
import { Timestamp } from 'firebase/firestore';
import { RegistroAsistenciaExtended } from '../types/RegistroAsistencia';
import { User } from '../types/User';
import { Ubicacion } from '../types/Ubicacion';
import { getAsistencias, getChequeos, updateComentario, updateUniforme, updateChequeo, deleteChequeo } from '../services/asistenciasService';
import { solicitudVacacionesPermisosService } from '../services/SolicitudVacacionesPermisosService';

interface Filters {
  mes: Dayjs | null;
  dia: Dayjs | null;
  userId: string | undefined;
}

// 🔽 Caché: clave = "2025-09-28" (día) o "2025-09" (mes)
type CacheKey = string;
const cache = new Map<CacheKey, RegistroAsistenciaExtended[]>();

// Límite opcional de caché (ej. 30 días)
const MAX_CACHE_SIZE = 30;

const addToCache = (key: CacheKey, data: RegistroAsistenciaExtended[]) => {
  if (cache.size >= MAX_CACHE_SIZE) {
    const iterator = cache.keys().next();
    if (!iterator.done) {
      const firstKey = iterator.value;
      console.log('🧹 [CACHE] Límite alcanzado. Eliminando entrada más antigua:', firstKey);
      cache.delete(firstKey);
    }
  }
  cache.set(key, data);
};

export const useAsistencias = () => {
  const [registros, setRegistros] = useState<RegistroAsistenciaExtended[]>([]);
  const [ubicaciones, setUbicaciones] = useState<Ubicacion[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterLoading, setFilterLoading] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  const [filters, setFilters] = useState<Filters>({
    mes: null,
    dia: null,
    userId: undefined,
  });

  console.log('🟡 [useAsistencias] Estado:', { filters, loading, registros: registros.length });

  const fetchUbicaciones = useCallback(async () => {
    console.log('📍 [fetchUbicaciones] Cargando ubicaciones...');
    try {
      const querySnapshot = await getDocs(collection(db, 'ubicaciones'));
      const ubicacionesData = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        nombre: doc.data().nombre || '',
      })) as Ubicacion[];
      setUbicaciones(ubicacionesData);
      console.log('✅ [fetchUbicaciones] Cargadas:', ubicacionesData.length);
    } catch (error) {
      console.error('❌ [fetchUbicaciones] Error:', error);
    }
  }, []);

  const fetchAsistencias = useCallback(async () => {
    console.log('📥 [fetchAsistencias] Iniciando...');
    console.log('🔍 Filtros:', {
      mes: filters.mes?.format('MM/YYYY'),
      dia: filters.dia?.format('DD/MM/YYYY'),
      userId: filters.userId,
    });

    if (!filters.mes) {
      notification.error({
        message: 'Error',
        description: 'Por favor selecciona un mes para filtrar.',
      });
      return;
    }

    // 🗓️ Determinar rango
    const isDaily = filters.dia !== null;
    const rangeStart = isDaily ? filters.dia! : filters.mes.startOf('month');
    const rangeEnd = isDaily ? filters.dia! : filters.mes.endOf('month');

    // 🔑 Generar clave de caché
    const cacheKey = isDaily
      ? rangeStart.format('YYYY-MM-DD')
      : rangeStart.format('YYYY-MM');

    console.log('🎯 Clave de caché:', cacheKey);
    console.log('👥 Filtro por usuario:', !!filters.userId);

    // ✅ Si hay caché y no hay filtro por usuario → usar caché
    if (cache.has(cacheKey) && !filters.userId) {
      console.log('✅ [CACHE HIT] Usando datos en caché para:', cacheKey);
      const cached = cache.get(cacheKey)!;
      setRegistros(cached);
      setPagination((prev) => ({ ...prev, total: cached.length }));
      return;
    }

    try {
      setLoading(true);

      const startDate = Timestamp.fromDate(rangeStart.startOf('day').toDate());
      const endDate = Timestamp.fromDate(rangeEnd.endOf('day').toDate());

      console.log('⏰ Consultando Firestore entre:', startDate.toDate(), 'y', endDate.toDate());

      const asistencias = await getAsistencias(startDate, endDate, filters.userId);
      console.log('📦 Documentos obtenidos:', asistencias.docs.length);

      if (asistencias.docs.length === 0) {
        const emptyResult: RegistroAsistenciaExtended[] = [];
        setRegistros(emptyResult);
        setPagination((prev) => ({ ...prev, total: 0 }));
        if (!filters.userId) addToCache(cacheKey, emptyResult);
        return;
      }

      const promises = asistencias.docs.map(async (asistenciaDoc) => {
        const data = asistenciaDoc.data();
        let userData: User | undefined = undefined;

        if (data.userId) {
          try {
            const userDoc = await getDoc(doc(db, 'usuarios', data.userId));
            if (userDoc.exists()) {
              userData = { id: userDoc.id, ...userDoc.data() } as User;
            }
          } catch (error) {
            console.error(`❌ Error al cargar usuario ${data.userId}:`, error);
          }
        }

        const chequeos = await getChequeos(asistenciaDoc.id);

        let timestamp: Date;
        if (data.timestamp instanceof Timestamp) {
          timestamp = data.timestamp.toDate();
        } else if (data.timestamp instanceof Date) {
          timestamp = data.timestamp;
        } else {
          timestamp = new Date();
        }

        return {
          id: asistenciaDoc.id,
          userId: data.userId || '',
          ubicacionId: data.ubicacionId || '',
          chequeos,
          timestamp,
          comentario: data.comentario,
          trajoUniforme: data.trajoUniforme || false,
          userData,
          ubicacionData: undefined,
        } as RegistroAsistenciaExtended;
      });

      const results = await Promise.all(promises);
      console.log('🎉 Procesados:', results.length, 'registros');

      // 🎯 Obtener permisos del día si estamos filtrando por día específico
      if (isDaily && rangeStart) {
        console.log('📋 [fetchAsistencias] Obteniendo permisos del día:', rangeStart.format('DD/MM/YYYY'));
        try {
          const resumenPermisos = await solicitudVacacionesPermisosService.getResumenPermisosDelDia(rangeStart.toDate());
          console.log('✅ [fetchAsistencias] Permisos encontrados:', resumenPermisos.size);
          
          // Agregar información de permisos a los registros existentes
          results.forEach(registro => {
            if (registro.userId && resumenPermisos.has(registro.userId)) {
              registro.permisoDelDia = resumenPermisos.get(registro.userId);
            }
          });

          // 🆕 Crear registros virtuales para usuarios con permisos pero sin asistencia
          const usuariosConAsistencia = new Set(results.map(r => r.userId));
          const registrosVirtuales: RegistroAsistenciaExtended[] = [];

          for (const [userId, permisoInfo] of resumenPermisos.entries()) {
            if (!usuariosConAsistencia.has(userId)) {
              console.log('👻 [fetchAsistencias] Creando registro virtual para usuario con permiso:', userId);
              
              // Obtener datos del usuario
              let userData: User | undefined = undefined;
              try {
                const userDoc = await getDoc(doc(db, 'usuarios', userId));
                if (userDoc.exists()) {
                  userData = { id: userDoc.id, ...userDoc.data() } as User;
                }
              } catch (error) {
                console.error(`❌ Error al cargar usuario ${userId}:`, error);
              }

              // Crear registro virtual
              const duracion = permisoInfo.esMedioDia 
                ? `medio día (${permisoInfo.horaInicio || ''} - ${permisoInfo.horaFin || ''})`
                : 'día completo';
              
              const registroVirtual: RegistroAsistenciaExtended = {
                id: `virtual-${userId}-${rangeStart.format('YYYY-MM-DD')}`,
                userId,
                ubicacionId: '',
                chequeos: [],
                timestamp: rangeStart.toDate(),
                comentario: `Usuario con ${permisoInfo.tipo.toLowerCase()} aprobado - ${duracion}`,
                trajoUniforme: false,
                userData,
                permisoDelDia: permisoInfo
              };

              registrosVirtuales.push(registroVirtual);
              usuariosConAsistencia.add(userId); // Agregar a la lista para evitar duplicados
            }
          }

          // 🆕 Crear registros virtuales para empleados de OFICINA activos que no asistieron
          console.log('👥 [fetchAsistencias] Obteniendo empleados de oficina activos...');
          try {
            const usuariosSnapshot = await getDocs(collection(db, 'usuarios'));
            const empleadosActivos = usuariosSnapshot.docs
              .map(doc => ({ id: doc.id, ...doc.data() } as User))
              .filter(user => 
                !user.disabled && // Solo empleados activos
                !user.roles?.includes('usuario_campo') && // Excluir usuarios de campo
                !user.roles?.includes('campo') // Excluir usuarios con rol de campo (por si acaso)
              );

            console.log('📊 [fetchAsistencias] Empleados activos encontrados:', empleadosActivos.length);
            console.log('📊 [fetchAsistencias] Empleados con asistencia:', usuariosConAsistencia.size);

            for (const empleado of empleadosActivos) {
              if (!usuariosConAsistencia.has(empleado.id)) {
                console.log('👻 [fetchAsistencias] Creando registro virtual para empleado ausente:', empleado.nombre);
                
                // Crear registro virtual para empleado ausente
                const registroVirtual: RegistroAsistenciaExtended = {
                  id: `virtual-ausente-${empleado.id}-${rangeStart.format('YYYY-MM-DD')}`,
                  userId: empleado.id,
                  ubicacionId: '',
                  chequeos: [],
                  timestamp: rangeStart.toDate(),
                  comentario: '', // Sin comentario inicial, el usuario puede agregarlo
                  trajoUniforme: false,
                  userData: empleado
                };

                registrosVirtuales.push(registroVirtual);
              }
            }
          } catch (error) {
            console.error('❌ [fetchAsistencias] Error al obtener empleados activos:', error);
          }

          if (registrosVirtuales.length > 0) {
            console.log('✨ [fetchAsistencias] Agregando', registrosVirtuales.length, 'registros virtuales');
            results.push(...registrosVirtuales);
          }
        } catch (error) {
          console.error('❌ [fetchAsistencias] Error al obtener permisos:', error);
        }
      }

      // ✅ Guardar en caché solo si no hay filtro por usuario
      if (!filters.userId) {
        addToCache(cacheKey, results);
        console.log('💾 [CACHE SAVE] Guardado para:', cacheKey);
      }

      setRegistros(results);
      setPagination((prev) => ({ ...prev, total: results.length }));
    } catch (error) {
      console.error('💥 [fetchAsistencias] Error:', error);
      notification.error({
        message: 'Error',
        description: 'No se pudieron cargar los registros.',
      });
    } finally {
      setLoading(false);
    }
  }, [filters.mes, filters.dia, filters.userId]);

  const handleFilter = useCallback(() => {
    console.log('🔍 [handleFilter] Aplicando filtros...');
    setFilterLoading(true);
    fetchAsistencias().finally(() => {
      console.log('⏳ [handleFilter] Finalizado');
      setFilterLoading(false);
    });
  }, [fetchAsistencias]);

  const resetFilters = useCallback(() => {
    console.log('🧹 [resetFilters] Reseteando a hoy...');
    const hoy = dayjs();
    setFilters({
      mes: hoy,
      dia: hoy,
      userId: undefined,
    });
  }, []);

  const handleCommentSave = useCallback(async (recordId: string, comment: string) => {
    try {
      await updateComentario(recordId, comment.trim() || null);

      setRegistros((prev) =>
        prev.map((item) =>
          item.id === recordId
            ? { ...item, comentario: comment.trim() || null }
            : item
        )
      );

      // 🔁 Invalidar caché del día
      const record = registros.find(r => r.id === recordId);
      if (record && !filters.userId) {
        const dayKey = dayjs(record.timestamp).format('YYYY-MM-DD');
        if (cache.has(dayKey)) {
          cache.delete(dayKey);
          console.log('🧹 [CACHE] Invalidado:', dayKey);
        }
      }

      notification.success({
        message: 'Éxito',
        description: 'Comentario guardado.',
      });
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo guardar el comentario.',
      });
      console.error('Error save comment:', error);
    }
  }, [registros, filters.userId]);

  const handleToggleUniforme = useCallback(async (recordId: string, currentValue: boolean) => {
    try {
      const newValue = !currentValue;
      await updateUniforme(recordId, newValue);

      setRegistros((prev) =>
        prev.map((item) =>
          item.id === recordId
            ? { ...item, trajoUniforme: newValue }
            : item
        )
      );

      // 🔁 Invalidar caché del día
      const record = registros.find(r => r.id === recordId);
      if (record && !filters.userId) {
        const dayKey = dayjs(record.timestamp).format('YYYY-MM-DD');
        if (cache.has(dayKey)) {
          cache.delete(dayKey);
          console.log('🧹 [CACHE] Invalidado por uniforme:', dayKey);
        }
      }

      notification.success({
        message: 'Éxito',
        description: `Uniforme ${newValue ? 'marcado' : 'desmarcado'}.`,
      });
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudo actualizar el uniforme.',
      });
      console.error('Error toggle uniforme:', error);
    }
  }, [registros, filters.userId]);

  const handleEditChequeosSave = useCallback(async (recordId: string, values: any, currentRecord: RegistroAsistenciaExtended) => {
    try {
      const chequeosRef = collection(db, 'registros_asistencia', recordId, 'chequeos');
      const chequeosSnapshot = await getDocs(chequeosRef);
      const existingChequeos = chequeosSnapshot.docs.reduce((acc, doc) => ({
        ...acc,
        [doc.data().tipo]: doc.id,
      }), {} as { [key: string]: string });

      const updates = [
        { tipo: 'entrada', data: values.entrada },
        { tipo: 'inicioComida', data: values.inicioComida },
        { tipo: 'finComida', data: values.finComida },
        { tipo: 'salida', data: values.salida },
      ];

      for (const { tipo, data } of updates) {
        if (data?.time) {
          const fecha = dayjs(currentRecord.timestamp)
            .set('hour', data.time.hour())
            .set('minute', data.time.minute())
            .toDate();

          const chequeoData: any = {
            tipo,
            fecha: Timestamp.fromDate(fecha),
            ubicacionId: data.ubicacionId || currentRecord.ubicacionId,
            pendienteValidacionGeolocalizacion: currentRecord.chequeos.find((c) => c.tipo === tipo)?.pendienteValidacionGeolocalizacion || false,
          };

          if (tipo === 'entrada') {
            chequeoData.esRetardo = data.esRetardo === true;
          }

          if (existingChequeos[tipo]) {
            await updateChequeo(recordId, existingChequeos[tipo], chequeoData);
          } else {
            await updateChequeo(recordId, null, chequeoData);
          }
        }
      }

      // 🔁 Invalidar caché del día
      const dayKey = dayjs(currentRecord.timestamp).format('YYYY-MM-DD');
      if (cache.has(dayKey)) {
        cache.delete(dayKey);
        console.log('🧹 [CACHE] Invalidado por edición de horarios:', dayKey);
      }

      await fetchAsistencias();
      notification.success({
        message: 'Éxito',
        description: 'Horarios actualizados.',
      });
    } catch (error) {
      notification.error({
        message: 'Error',
        description: 'No se pudieron actualizar los horarios.',
      });
      console.error('Error edit chequeos:', error);
    }
  }, [fetchAsistencias]);

  const handleDeleteChequeo = useCallback(async (recordId: string, tipo: string) => {
    try {
      await deleteChequeo(recordId, tipo);

      // 🔁 Invalidar caché del día
      const record = registros.find(r => r.id === recordId);
      if (record && !filters.userId) {
        const dayKey = dayjs(record.timestamp).format('YYYY-MM-DD');
        if (cache.has(dayKey)) {
          cache.delete(dayKey);
          console.log('🧹 [CACHE] Invalidado por eliminación:', dayKey);
        }
      }

      notification.success({
        message: 'Éxito',
        description: `${tipo} eliminado.`,
      });
    } catch (error) {
      notification.error({
        message: 'Error',
        description: `No se pudo eliminar el ${tipo}.`,
      });
      console.error('Error delete chequeo:', error);
    }
  }, [registros, filters.userId]);


  useEffect(() => {
    fetchUbicaciones();
  }, [fetchUbicaciones]);

  return {
    registros,
    ubicaciones,
    loading,
    filterLoading,
    pagination,
    setPagination,
    filters,
    setFilters,
    handleFilter,
    resetFilters,
    handleCommentSave,
    handleToggleUniforme,
    handleEditChequeosSave,
    handleDeleteChequeo,
  };
};