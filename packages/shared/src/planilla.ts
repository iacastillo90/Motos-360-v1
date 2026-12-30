/**
 * Planilla de productos (tarea 2.2): columnas del Excel que se descarga y se sube en el panel, y lo
 * que responde la API al revisar o aplicar una importación.
 *
 * Para calzar con el formato del local se edita solo COLUMNAS_PLANILLA: el orden de la lista es el
 * orden del Excel descargado y `alias` son los otros títulos que se aceptan al subirlo.
 */
import { z } from 'zod';
import type { Compatibilidad } from './tipos';

/** Lo que una importación puede cambiar de un producto. `familia` es la familia con su subcategoría: van juntas. */
export const CAMPOS_PLANILLA = ['sku', 'precio', 'precioOferta', 'stock', 'visible', 'familia', 'compatibilidad'] as const;
export type CampoPlanilla = (typeof CAMPOS_PLANILLA)[number];

export const NOMBRE_CAMPO_PLANILLA: Record<CampoPlanilla, string> = {
  sku: 'SKU',
  precio: 'Precio',
  precioOferta: 'Precio oferta',
  stock: 'Stock',
  visible: 'Visible',
  familia: 'Familia',
  compatibilidad: 'Motos compatibles',
};

export type ClaveColumna = CampoPlanilla | 'codigo' | 'nombre' | 'subcategoria' | 'marca' | 'sugeridas';

export interface ColumnaPlanilla {
  clave: ClaveColumna;
  titulo: string;
  /** Otros títulos aceptados al subir. No importan mayúsculas, tildes ni signos. */
  alias: string[];
  /** Ancho en el Excel descargado, en caracteres. */
  ancho: number;
}

export const COLUMNAS_PLANILLA: ColumnaPlanilla[] = [
  { clave: 'sku', titulo: 'SKU', alias: ['Código SKU', 'SKU variante'], ancho: 18 },
  { clave: 'nombre', titulo: 'Nombre', alias: ['Producto', 'Nombre producto', 'Nombre del producto'], ancho: 48 },
  { clave: 'precio', titulo: 'Precio', alias: ['Precio normal', 'Precio venta', 'Precio de venta', 'Precio con IVA', 'Precio venta bruto'], ancho: 12 },
  { clave: 'precioOferta', titulo: 'Precio oferta', alias: ['Oferta', 'Precio de oferta'], ancho: 14 },
  { clave: 'stock', titulo: 'Stock', alias: ['Stock disponible', 'Cantidad disponible'], ancho: 9 },
  { clave: 'visible', titulo: 'Visible', alias: ['Visible en la tienda', 'Publicado'], ancho: 9 },
  { clave: 'familia', titulo: 'Familia', alias: [], ancho: 14 },
  { clave: 'subcategoria', titulo: 'Subcategoría', alias: [], ancho: 20 },
  { clave: 'marca', titulo: 'Marca', alias: [], ancho: 16 },
  /** Cada moto separada por punto y coma: "Honda CG125 (125 cc, 1990-2005); Yamaha FZ16". */
  { clave: 'compatibilidad', titulo: 'Motos compatibles', alias: ['Compatibilidad', 'Moto compatible'], ancho: 44 },
  /** Propuesta a partir del nombre. Al subir no se lee: vale solo lo que el dueño copie a "Motos compatibles". */
  { clave: 'sugeridas', titulo: 'Motos sugeridas (sin confirmar)', alias: [], ancho: 34 },
  /** Dirección del producto en la tienda: nunca cambia y sirve para ponerle el SKU la primera vez. */
  { clave: 'codigo', titulo: 'Código web', alias: [], ancho: 34 },
];

export const MAX_PLANILLA_MB = 5;
export const MAX_FILAS_PLANILLA = 20_000;

/**
 * Productos creados desde una planilla que no dice su familia: quedan ocultos y en esta familia de paso
 * (no existe como familia en la tienda) hasta que el dueño les asigna una en su ficha o con otra planilla.
 */
export const FAMILIA_SIN_ASIGNAR = 'sin-familia';
export const SUBCATEGORIA_SIN_ASIGNAR = 'por-asignar';
export const NOMBRE_FAMILIA_SIN_ASIGNAR = 'Sin familia';

/** Motivo del movimiento de inventario cuando el stock viene de una planilla. */
export const MOTIVO_PLANILLA = 'Importado desde Excel';

export type ValorPlanilla = string | number | boolean | null;

export interface CambioCampo {
  campo: CampoPlanilla;
  antes: ValorPlanilla;
  despues: ValorPlanilla;
}

