/**
 * Correos de los pedidos de la tienda en línea.
 *
 * Todos llevan el enlace privado del pedido (el cliente ve ahí el estado y, si falta, el botón para pagar).
 */
import { NOMBRE_ESTADO_PEDIDO, formatearPesos, pagoRevertido } from '@motos360/shared';
import type { IPedido } from '../../pedidos/pedido.model';
import { armarCorreo, saludoCliente, type Bloque, type Fila } from '../diseno';
import { definirPlantilla } from '../plantilla';

/** Lo que los correos leen de un pedido (un documento del modelo sirve tal cual). */
export type PedidoCorreo = Pick<
  IPedido,
  'numero' | 'estado' | 'lineas' | 'subtotal' | 'costoDespacho' | 'despachoPorPagar' | 'total' | 'cliente' | 'despacho' | 'seguimiento' | 'venceEn' | 'historial' | 'nota'
> & { pago: Pick<IPedido['pago'], 'estado' | 'idPago' | 'reversa'> };

export interface DatosPedido {
  pedido: PedidoCorreo;
  /** Enlace privado del pedido (urlPedido en presentar-pedido). */
  enlace: string;
}

/* ---------- Piezas comunes ---------- */

const hora = (d: Date) => d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Santiago' });
const fecha = (d: Date) => d.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', timeZone: 'America/Santiago' });

const despachoTexto = (p: PedidoCorreo) =>
  p.despacho.tipo === 'retiro' ? 'Retiro en el local' : p.despachoPorPagar ? 'Por pagar al recibir' : p.costoDespacho ? formatearPesos(p.costoDespacho) : 'Gratis';

export const entregaTexto = (p: PedidoCorreo) =>
  p.despacho.tipo === 'retiro' ? 'Retiro en el local' : [p.despacho.direccion, p.despacho.comuna, p.despacho.region].filter(Boolean).join(', ');

/** Productos, subtotal, despacho y total. */
const resumen = (p: PedidoCorreo, titulo = 'Tu pedido'): Bloque => ({
  tipo: 'tabla',
  titulo,
  filas: [
    ...p.lineas.map((l): Fila => ({ etiqueta: `${l.cantidad} × ${l.nombre}${l.sku ? ` (SKU ${l.sku})` : ''}`, valor: formatearPesos(l.precioUnitario * l.cantidad) })),
    { etiqueta: 'Subtotal', valor: formatearPesos(p.subtotal) },
    { etiqueta: 'Despacho', valor: despachoTexto(p) },
    { etiqueta: 'Total', valor: formatearPesos(p.total), fuerte: true },
  ],
});

/**
 * Entrega sin la dirección escrita por el cliente: solo el tipo y la región (que sale de una lista).
 * Para los correos automáticos que salen apenas se crea el pedido, antes de que alguien de la tienda
 * lo revise (hallazgo M5): así no sirven para mandar texto libre a cualquier correo. La dirección
 * completa se ve en el enlace privado del pedido.
 */
export const entregaSinDireccion = (p: PedidoCorreo) =>
  p.despacho.tipo === 'retiro' ? 'Retiro en el local' : `Despacho a domicilio${p.despacho.region ? ` (${p.despacho.region})` : ''}`;

const entregaCorta = (p: PedidoCorreo): Bloque => ({
  tipo: 'tabla',
  titulo: 'Entrega',
  filas: [{ etiqueta: 'Forma', valor: entregaSinDireccion(p) }],
});

const entrega = (p: PedidoCorreo): Bloque => ({ tipo: 'tabla', titulo: 'Entrega', filas: [{ etiqueta: p.despacho.tipo === 'retiro' ? 'Forma' : 'Dirección', valor: entregaTexto(p) }] });

const botonPedido = (enlace: string, texto = 'Ver mi pedido'): Bloque => ({ tipo: 'boton', texto, url: enlace });

const saludo = (p: PedidoCorreo) => saludoCliente(p.cliente.nombre);

/**
 * Por qué se anuló un pedido, según su historial. "vencido" es cuando se acabó el plazo para pagar
 * (el sistema lo anula solo y el stock vuelve a la tienda).
 */
export function causaAnulacion(p: Pick<PedidoCorreo, 'historial'>): { vencido: boolean; motivo?: string } {
  const h = [...p.historial].reverse().find((x) => x.estado === 'cancelado');
  const nota = h?.nota?.trim();
  if (nota && /venci/i.test(nota)) return { vencido: true };
  return { vencido: false, ...(nota ? { motivo: nota } : {}) };
}

/* ---------- Ejemplo para la vista previa ---------- */

