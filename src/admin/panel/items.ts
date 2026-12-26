/** Lista única de lo editable en el panel: productos del catálogo y motos, tal como están en el repo. */
import { MOTOS_BASE, PRODUCTOS_BASE } from '@/data/catalogo';
import { FAMILIAS } from '@/data/categorias';
import type { TipoItem } from './api';

export interface ItemEditable {
  tipo: TipoItem;
  id: string;
  nombre: string;
  marca: string;
  /** Repuestos, Lubricantes, Accesorios o Motos. */
  grupo: string;
  subgrupo: string;
  precio: number;
  precioOferta?: number;
  descripcion: string;
  imagen: string;
  imagenSm: string;
  sku?: string;
  /** Viene oculto en el catálogo del repo. */
  oculto?: boolean;
  /** Ruta pública en la tienda. */
  href: string;
}

const nombreFamilia = (id: string) => FAMILIAS.find((f) => f.id === id)?.nombre ?? id;
const nombreSub = (fam: string, sub: string) =>
  FAMILIAS.find((f) => f.id === fam)?.subcategorias.find((s) => s.slug === sub)?.nombre ?? sub;

export const ITEMS: ItemEditable[] = [
  ...PRODUCTOS_BASE.map((p) => ({
    tipo: 'producto' as const,
    id: p.id,
    nombre: p.nombre,
    marca: p.marca === 'Genérico' ? '' : p.marca,
    grupo: nombreFamilia(p.categoria),
    subgrupo: nombreSub(p.categoria, p.subcategoria),
    precio: p.precio,
    precioOferta: p.precioOferta,
    descripcion: p.descripcion ?? '',
    imagen: p.imagenLg || p.imagen,
    imagenSm: p.imagenSm || p.imagen,
    sku: p.sku,
    oculto: p.oculto,
    href: `/producto/${p.id}`,
  })),
  ...MOTOS_BASE.map((m) => ({
    tipo: 'moto' as const,
    id: m.id,
    nombre: m.nombre,
    marca: m.marca,
    grupo: 'Motos',
    subgrupo: m.tipo,
    precio: m.precio,
    descripcion: m.descripcion,
    imagen: m.imagenLg || m.imagenPrincipal,
    imagenSm: m.imagenSm || m.imagenPrincipal,
    href: `/motos/${m.id}`,
  })),
];

export const GRUPOS = ['Todos', ...Array.from(new Set(ITEMS.map((i) => i.grupo)))];

export const buscarItem = (tipo: string | undefined, id: string | undefined) =>
  ITEMS.find((i) => i.tipo === tipo && i.id === id);

/** Para buscar sin tildes ni mayúsculas. */
export const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
