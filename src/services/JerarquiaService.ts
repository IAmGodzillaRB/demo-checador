import { 
  collection, 
  doc, 
  getDocs, 
  getDoc,
  query, 
  where,
  orderBy 
} from 'firebase/firestore';
import { db } from '../services/firebaseConfig';

// Tipos básicos para el servicio de jerarquía
interface Usuario {
  id: string;
  nombre: string;
  email: string;
  jefeDirectoId?: string;
  esJefe: boolean;
  roles: string[];
  idPuesto?: string;
  ubicacionesAsignadas?: string[];
  disabled?: boolean;
}

interface Puesto {
  id: string;
  nombrePuesto: string;
  nivel?: number;
  departamento?: string;
}

export class JerarquiaService {
  private usuariosCollection = 'usuarios';
  private puestosCollection = 'puestos';

  /**
   * Determinar el jefe efectivo de un usuario
   * Busca en la jerarquía hasta encontrar un jefe activo
   */
  async determinarJefeEfectivo(usuario: { id: string }): Promise<string | null> {
    try {
      const usuarioData = await this.obtenerUsuarioPorId(usuario.id);
      if (!usuarioData || !usuarioData.jefeDirectoId) {
        return null;
      }

      // Verificar que el jefe directo esté activo
      const jefeDirecto = await this.obtenerUsuarioPorId(usuarioData.jefeDirectoId);
      if (jefeDirecto && !jefeDirecto.disabled) {
        return jefeDirecto.id;
      }

      // Si el jefe directo no está disponible, buscar en la cadena jerárquica
      return await this.buscarJefeSuperior(usuarioData.jefeDirectoId);
    } catch (error) {
      console.error('Error al determinar jefe efectivo:', error);
      return null;
    }
  }

  /**
   * Buscar jefe superior en caso de que el jefe directo no esté disponible
   */
  private async buscarJefeSuperior(jefeId: string): Promise<string | null> {
    try {
      const jefe = await this.obtenerUsuarioPorId(jefeId);
      if (!jefe) return null;

      // Si este jefe está activo, lo devolvemos
      if (!jefe.disabled) {
        return jefe.id;
      }

      // Si no, buscamos su jefe
      if (jefe.jefeDirectoId) {
        return await this.buscarJefeSuperior(jefe.jefeDirectoId);
      }

      return null;
    } catch (error) {
      console.error('Error al buscar jefe superior:', error);
      return null;
    }
  }

  /**
   * Obtener usuario por ID
   */
  private async obtenerUsuarioPorId(usuarioId: string): Promise<Usuario | null> {
    try {
      const docRef = doc(db, this.usuariosCollection, usuarioId);
      const docSnap = await getDoc(docRef);
      
      if (docSnap.exists()) {
        return {
          id: docSnap.id,
          ...docSnap.data()
        } as Usuario;
      }
      
      return null;
    } catch (error) {
      console.error('Error al obtener usuario:', error);
      throw error;
    }
  }

  /**
   * Obtener usuarios de RRHH
   * Busca usuarios con roles de recursos humanos
   */
  async obtenerUsuariosRRHH(): Promise<string[]> {
    try {
      // Buscar usuarios con roles específicos de RRHH
      const q = query(
        collection(db, this.usuariosCollection),
        where('disabled', '==', false)
      );
      
      const querySnapshot = await getDocs(q);
      const usuariosRRHH: string[] = [];

      console.log('🔍 [DEBUG] JerarquiaService - Buscando usuarios RRHH...');
      console.log('🔍 [DEBUG] Total usuarios encontrados:', querySnapshot.docs.length);

      querySnapshot.docs.forEach(doc => {
        const userData = doc.data() as Usuario;
        
        console.log('🔍 [DEBUG] Verificando usuario:', {
          id: doc.id,
          nombre: userData.nombre,
          roles: userData.roles,
          disabled: userData.disabled
        });
        
        // Verificar si tiene el rol específico de recursos humanos
        if (userData.roles && userData.roles.includes('recursos_humanos')) {
          console.log('✅ [DEBUG] Usuario RRHH encontrado:', userData.nombre);
          usuariosRRHH.push(doc.id);
        }
      });

      console.log('🔍 [DEBUG] Usuarios RRHH finales:', usuariosRRHH.length);

      // Si no encontramos por roles, buscar por puesto
      if (usuariosRRHH.length === 0) {
        console.log('⚠️ [DEBUG] No se encontraron usuarios RRHH por roles, buscando por puesto...');
        const usuariosPorPuesto = await this.obtenerUsuariosPorDepartamento('RECURSOS HUMANOS');
        usuariosRRHH.push(...usuariosPorPuesto);
      }

      return usuariosRRHH;
    } catch (error) {
      console.error('Error al obtener usuarios RRHH:', error);
      return [];
    }
  }

