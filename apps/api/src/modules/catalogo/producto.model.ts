import { Schema, model, type HydratedDocument } from 'mongoose';
import { type Compatibilidad, type FamiliaId, type Producto } from '@motos360/shared';

/** Valores editables tal como venían en el catálogo, antes de cualquier cambio del panel. */
export interface OriginalProducto {
  nombre: string;
  precio: number;
  precioOferta?: number;
  descripcion: string;
  imagen: string;
  imagenSm: string;
  imagenLg: string;
}

/** Marca de un movimiento de stock de un pedido, guardada en el mismo cambio que mueve el stock (pedidos/stock-pedidos.ts). */
export interface OperacionStock {
  op: string;
  /** Con signo: negativo en una reserva, positivo en una devolución. */
  cantidad: number;
  en: Date;
}

/** Documento de la colección "productos". */
export interface IProducto {
  slug: string;
  nombre: string;
  categoria: FamiliaId;
  subcategoria: string;
  precio: number;
  precioOferta?: number;
  marca: string;
  compatibilidad: Compatibilidad[];
  stock: number;
  /** Alerta de stock bajo cuando el stock llega a este número (0 = sin alerta). */
  stockMinimo: number;
  /** El stock viene del catálogo de muestra. Se apaga al ponerle SKU o al fijar un stock (ficha, Excel, sincronización). Ver stockPorConfirmar. */
  stockDeMuestra: boolean;
  imagen: string;
  imagenSm: string;
  imagenLg: string;
  sku?: string;
  /** "Manual": la sincronización con el sistema del local (tarea 2.5) no toca su precio ni su stock. */
  manual: boolean;
  descripcion: string;
  specs?: { nombre: string; valor: string }[];
  demo: boolean;
  oculto: boolean;
  orden: number;
  editadoEn: Date | null;
  /** Borrado desde el panel (se guarda para que la carga inicial no lo vuelva a crear). */
  eliminadoEn: Date | null;
  /** true si se creó desde el panel (no viene del catálogo inicial). */
  creadoEnPanel: boolean;
  original: OriginalProducto;
  /** Movimientos de pedidos de los últimos minutos. No sale en las consultas (select false). */
  operacionesStock?: OperacionStock[];
  createdAt?: Date;
  updatedAt?: Date;
}

/** Valores del producto antes de que el dueño lo editara (para "Restaurar original"). */
const originalSchema = new Schema<OriginalProducto>(
  {
    nombre: { type: String, required: true },
    precio: { type: Number, required: true },
    precioOferta: Number,
    descripcion: { type: String, default: '' },
    imagen: { type: String, required: true },
    imagenSm: { type: String, required: true },
    imagenLg: { type: String, required: true },
  },
  { _id: false },
);

const productoSchema = new Schema<IProducto>(
  {
    /** Slug público (URL /producto/<slug>). Nunca cambia. */
    slug: { type: String, required: true, unique: true, match: /^[a-z0-9][a-z0-9-]{0,79}$/ },
    nombre: { type: String, required: true, trim: true, maxlength: 120 },
    categoria: { type: String, required: true, index: true },
    subcategoria: { type: String, required: true, index: true },
    precio: { type: Number, required: true, min: 0 },
    precioOferta: { type: Number, min: 0 },
    marca: { type: String, default: 'Genérico' },
    compatibilidad: {
      type: [{ _id: false, marca: String, modelo: String, cilindrada: Number, anioDesde: Number, anioHasta: Number }],
      default: [],
    },
    stock: { type: Number, default: 0, min: 0 },
    stockMinimo: { type: Number, default: 0, min: 0 },
    stockDeMuestra: { type: Boolean, default: false },
    imagen: { type: String, required: true },
    imagenSm: { type: String, required: true },
    imagenLg: { type: String, required: true },
    /** Código del sistema del local. No se repite entre los productos vigentes (índice de abajo). */
    sku: { type: String },
    /** Manual: la sincronización con el sistema de inventario del local no lo toca. */
    manual: { type: Boolean, default: false },
    descripcion: { type: String, default: '' },
    specs: { type: [{ _id: false, nombre: String, valor: String }], default: undefined },
    demo: { type: Boolean, default: true },
    /** Oculto desde el panel: no sale en la tienda. */
    oculto: { type: Boolean, default: false, index: true },
    /** Orden en que se muestra (el del catálogo original). */
    orden: { type: Number, default: 0 },
    editadoEn: { type: Date, default: null },
    eliminadoEn: { type: Date, default: null, index: true },
    creadoEnPanel: { type: Boolean, default: false },
    original: { type: originalSchema, required: true },
    operacionesStock: { type: [{ _id: false, op: String, cantidad: Number, en: Date }], default: undefined, select: false },
  },
  { timestamps: true, versionKey: false },
);

