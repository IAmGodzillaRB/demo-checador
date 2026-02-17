import { db, collection, query, where, getDocs, getDoc, doc } from './firebaseConfig';
import { Timestamp } from 'firebase/firestore';
import { RegistroAsistenciaExtended } from '../types/RegistroAsistencia';
import { User } from '../types/User';
import { solicitudVacacionesPermisosService } from './SolicitudVacacionesPermisosService';
import { getChequeos } from './asistenciasService';
import { vacationService } from './vacationService';
import dayjs from 'dayjs';

export interface EmpleadoEquipo extends User {
  diasVacacionesDisponibles?: number;
  diasVacacionesVencidos?: number;
  diasVacacionesVigentes?: number;
}

export interface AsistenciaQuincenal {
  empleado: EmpleadoEquipo;
  registros: RegistroAsistenciaExtended[];
  resumenAsistencia: {
    diasTrabajados: number;
    diasConRetardo: number;
    diasConPermiso: number;
    diasFaltantes: number;
    totalDiasQuincena: number;
  };
  permisosSolicitados: any[];
}

export interface QuincenaInfo {
  numero: number;
  fechaInicio: Date;
  fechaFin: Date;
  año: number;
  mes: number;
}

class TeamAttendanceService {
  /**
   * Obtiene los empleados que reportan directamente a un jefe
   */
  async getEmpleadosDelJefe(jefeId: string): Promise<EmpleadoEquipo[]> {
    try {
      const usuariosQuery = query(
        collection(db, 'usuarios'),
        where('jefeDirectoId', '==', jefeId),
        where('disabled', '!=', true)
      );

      const snapshot = await getDocs(usuariosQuery);
      const empleados: EmpleadoEquipo[] = [];

      for (const docSnap of snapshot.docs) {
        const userData = { id: docSnap.id, ...docSnap.data() } as EmpleadoEquipo;
        
        // Obtener información de vacaciones disponibles
        try {
          const vacacionesData = await vacationService.getDatosVacaciones(userData.id);
          if (vacacionesData?.configuracion) {
            const config = vacacionesData.configuracion;
            userData.diasVacacionesDisponibles = config.diasDisponibles || 0;
            userData.diasVacacionesVencidos = config.diasVencidos || 0;
            userData.diasVacacionesVigentes = Math.max(0, (config.diasDisponibles || 0) - (config.diasVencidos || 0));
          } else if (vacacionesData?.historial?.resumenActual) {
            const resumen = vacacionesData.historial.resumenActual;
            userData.diasVacacionesDisponibles = resumen.totalDisponibles || 0;
            userData.diasVacacionesVencidos = resumen.totalVencidas || 0;
            userData.diasVacacionesVigentes = Math.max(0, (resumen.totalDisponibles || 0) - (resumen.totalVencidas || 0));
          }
        } catch (error) {
          console.error(`Error al obtener vacaciones para ${userData.nombre}:`, error);
          userData.diasVacacionesDisponibles = 0;
          userData.diasVacacionesVencidos = 0;
          userData.diasVacacionesVigentes = 0;
        }

        empleados.push(userData);
      }

      return empleados.sort((a, b) => a.nombre.localeCompare(b.nombre));
    } catch (error) {
      console.error('Error al obtener empleados del jefe:', error);
      throw error;
    }
  }

  /**
   * Calcula la información de la quincena actual o específica
   */
  getQuincenaInfo(fecha?: Date): QuincenaInfo {
    const fechaRef = fecha ? dayjs(fecha) : dayjs();
    const año = fechaRef.year();
    const mes = fechaRef.month() + 1; // dayjs months are 0-indexed
    const dia = fechaRef.date();

    // Determinar si es primera o segunda quincena basado en el día
    const esSegundaQuincena = dia > 15;
    const numeroQuincenaDelMes = esSegundaQuincena ? 2 : 1;
    
    // Calcular número de quincena global del año (1-24)
    const numeroQuincena = (mes - 1) * 2 + numeroQuincenaDelMes;

    let fechaInicio: dayjs.Dayjs;
    let fechaFin: dayjs.Dayjs;

    if (esSegundaQuincena) {
      // Segunda quincena: del 16 al último día del mes
      fechaInicio = fechaRef.startOf('month').date(16);
      fechaFin = fechaRef.endOf('month');
    } else {
      // Primera quincena: del 1 al 15
      fechaInicio = fechaRef.startOf('month');
      fechaFin = fechaRef.startOf('month').date(15);
    }

    const quincenaInfo = {
      numero: numeroQuincena,
      fechaInicio: fechaInicio.toDate(),
      fechaFin: fechaFin.toDate(),
      año,
      mes
    };


    return quincenaInfo;
  }

