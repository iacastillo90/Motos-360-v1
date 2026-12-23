/**
 * Datos de la tienda que van en el encabezado y el pie de todos los correos. Salen del contenido
 * del sitio que el dueño edita en el panel (el mismo de GET /v1/sitio): nunca se escriben fijos aquí.
 */
import type { Sitio } from '@motos360/shared';
import { obtenerSitio } from '../sitio/sitio.service';

export interface DatosTienda {
  /** Nombre corto (marca.nombre), para el encabezado. */
  nombre: string;
  /** Nombre completo (marca.nombreCompleto), para asuntos y firma. */
  nombreCompleto: string;
  lema?: string;
  /** Dirección pública del sitio (marca.url). */
  url?: string;
  email?: string;
  telefono?: string;
  whatsapps: { numero: string; texto: string }[];
  direccion?: string;
  horario?: string;
}

export function datosTienda(s: Sitio): DatosTienda {
  const c = s.contacto;
  return {
    nombre: s.marca.nombre,
    nombreCompleto: s.marca.nombreCompleto,
    lema: s.marca.lema,
    url: s.marca.url,
    email: c.email,
    telefono: c.telefonoTexto || undefined,
    whatsapps: c.whatsapps,
    direccion: [c.direccion, c.region].filter(Boolean).join(', '),
    horario: [c.horarioSemana, c.horarioSabado].filter(Boolean).join(' · '),
  };
}

/**
 * Lee los datos del sitio en la base. Si todavía no hay contenido cargado, los correos salen igual,
 * solo con el nombre de la tienda y sin datos de contacto.
 */
export async function leerDatosTienda(): Promise<DatosTienda> {
  const s = await obtenerSitio().catch(() => null);
  return s ? datosTienda(s.contenido) : { nombre: 'Motos 360', nombreCompleto: 'Motos 360', whatsapps: [] };
}
