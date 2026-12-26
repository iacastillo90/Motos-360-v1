/**
 * Datos personales de una persona: verlos, entregarlos y borrarlos cuando lo pide (Ley 19.628 y Ley 21.719).
 *
 * Primero se listan los registros que coinciden y quien atiende confirma cuáles son de ella. Lo que coincide
 * solo por teléfono o por nombre puede ser de otra persona (un teléfono compartido, un nombre común): entregarlo
 * o borrarlo sin mirar sería filtrar o perder datos ajenos.
 *
 * Al borrar:
 * - solicitudes, chats, suscripciones y testimonios se borran;
 * - un pedido anulado que nunca se pagó queda sin datos de la persona (sirve para las cifras de la tienda);
 * - un pedido con pago o con documento tributario no se toca, y uno en curso tampoco.
 */
import { randomBytes } from 'node:crypto';
import {
  DIAS_ESPERA_ANONIMIZAR,
  NOMBRE_ANONIMO,
  NOMBRE_ESTADO_PEDIDO,
  type AlBorrar,
  type DatosPersona,
  type RegistroPersona,
  type SeleccionDatosPersona,
} from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { escribirXlsx } from '../../lib/xlsx';
import { ZONA_CHILE } from '../../lib/zona-horaria';
import { normalizarBusqueda } from '../catalogo/catalogo.service';
import { EMAIL_ANONIMO, PedidoModel, type PedidoDoc } from '../pedidos/pedido.model';
import { SolicitudModel, type SolicitudDoc } from '../solicitudes/solicitud.model';
import { TestimonioModel, type TestimonioDoc } from '../testimonios/testimonio.model';
import { borrar as borrarTestimonio } from '../testimonios/testimonios.service';
import { claveTelefono } from './clientes.service';

type Encontrado = RegistroPersona & ({ tipo: 'pedido'; doc: PedidoDoc } | { tipo: 'solicitud'; doc: SolicitudDoc } | { tipo: 'testimonio'; doc: TestimonioDoc });

const fecha = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: ZONA_CHILE });

/* ---------- Buscar ---------- */

/** Un pago aprobado alguna vez, aunque después se haya devuelto, o un documento emitido. */
const FILTRO_SIN_PAGO = {
  estado: 'cancelado' as const,
  anonimizadoEn: null,
  'pago.estado': { $ne: 'approved' },
  'pago.pagadoEn': null,
  'pago.reversa': null,
  devolucion: null,
  'documentos.0': { $exists: false },
};

const limiteEspera = () => new Date(Date.now() - DIAS_ESPERA_ANONIMIZAR * 24 * 60 * 60 * 1000);

function destinoPedido(d: PedidoDoc): { alBorrar: AlBorrar; motivo?: string } {
  if (d.pago.estado === 'approved' || d.pago.pagadoEn || d.pago.reversa || d.devolucion || d.documentos.length) {
    return { alBorrar: 'conserva', motivo: 'Tiene un pago o un documento tributario: hay que guardarlo por el plazo que exige el SII.' };
  }
  if (d.estado !== 'cancelado') return { alBorrar: 'conserva', motivo: 'Está en curso. Anúlalo primero o espera a que venza.' };
  if (d.actualizadoEn > limiteEspera()) {
    return { alBorrar: 'conserva', motivo: `Se anuló hace menos de ${DIAS_ESPERA_ANONIMIZAR} días y todavía puede llegar un pago atrasado.` };
  }
  return { alBorrar: 'anonimiza' };
}

const resumen = (...partes: (string | undefined)[]) => partes.filter(Boolean).join(' · ');

const palabras = (s: string) => normalizarBusqueda(s).split(/[\s.]+/).filter(Boolean);
/** "Ana P." o "Ana" pueden ser "Ana María Pérez": mismo primer nombre y las demás palabras calzan con alguna del nombre. */
function puedeSer(firma: string, nombre: string) {
  const [primera, ...resto] = palabras(firma);
  const [suya, ...otras] = palabras(nombre);
  return !!primera && primera === suya && resto.every((p) => otras.some((o) => o.startsWith(p) || p.startsWith(o)));
}

/** Ids de los documentos con ese teléfono. Se guarda tal como lo escribieron, así que se compara en memoria. */
async function idsPorTelefono(telefonos: Set<string>) {
  if (!telefonos.size) return { pedidos: [], solicitudes: [] };
  const [p, s] = await Promise.all([
    PedidoModel.find({ anonimizadoEn: null }).select('cliente.telefono').lean(),
    SolicitudModel.find({ telefono: { $exists: true } }).select('telefono').lean(),
  ]);
  return {
    pedidos: p.filter((x) => telefonos.has(claveTelefono(x.cliente.telefono))).map((x) => x._id),
    solicitudes: s.filter((x) => telefonos.has(claveTelefono(x.telefono ?? ''))).map((x) => x._id),
  };
}