productoSchema.index({ categoria: 1, subcategoria: 1, orden: 1 });
/** Compara los SKU sin distinguir mayúsculas, igual que claveSku de la planilla y la sincronización. */
export const COLACION_SKU = { locale: 'en', strength: 2 } as const;
// Un SKU no puede quedar en dos productos vigentes. Los sin SKU y los borrados no cuentan
productoSchema.index({ sku: 1 }, { name: 'sku_unico', unique: true, collation: COLACION_SKU, partialFilterExpression: { sku: { $type: 'string' }, eliminadoEn: null } });
// Catálogo público y búsqueda: los vigentes en su orden, sin ordenar en memoria (auditoría R17)
productoSchema.index({ eliminadoEn: 1, orden: 1 });
// ultimoCambio(): el último producto editado (catálogo público y cada mensaje del asistente)
productoSchema.index({ updatedAt: -1 });
productoSchema.index({ nombre: 'text', marca: 'text', descripcion: 'text' }, { default_language: 'spanish' });

export type ProductoDoc = HydratedDocument<IProducto>;

/** Motos compatibles sin los campos vacíos que agrega Mongo. */
export const aCompatibilidad = (lista: Compatibilidad[] | undefined): Compatibilidad[] =>
  (lista ?? []).map((c) => ({
    marca: c.marca ?? '',
    modelo: c.modelo ?? '',
    ...(c.cilindrada != null ? { cilindrada: c.cilindrada } : {}),
    ...(c.anioDesde != null ? { anioDesde: c.anioDesde } : {}),
    ...(c.anioHasta != null ? { anioHasta: c.anioHasta } : {}),
  }));

/**
 * Nadie ha confirmado el stock: es el de muestra. La tienda no publica el número ni lo vende en línea; dice
 * "Consultar disponibilidad" (decisión de Andres, 24-dic-2026). Se confirma al ponerle SKU o al fijar su stock.
 * Tener SKU no basta: el catálogo inicial trae productos con un SKU que no está en el Excel del dueño.
 */
export const stockPorConfirmar = (p: { stockDeMuestra?: boolean | null }) => !!p.stockDeMuestra;

/** Documento → objeto Producto que espera la tienda. */
export function aProducto(d: IProducto): Producto {
  const p: Producto = {
    id: d.slug,
    nombre: d.nombre,
    categoria: d.categoria,
    subcategoria: d.subcategoria,
    precio: d.precio,
    marca: d.marca ?? 'Genérico',
    compatibilidad: aCompatibilidad(d.compatibilidad),
    stock: d.stock ?? 0,
    imagen: d.imagen,
    imagenSm: d.imagenSm,
    imagenLg: d.imagenLg,
    descripcion: d.descripcion ?? '',
    demo: d.demo ?? false,
  };
  if (d.precioOferta != null) p.precioOferta = d.precioOferta;
  if (d.sku) p.sku = d.sku;
  if (d.specs?.length) p.specs = d.specs.map((s) => ({ nombre: s.nombre ?? '', valor: s.valor ?? '' }));
  return p;
}

export const ProductoModel = model<IProducto>('Producto', productoSchema, 'productos');
