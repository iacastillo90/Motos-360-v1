/**
 * Sincronización con el sistema de inventario del local (tarea 2.5).
 *
 * El sistema del local es la fuente de precio, stock y SKU; la tienda los guarda en su propia base y
 * los actualiza cada N minutos, emparejando por SKU. Los productos marcados "manual" no se tocan.
 * Ver docs/INVENTARIO-EXTERNO.md.
 */

/** Quién anota los movimientos de stock que trae la sincronización. */
export const QUIEN_SINCRONIZACION = 'sincronización';

/** Motivo de esos movimientos (tipo ajuste). */
export const MOTIVO_SINCRONIZACION = 'Sincronización con el sistema de inventario del local';

export const RESULTADOS_SINCRONIZACION = ['ok', 'parcial', 'error'] as const;
/** ok: todo bien · parcial: hubo productos que no se pudieron actualizar · error: el sistema no respondió. */
export type ResultadoSincronizacion = (typeof RESULTADOS_SINCRONIZACION)[number];

/** SKU que trae el sistema del local y no tiene producto en la tienda. */
export interface SkuSinProducto {
  sku: string;
  nombre?: string;
  precio: number;
  stock: number;
}

/** Producto de la tienda (no manual) sin SKU o con un SKU que el sistema no tiene. */
export interface ProductoSinSku {
  id: string;
  nombre: string;
  sku?: string;
}

/** Un cambio que hizo la sincronización en un producto. */
export interface CambioSincronizado {
  id: string;
  sku: string;
  precioAntes?: number;
  precioDespues?: number;
  /** Oferta antes y después (null = sin oferta). Solo si el sistema entrega una lista de oferta. */
  ofertaAntes?: number | null;
  ofertaDespues?: number | null;
  stockAntes?: number;
  stockDespues?: number;
}

/** Registro de una sincronización, tal como lo muestra el panel. */
export interface RegistroSincronizacion {
  id: string;
  /** Nombre del proveedor (sistema del local). */
  proveedor: string;
  /** "programada" (cada N minutos) o el correo de quien la lanzó a mano. */
  origen: string;
  inicio: string;
  fin: string;
  resultado: ResultadoSincronizacion;
  /** Filas que entregó el sistema. */
  recibidos: number;
  /** Productos de la tienda que cambiaron precio o stock. */
  actualizados: number;
  /** Productos emparejados que no se tocaron por estar marcados "manual". */
  manualesOmitidos: number;
  cambios: CambioSincronizado[];
  /** Totales (las listas se guardan recortadas). */
  totalSinProducto: number;
  totalSinSku: number;
  sinProducto: SkuSinProducto[];
  sinSku: ProductoSinSku[];
  /** Filas del sistema que se ignoraron por venir mal (SKU vacío, precio o stock no válidos, SKU repetido). */
  ignorados: { sku: string; motivo: string }[];
  /** Si el sistema no respondió, o qué productos no se pudieron actualizar. */
  error?: string;
}

/** Aviso de una venta en línea al sistema del local (solo si el proveedor lo permite). */
export interface InformeVenta {
  id: string;
  pedido: string;
  sku: string;
  cantidad: number;
  ok: boolean;
  error?: string;
  en: string;
}

/** Estado de la sincronización para el panel. */
export interface EstadoInventarioExterno {
  /** Nombre del proveedor configurado, o "ninguno". */
  proveedor: string;
  activo: boolean;
  /** Cada cuántos minutos se sincroniza sola (0 = solo a mano). */
  minutos: number;
  /** true si el proveedor recibe cada venta pagada; si no, se aplica el margen de seguridad. */
  informaVentas: boolean;
  /** Unidades que se descuentan del stock publicado para la venta en línea (0 si informa ventas). */
  margen: number;
  enCurso: boolean;
  ultima: RegistroSincronizacion | null;
  /** Último registro que terminó bien o parcial (de ahí sale la lista de productos sin pareja). */
  ultimaCorrecta: RegistroSincronizacion | null;
  /** Avisos de venta al sistema que fallaron (los más recientes). */
  ventasConError: InformeVenta[];
}

export interface PaginaSincronizaciones {
  registros: RegistroSincronizacion[];
  total: number;
  pagina: number;
  paginas: number;
}

export interface SinPareja {
  /** Fecha de la sincronización de la que sale la lista (null si nunca hubo una correcta). */
  desde: string | null;
  totalSinProducto: number;
  totalSinSku: number;
  sinProducto: SkuSinProducto[];
  sinSku: ProductoSinSku[];
}