async function encontrar(id: string): Promise<Encontrado[]> {
  const porCorreo = id.includes('@');
  const suyos = porCorreo
    ? await Promise.all([PedidoModel.find({ 'cliente.email': id, anonimizadoEn: null }).select('cliente.telefono').lean(), SolicitudModel.find({ email: id }).select('telefono').lean()])
    : null;
  const telefonos = new Set(suyos ? [...suyos[0].map((p) => claveTelefono(p.cliente.telefono)), ...suyos[1].map((s) => claveTelefono(s.telefono ?? ''))].filter(Boolean) : [id]);
  const ids = await idsPorTelefono(telefonos);
  const correo = porCorreo ? id : null;
  const [pedidos, solicitudes, testimonios] = await Promise.all([
    PedidoModel.find({ anonimizadoEn: null, $or: [{ _id: { $in: ids.pedidos } }, ...(correo ? [{ 'cliente.email': correo }] : [])] }),
    SolicitudModel.find({ $or: [{ _id: { $in: ids.solicitudes } }, ...(correo ? [{ email: correo }] : [])] }),
    TestimonioModel.find(),
  ]);
  /** Buscando por teléfono, lo que además tiene un correo puede ser de otra persona de la casa o del trabajo. */
  const coincidencia = (email: string) => (correo && email === correo ? { coincide: 'correo' as const, seguro: true } : { coincide: 'telefono' as const, seguro: !porCorreo && !email });

  const lista: Encontrado[] = [
    ...pedidos.map((d): Encontrado => ({
      tipo: 'pedido',
      doc: d,
      clave: `pedido:${d._id}`,
      titulo: `Pedido ${d.numero} · ${NOMBRE_ESTADO_PEDIDO[d.estado]}`,
      resumen: resumen(d.cliente.nombre, d.cliente.email, d.cliente.telefono),
      en: d.creadoEn.toISOString(),
      ...coincidencia(d.cliente.email),
      ...destinoPedido(d),
    })),
    ...solicitudes.map((d): Encontrado => ({
      tipo: 'solicitud',
      doc: d,
      clave: `solicitud:${d._id}`,
      titulo: `${d.numero} · ${d.titulo}`,
      resumen: resumen(d.nombre, d.email, d.telefono, d.archivadaEn && 'Archivada'),
      en: d.creadaEn.toISOString(),
      ...coincidencia(d.email),
      alBorrar: 'borra',
    })),
  ];
  const nombres = [...new Set(lista.filter((r) => r.seguro).map((r) => (r.tipo === 'pedido' ? r.doc.cliente.nombre : r.tipo === 'solicitud' ? r.doc.nombre : '')))].filter(Boolean);
  for (const d of testimonios) {
    if (!nombres.some((n) => puedeSer(d.nombre, n))) continue;
    lista.push({
      tipo: 'testimonio',
      doc: d,
      clave: `testimonio:${d._id}`,
      titulo: `Testimonio de ${d.nombre}`,
      resumen: d.texto,
      en: d.creadoEn.toISOString(),
      coincide: 'nombre',
      seguro: false,
      alBorrar: 'borra',
    });
  }
  return lista.sort((a, b) => Number(b.seguro) - Number(a.seguro) || b.en.localeCompare(a.en));
}

export async function buscarDatos(id: string): Promise<DatosPersona> {
  return { id, registros: (await encontrar(id)).map(({ doc: _doc, tipo: _tipo, ...r }) => r) };
}

/** Los registros elegidos, solo si todavía coinciden con la persona: nadie toca otro registro cambiando la clave. */
async function elegidos({ id, claves }: SeleccionDatosPersona): Promise<Encontrado[]> {
  const pedidas = new Set(claves);
  const lista = (await encontrar(id)).filter((r) => pedidas.has(r.clave));
  if (lista.length !== pedidas.size) throw new ErrorHttp(409, 'Los datos de esta persona cambiaron. Vuelve a buscarla y revisa la lista.');
  return lista;
}

/* ---------- Entregar ---------- */

type Dato = [string, string | number | undefined | null];

function datosPedido(d: PedidoDoc): Dato[] {
  return [
    ['Estado', NOMBRE_ESTADO_PEDIDO[d.estado]],
    ['Nombre', d.cliente.nombre],
    ['Correo', d.cliente.email],
    ['Teléfono', d.cliente.telefono],
    ['RUT', d.cliente.rut],
    ['Entrega', d.despacho.tipo === 'retiro' ? 'Retiro en el local' : 'Despacho'],
    ['Dirección', d.despacho.direccion],
    ['Comuna', d.despacho.comuna],
    ['Región', d.despacho.region],
    ['Indicaciones de entrega', d.despacho.notas],
    ...d.lineas.map((l): Dato => ['Producto', `${l.cantidad} x ${l.nombre}`]),
    ['Total', d.total],
    ['Pagado el', d.pago.pagadoEn && fecha(d.pago.pagadoEn)],
    ['Número de pago en Mercado Pago', d.pago.idPago],
    ['Factura: RUT', d.factura?.rut],
    ['Factura: razón social', d.factura?.razonSocial],
    ['Factura: giro', d.factura?.giro],
    ['Factura: dirección', d.factura && [d.factura.direccion, d.factura.comuna, d.factura.region].join(', ')],
    ...d.documentos.map((x): Dato => ['Documento', `${x.tipo} ${x.folio} del ${x.fecha}`]),
    ['Seguimiento', d.seguimiento?.codigo && `${d.seguimiento.empresa} ${d.seguimiento.codigo}`],
    ['Devolución', d.devolucion && `$${d.devolucion.monto.toLocaleString('es-CL')} el ${d.devolucion.fecha}`],
    ['Nota de la cotización', d.cotizacion?.nota],
    ['Nota de la tienda', d.nota],
    ...d.historial.filter((h) => h.nota).map((h): Dato => ['Nota del historial', h.nota]),
  ];
}

