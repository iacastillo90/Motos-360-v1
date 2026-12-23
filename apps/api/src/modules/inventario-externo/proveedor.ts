/**
 * Interfaz común para cualquier sistema de inventario del local (tarea 2.5).
 *
 * Cada proveedor real implementa esta interfaz en su propio archivo y se elige con INVENTARIO_PROVEEDOR
 * (hoy: Bsale, en bsale.ts). Ver docs/INVENTARIO-EXTERNO.md.
 */

/** Una fila del sistema del local: precio en pesos (con IVA, como se vende) y stock en unidades. */
export interface ProductoProveedor {
  sku: string;
  precio: number;
  stock: number;
  /** Solo para mostrar en el panel los SKU que no tienen producto en la tienda. */
  nombre?: string;
  /**
   * Opcional: precio de oferta con IVA según el sistema (null = sin oferta). Si el proveedor no lo
   * entrega (undefined), la sincronización no toca la oferta que se puso en el panel.
   */
  precioOferta?: number | null;
}

export interface ProveedorInventario {
  /** Nombre que se muestra en el panel y queda en el registro de cada sincronización. */
  readonly nombre: string;
  /** Lista completa de productos del sistema. Si falla, debe lanzar un error (nunca devolver una lista vacía "por si acaso"). */
  listarProductos(): Promise<ProductoProveedor[]>;
  /**
   * Opcional: avisa al sistema que se vendió en línea `cantidad` unidades del `sku` (pedido pagado).
   * Si el proveedor no lo tiene, la tienda descuenta un margen de seguridad del stock publicado.
   */
  informarVenta?(sku: string, cantidad: number, pedido: string): Promise<void>;
}
