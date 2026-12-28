/** Documento tributario manual (3.5A): boleta, factura y nota de crédito del pedido. */
import { NOMBRE_TIPO_DOCUMENTO, documentoPendiente, type CambioPedido, type EstadoPedido, type RegistroDocumento } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { existePdf } from './documentos-pdf';
import { obtenerAdmin } from './leer-pedido';
import { FILTRO_DOCUMENTO_PENDIENTE } from './listar-pedidos';
import { PedidoModel, type IDocumento, type PedidoDoc } from './pedido.model';

/** Boletas y facturas del pedido que ninguna nota de crédito anula. */
function documentosVigentes(d: Pick<PedidoDoc, 'documentos'>) {
  const anulados = new Set(d.documentos.filter((x) => x.tipo === 'nota-credito' && x.referencia).map((x) => `${x.referencia!.tipo}:${x.referencia!.folio}`));
  return d.documentos.filter((x) => x.tipo !== 'nota-credito' && !anulados.has(`${x.tipo}:${x.folio}`));
}

const nombreDoc = (x: { tipo: IDocumento['tipo']; folio: number }) => `${NOMBRE_TIPO_DOCUMENTO[x.tipo].toLowerCase()} ${x.folio}`;

/** Revisa un documento nuevo contra los del pedido y lo deja listo para guardar. */
async function documentoNuevo(d: PedidoDoc, r: RegistroDocumento, por: string): Promise<IDocumento> {
  if (d.documentos.some((x) => x.tipo === r.tipo && x.folio === r.folio)) {
    throw new ErrorHttp(409, `La ${nombreDoc(r)} ya está registrada en este pedido.`, { folio: 'Folio repetido' });
  }
  if (r.tipo === 'nota-credito') {
    const ref = r.referencia!;
    if (!documentosVigentes(d).some((x) => x.tipo === ref.tipo && x.folio === ref.folio)) {
      throw new ErrorHttp(409, `La ${nombreDoc(ref)} no está registrada en este pedido (o ya tiene nota de crédito).`, { 'referencia.folio': 'No está en el pedido' });
    }
  } else {
    if (d.pago.estado !== 'approved') throw new ErrorHttp(409, 'La boleta o factura se registra cuando el pedido está pagado.', { tipo: 'El pedido no está pagado' });
    const vigente = documentosVigentes(d)[0];
    if (vigente) throw new ErrorHttp(409, `Este pedido ya tiene su ${nombreDoc(vigente)}. Si hay un error, regístrale una nota de crédito.`, { tipo: 'Ya tiene documento' });
  }
  if (r.pdf && !(await existePdf(r.pdf, d.numero))) throw new ErrorHttp(400, 'El PDF no se encontró: súbelo de nuevo.', { pdf: 'PDF no encontrado' });
  return { ...r, registradoPor: por, registradoEn: new Date() };
}

/**
 * Anular un pedido pagado (3.5A): si tiene una boleta o factura vigente, exige la nota de crédito que la
 * anula; si nunca se registró el documento, pide registrarlo primero (el pago ya ocurrió).
 */
export async function revisarAnulacion(d: PedidoDoc, c: CambioPedido, por: string): Promise<IDocumento | undefined> {
  if (d.pago.estado !== 'approved') return undefined;
  const vigentes = documentosVigentes(d);
  if (!vigentes.length) {
    // Sin boleta ni factura emitida no hay nada que anular con nota de crédito: se anula directo
    if (c.notaCredito) throw new ErrorHttp(409, 'Este pedido no tiene boleta ni factura vigente: se anula sin nota de crédito.', { notaCredito: 'No hay documento que anular' });
    return undefined;
  }
  if (!c.notaCredito) {
    throw new ErrorHttp(409, `Para anular un pedido pagado registra la nota de crédito que anula la ${nombreDoc(vigentes[0])}.`, { notaCredito: 'Falta la nota de crédito' });
  }
  return documentoNuevo(d, c.notaCredito, por);
}

/** Registra la boleta, la factura o una nota de crédito emitida en el sistema del local. */
export async function registrarDocumento(numero: string, r: RegistroDocumento, por: string) {
  const d = await obtenerAdmin(numero);
  const doc = await documentoNuevo(d, r, por);
  // Una sola operación: si otra persona registró el mismo documento a la vez, no se duplica
  const listo = await PedidoModel.findOneAndUpdate(
    { _id: d._id, documentos: { $not: { $elemMatch: { tipo: r.tipo, folio: r.folio } } } },
    { $push: { documentos: doc } },
    { returnDocument: 'after' },
  ).select('+token');
  if (!listo) throw new ErrorHttp(409, `La ${nombreDoc(r)} ya está registrada en este pedido.`, { folio: 'Folio repetido' });
  return listo;
}

/** Pedido pagado al que le falta su boleta o factura (para el panel y el dashboard 4.1). */
export interface DocumentoPendiente {
  numero: string;
  estado: EstadoPedido;
  documento: 'boleta' | 'factura';
  cliente: string;
  total: number;
  pagadoEn?: string;
}

/** Pedidos pagados (no anulados) sin boleta ni factura, del pago más antiguo al más nuevo. */
export async function documentosPendientes(limite = 200): Promise<{ total: number; pedidos: DocumentoPendiente[] }> {
  const filtro = FILTRO_DOCUMENTO_PENDIENTE;
  const [docs, total] = await Promise.all([PedidoModel.find(filtro).sort({ 'pago.pagadoEn': 1, creadoEn: 1 }).limit(limite), PedidoModel.countDocuments(filtro)]);
  return {
    total,
    pedidos: docs.map((d) => ({
      numero: d.numero,
      estado: d.estado,
      documento: documentoPendiente(d) ?? 'boleta',
      cliente: d.cliente.nombre,
      total: d.total,
      ...(d.pago.pagadoEn ? { pagadoEn: d.pago.pagadoEn.toISOString() } : {}),
    })),
  };
}