/** Pedido de ejemplo para la vista previa (otras plantillas de pedido lo pueden reusar). */
export const pedidoEjemplo = (extra: Partial<PedidoCorreo> = {}): PedidoCorreo => ({
  numero: 'P-2612-0042',
  estado: 'pendiente-pago',
  lineas: [
    { productoId: 'bateria-ytx7a', nombre: 'Batería YTX7A-BS', imagen: '', precioUnitario: 34000, cantidad: 1 },
    { productoId: 'aceite-10w40', nombre: 'Aceite 10W-40 sintético 1 L', imagen: '', precioUnitario: 12990, cantidad: 2 },
  ],
  subtotal: 59980,
  costoDespacho: 0,
  despachoPorPagar: false,
  total: 59980,
  cliente: { nombre: 'María José González', email: 'cliente@ejemplo.cl', telefono: '+56 9 1234 5678', rut: '12.345.678-5' },
  despacho: { tipo: 'rm', direccion: 'Av. Ejemplo 1234, depto 56', comuna: 'Ñuñoa', region: 'Metropolitana de Santiago' },
  pago: { estado: 'pendiente' },
  venceEn: new Date(Date.now() + 2 * 3600_000),
  historial: [{ estado: 'pendiente-pago', en: new Date(), por: 'cliente' }],
  ...extra,
});
export const ENLACE_EJEMPLO = 'https://motos360.cl/pedido/P-2612-0042?t=enlace-privado-de-ejemplo';

/* ---------- Plantillas ---------- */

export const pedidoRecibido = definirPlantilla<DatosPedido>({
  descripcion: 'Al cliente, apenas crea el pedido: lo recibimos y falta el pago.',
  para: 'cliente',
  ejemplo: () => ({ pedido: pedidoEjemplo(), enlace: ENLACE_EJEMPLO }),
  armar: ({ pedido: p, enlace }, t) =>
    armarCorreo(t, `Tu pedido ${p.numero} en ${t.nombreCompleto}: falta el pago`, {
      titulo: `Recibimos tu pedido ${p.numero}`,
      preencabezado: 'Guardamos tus productos mientras pagas.',
      saludo: saludo(p),
      bloques: [
        {
          tipo: 'aviso',
          texto: `Guardamos los productos mientras pagas${p.venceEn ? `, hasta las ${hora(p.venceEn)} del ${fecha(p.venceEn)}` : ''}. Si no recibimos el pago a tiempo, el pedido se anula solo.`,
        },
        botonPedido(enlace, 'Pagar o ver mi pedido'),
        resumen(p),
        entregaCorta(p),
        { tipo: 'parrafo', texto: 'La dirección de entrega está en tu pedido.' },
        { tipo: 'parrafo', texto: 'Si ya pagaste, no tienes que hacer nada: te escribimos cuando se confirme.' },
      ],
    }),
});

export const pedidoPagado = definirPlantilla<DatosPedido>({
  descripcion: 'Al cliente, cuando Mercado Pago confirma el pago.',
  para: 'cliente',
  ejemplo: () => ({ pedido: pedidoEjemplo({ estado: 'pagado', pago: { estado: 'approved', idPago: '1234567890' }, venceEn: undefined }), enlace: ENLACE_EJEMPLO }),
  armar: ({ pedido: p, enlace }, t) =>
    armarCorreo(t, `Pago recibido: pedido ${p.numero}`, {
      titulo: 'Recibimos tu pago',
      preencabezado: `Tu pedido ${p.numero} está pagado. Ahora lo preparamos.`,
      saludo: saludo(p),
      bloques: [
        { tipo: 'parrafo', texto: `Confirmamos el pago de tu pedido ${p.numero}. Ahora lo preparamos y te avisamos cuando ${p.despacho.tipo === 'retiro' ? 'esté listo para retirar' : 'vaya en camino'}.` },
        resumen(p),
        entrega(p),
        botonPedido(enlace),
      ],
      cierre: `Gracias por comprar en ${t.nombreCompleto}.`,
    }),
});

export interface DatosPedidoTienda {
  pedido: PedidoCorreo;
  /** El pedido en el panel. */
  enlacePanel: string;
}