/** Fila con cambios válidos para un producto de la tienda. */
export interface FilaConCambios {
  /** Número de fila en el Excel. */
  fila: number;
  id: string;
  nombre: string;
  sku?: string;
  cambios: CambioCampo[];
  /** No impiden aplicar, pero conviene mirarlos (precio en 0, cambio muy grande...). */
  avisos: string[];
}

export interface FilaConError {
  fila: number;
  /** SKU, código o nombre que trae la fila, para ubicarla. */
  referencia: string;
  errores: string[];
}

/** SKU que no está en la tienda, en un archivo sin columnas de nombre y precio (no se puede crear). */
export interface FilaSinProducto {
  fila: number;
  sku: string;
  nombre?: string;
}

/** SKU que no está en la tienda y trae lo necesario para crear el producto. */
export interface FilaNueva {
  fila: number;
  sku: string;
  nombre: string;
  precio: number;
  stock: number;
  /** Familia y subcategoría del archivo, como "Repuestos / Frenos". Sin esto queda en la familia de paso. */
  familia?: string;
  /** Motos compatibles del archivo. */
  compatibilidad?: Compatibilidad[];
  /** Solo si el archivo dice Visible = Sí y trae familia. */
  visible: boolean;
  /** No impiden crearlo, pero conviene mirarlos (precio en 0...). */
  avisos: string[];
}

/** Subcategoría que el archivo usa y la familia todavía no tiene. */
export interface SubcategoriaNueva {
  /** Primera fila que la usa. */
  fila: number;
  /** Nombre de la familia, que sí existe. */
  familia: string;
  nombre: string;
  /** Cuántas filas la usan, sin contar las que tienen otros errores. */
  productos: number;
}

/** Resultado de revisar una planilla. Revisar nunca cambia nada. */
export interface RevisionPlanilla {
  archivo: string;
  /** Filas con datos, sin contar los títulos. */
  filas: number;
  sinCambios: number;
  cambios: FilaConCambios[];
  /** Las listas van recortadas a 500; los totales, completos. */
  errores: FilaConError[];
  totalErrores: number;
  /** SKU que no están en la tienda, cuando el archivo no trae nombre y precio para crearlos. */
  sinProducto: FilaSinProducto[];
  totalSinProducto: number;
  /** SKU que no están en la tienda y se pueden crear (si el archivo trae nombre y precio). Los que tienen datos malos van en errores. */
  nuevos: FilaNueva[];
  totalNuevos: number;
  /** Subcategorías que faltan. Si no se acepta crearlas, las filas que las usan van en errores. */
  subcategoriasNuevas: SubcategoriaNueva[];
  /** Si esta revisión se hizo aceptando crear las subcategorías que faltan. */
  crearSubcategorias: boolean;
  /** Campos que trae el archivo. */
  campos: CampoPlanilla[];
  /** Identifica esta revisión: al aplicar se comprueba que nada cambió desde entonces. */
  huella: string;
}

const crearSubcategorias = z.enum(['si', 'no'], { error: 'Valor no válido para crear subcategorías' }).default('no');

/** Va junto al archivo al revisar. `crearSubcategorias` = "si" revisa contando con las subcategorías que faltan. */
export const revisarPlanillaSchema = z.object({ crearSubcategorias });

/**
 * Va junto al archivo al aplicar (formulario multipart: la lista de campos llega separada por comas).
 * `crear` = "si" crea los productos nuevos de la revisión. `crearSubcategorias` va igual que en la revisión.
 */
export const aplicarPlanillaSchema = z
  .object({
    huella: z.string().regex(/^[a-f0-9]{64}$/, 'Revisa el archivo antes de aplicarlo'),
    campos: z
      .string()
      .default('')
      .transform((s) => s.split(',').filter(Boolean))
      .pipe(z.array(z.enum(CAMPOS_PLANILLA, { error: 'Campo no válido' }))),
    crear: z.enum(['si', 'no'], { error: 'Valor no válido para crear productos' }).default('no'),
    crearSubcategorias,
  })
  .refine((d) => d.campos.length > 0 || d.crear === 'si', { message: 'Elige al menos un dato para aplicar', path: ['campos'] });

export interface ResultadoPlanilla {
  /** Productos con al menos un cambio aplicado. */
  aplicados: number;
  /** Productos nuevos creados. */
  creados: number;
  /** Subcategorías creadas. */
  subcategoriasCreadas: number;
  /** Productos que no se pudieron actualizar (completos o en parte), con el motivo. */
  fallidos: FilaConError[];
}
