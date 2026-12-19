/**
 * Categorías del panel: las mismas que usa la tienda (src/data/categorias.ts) más las motos 0 km.
 * Guardar con estos valores hace que el producto aparezca en la sección correcta del sitio.
 */
import { FAMILIAS } from '@/data/categorias';

export interface OpcionCategoria {
  id: string;
  nombre: string;
  prefijoSku: string;
  subcategorias: { slug: string; nombre: string }[];
}

export const TIPOS_MOTO = [
  { slug: 'calle', nombre: 'Calle' },
  { slug: 'deportiva', nombre: 'Deportiva' },
  { slug: 'touring', nombre: 'Touring' },
  { slug: 'enduro', nombre: 'Enduro' },
  { slug: 'custom', nombre: 'Custom' },
  { slug: 'atv', nombre: 'ATV / cuatrimoto' },
];

const PREFIJOS: Record<string, string> = { repuestos: 'REP', lubricantes: 'LUB', accesorios: 'ACC', motos: 'MOT' };

export const CATEGORIAS_ADMIN: OpcionCategoria[] = [
  ...FAMILIAS.map((f) => ({ id: f.id, nombre: f.nombre, prefijoSku: PREFIJOS[f.id] ?? 'PRD', subcategorias: f.subcategorias })),
  { id: 'motos', nombre: 'Motos 0 km', prefijoSku: 'MOT', subcategorias: TIPOS_MOTO },
];

export const categoriaAdmin = (id: string) => CATEGORIAS_ADMIN.find((c) => c.id === id);

export const nombreCategoria = (id: string) => categoriaAdmin(id)?.nombre ?? id;

export const nombreSubcategoria = (categoria: string, sub: string) =>
  categoriaAdmin(categoria)?.subcategorias.find((s) => s.slug === sub)?.nombre ?? sub;

/** Dirección del producto en la tienda, para el botón "Ver en la tienda". */
export const urlEnTienda = (p: { id: string; categoria: string }) =>
  p.categoria === 'motos' ? `/motos/${p.id}` : `/producto/${p.id}`;
