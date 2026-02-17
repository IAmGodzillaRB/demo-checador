import { User } from './User';
import { Puesto } from './Puesto';

export interface NodoJerarquia {
  usuario: User;
  puesto: Puesto;
  hijos: NodoJerarquia[];
  nivel: number;
  esJefeEfectivo: boolean;
  tipoRelacion: 'DIRECTO' | 'PUESTO';
}

export interface EstructuraJerarquica {
  nodos: Map<string, NodoJerarquia>;
  raices: NodoJerarquia[];
  maxNivel: number;
}