import { SolicitudVacacionPermiso } from '../types/SolicitudVacacionesPermisos';
import { User } from '../types/User';
import { CERVVacationPDF } from './pdf-templates/CERVVacationPDF';
import { ConsultoresVacationPDF } from './pdf-templates/ConsultoresVacationPDF';
import { ConsultingVacationPDF } from './pdf-templates/ConsultingVacationPDF';

/**
 * Selector de plantillas de PDF para constancias de vacaciones.
 *
 * Detecta la empresa del empleado y delega en la plantilla adecuada
 * (CERV, Consultores o Consulting).
 */
export class VacationPDFSelector {
  /**
   * Genera la constancia de vacaciones usando la plantilla adecuada según la empresa.
   */
  static async generarConstanciaVacaciones(
    solicitud: SolicitudVacacionPermiso,
    empleado: User,
    puestoNombre: string,
    areaNombre?: string
  ): Promise<void> {
    const empresaNombre = (empleado.empresaNombre || '').toUpperCase();
    const normalizado = VacationPDFSelector.normalizarTexto(empresaNombre);

    if (normalizado.includes('CERV')) {
      await CERVVacationPDF.generarConstancia(solicitud, empleado, puestoNombre, areaNombre);
      return;
    }

    if (
      normalizado.includes('CONSULTORES EMPRESARIALES') ||
      normalizado.includes('CONSULTORES')
    ) {
      await ConsultoresVacationPDF.generarConstancia(solicitud, empleado, puestoNombre, areaNombre);
      return;
    }

    // Por defecto, usar Consulting
    await ConsultingVacationPDF.generarConstancia(solicitud, empleado, puestoNombre, areaNombre);
  }

  private static normalizarTexto(valor: string): string {
    return valor
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
