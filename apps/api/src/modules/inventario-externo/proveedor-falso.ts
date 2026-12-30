/**
 * Proveedor falso, con los datos en memoria: para las pruebas y para probar el panel en desarrollo
 * (INVENTARIO_PROVEEDOR=falso, nunca en producción). Puede simular que el sistema no responde.
 */
import type { ProductoProveedor, ProveedorInventario } from './proveedor';

export interface OpcionesProveedorFalso {
  productos?: ProductoProveedor[];
  /** Si es true, el proveedor tiene informarVenta. */
  informaVentas?: boolean;
  /** Empieza caído. */
  caido?: boolean;
}

export interface ProveedorFalso extends ProveedorInventario {
  /** Reemplaza los datos que entrega. */
  fijarProductos(productos: ProductoProveedor[]): void;
  /** Simula una caída (true) o que vuelve (false). */
  caer(caido?: boolean): void;
  /** Hace fallar también informarVenta (si existe). */
  fallarVentas(falla?: boolean): void;
  /** Ventas que recibió. */
  readonly ventas: { sku: string; cantidad: number; pedido: string }[];
  /** Veces que se pidió la lista. */
  readonly consultas: number;
}

export function crearProveedorFalso(o: OpcionesProveedorFalso = {}): ProveedorFalso {
  let productos = structuredClone(o.productos ?? []);
  let caido = !!o.caido;
  let fallaVentas = false;
  let consultas = 0;
  const ventas: ProveedorFalso['ventas'] = [];

  const p: ProveedorFalso = {
    nombre: 'falso',
    async listarProductos() {
      consultas++;
      if (caido) throw new Error('El sistema de inventario no responde (simulado)');
      // Copia: así la sincronización nunca cambia los datos del proveedor
      return structuredClone(productos);
    },
    fijarProductos(nuevos) {
      productos = structuredClone(nuevos);
    },
    caer(c = true) {
      caido = c;
    },
    fallarVentas(f = true) {
      fallaVentas = f;
    },
    ventas,
    get consultas() {
      return consultas;
    },
  };
  if (o.informaVentas) {
    p.informarVenta = async (sku, cantidad, pedido) => {
      if (caido || fallaVentas) throw new Error('El sistema de inventario no recibió la venta (simulado)');
      ventas.push({ sku, cantidad, pedido });
      const fila = productos.find((x) => x.sku === sku);
      if (fila) fila.stock = Math.max(0, fila.stock - cantidad);
    };
  }
  return p;
}
