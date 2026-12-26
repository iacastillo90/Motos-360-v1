/**
 * Eventos del embudo de compra (tarea 7.3). Qué se manda en cada uno: docs/ANALITICA.md.
 * Nunca llevan datos de la persona: ni nombre, correo, teléfono, RUT o dirección, ni el texto de un mensaje.
 */
import type { PedidoPublico } from '@motos360/shared';
import { evento, eventoDePagina, eventoInterno } from './analytics';

interface Item {
  item_id: string;
  item_name: string;
  item_brand?: string;
  item_category?: string;
  price?: number;
  quantity: number;
}
interface Vendible {
  id: string;
  nombre: string;
  marca?: string;
  categoria?: string;
}

const item = (p: Vendible, precio: number, cantidad = 1): Item => ({
  item_id: p.id,
  item_name: p.nombre,
  ...(p.marca ? { item_brand: p.marca } : {}),
  ...(p.categoria ? { item_category: p.categoria } : {}),
  // Sin precio publicado ("a consultar") no se informa un 0
  ...(precio > 0 ? { price: precio } : {}),
  quantity: cantidad,
});

/** Monto (suma de precio × cantidad, sin despacho) y productos, como los pide GA4. */
const venta = (items: Item[]) => ({
  currency: 'CLP',
  value: items.reduce((s, i) => s + (i.price ?? 0) * i.quantity, 0),
  items,
});

export const verProducto = (p: Vendible, precio: number) => eventoDePagina(`ver:${p.id}`, 'ver_producto', venta([item(p, precio)]));

export const agregarProducto = (p: Vendible, precio: number, cantidad: number) => evento('agregar_al_carro', venta([item(p, precio, cantidad)]));

/** Se abrió el checkout con productos. */
export const iniciarPago = (lineas: { producto: Vendible; precio: number; cantidad: number }[]) =>
  eventoDePagina('iniciar-pago', 'iniciar_pago', venta(lineas.map((l) => item(l.producto, l.precio, l.cantidad))));

/** Se eligió un número de WhatsApp para escribir (no el mensaje). `producto`: el que se cotiza, si el botón era de uno. */
export function escribirWhatsApp(producto?: string) {
  evento('cotizar_whatsapp');
  if (producto) eventoInterno({ t: 'whatsapp', id: producto });
}

/** Lo que se escribe en el buscador del catálogo, y cuántos productos encontró. Solo va al panel, nunca a Google. */
export const buscar = (texto: string, resultados: number) => eventoInterno({ t: 'busqueda', texto, resultados });

export const abrirChat = () => evento('abrir_chat');

const CLAVE_COMPRAS = 'motos360:compras-medidas';
const PAGADOS: PedidoPublico['estado'][] = ['pagado', 'preparando', 'despachado', 'entregado'];

function comprasMedidas(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLAVE_COMPRAS) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Compra pagada, al volver de Mercado Pago. Una vez por pedido: el número queda anotado en el navegador solo si el
 * evento se mandó (o sea, con consentimiento), para no contarla de nuevo al recargar.
 */
export function compra(p: PedidoPublico) {
  if (!PAGADOS.includes(p.estado) || comprasMedidas().includes(p.numero)) return;
  const items = p.lineas.map((l) => item({ id: l.productoId, nombre: l.nombre }, l.precioUnitario, l.cantidad));
  eventoDePagina(`compra:${p.numero}`, 'compra', { transaction_id: p.numero, ...venta(items), shipping: p.costoDespacho }, () => {
    try {
      localStorage.setItem(CLAVE_COMPRAS, JSON.stringify([...comprasMedidas(), p.numero].slice(-20)));
    } catch {
      /* modo privado: GA4 también descarta una compra repetida por su transaction_id */
    }
  });
}
