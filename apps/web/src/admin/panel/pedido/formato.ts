/** Textos, fechas y cálculos que comparten la lista y el detalle de un pedido. */
import type { DocumentoTributario, PedidoAdmin } from '@motos360/shared';
import { formatCLP } from '@/config/site';

export const fecha = (iso: string) => new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const numeroWhatsApp = (tel: string) => {
  const d = tel.replace(/\D/g, '');
  return d.startsWith('56') ? d : `56${d.replace(/^0+/, '')}`;
};

/** Despacho del pedido como se lee en el panel. */
export const textoDespacho = (p: PedidoAdmin) =>
  p.despacho.tipo === 'retiro'
    ? 'Retiro en el local'
    : p.despachoPorPagar
      ? 'Por pagar al recibir'
      : p.cotizacion
        ? `${p.cotizacion.forma}: ${formatCLP(p.cotizacion.costo)}`
        : p.despacho.tipo === 'despacho'
          ? 'Por cotizar'
          : formatCLP(p.costoDespacho);

export const hoyISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });

/** Boletas y facturas que ninguna nota de crédito anula. */
export const vigentes = (docs: DocumentoTributario[]) => {
  const anulados = new Set(docs.filter((d) => d.tipo === 'nota-credito' && d.referencia).map((d) => `${d.referencia!.tipo}:${d.referencia!.folio}`));
  return docs.filter((d) => d.tipo !== 'nota-credito' && !anulados.has(`${d.tipo}:${d.folio}`)) as (DocumentoTributario & { tipo: 'boleta' | 'factura' })[];
};

/** Errores de zod por campo ("referencia.folio" → mensaje). */
export const erroresDe = (issues: { path: PropertyKey[]; message: string }[]) => {
  const e: Record<string, string> = {};
  for (const i of issues) e[i.path.map(String).join('.')] ??= i.message;
  return e;
};

export const unidades = (p: PedidoAdmin) => {
  const n = p.lineas.reduce((s, l) => s + l.cantidad, 0);
  return `${n} ${n === 1 ? 'unidad' : 'unidades'}`;
};
