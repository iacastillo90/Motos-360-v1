import type { FamiliaId } from './types';

/**
 * Lista única de familias y subcategorías del sitio.
 * El menú, el sidebar del catálogo, el bento, el buscador por moto y las rutas leen de aquí.
 * Los slugs son los mismos que usa src/data/catalogo.json en `subcategoria`.
 */
export interface Subcategoria {
  slug: string;
  nombre: string;
}

export interface Familia {
  id: FamiliaId;
  nombre: string;
  /** Ruta de la familia: /repuestos, /lubricantes, /accesorios */
  href: string;
  subcategorias: Subcategoria[];
}

export const FAMILIAS: Familia[] = [
  {
    id: 'repuestos',
    nombre: 'Repuestos',
    href: '/repuestos',
    subcategorias: [
      { slug: 'frenos', nombre: 'Frenos' },
      { slug: 'neumaticos', nombre: 'Neumáticos' },
      { slug: 'focos-delanteros', nombre: 'Focos delanteros' },
      { slug: 'focos-traseros', nombre: 'Focos traseros' },
      { slug: 'reloj-velocimetro', nombre: 'Reloj velocímetro' },
      { slug: 'baterias', nombre: 'Baterías' },
      { slug: 'bujias', nombre: 'Bujías' },
      { slug: 'cerchas-de-partida', nombre: 'Cerchas de partida' },
      { slug: 'empaquetaduras', nombre: 'Empaquetaduras' },
      { slug: 'filtros', nombre: 'Filtros' },
      { slug: 'transmision', nombre: 'Transmisión' },
      { slug: 'pistones-y-cilindros', nombre: 'Pistones y cilindros' },
      { slug: 'ejes-de-levas', nombre: 'Ejes de Levas' },
      { slug: 'sistema-electrico', nombre: 'Sistema eléctrico' },
    ],
  },
  {
    id: 'lubricantes',
    nombre: 'Lubricantes y fluidos',
    href: '/lubricantes',
    subcategorias: [
      { slug: '4t', nombre: 'Aceite de motor 4T' },
      { slug: '2t', nombre: 'Aceite 2T' },
      { slug: 'transmision', nombre: 'Transmisión y limpieza' },
      { slug: 'frenos', nombre: 'Frenos e hidráulicos' },
      { slug: 'cadena', nombre: 'Cadena y grasas' },
      { slug: 'refrigerante', nombre: 'Refrigerantes' },
    ],
  },
  {
    id: 'accesorios',
    nombre: 'Accesorios',
    href: '/accesorios',
    subcategorias: [
      { slug: 'cascos', nombre: 'Cascos' },
      { slug: 'maletas', nombre: 'Maletas y baúles' },
      { slug: 'guantes-y-protecciones', nombre: 'Guantes y protecciones' },
      { slug: 'general', nombre: 'Otros accesorios' },
    ],
  },
];

/** Slugs antiguos (menú y demo 3) que se redirigen a los actuales. */
export const SUBCATEGORIA_ALIAS: Record<FamiliaId, Record<string, string>> = {
  repuestos: { 'cercha-partida': 'cerchas-de-partida', 'valvulas-y-culata': 'ejes-de-levas' },
  lubricantes: { aceites: '4t', liquidos: 'frenos', refrigerantes: 'refrigerante', grasas: 'cadena' },
  accesorios: { otros: 'general' },
};

export const esFamilia = (id: string | undefined): id is FamiliaId =>
  !!id && FAMILIAS.some((f) => f.id === id);

export const getFamilia = (id: FamiliaId): Familia => FAMILIAS.find((f) => f.id === id)!;

export const getSubcategoria = (familia: FamiliaId, slug: string | undefined): Subcategoria | undefined =>
  slug ? getFamilia(familia).subcategorias.find((s) => s.slug === slug) : undefined;
