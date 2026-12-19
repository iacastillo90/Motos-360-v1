/**
 * Puente entre los pedidos de la tienda y el panel (DEMO, sin backend).
 *
 * - Al confirmar un pedido web, se descuenta el stock y el pedido aparece en Ventas del panel.
 * - El estado que el dueño marca en el panel (pagado, despachado, entregado) se ve en Mis pedidos.
 *
 * Todo vive en el navegador. En la fase 5 real esto pasa a la base de datos y a los correos automáticos.
 */
import { CLAVE_INVENTARIO_ADMIN, CLAVE_INVENTARIO_VERSION, EVENTO_INVENTARIO } from './inventario-admin';

export const CLAVE_VENTAS_ADMIN = 'motos360_admin_ventas';
export const CLAVE_KARDEX_ADMIN = 'motos360_admin_kardex';

export type EstadoPedido = 'pendiente' | 'pagada' | 'despachada' | 'entregada' | 'anulada';

/** Lo que el panel necesita del pedido web. Calza con Pedido de core/application/cuenta.ts. */
export interface PedidoWeb {
  numero: string;
  fecha: string;
  cliente: { nombre: string; email: string; telefono?: string };
  entrega: { tipo: 'retiro' } | { tipo: 'despacho'; direccion: string; comuna: string; region: string };
  pago: string;
  lineas: { id: string; nombre: string; cantidad: number; precioUnitario: number }[];
  subtotal: number;
  envio: number | null;
  total: number;
}

const leer = <T,>(clave: string, porDefecto: T): T => {
  try {
    const raw = localStorage.getItem(clave);
    return raw ? (JSON.parse(raw) as T) : porDefecto;
  } catch {
    return porDefecto;
  }
};

/** Estado inicial: con tarjeta queda pagado; con transferencia, esperando el pago. */
export const estadoInicial = (pago: string): EstadoPedido => (pago === 'transferencia' ? 'pendiente' : 'pagada');

const metodoPanel = (pago: string) => (pago === 'mercadopago' ? 'mercadopago' : pago === 'transferencia' ? 'transferencia' : 'webpay');

/**
 * Convierte un pedido web en una venta del panel y descuenta el stock.
 * No hace nada si el panel todavía no tiene inventario (lo importa el panel al abrirse)
 * o si la venta ya existe.
 */
export function registrarPedidoEnPanel(pedido: PedidoWeb): boolean {
  if (typeof localStorage === 'undefined' || !localStorage.getItem(CLAVE_INVENTARIO_VERSION)) return false;
  const ventas = leer<any[]>(CLAVE_VENTAS_ADMIN, []);
  if (ventas.some((v) => v.numero === pedido.numero)) return false;
  const productos = leer<any[]>(CLAVE_INVENTARIO_ADMIN, []);
  const kardex = leer<any[]>(CLAVE_KARDEX_ADMIN, []);
  const ventaId = `web-${pedido.numero}`;

  const items = pedido.lineas.map((l, i) => {
    const prod = productos.find((p) => p.id === l.id);
    if (prod) {
      prod.stock = Math.max(0, (prod.stock || 0) - l.cantidad);
      prod.updatedAt = new Date().toISOString();
      kardex.unshift({
        id: `kdx-${ventaId}-${i}`,
        productoId: prod.id,
        productoSku: prod.sku,
        productoNombre: prod.nombre,
        tipo: 'venta',
        cantidad: -l.cantidad,
        stockResultante: prod.stock,
        motivo: `Pedido web ${pedido.numero}`,
        usuarioNombre: 'Tienda web',
        createdAt: pedido.fecha,
      });
    }
    return {
      id: `${ventaId}-${i}`,
      ventaId,
      productoId: l.id,
      skuSnapshot: prod?.sku ?? l.id,
      nombreSnapshot: l.nombre,
      precioUnitario: l.precioUnitario,
      costoSnapshot: prod?.costo ?? Math.round(l.precioUnitario * 0.62),
      cantidad: l.cantidad,
      total: l.precioUnitario * l.cantidad,
    };
  });

  const despacho = pedido.entrega.tipo === 'despacho' ? pedido.entrega : null;
  ventas.unshift({
    id: ventaId,
    numero: pedido.numero,
    clienteNombre: pedido.cliente.nombre,
    clienteEmail: pedido.cliente.email,
    clienteTelefono: pedido.cliente.telefono,
    canal: 'web',
    estado: estadoInicial(pedido.pago),
    metodoPago: metodoPanel(pedido.pago),
    subtotal: pedido.subtotal,
    descuento: 0,
    costoEnvio: pedido.envio ?? 0,
    total: pedido.total,
    retiroEnTienda: !despacho,
    notas: despacho ? `Despacho a ${despacho.direccion}, ${despacho.comuna}, ${despacho.region}` : 'Retiro en tienda',
    usuarioNombre: 'Tienda web',
    items,
    createdAt: pedido.fecha,
  });

  try {
    localStorage.setItem(CLAVE_INVENTARIO_ADMIN, JSON.stringify(productos));
    localStorage.setItem(CLAVE_KARDEX_ADMIN, JSON.stringify(kardex));
    localStorage.setItem(CLAVE_VENTAS_ADMIN, JSON.stringify(ventas));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(EVENTO_INVENTARIO));
  return true;
}

/** Estado del pedido según el panel; si el panel no lo tiene, el estado inicial. */
export function estadoPedido(pedido: Pick<PedidoWeb, 'numero' | 'pago'>): EstadoPedido {
  const venta = leer<any[]>(CLAVE_VENTAS_ADMIN, []).find((v) => v.numero === pedido.numero);
  return (venta?.estado as EstadoPedido) ?? estadoInicial(pedido.pago);
}

export const ETIQUETA_ESTADO: Record<EstadoPedido, string> = {
  pendiente: 'Esperando pago',
  pagada: 'Pagado, en preparación',
  despachada: 'Despachado',
  entregada: 'Entregado',
  anulada: 'Anulado',
};

/** Pedidos web guardados en este navegador (los lee el panel para importarlos). */
export const leerPedidosWeb = (): PedidoWeb[] => leer<PedidoWeb[]>('motos360-pedidos', []);
