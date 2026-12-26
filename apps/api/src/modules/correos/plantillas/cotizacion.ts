/**
 * Correos del despacho cotizado (tarea 3.4). Se suman al registro sin tocar las plantillas de pedidos.
 *
 * - pedido-por-cotizar: el cliente pidió despacho; recibimos el pedido y le enviaremos el costo.
 * - pedido-cotizado: la tienda cotizó el despacho; total y enlace privado para pagar.
 */
import { formatearPesos } from '@motos360/shared';
import type { IPedido } from '../../pedidos/pedido.model';
import { armarCorreo, saludoCliente, type Bloque, type Fila } from '../diseno';
import { definirPlantilla } from '../plantilla';
import { ENLACE_EJEMPLO, entregaTexto, pedidoEjemplo, type PedidoCorreo } from './pedidos';

/** Un pedido con su cotización (un documento del modelo sirve tal cual). */
export type PedidoCotizable = PedidoCorreo & Partial<Pick<IPedido, 'cotizacion'>>;

export interface DatosCotizacion {
  pedido: PedidoCotizable;
  /** Enlace privado del pedido: ahí está el botón para pagar con Mercado Pago. */
  enlace: string;
}

const hora = (d: Date) => d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Santiago' });
const fecha = (d: Date) => d.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', timeZone: 'America/Santiago' });
const hasta = (d?: Date) => (d ? ` hasta las ${hora(d)} del ${fecha(d)}` : '');

const productos = (p: PedidoCotizable): Fila[] => p.lineas.map((l) => ({ etiqueta: `${l.cantidad} × ${l.nombre}${l.sku ? ` (SKU ${l.sku})` : ''}`, valor: formatearPesos(l.precioUnitario * l.cantidad) }));

const COTIZACION_EJEMPLO = { costo: 4990, forma: 'Starken a domicilio', nota: 'Llega en 2 a 3 días hábiles.', por: 'vendedor@motos360.cl', en: new Date() };

export const pedidoPorCotizar = definirPlantilla<DatosCotizacion>({
  descripcion: 'Al cliente, al crear un pedido con despacho: lo recibimos y le enviaremos el costo del despacho antes de cobrar.',
  para: 'cliente',
  ejemplo: () => ({ pedido: pedidoEjemplo({ estado: 'por-cotizar', venceEn: new Date(Date.now() + 24 * 3600_000) }), enlace: ENLACE_EJEMPLO }),
  armar: ({ pedido: p, enlace }, t) =>
    armarCorreo(t, `Tu pedido ${p.numero} en ${t.nombreCompleto}: estamos cotizando el despacho`, {
      titulo: `Recibimos tu pedido ${p.numero}`,
      preencabezado: 'Te enviaremos el costo del despacho antes de cobrarte.',
      // Sale apenas se crea el pedido: sin la dirección escrita por el cliente (hallazgo M5)
      saludo: saludoCliente(p.cliente.nombre),
      bloques: [
        {
          tipo: 'aviso',
          texto: `Estamos cotizando el despacho a la dirección de tu pedido${p.despacho.region ? ` (región ${p.despacho.region})` : ''}. Te enviaremos el costo y el total por correo, con el enlace para pagar. Todavía no te cobramos nada.`,
        },
        { tipo: 'parrafo', texto: `Guardamos tus productos${hasta(p.venceEn)}. Si no alcanzamos a cotizar a tiempo, te avisamos.` },
        {
          tipo: 'tabla',
          titulo: 'Tu pedido',
          filas: [...productos(p), { etiqueta: 'Subtotal', valor: formatearPesos(p.subtotal), fuerte: true }, { etiqueta: 'Despacho', valor: 'Por cotizar' }],
        },
        { tipo: 'boton', texto: 'Ver mi pedido', url: enlace },
      ],
    }),
});

export const pedidoCotizado = definirPlantilla<DatosCotizacion>({
  descripcion: 'Al cliente, cuando la tienda cotiza el despacho: forma de envío, costo, total y enlace para pagar.',
  para: 'cliente',
  ejemplo: () => ({
    pedido: { ...pedidoEjemplo({ costoDespacho: 4990, total: 64970 }), cotizacion: COTIZACION_EJEMPLO },
    enlace: ENLACE_EJEMPLO,
  }),
  armar: ({ pedido: p, enlace }, t) => {
    const c = p.cotizacion;
    const bloques: Bloque[] = [
      { tipo: 'parrafo', texto: `Ya cotizamos el despacho de tu pedido ${p.numero} a ${entregaTexto(p)}. Revisa el total y paga con Mercado Pago desde el enlace.` },
      {
        tipo: 'tabla',
        titulo: 'Total a pagar',
        filas: [
          ...productos(p),
          { etiqueta: 'Subtotal', valor: formatearPesos(p.subtotal) },
          { etiqueta: `Despacho${c?.forma ? ` (${c.forma})` : ''}`, valor: p.costoDespacho ? formatearPesos(p.costoDespacho) : 'Gratis' },
          { etiqueta: 'Total', valor: formatearPesos(p.total), fuerte: true },
        ],
      },
      ...(c?.nota ? [{ tipo: 'parrafo', texto: c.nota } as Bloque] : []),
      { tipo: 'boton', texto: 'Pagar mi pedido', url: enlace },
      { tipo: 'aviso', texto: `Guardamos tus productos${hasta(p.venceEn)}. Si no recibimos el pago a tiempo, el pedido se anula solo.` },
    ];
    return armarCorreo(t, `Tu cotización de despacho está lista: pedido ${p.numero}`, {
      titulo: 'Tu cotización de despacho está lista',
      preencabezado: `Total ${formatearPesos(p.total)}. Paga con el enlace de este correo.`,
      saludo: saludoCliente(p.cliente.nombre),
      bloques,
      cierre: 'Si tienes dudas, respóndenos este correo o escríbenos por WhatsApp.',
    });
  },
});
