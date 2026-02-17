import { collection, getDocs, query, where, doc, updateDoc } from 'firebase/firestore';
import { db } from '../services/firebaseConfig'; 
import { User } from '../types/User';
import { Puesto } from '../types/Puesto';
import { EstructuraJerarquica, NodoJerarquia } from '../types/jerarquia';

export class JerarquiaService {
  async construirJerarquia(): Promise<EstructuraJerarquica> {
    const usuarios = await this.obtenerUsuariosActivos();
    const puestos = await this.obtenerPuestosActivos();
    
    const estructura: EstructuraJerarquica = {
      nodos: new Map(),
      raices: [],
      maxNivel: 0,
    };
    
    for (const usuario of usuarios) {
      const puesto = puestos.find((p) => p.id === usuario.idPuesto);
      if (puesto) {
        const nodo: NodoJerarquia = {
          usuario,
          puesto,
          hijos: [],
          nivel: puesto.nivel,
          esJefeEfectivo: false,
          tipoRelacion: 'PUESTO',
        };
        estructura.nodos.set(usuario.id, nodo);
        estructura.maxNivel = Math.max(estructura.maxNivel, puesto.nivel);
      }
    }
    
    for (const nodo of estructura.nodos.values()) {
      const jefeId = await this.determinarJefeEfectivo(nodo.usuario);
      
      if (jefeId) {
        const jefeNodo = estructura.nodos.get(jefeId);
        if (jefeNodo) {
          jefeNodo.hijos.push(nodo);
          jefeNodo.esJefeEfectivo = true;
          nodo.tipoRelacion = nodo.usuario.jefeDirectoId ? 'DIRECTO' : 'PUESTO';
        }
      } else {
        estructura.raices.push(nodo);
      }
    }
    
    return estructura;
  }
  
  async determinarJefeEfectivo(usuario: User): Promise<string | null> {
    if (usuario.jefeDirectoId) {
      const jefeDoc = await getDocs(
        query(
          collection(db, 'users'),
          where('__name__', '==', usuario.jefeDirectoId),
          where('activo', '==', true),
          where('disabled', '==', false)
        )
      );
      if (!jefeDoc.empty) return usuario.jefeDirectoId;
    }
    
    return this.buscarJefePorPuesto(usuario.idPuesto);
  }
  
  async buscarJefePorPuesto(puestoId?: string): Promise<string | null> {
    if (!puestoId) return null;
    
    const puestoDoc = await getDocs(
      query(collection(db, 'positions'), where('__name__', '==', puestoId), where('activo', '==', true))
    );
    
    if (puestoDoc.empty) return null;
    const puesto = puestoDoc.docs[0].data() as Puesto;
    
    if (!puesto.jefePuestoId) return null;
    
    const usuariosJefes = await getDocs(
      query(
        collection(db, 'users'),
        where('idPuesto', '==', puesto.jefePuestoId),
        where('activo', '==', true),
        where('disabled', '==', false)
      )
    );
    
    return usuariosJefes.empty ? null : usuariosJefes.docs[0].id;
  }
  
  async obtenerSubordinados(usuarioId: string, incluirIndirectos = true): Promise<User[]> {
    const estructura = await this.construirJerarquia();
    const nodo = estructura.nodos.get(usuarioId);
    
    if (!nodo) return [];
    
    const subordinados: User[] = [];
    
    const recolectarSubordinados = (nodo: NodoJerarquia) => {
      for (const hijo of nodo.hijos) {
        subordinados.push(hijo.usuario);
        if (incluirIndirectos) {
          recolectarSubordinados(hijo);
        }
      }
    };
    
    recolectarSubordinados(nodo);
    return subordinados;
  }
  
  async actualizarJefeDirecto(usuarioId: string, jefeDirectoId: string | null): Promise<void> {
    // Validar que no se cree un ciclo en la jerarquía
    if (jefeDirectoId) {
      const subordinados = await this.obtenerSubordinados(usuarioId, true);
      if (subordinados.some((sub) => sub.id === jefeDirectoId)) {
        throw new Error('No se puede asignar como jefe directo a un subordinado (ciclo detectado)');
      }
      const jefeDoc = await getDocs(
        query(
          collection(db, 'users'),
          where('__name__', '==', jefeDirectoId),
          where('activo', '==', true),
          where('disabled', '==', false)
        )
      );
      if (jefeDoc.empty) {
        throw new Error('El jefe directo especificado no existe o no está activo');
      }
    }
    
    await updateDoc(doc(db, 'users', usuarioId), { jefeDirectoId });
  }
  
  async obtenerUsuariosActivos(): Promise<User[]> {
    const usuariosSnapshot = await getDocs(
      query(collection(db, 'users'), where('activo', '==', true), where('disabled', '==', false))
    );
    return usuariosSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as User[];
  }
  
  async obtenerPuestosActivos(): Promise<Puesto[]> {
    const puestosSnapshot = await getDocs(query(collection(db, 'positions'), where('activo', '==', true)));
    return puestosSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Puesto[];
  }
  
  async obtenerPuesto(id: string): Promise<Puesto | null> {
    const puestoDoc = await getDocs(
      query(collection(db, 'positions'), where('__name__', '==', id), where('activo', '==', true))
    );
    if (puestoDoc.empty) return null;
    return { id: puestoDoc.docs[0].id, ...puestoDoc.docs[0].data() } as Puesto;
  }
  
  async obtenerUsuariosPorPuesto(puestoId: string): Promise<User[]> {
    const usuariosSnapshot = await getDocs(
      query(
        collection(db, 'users'),
        where('idPuesto', '==', puestoId),
        where('activo', '==', true),
        where('disabled', '==', false)
      )
    );
    return usuariosSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as User[];
  }
}