function datosSolicitud(d: SolicitudDoc): Dato[] {
  const formulario = [...(d.datos ?? new Map<string, string>())];
  const conocidos = new Set(formulario.map(([, v]) => v));
  return [
    ...([['Nombre', d.nombre], ['Correo', d.email], ['Teléfono', d.telefono]] as Dato[]).filter(([, v]) => !conocidos.has(String(v))),
    ...formulario,
    ['Nota de la tienda', d.nota],
    ['Aceptó el aviso de privacidad el', d.chat?.consentimiento && fecha(d.chat.consentimiento.en)],
    ...(d.chat?.mensajes ?? []).map((m): Dato => [m.de === 'cliente' ? 'Mensaje de la persona' : 'Mensaje del asistente', m.texto]),
  ];
}

const datosTestimonio = (d: TestimonioDoc): Dato[] => [
  ['Nombre', d.nombre],
  ['Detalle', d.detalle],
  ['Producto', d.producto],
  ['Estrellas', d.estrellas],
  ['Comentario', d.texto],
  ['Estado', d.estado],
  ['Permiso para publicar', `${fecha(d.consentimiento.en)}: ${d.consentimiento.texto}`],
];

/** Excel con todo lo que la tienda guarda en los registros elegidos, una fila por dato. */
export async function exportarDatos(s: SeleccionDatosPersona): Promise<{ datos: Uint8Array; total: number }> {
  const lista = await elegidos(s);
  const filas = lista.flatMap((r) => {
    const datos = r.tipo === 'pedido' ? datosPedido(r.doc) : r.tipo === 'solicitud' ? datosSolicitud(r.doc) : datosTestimonio(r.doc);
    return datos.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([dato, valor]) => [r.titulo, fecha(new Date(r.en)), dato, valor as string | number]);
  });
  return { datos: escribirXlsx({ nombre: 'Datos personales', anchos: [44, 12, 30, 80], filas: [['Registro', 'Fecha', 'Dato', 'Valor'], ...filas] }), total: lista.length };
}

/* ---------- Borrar ---------- */

/**
 * Deja el pedido sin datos de la persona. Quedan los productos, los montos, la región y las fechas. La condición
 * va en la misma operación: si justo entró un pago, no se toca.
 */
async function anonimizar(d: PedidoDoc): Promise<boolean> {
  const r = await PedidoModel.updateOne(
    { _id: d._id, ...FILTRO_SIN_PAGO, actualizadoEn: { $lte: limiteEspera() } },
    {
      $set: {
        'cliente.nombre': NOMBRE_ANONIMO,
        'cliente.email': EMAIL_ANONIMO,
        'cliente.telefono': 'Eliminado',
        // El enlace privado que recibió por correo deja de abrir el pedido
        token: randomBytes(24).toString('base64url'),
        anonimizadoEn: new Date(),
      },
      $unset: {
        'cliente.rut': 1, 'despacho.direccion': 1, 'despacho.comuna': 1, 'despacho.notas': 1, factura: 1, seguimiento: 1, nota: 1, ipHash: 1,
        'cotizacion.nota': 1, 'pago.idPago': 1, 'pago.urlPago': 1, 'pago.preferenciaId': 1, 'historial.$[].nota': 1,
      },
    },
  );
  return r.modifiedCount === 1;
}

export interface Borrado {
  /** Números de lo que se borró o anonimizó: no dicen de quién era y sirven para repetirlo si se restaura un respaldo. */
  borrados: string[];
  anonimizados: string[];
  conservados: string[];
  fallas: unknown[];
}

export async function borrarDatos(s: SeleccionDatosPersona): Promise<Borrado> {
  const r: Borrado = { borrados: [], anonimizados: [], conservados: [], fallas: [] };
  for (const x of await elegidos(s)) {
    // Si uno falla se sigue con los demás: así lo que sí se borró queda en el registro
    try {
      if (x.tipo === 'pedido') {
        const listo = x.alBorrar === 'anonimiza' && (await anonimizar(x.doc));
        r[listo ? 'anonimizados' : 'conservados'].push(x.doc.numero);
      } else if (x.tipo === 'solicitud') {
        await SolicitudModel.deleteOne({ _id: x.doc._id });
        r.borrados.push(x.doc.numero);
      } else {
        await borrarTestimonio(String(x.doc._id));
        r.borrados.push(`testimonio ${x.doc._id}`);
      }
    } catch (e) {
      r.fallas.push(e);
    }
  }
  return r;
}
