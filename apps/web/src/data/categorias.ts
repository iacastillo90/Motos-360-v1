import type { Familia, FamiliaId, Subcategoria } from './types';

export type { Familia, Subcategoria };

/**
 * Familias y subcategorías del sitio, tal como las entrega la API (GET /v1/catalogo).
 * El menú, el sidebar del catálogo, el bento, el buscador por moto y las rutas leen de aquí.
 * Es un arreglo que se llena al abrir el sitio (src/data/catalogo.ts): siempre importarlo desde aquí.
 */
export const FAMILIAS: Familia[] = [];

export function fijarFamilias(familias: Familia[]) {
  FAMILIAS.splice(0, FAMILIAS.length, ...familias);
}

/** Slugs antiguos (menú y demo 3) que se redirigen a los actuales. */
export const SUBCATEGORIA_ALIAS: Partial<Record<FamiliaId, Record<string, string>>> = {
  repuestos: { 'cercha-partida': 'cerchas-de-partida', 'valvulas-y-culata': 'ejes-de-levas' },
  lubricantes: { aceites: '4t', liquidos: 'frenos', refrigerantes: 'refrigerante', grasas: 'cadena' },
  accesorios: { otros: 'general' },
};

export const esFamilia = (id: string | undefined): id is FamiliaId =>
  !!id && FAMILIAS.some((f) => f.id === id);

/** Si la API aún no trajo esa familia, se devuelve una vacía para no romper la página. */
export const getFamilia = (id: FamiliaId): Familia =>
  FAMILIAS.find((f) => f.id === id) ?? { id, nombre: id, href: `/${id}`, subcategorias: [] };

export const getSubcategoria = (familia: FamiliaId, slug: string | undefined): Subcategoria | undefined =>
  slug ? getFamilia(familia).subcategorias.find((s) => s.slug === slug) : undefined;
