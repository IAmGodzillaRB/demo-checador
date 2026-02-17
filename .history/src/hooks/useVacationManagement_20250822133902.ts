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

    // Calcular antigüedad completa
    const calcularAntiguedad = (fechaIngreso: any): AntiguedadInfo => {
        if (!fechaIngreso) return { años: 0, meses: 0, dias: 0 };

        let fecha: dayjs.Dayjs;

        if (typeof fechaIngreso === 'object' && 'seconds' in fechaIngreso) {
            fecha = dayjs(fechaIngreso.seconds * 1000);
        } else if (typeof fechaIngreso.toDate === 'function') {
            fecha = dayjs(fechaIngreso.toDate());
        } else if (typeof fechaIngreso === 'string') {
            fecha = dayjs(fechaIngreso);
        } else if (fechaIngreso instanceof Date) {
            fecha = dayjs(fechaIngreso);
        } else {
            return { años: 0, meses: 0, dias: 0 };
        }

        const hoy = dayjs();
        if (!fecha.isValid() || fecha.isAfter(hoy)) return { años: 0, meses: 0, dias: 0 };

        const años = hoy.diff(fecha, 'year');
        const mesInicial = fecha.add(años, 'year');
        const meses = hoy.diff(mesInicial, 'month');
        const diaInicial = mesInicial.add(meses, 'month');
        const dias = hoy.diff(diaInicial, 'day');

        return { años, meses, dias };
    };

    // Calcular días por antigüedad (para periodo actual)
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
        return 28 + Math.floor((años - 25) / 5) * 2;
    };

    // Calcular vacaciones tomadas en el año actual (periodo vigente)
    const calcularVacacionesTomadas = (userId: string): number => {
        const currentYear = dayjs().year();
        return vacationRecords
            .filter(record =>
                record.userId === userId &&
                dayjs(record.fechaInicio).year() === currentYear &&
                record.status === 'aprobado'
            )
            .reduce((sum, r) => sum + r.diasTomados, 0);
    };

    // Calcular fecha de vencimiento: 1 año después del aniversario
    const calcularFechaVencimientoVacaciones = (fechaIngreso: any) => {
        if (!fechaIngreso) return dayjs().add(1, 'year');

        // Convertir a Date si es Timestamp
        let date: Date;
        if (fechaIngreso instanceof Date) {
            date = fechaIngreso;
        } else if (typeof fechaIngreso === 'object' && 'seconds' in fechaIngreso) {
            date = new Date(fechaIngreso.seconds * 1000);
        } else if (typeof fechaIngreso.toDate === 'function') {
            date = fechaIngreso.toDate();
        } else {
            return dayjs().add(1, 'year');
        }

        const ingreso = dayjs(date);
        const hoy = dayjs();

        // Calcular el último aniversario (años cumplidos)
        const anosCumplidos = hoy.diff(ingreso, 'year');
        const aniversarioActual = ingreso.add(anosCumplidos, 'year'); // Ej: 20/08/2025

        // Las vacaciones del periodo actual vencen 1 año después del aniversario
        return aniversarioActual.add(1, 'year'); // → 20/08/2026
    };

    const getDiasVencidos = (fechaIngreso: any, userId: string): number => {
        if (!fechaIngreso) return 0;

        // Convertir a dayjs
        let ingreso: dayjs.Dayjs;
        if (typeof fechaIngreso === 'object' && 'seconds' in fechaIngreso) {
            ingreso = dayjs(fechaIngreso.seconds * 1000);
        } else if (typeof fechaIngreso.toDate === 'function') {
            ingreso = dayjs(fechaIngreso.toDate());
        } else if (fechaIngreso instanceof Date) {
            ingreso = dayjs(fechaIngreso);
        } else {
            return 0;
        }

        const hoy = dayjs();
        let currentYear = 1;
        let inicioPeriodo = ingreso;
        let finPeriodo = ingreso.add(1, 'year');
        let totalVencidos = 0;

        // Recorrer todos los periodos completos (aniversarios pasados)
        while (finPeriodo.isBefore(hoy) || finPeriodo.isSame(hoy, 'day')) {
            // Calcular días correspondientes para este año
            const getDiasPorAnio = (anio: number) => {
                if (anio === 1) return 12;
                if (anio === 2) return 14;
                if (anio === 3) return 16;
                if (anio === 4) return 18;
                if (anio >= 5 && anio <= 9) return 20;
                if (anio >= 10 && anio <= 14) return 22;
                if (anio >= 15 && anio <= 19) return 24;
                if (anio >= 20 && anio <= 24) return 26;
                if (anio >= 25 && anio <= 29) return 28;
                return 28 + Math.floor((anio - 25) / 5) * 2;
            };

            const diasCorresponden = getDiasPorAnio(currentYear);

            // Días tomados en este periodo
            const diasTomados = vacationRecords
                .filter(r =>
                    r.userId === userId &&
                    r.status === 'aprobado' &&
                    dayjs(r.fechaInicio).isAfter(inicioPeriodo) &&
                    dayjs(r.fechaInicio).isBefore(finPeriodo)
                )
                .reduce((sum, r) => sum + r.diasTomados, 0);

            const disponibles = diasCorresponden - diasTomados;

            // Fecha de vencimiento: 1 año después del fin del periodo
            const fechaVencimiento = finPeriodo.add(1, 'year');

            // Si ya pasó la fecha de vencimiento y hay días no usados
            if (fechaVencimiento.isBefore(hoy) && disponibles > 0) {
                totalVencidos += disponibles;
            }

            // Siguiente periodo
            currentYear++;
            inicioPeriodo = finPeriodo;
            finPeriodo = finPeriodo.add(1, 'year');
        }

        return totalVencidos;
    };

    // Nueva: obtener periodos de vacaciones
    const getVacationPeriods = (fechaIngreso: any, userId: string) => {
        if (!fechaIngreso) return [];

        let fecha: dayjs.Dayjs;

        if (typeof fechaIngreso === 'object' && 'seconds' in fechaIngreso) {
            fecha = dayjs(fechaIngreso.seconds * 1000);
        } else if (typeof fechaIngreso.toDate === 'function') {
            fecha = dayjs(fechaIngreso.toDate());
        } else {
            return [];
        }

        const hoy = dayjs();
        const periods = [];
        let currentYear = 1;
        let inicio = fecha;
        let fin = fecha.add(1, 'year');

        while (inicio.isBefore(hoy)) {
            const diasCorresponden = currentYear === 1 ? 12 :
                currentYear === 2 ? 14 :
                    currentYear === 3 ? 16 :
                        currentYear === 4 ? 18 :
                            currentYear >= 5 && currentYear <= 9 ? 20 :
                                currentYear >= 10 && currentYear <= 14 ? 22 :
                                    currentYear >= 15 && currentYear <= 19 ? 24 :
                                        currentYear >= 20 && currentYear <= 24 ? 26 :
                                            currentYear >= 25 && currentYear <= 29 ? 28 :
                                                28 + Math.floor((currentYear - 25) / 5) * 2;

            const vencimiento = fin.add(1, 'year');
            const tomados = vacationRecords
                .filter(r =>
                    r.userId === userId &&
                    r.status === 'aprobado' &&
                    dayjs(r.fechaInicio).isAfter(inicio) &&
                    dayjs(r.fechaInicio).isBefore(vencimiento)
                )
                .reduce((sum, r) => sum + r.diasTomados, 0);

            const disponibles = diasCorresponden - tomados;
            const estaVencido = vencimiento.isBefore(hoy);
            const estado = estaVencido ? 'vencido' : (disponibles > 0 ? 'disponible' : 'usado');

            periods.push({
                year: currentYear,
                inicio: inicio.toDate(),
                fin: fin.toDate(),
                vencimiento: vencimiento.toDate(),
                diasCorresponden,
                diasTomados: tomados,
                disponibles,
                estaVencido,
                estado
            });

            currentYear++;
            inicio = fin;
            fin = fin.add(1, 'year');
        }

        return periods;
    };

    // Vacaciones vencidas (no usadas y ya pasó el vencimiento)
    const getDiasVencidos = (fechaIngreso: any, userId: string): number => {
        const periods = getVacationPeriods(fechaIngreso, userId);
        return periods
            .filter(p => p.estaVencido && p.disponibles > 0)
            .reduce((sum, p) => sum + p.disponibles, 0);
    };

    const getUltimoRegistroVacaciones = (userId: string) => {
        const userRecords = vacationRecords
            .filter(r => r.userId === userId && r.status === 'aprobado')
            .sort((a, b) => dayjs(b.fechaFin).unix() - dayjs(a.fechaFin).unix());
        return userRecords[0] || null;
    };

    const getUserVacationRecords = (userId: string) => {
        return vacationRecords.filter(r => r.userId === userId);
    };

    const calculateVacationStats = (allUsers: any[]): VacationStats => {
        let totalDisponibles = 0;
        let totalTomadas = 0;
        let pendientes = 0;
        let venciendo = 0;

        allUsers.forEach(user => {
            const diasDisponibles = calcularDiasVacaciones(user.fechaIngreso) - calcularVacacionesTomadas(user.id);
            totalDisponibles += diasDisponibles;
            totalTomadas += calcularVacacionesTomadas(user.id);

            if (diasDisponibles > 0) {
                pendientes++;
                const fechaVencimiento = calcularFechaVencimientoVacaciones(user.fechaIngreso);
                if (fechaVencimiento.diff(dayjs(), 'days') <= 30) {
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

    const filterUsers = (users: any[], filter: string) => {
        switch (filter) {
            case 'vencen_pronto':
                return users.filter(user => {
                    const disponibles = calcularDiasVacaciones(user.fechaIngreso) - calcularVacacionesTomadas(user.id);
                    const fechaVencimiento = calcularFechaVencimientoVacaciones(user.fechaIngreso);
                    return disponibles > 0 && fechaVencimiento.diff(dayjs(), 'days') <= 30;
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
        vacationRecords,
        loading,
        loadVacationRecords,
        addVacationRecord,
        updateVacationRecord,
        deleteVacationRecord,
        calcularAntiguedad,
        calcularDiasVacaciones,
        calcularVacacionesTomadas,
        calcularFechaVencimientoVacaciones,
        getUltimoRegistroVacaciones,
        getUserVacationRecords,
        calculateVacationStats,
        filterUsers,
        getVacationPeriods,
        getDiasVencidos
         getDiasVencidos,
    };
};