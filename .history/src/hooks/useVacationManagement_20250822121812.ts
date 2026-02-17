// src/hooks/useVacationManagement.ts
import { useState, useEffect } from 'react';
import { notification } from 'antd';
import dayjs from 'dayjs';
import { vacationService } from '../services/vacationService';

export interface RegistroVacacion {
    id?: string;
    userId: string;
    fechaInicio: Date;
    fechaFin: Date;
    diasTomados: number;
    tipo: 'vacaciones';
    observaciones?: string;
    createdAt: Date;
    status: 'aprobado' | 'pendiente' | 'rechazado';
    aprobadoPor?: string;
}

export interface VacationStats {
    totalVacacionesDisponibles: number;
    totalVacacionesTomadas: number;
    vacacionesPendientes: number;
    empleadosConVacacionesVenciendo: number;
}

export interface AntiguedadInfo {
    años: number;
    meses: number;
    dias: number;
}

export const useVacationManagement = () => {
    const [vacationRecords, setVacationRecords] = useState<RegistroVacacion[]>([]);
    const [loading, setLoading] = useState(false);

    // Cargar registros de vacaciones
    const loadVacationRecords = async () => {
        setLoading(true);
        try {
            const records = await vacationService.getVacationRecords();
            setVacationRecords(records);
        } catch (error) {
            console.error('Error loading vacation records:', error);
            notification.error({
                message: 'Error',
                description: 'No se pudieron cargar los registros de vacaciones'
            });
        } finally {
            setLoading(false);
        }
    };

    // Registrar vacaciones
    const addVacationRecord = async (record: Omit<RegistroVacacion, 'id' | 'createdAt'>) => {
        try {
            await vacationService.addVacationRecord(record);
            notification.success({
                message: 'Vacaciones registradas',
                description: `${record.diasTomados} días de vacaciones registrados correctamente`
            });
            await loadVacationRecords();
        } catch (error) {
            console.error('Error adding vacation record:', error);
            notification.error({
                message: 'Error',
                description: 'No se pudieron registrar las vacaciones'
            });
            throw error;
        }
    };

    // Actualizar registro de vacaciones
    const updateVacationRecord = async (id: string, updates: Partial<RegistroVacacion>) => {
        try {
            await vacationService.updateVacationRecord(id, updates);
            notification.success({
                message: 'Registro actualizado',
                description: 'El registro de vacaciones ha sido actualizado'
            });
            await loadVacationRecords();
        } catch (error) {
            console.error('Error updating vacation record:', error);
            notification.error({
                message: 'Error',
                description: 'No se pudo actualizar el registro'
            });
            throw error;
        }
    };

    // Eliminar registro de vacaciones
    const deleteVacationRecord = async (id: string) => {
        try {
            await vacationService.deleteVacationRecord(id);
            notification.success({
                message: 'Registro eliminado',
                description: 'El registro de vacaciones ha sido eliminado'
            });
            await loadVacationRecords();
        } catch (error) {
            console.error('Error deleting vacation record:', error);
            notification.error({
                message: 'Error',
                description: 'No se pudo eliminar el registro'
            });
            throw error;
        }
    };

    // Calcular antigüedad
    const calcularAntiguedad = (fechaIngreso: any): AntiguedadInfo => {
        if (!fechaIngreso) {
            console.warn('fechaIngreso es null, undefined o inválido');
            return { años: 0, meses: 0, dias: 0 };
        }

        let fecha: dayjs.Dayjs;

        // Caso 1: Firebase Timestamp { seconds, nanoseconds }
        if (typeof fechaIngreso === 'object' && 'seconds' in fechaIngreso) {
            console.log('Detectado Timestamp de Firebase:', fechaIngreso);
            fecha = dayjs(fechaIngreso.seconds * 1000);
        }
        // Caso 2: Objeto con toDate() (como Firestore Timestamp o Date)
        else if (typeof fechaIngreso.toDate === 'function') {
            console.log('Detectado objeto con toDate():', fechaIngreso);
            fecha = dayjs(fechaIngreso.toDate());
        }
        // Caso 3: String ISO
        else if (typeof fechaIngreso === 'string') {
            console.log('Detectado string:', fechaIngreso);
            fecha = dayjs(fechaIngreso);
        }
        // Caso 4: Date
        else if (fechaIngreso instanceof Date) {
            console.log('Detectado Date:', fechaIngreso);
            fecha = dayjs(fechaIngreso);
        } else {
            console.error('Tipo desconocido de fechaIngreso:', typeof fechaIngreso, fechaIngreso);
            return { años: 0, meses: 0, dias: 0 };
        }

        const hoy = dayjs();

        if (!fecha.isValid()) {
            console.error('Fecha inválida después de conversión:', fechaIngreso);
            return { años: 0, meses: 0, dias: 0 };
        }

        if (fecha.isAfter(hoy)) {
            console.warn('Fecha de ingreso futura:', fecha.format());
            return { años: 0, meses: 0, dias: 0 };
        }

        const años = hoy.diff(fecha, 'year');
        const mesInicial = fecha.add(años, 'year');
        const meses = hoy.diff(mesInicial, 'month');
        const diaInicial = mesInicial.add(meses, 'month');
        const dias = hoy.diff(diaInicial, 'day');

        return { años, meses, dias };
    };

    // Calcular días de vacaciones según antigüedad
    const calcularDiasVacaciones = (fechaIngreso: any): number => {
        const { años } = calcularAntiguedad(fechaIngreso);

        if (años < 1) return 0;
        if (años === 1) return 12;
        if (años === 2) return 14;
        if (años === 3) return 16;
        if (años === 4) return 18;
        if (años >= 5 && años <= 9) return 20;
        if (años >= 10 && años <= 14) return 22;
        if (años >= 15 && años <= 19) return 24;
        if (años >= 20 && años <= 24) return 26;
        if (años >= 25 && años <= 29) return 28;
        return 28 + (Math.floor((años - 25) / 5) * 2);
    };

    // Calcular vacaciones tomadas en el año actual
    const calcularVacacionesTomadas = (userId: string): number => {
        const currentYear = dayjs().year();
        return vacationRecords
            .filter(record =>
                record.userId === userId &&
                dayjs(record.fechaInicio).year() === currentYear &&
                record.status === 'aprobado'
            )
            .reduce((total, record) => total + record.diasTomados, 0);
    };

    // Calcular fecha de vencimiento de vacaciones
    const calcularFechaVencimientoVacaciones = (fechaIngreso: any) => {
        if (!fechaIngreso) return dayjs().add(1, 'year');

        const fecha = dayjs(
            typeof fechaIngreso === 'object' && 'toDate' in fechaIngreso
                ? fechaIngreso.toDate()
                : fechaIngreso
        );

        const proximoAniversario = fecha.add(1, 'year');
        return proximoAniversario.add(1, 'year');
    };

    // Obtener último registro de vacaciones
    const getUltimoRegistroVacaciones = (userId: string) => {
        const userRecords = vacationRecords
            .filter(record => record.userId === userId && record.status === 'aprobado')
            .sort((a, b) => dayjs(b.fechaFin).unix() - dayjs(a.fechaFin).unix());

        return userRecords[0] || null;
    };

    // Obtener registros de un usuario específico
    const getUserVacationRecords = (userId: string) => {
        return vacationRecords.filter(record => record.userId === userId);
    };

    // Calcular estadísticas
    const calculateVacationStats = (allUsers: any[]): VacationStats => {
        let totalDisponibles = 0;
        let totalTomadas = 0;
        let pendientes = 0;
        let venciendo = 0;

        allUsers.forEach(user => {
            const corresponden = calcularDiasVacaciones(user.fechaIngreso);
            const tomadas = calcularVacacionesTomadas(user.id);
            const disponibles = corresponden - tomadas;

            totalDisponibles += disponibles;
            totalTomadas += tomadas;

            if (disponibles > 0) {
                pendientes++;

                // Verificar si vencen en los próximos 30 días
                const fechaVencimiento = calcularFechaVencimientoVacaciones(user.fechaIngreso);
                const diasParaVencer = dayjs(fechaVencimiento).diff(dayjs(), 'days');
                if (diasParaVencer <= 30) {
                    venciendo++;
                }
            }
        });

        return {
            totalVacacionesDisponibles: totalDisponibles,
            totalVacacionesTomadas: totalTomadas,
            vacacionesPendientes: pendientes,
            empleadosConVacacionesVenciendo: venciendo
        };
    };

    // Filtrar usuarios según criterio
    const filterUsers = (users: any[], filter: string) => {
        switch (filter) {
            case 'vencen_pronto':
                return users.filter(user => {
                    const disponibles = calcularDiasVacaciones(user.fechaIngreso) - calcularVacacionesTomadas(user.id);
                    const fechaVencimiento = calcularFechaVencimientoVacaciones(user.fechaIngreso);
                    const diasParaVencer = dayjs(fechaVencimiento).diff(dayjs(), 'days');
                    return disponibles > 0 && diasParaVencer <= 30;
                });
            case 'disponibles':
                return users.filter(user => {
                    const disponibles = calcularDiasVacaciones(user.fechaIngreso) - calcularVacacionesTomadas(user.id);
                    return disponibles > 0;
                });
            case 'sin_tomar':
                return users.filter(user => calcularVacacionesTomadas(user.id) === 0);
            default:
                return users;
        }
    };

    useEffect(() => {
        loadVacationRecords();
    }, []);

    return {
        // Estados
        vacationRecords,
        loading,

        // Acciones
        loadVacationRecords,
        addVacationRecord,
        updateVacationRecord,
        deleteVacationRecord,

        // Funciones de cálculo
        calcularAntiguedad,
        calcularDiasVacaciones,
        calcularVacacionesTomadas,
        calcularFechaVencimientoVacaciones,
        getUltimoRegistroVacaciones,
        getUserVacationRecords,
        calculateVacationStats,
        filterUsers
    };
};