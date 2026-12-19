/**
 * Marcas, modelos y años del buscador por moto. Vienen de la API (GET /v1/sitio) y el dueño
 * los edita en el panel → Sitio → Buscador por moto. Se llenan al abrir el sitio.
 */
import type { Sitio } from '@motos360/shared';

/** marca → modelo → años */
export const MARCAS_MODELOS: Record<string, Record<string, number[]>> = {};

export function fijarBuscador(s: Sitio) {
  for (const k of Object.keys(MARCAS_MODELOS)) delete MARCAS_MODELOS[k];
  for (const m of s.buscador) MARCAS_MODELOS[m.marca] = Object.fromEntries(m.modelos.map((x) => [x.modelo, [...x.anios]]));
}