  /**
   * Obtener usuarios de Dirección
   * Busca usuarios con roles directivos o de alta gerencia
   */
  async obtenerUsuariosDireccion(): Promise<string[]> {
    try {
      const q = query(
        collection(db, this.usuariosCollection),
        where('disabled', '==', false)
      );
      
      const querySnapshot = await getDocs(q);
      const usuariosDireccion: string[] = [];

      querySnapshot.docs.forEach(doc => {
        const userData = doc.data() as Usuario;
        
        // Verificar si tiene roles directivos (case-insensitive)
        if (userData.roles && userData.roles.some(rol => {
          const rolUpper = (rol || '').toString().toUpperCase();
          return rolUpper === 'DIRECCION' || 
                 rolUpper === 'DIRECTOR' || 
                 rolUpper === 'GERENTE_GENERAL' ||
                 rolUpper === 'CEO' ||
                 rolUpper === 'ADMIN' ||
                 rolUpper === 'ADMINISTRADOR';
        })) {
          usuariosDireccion.push(doc.id);
        }
      });

      // Si no encontramos por roles, buscar por nivel jerárquico alto
      if (usuariosDireccion.length === 0) {
        const usuariosPorNivel = await this.obtenerUsuariosPorNivelJerarquico(1, 2);
        usuariosDireccion.push(...usuariosPorNivel);
      }

      return usuariosDireccion;
    } catch (error) {
      console.error('Error al obtener usuarios de dirección:', error);
      return [];
    }
  }

  /**
   * Obtener usuarios por departamento
   */
  private async obtenerUsuariosPorDepartamento(departamento: string): Promise<string[]> {
    try {
      // Primero buscar puestos del departamento
      const puestosQuery = query(
        collection(db, this.puestosCollection),
        where('departamento', '==', departamento)
      );
      
      const puestosSnapshot = await getDocs(puestosQuery);
      const puestosIds = puestosSnapshot.docs.map(doc => doc.id);

      if (puestosIds.length === 0) return [];

      // Luego buscar usuarios con esos puestos
      const usuariosQuery = query(
        collection(db, this.usuariosCollection),
        where('disabled', '==', false)
      );
      
      const usuariosSnapshot = await getDocs(usuariosQuery);
      const usuariosDelDepartamento: string[] = [];

      usuariosSnapshot.docs.forEach(doc => {
        const userData = doc.data() as Usuario;
        if (userData.idPuesto && puestosIds.includes(userData.idPuesto)) {
          usuariosDelDepartamento.push(doc.id);
        }
      });

      return usuariosDelDepartamento;
    } catch (error) {
      console.error('Error al obtener usuarios por departamento:', error);
      return [];
    }
  }

  /**
   * Obtener usuarios por nivel jerárquico
   */
  private async obtenerUsuariosPorNivelJerarquico(nivelMin: number, nivelMax?: number): Promise<string[]> {
    try {
      // Buscar puestos por nivel
      let puestosQuery = query(
        collection(db, this.puestosCollection),
        where('nivel', '>=', nivelMin)
      );

      if (nivelMax) {
        puestosQuery = query(
          collection(db, this.puestosCollection),
          where('nivel', '>=', nivelMin),
          where('nivel', '<=', nivelMax)
        );
      }
      
      const puestosSnapshot = await getDocs(puestosQuery);
      const puestosIds = puestosSnapshot.docs.map(doc => doc.id);

      if (puestosIds.length === 0) return [];

      // Buscar usuarios con esos puestos
      const usuariosQuery = query(
        collection(db, this.usuariosCollection),
        where('disabled', '==', false)
      );
      
      const usuariosSnapshot = await getDocs(usuariosQuery);
      const usuariosDelNivel: string[] = [];

      usuariosSnapshot.docs.forEach(doc => {
        const userData = doc.data() as Usuario;
        if (userData.idPuesto && puestosIds.includes(userData.idPuesto)) {
          usuariosDelNivel.push(doc.id);
        }
      });

      return usuariosDelNivel;
    } catch (error) {
      console.error('Error al obtener usuarios por nivel:', error);
      return [];
    }
  }

