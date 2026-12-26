/**
 * Cifras comerciales y testimonios. Vienen de la API (GET /v1/sitio) y el dueño los edita
 * en el panel → Sitio. Se llenan al abrir el sitio (src/data/sitio.ts).
 *
 * Los contadores que salen de los datos (cantidad de motos o de productos) no van aquí:
 * se calculan solos con el catálogo.
 */
import type { Sitio } from '@motos360/shared';

export const CIFRAS: Sitio['cifras'] = {
  repuestosEnStock: '',
  despacho: '',
  garantiaMeses: 0,
  aniosEnRubro: '',
  regionesDespacho: 0,
  cuotasSinInteres: 0,
  respuestaMayorista: '',
};

export const TESTIMONIOS: Sitio['testimonios'] = [];

export function fijarCifras(s: Sitio) {
  Object.assign(CIFRAS, s.cifras);
  TESTIMONIOS.splice(0, TESTIMONIOS.length, ...s.testimonios);
}