export const pedidoPagadoTienda = definirPlantilla<DatosPedidoTienda>({
  descripcion: 'Aviso a la tienda (AVISO_SOLICITUDES_A) cuando un pedido queda pagado.',
  para: 'tienda',
  ejemplo: () => ({
    pedido: pedidoEjemplo({ estado: 'pagado', pago: { estado: 'approved', idPago: '1234567890' }, venceEn: undefined, despacho: { tipo: 'rm', direccion: 'Av. Ejemplo 1234', comuna: 'Ñuñoa', notas: 'Dejar en conserjería' } }),
    enlacePanel: 'https://motos360.cl/admin/pedidos/P-2612-0042',
  }),
  armar: ({ pedido: p, enlacePanel }, t) =>
    armarCorreo(t, `Pedido pagado ${p.numero}: ${formatearPesos(p.total)}`, {
      titulo: `Pedido pagado ${p.numero}`,
      preencabezado: `${p.cliente.nombre} · ${formatearPesos(p.total)}`,
      bloques: [
        ...(p.nota ? [{ tipo: 'aviso', texto: `Ojo: ${p.nota}` } as Bloque] : []),
        {
          tipo: 'tabla',
          titulo: 'Cliente',
          filas: [
            { etiqueta: 'Nombre', valor: p.cliente.nombre },
            { etiqueta: 'Correo', valor: p.cliente.email },
            { etiqueta: 'Teléfono', valor: p.cliente.telefono },
            ...(p.cliente.rut ? [{ etiqueta: 'RUT', valor: p.cliente.rut }] : []),
            { etiqueta: 'Entrega', valor: entregaTexto(p) },
            ...(p.despacho.notas ? [{ etiqueta: 'Notas', valor: p.despacho.notas }] : []),
          ],
        },
        resumen(p, 'Productos'),
        { tipo: 'parrafo', texto: `Pago Mercado Pago: ${p.pago.idPago ?? 'sin número'}` },
        { tipo: 'boton', texto: 'Ver en el panel', url: enlacePanel },
      ],
    }),
});

export const pedidoPreparando = definirPlantilla<DatosPedido>({
  descripcion: 'Al cliente, cuando la tienda marca el pedido "en preparación".',
  para: 'cliente',
  ejemplo: () => ({ pedido: pedidoEjemplo({ estado: 'preparando', pago: { estado: 'approved' }, venceEn: undefined }), enlace: ENLACE_EJEMPLO }),
  armar: ({ pedido: p, enlace }, t) =>
    armarCorreo(t, `Pedido ${p.numero}: ${NOMBRE_ESTADO_PEDIDO.preparando.toLowerCase()}`, {
      titulo: 'Estamos preparando tu pedido',
      saludo: saludo(p),
      bloques: [
        { tipo: 'parrafo', texto: `Tu pedido ${p.numero} está en preparación. Te avisamos cuando ${p.despacho.tipo === 'retiro' ? 'esté listo para retirar' : 'vaya en camino'}.` },
        botonPedido(enlace),
      ],
    }),
});

export const pedidoDespachado = definirPlantilla<DatosPedido>({
  descripcion: 'Al cliente, cuando el pedido sale (con la empresa y el código de seguimiento) o queda listo para retirar.',
  para: 'cliente',
  ejemplo: () => ({
    pedido: pedidoEjemplo({ estado: 'despachado', pago: { estado: 'approved' }, venceEn: undefined, seguimiento: { empresa: 'Starken', codigo: '123456789', url: 'https://www.starken.cl/seguimiento' } }),
    enlace: ENLACE_EJEMPLO,
  }),
  armar: ({ pedido: p, enlace }, t) => {
    const s = p.seguimiento?.codigo ? p.seguimiento : undefined;
    if (p.despacho.tipo === 'retiro') {
      return armarCorreo(t, `Pedido ${p.numero}: listo para retirar`, {
        titulo: 'Tu pedido está listo para retirar',
        saludo: saludo(p),
        bloques: [
          { tipo: 'parrafo', texto: `Ya puedes retirar tu pedido ${p.numero} en el local${t.direccion ? `: ${t.direccion}` : ''}.${t.horario ? ` Horario: ${t.horario}.` : ''}` },
          { tipo: 'parrafo', texto: 'Lleva el número del pedido y tu carnet.' },
          botonPedido(enlace),
        ],
      });
    }
    return armarCorreo(t, `Pedido ${p.numero}: va en camino`, {
      titulo: 'Tu pedido va en camino',
      preencabezado: s ? `${s.empresa} · código ${s.codigo}` : undefined,
      saludo: saludo(p),
      bloques: [
        { tipo: 'parrafo', texto: `Despachamos tu pedido ${p.numero} a ${entregaTexto(p)}.` },
        ...(s
          ? [
              { tipo: 'tabla', titulo: 'Seguimiento', filas: [{ etiqueta: 'Empresa', valor: s.empresa }, { etiqueta: 'Código de seguimiento', valor: s.codigo, fuerte: true }] } as Bloque,
              ...(s.url ? [{ tipo: 'boton', texto: 'Seguir mi envío', url: s.url } as Bloque] : []),
            ]
          : []),
        ...(p.despachoPorPagar ? [{ tipo: 'aviso', texto: 'El costo del despacho se paga al recibir.' } as Bloque] : []),
        botonPedido(enlace),
      ],
    });
  },
});