  /**
   * Obtiene las asistencias de la quincena para un empleado específico
   */
  async getAsistenciasQuincenaEmpleado(
    empleadoId: string, 
    quincenaInfo: QuincenaInfo
  ): Promise<RegistroAsistenciaExtended[]> {
    try {
      const startTimestamp = Timestamp.fromDate(quincenaInfo.fechaInicio);
      const endTimestamp = Timestamp.fromDate(quincenaInfo.fechaFin);


      const asistenciasQuery = query(
        collection(db, 'registros_asistencia'),
        where('userId', '==', empleadoId),
        where('timestamp', '>=', startTimestamp),
        where('timestamp', '<=', endTimestamp)
      );

      const snapshot = await getDocs(asistenciasQuery);
      const registros: RegistroAsistenciaExtended[] = [];

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        

        // Obtener chequeos de la subcolección (igual que en useAsistencias)
        const chequeos = await getChequeos(docSnap.id);

        const registro: RegistroAsistenciaExtended = {
          id: docSnap.id,
          userId: data.userId,
          ubicacionId: data.ubicacionId || '',
          timestamp: data.timestamp.toDate(),
          chequeos: chequeos, // Usar los chequeos de la subcolección
          comentario: data.comentario || '',
          trajoUniforme: data.trajoUniforme || false,
        };

        // Obtener datos del usuario si no están disponibles
        if (!registro.userData) {
          try {
            const userDoc = await getDoc(doc(db, 'usuarios', empleadoId));
            if (userDoc.exists()) {
              registro.userData = { id: userDoc.id, ...userDoc.data() } as User;
            }
          } catch (error) {
            console.error(`Error al cargar usuario ${empleadoId}:`, error);
          }
        }

        registros.push(registro);
      }

      // Agregar información de permisos para cada día
      const registrosConPermisos = await this.agregarPermisosARegistros(
        registros, 
        empleadoId, 
        quincenaInfo
      );

      return registrosConPermisos.sort((a, b) => 
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );
    } catch (error) {
      console.error('Error al obtener asistencias de quincena:', error);
      throw error;
    }
  }

  /**
   * Agrega información de permisos a los registros de asistencia
   */
  private async agregarPermisosARegistros(
    registros: RegistroAsistenciaExtended[],
    empleadoId: string,
    quincenaInfo: QuincenaInfo
  ): Promise<RegistroAsistenciaExtended[]> {
    try {
      // Generar todos los días de la quincena
      const diasQuincena = [];
      let currentDay = dayjs(quincenaInfo.fechaInicio);
      const endDay = dayjs(quincenaInfo.fechaFin);

      while (currentDay.isSameOrBefore(endDay, 'day')) {
        diasQuincena.push(currentDay.clone());
        currentDay = currentDay.add(1, 'day');
      }

      // Obtener permisos para cada día
      for (const dia of diasQuincena) {
        try {
          const resumenPermisos = await solicitudVacacionesPermisosService.getResumenPermisosDelDia(dia.toDate());
          
          if (resumenPermisos.has(empleadoId)) {
            const permisoInfo = resumenPermisos.get(empleadoId);
            
            // Buscar si ya existe un registro de asistencia para este día
            const registroExistente = registros.find(r => 
              dayjs(r.timestamp).isSame(dia, 'day')
            );

            if (registroExistente) {
              // Agregar permiso al registro existente
              registroExistente.permisoDelDia = permisoInfo;
            } else {
              // Crear registro virtual para usuario con permiso pero sin asistencia
              const registroVirtual: RegistroAsistenciaExtended = {
                id: `virtual-${empleadoId}-${dia.format('YYYY-MM-DD')}`,
                userId: empleadoId,
                ubicacionId: '',
                chequeos: [],
                timestamp: dia.toDate(),
                comentario: `Usuario con ${permisoInfo?.tipo.toLowerCase()} aprobado`,
                trajoUniforme: false,
                permisoDelDia: permisoInfo
              };

              registros.push(registroVirtual);
            }
          }
        } catch (error) {
          console.error(`Error al obtener permisos para ${dia.format('DD/MM/YYYY')}:`, error);
        }
      }

      return registros;
    } catch (error) {
      console.error('Error al agregar permisos a registros:', error);
      return registros;
    }
  }

  /**
   * Calcula el resumen de asistencia para un empleado en la quincena
   */
  calcularResumenAsistencia(
    registros: RegistroAsistenciaExtended[], 
    quincenaInfo: QuincenaInfo
  ) {
    // Calcular resumen de asistencia para la quincena

    // Calcular días hábiles en la quincena (excluyendo fines de semana)
    let totalDiasQuincena = 0;
    let currentDay = dayjs(quincenaInfo.fechaInicio);
    const endDay = dayjs(quincenaInfo.fechaFin);

    while (currentDay.isSameOrBefore(endDay, 'day')) {
      const dayOfWeek = currentDay.day(); // 0 = Sunday, 6 = Saturday
      if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Excluir domingos y sábados
        totalDiasQuincena++;
      }
      currentDay = currentDay.add(1, 'day');
    }

    // Filtrar registros válidos (no virtuales)
    const registrosConChequeos = registros.filter(r => {
      const tieneChequeos = r.chequeos && Array.isArray(r.chequeos) && r.chequeos.length > 0;
      const noEsVirtual = !r.id.startsWith('virtual-');
      const esRegistroReal = r.id && !r.id.startsWith('virtual-');
      
      // Si no tiene chequeos pero es un registro real de Firebase, contarlo como día trabajado
      // (algunos registros podrían no tener la estructura de chequeos pero sí representar asistencia)
      if (esRegistroReal && (!r.chequeos || r.chequeos.length === 0)) {
        return true;
      }
      
      return tieneChequeos && noEsVirtual;
    });

    const diasTrabajados = registrosConChequeos.length;

    const diasConRetardo = registros.filter(r => 
      r.chequeos && r.chequeos.some(c => c.tipo === 'entrada' && c.esRetardo)
    ).length;

    const diasConPermiso = registros.filter(r => 
      r.permisoDelDia || r.id.startsWith('virtual-')
    ).length;

    const diasFaltantes = totalDiasQuincena - diasTrabajados - diasConPermiso;

    const resumen = {
      diasTrabajados,
      diasConRetardo,
      diasConPermiso,
      diasFaltantes: Math.max(0, diasFaltantes), // No puede ser negativo
      totalDiasQuincena
    };


    return resumen;
  }

  /**
   * Obtiene los permisos solicitados por un empleado en la quincena
   */
  async getPermisosSolicitadosQuincena(
    empleadoId: string, 
    quincenaInfo: QuincenaInfo
  ): Promise<any[]> {
    try {
      const startDate = dayjs(quincenaInfo.fechaInicio);
      const endDate = dayjs(quincenaInfo.fechaFin);

      const permisosQuery = query(
        collection(db, 'solicitudes_vacaciones_permisos'),
        where('userId', '==', empleadoId),
        where('fechaInicio', '>=', Timestamp.fromDate(startDate.toDate())),
        where('fechaInicio', '<=', Timestamp.fromDate(endDate.toDate()))
      );

      const snapshot = await getDocs(permisosQuery);
      const permisos = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data
        };
      });

      return permisos.sort((a: any, b: any) => {
        const fechaA = a.fechaInicio?.toDate ? a.fechaInicio.toDate() : new Date(a.fechaInicio);
        const fechaB = b.fechaInicio?.toDate ? b.fechaInicio.toDate() : new Date(b.fechaInicio);
        return fechaA.getTime() - fechaB.getTime();
      });
    } catch (error) {
      console.error('Error al obtener permisos solicitados:', error);
      return [];
    }
  }

  /**
   * Obtiene el resumen completo de asistencias quincenales para todos los empleados de un jefe
   */
  async getAsistenciasQuincenalesEquipo(
    jefeId: string, 
    fecha?: Date
  ): Promise<AsistenciaQuincenal[]> {
    try {
      const empleados = await this.getEmpleadosDelJefe(jefeId);
      const quincenaInfo = this.getQuincenaInfo(fecha);
      
      const asistenciasEquipo: AsistenciaQuincenal[] = [];

      for (const empleado of empleados) {
        try {
          const registros = await this.getAsistenciasQuincenaEmpleado(empleado.id, quincenaInfo);
          const resumenAsistencia = this.calcularResumenAsistencia(registros, quincenaInfo);
          const permisosSolicitados = await this.getPermisosSolicitadosQuincena(empleado.id, quincenaInfo);

          asistenciasEquipo.push({
            empleado,
            registros,
            resumenAsistencia,
            permisosSolicitados
          });
        } catch (error) {
          console.error(`Error al procesar empleado ${empleado.nombre}:`, error);
          // Agregar empleado con datos vacíos en caso de error
          asistenciasEquipo.push({
            empleado,
            registros: [],
            resumenAsistencia: {
              diasTrabajados: 0,
              diasConRetardo: 0,
              diasConPermiso: 0,
              diasFaltantes: 0,
              totalDiasQuincena: 0
            },
            permisosSolicitados: []
          });
        }
      }

      return asistenciasEquipo.sort((a, b) => 
        a.empleado.nombre.localeCompare(b.empleado.nombre)
      );
    } catch (error) {
      console.error('Error al obtener asistencias quincenales del equipo:', error);
      throw error;
    }
  }
}

export const teamAttendanceService = new TeamAttendanceService();