  /**
   * Obtener subordinados directos de un usuario
   */
  async obtenerSubordinadosDirectos(jefeId: string): Promise<Usuario[]> {
    try {
      const q = query(
        collection(db, this.usuariosCollection),
        where('jefeDirectoId', '==', jefeId),
        where('disabled', '==', false),
        orderBy('nombre')
      );
      
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Usuario));
    } catch (error) {
      console.error('Error al obtener subordinados directos:', error);
      return [];
    }
  }

  /**
   * Obtener toda la cadena jerárquica de un usuario hacia arriba
   */
  async obtenerCadenaJerarquica(usuarioId: string): Promise<Usuario[]> {
    try {
      const cadena: Usuario[] = [];
      let usuarioActual = await this.obtenerUsuarioPorId(usuarioId);
      
      while (usuarioActual && usuarioActual.jefeDirectoId) {
        const jefe = await this.obtenerUsuarioPorId(usuarioActual.jefeDirectoId);
        if (jefe && !jefe.disabled) {
          cadena.push(jefe);
          usuarioActual = jefe;
        } else {
          break;
        }
        
        // Prevenir loops infinitos
        if (cadena.length > 10) break;
      }

      return cadena;
    } catch (error) {
      console.error('Error al obtener cadena jerárquica:', error);
      return [];
    }
  }

  /**
   * Verificar si un usuario puede aprobar permisos de otro
   */
  async puedeAprobar(aprobadorId: string, solicitanteId: string): Promise<boolean> {
    try {
      // El usuario puede aprobar si:
      // 1. Es jefe directo del solicitante
      // 2. Es parte de RRHH
      // 3. Es parte de Dirección
      // 4. Está en la cadena jerárquica del solicitante

      // Verificar si es jefe directo
      const solicitante = await this.obtenerUsuarioPorId(solicitanteId);
      if (solicitante?.jefeDirectoId === aprobadorId) {
        return true;
      }

      // Verificar si es RRHH
      const usuariosRRHH = await this.obtenerUsuariosRRHH();
      if (usuariosRRHH.includes(aprobadorId)) {
        return true;
      }

      // Verificar si es Dirección
      const usuariosDireccion = await this.obtenerUsuariosDireccion();
      if (usuariosDireccion.includes(aprobadorId)) {
        return true;
      }

      // Verificar si está en la cadena jerárquica
      const cadena = await this.obtenerCadenaJerarquica(solicitanteId);
      return cadena.some(usuario => usuario.id === aprobadorId);
    } catch (error) {
      console.error('Error al verificar permisos de aprobación:', error);
      return false;
    }
  }

  /**
   * Obtener información del puesto de un usuario
   */
  async obtenerPuestoUsuario(usuarioId: string): Promise<Puesto | null> {
    try {
      const usuario = await this.obtenerUsuarioPorId(usuarioId);
      if (!usuario?.idPuesto) return null;

      const puestoRef = doc(db, this.puestosCollection, usuario.idPuesto);
      const puestoSnap = await getDoc(puestoRef);
      
      if (puestoSnap.exists()) {
        return {
          id: puestoSnap.id,
          ...puestoSnap.data()
        } as Puesto;
      }
      
      return null;
    } catch (error) {
      console.error('Error al obtener puesto del usuario:', error);
      return null;
    }
  }

  /**
   * Obtener usuarios por roles específicos
   */
  async obtenerUsuariosPorRol(rol: string): Promise<Usuario[]> {
    try {
      const q = query(
        collection(db, this.usuariosCollection),
        where('roles', 'array-contains', rol),
        where('disabled', '==', false),
        orderBy('nombre')
      );
      
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Usuario));
    } catch (error) {
      console.error('Error al obtener usuarios por rol:', error);
      return [];
    }
  }
}