export const pedidoEntregado = definirPlantilla<DatosPedido>({
  descripcion: 'Al cliente, cuando la tienda marca el pedido como entregado.',
  para: 'cliente',
  ejemplo: () => ({ pedido: pedidoEjemplo({ estado: 'entregado', pago: { estado: 'approved' }, venceEn: undefined }), enlace: ENLACE_EJEMPLO }),
  armar: ({ pedido: p, enlace }, t) =>
    armarCorreo(t, `Pedido ${p.numero}: entregado`, {
      titulo: '¡Tu pedido fue entregado!',
      saludo: saludo(p),
      bloques: [
        { tipo: 'parrafo', texto: `Tu pedido ${p.numero} figura como entregado. Si algo no llegó bien, respóndenos este correo o escríbenos por WhatsApp y lo vemos.` },
        botonPedido(enlace),
      ],
      cierre: `¡Gracias por comprar en ${t.nombreCompleto}!`,
    }),
});

export const pedidoRevisarTienda = definirPlantilla<DatosPedidoTienda & { motivo: string }>({
  descripcion: 'Aviso a la tienda (AVISO_SOLICITUDES_A) cuando un pago necesita revisión: reembolso, reclamo, contracargo, segundo pago o monto distinto.',
  para: 'tienda',
  ejemplo: () => ({
    pedido: pedidoEjemplo({ estado: 'preparando', pago: { estado: 'approved', idPago: '1234567890' }, venceEn: undefined }),
    enlacePanel: 'https://motos360.cl/admin/pedidos/P-2612-0042',
    motivo: 'Contracargo ($59.980), pago 1234567890. No lo entregues. Presenta la documentación de la venta en Mercado Pago antes del plazo.',
  }),
  armar: ({ pedido: p, enlacePanel, motivo }, t) =>
    armarCorreo(t, `Revisar el pago del pedido ${p.numero}`, {
      titulo: `Revisar el pago de ${p.numero}`,
      preencabezado: motivo,
      bloques: [
        { tipo: 'aviso', texto: motivo },
        {
          tipo: 'tabla',
          filas: [
            { etiqueta: 'Estado del pedido', valor: NOMBRE_ESTADO_PEDIDO[p.estado] },
            { etiqueta: 'Cliente', valor: p.cliente.nombre },
            { etiqueta: 'Total', valor: formatearPesos(p.total), fuerte: true },
          ],
        },
        { tipo: 'boton', texto: 'Ver en el panel', url: enlacePanel },
      ],
    }),
});

export interface DatosPedidoAnulado extends DatosPedido {
  /** true si se anuló solo porque venció el plazo para pagar. Si no viene, se deduce del historial. */
  vencido?: boolean;
  /** Motivo para el cliente. Si no viene, se toma del historial. */
  motivo?: string;
}

export const pedidoAnulado = definirPlantilla<DatosPedidoAnulado>({
  descripcion: 'Al cliente, cuando el pedido se anula: en el panel o porque venció el plazo para pagar.',
  para: 'cliente',
  ejemplo: () => ({
    pedido: pedidoEjemplo({ estado: 'cancelado', venceEn: undefined, historial: [{ estado: 'pendiente-pago', en: new Date(), por: 'cliente' }, { estado: 'cancelado', en: new Date(), por: 'sistema', nota: 'Venció sin pago' }] }),
    enlace: ENLACE_EJEMPLO,
  }),
  armar: ({ pedido: p, enlace, ...d }, t) => {
    const causa = causaAnulacion(p);
    const vencido = d.vencido ?? causa.vencido;
    const motivo = d.motivo ?? causa.motivo;
    const pagado = p.pago.estado === 'approved';
    const bloques: Bloque[] = vencido
      ? [
          { tipo: 'parrafo', texto: `Anulamos tu pedido ${p.numero} porque se acabó el plazo para pagarlo y no recibimos el pago.` },
          { tipo: 'parrafo', texto: 'Los productos que guardamos para ti volvieron a la tienda. Si todavía los quieres, puedes hacer el pedido de nuevo o escribirnos.' },
        ]
      : [
          { tipo: 'parrafo', texto: `Tu pedido ${p.numero} fue anulado.` },
          ...(motivo ? [{ tipo: 'tabla', filas: [{ etiqueta: 'Motivo', valor: motivo }] } as Bloque] : []),
        ];
    if (p.pago.reversa?.situacion === 'reembolso-total') bloques.push({ tipo: 'aviso', texto: 'El pago ya fue devuelto por Mercado Pago. Según tu banco, puede tardar unos días en aparecer.' });
    else if (pagado && !pagoRevertido(p)) bloques.push({ tipo: 'aviso', texto: 'Como ya habías pagado, te contactamos para devolverte el dinero.' });
    bloques.push(resumen(p), botonPedido(enlace));
    return armarCorreo(t, `Pedido ${p.numero}: anulado${vencido ? ' por falta de pago' : ''}`, {
      titulo: vencido ? 'Tu pedido venció sin pago' : 'Tu pedido fue anulado',
      saludo: saludo(p),
      bloques,
      cierre: 'Si tienes dudas, respóndenos este correo.',
    });
  },
});
