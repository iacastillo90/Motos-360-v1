import type { EstadoSolicitud, EtiquetaChat, Solicitud, TipoSolicitud } from '@motos360/shared';
import { noEncontrado } from '../../lib/errores';
import { hmacIp } from '../../lib/hash-ip';
import { MotoModel } from '../catalogo/moto.model';
import { ContadorModel, SolicitudModel, type SolicitudDoc } from './solicitud.model';

const PREFIJO: Record<TipoSolicitud, string> = { contacto: 'K', mayorista: 'C', 'reserva-moto': 'R', newsletter: 'N', chat: 'A' };

export async function siguienteNumero(tipo: TipoSolicitud, ahora = new Date()) {
  const yymm = `${String(ahora.getFullYear()).slice(2)}${String(ahora.getMonth() + 1).padStart(2, '0')}`;
  const clave = `${PREFIJO[tipo]}-${yymm}`;
  const c = await ContadorModel.findOneAndUpdate({ _id: clave }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  return `${clave}-${String(c.seq).padStart(4, '0')}`;
}

/** Hash de la IP que se guarda en solicitudes y pedidos: HMAC con IP_HASH_SECRET (hallazgo B6), nunca la IP. */
export const hashIp = (ip?: string) => hmacIp(ip ?? 'desconocida').slice(0, 32);

export function aSolicitud(d: SolicitudDoc): Solicitud {
  return {
    id: String(d._id),
    numero: d.numero,
    tipo: d.tipo,
    estado: d.estado,
    titulo: d.titulo,
    nombre: d.nombre ?? '',
    email: d.email,
    ...(d.telefono ? { telefono: d.telefono } : {}),
    datos: Object.fromEntries(d.datos ?? new Map()),
    creadaEn: d.creadaEn.toISOString(),
    ...(d.archivadaEn ? { archivadaEn: d.archivadaEn.toISOString() } : {}),
    ...(d.nota ? { nota: d.nota } : {}),
    ...(d.chat
      ? { chat: { puntaje: d.chat.puntaje, etiqueta: d.chat.etiqueta, mensajes: d.chat.mensajes.map((m) => ({ de: m.de, texto: m.texto, en: m.en.toISOString() })) } }
      : {}),
  };
}

/** Respuesta pública: lo mínimo para mostrar al cliente su número. */
export const resumen = (s: Solicitud) => ({ numero: s.numero, tipo: s.tipo, creadaEn: s.creadaEn });

interface Nueva {
  tipo: TipoSolicitud;
  titulo: string;
  nombre: string;
  email: string;
  telefono?: string;
  datos: Record<string, string>;
  motoSlug?: string;
  ip?: string;
}

const sinVacios = (d: Record<string, string>) => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== '' && v != null));

export async function crear(n: Nueva): Promise<Solicitud> {
  const doc = await SolicitudModel.create({
    numero: await siguienteNumero(n.tipo),
    tipo: n.tipo,
    titulo: n.titulo,
    nombre: n.nombre,
    email: n.email,
    telefono: n.telefono || undefined,
    datos: sinVacios(n.datos),
    motoSlug: n.motoSlug,
    ipHash: hashIp(n.ip),
  });
  return aSolicitud(doc);
}

export async function datosMoto(slug: string) {
  const m = await MotoModel.findOne({ slug, oculto: { $ne: true }, eliminadoEn: null }).select('nombre anio precio').lean();
  if (!m) throw noEncontrado('Moto');
  return m;
}

/** Suscripción al newsletter: si el correo ya estaba, responde igual (no revela quién está suscrito). */
export async function suscribir(email: string, ip?: string) {
  // Si estaba archivada, vuelve a la lista: la persona se está suscribiendo de nuevo
  const ya = await SolicitudModel.findOneAndUpdate({ tipo: 'newsletter', email }, { $unset: { archivadaEn: 1 } }, { returnDocument: 'after' });
  if (ya) return aSolicitud(ya);
  try {
    return await crear({ tipo: 'newsletter', titulo: 'Suscripción a ofertas', nombre: '', email, datos: {}, ip });
  } catch (e) {
    // Dos envíos al mismo tiempo: el índice único deja pasar solo uno.
    const otro = await SolicitudModel.findOne({ tipo: 'newsletter', email });
    if (otro) return aSolicitud(otro);
    throw e;
  }
}

/** Las que no están archivadas (el campo solo existe en las archivadas). */
export const ACTIVAS = { archivadaEn: null };

/** Los chats del asistente solo cuentan como nuevos si quedaron "lista para comprar" (no llenan el aviso con consultas simples). */
const NUEVAS: Record<string, unknown> = { ...ACTIVAS, estado: 'nueva', $or: [{ tipo: { $ne: 'chat' } }, { 'chat.etiqueta': 'lista-para-comprar' }] };

export async function listar(f: { tipo?: TipoSolicitud; estado?: EstadoSolicitud; etiqueta?: EtiquetaChat; archivadas?: boolean; pagina: number }) {
  const porPagina = 50;
  const filtro: Record<string, unknown> = f.archivadas ? { archivadaEn: { $ne: null } } : { ...ACTIVAS };
  if (f.tipo) filtro.tipo = f.tipo;
  if (f.estado) filtro.estado = f.estado;
  if (f.etiqueta) filtro['chat.etiqueta'] = f.etiqueta;
  const [total, docs, nuevas] = await Promise.all([
    SolicitudModel.countDocuments(filtro),
    SolicitudModel.find(filtro).sort({ creadaEn: -1 }).skip((f.pagina - 1) * porPagina).limit(porPagina),
    SolicitudModel.countDocuments(NUEVAS),
  ]);
  return { total, pagina: f.pagina, porPagina, nuevas, solicitudes: docs.map(aSolicitud) };
}

export async function cambiarEstado(id: string, c: { estado: EstadoSolicitud; nota?: string }) {
  const d = await SolicitudModel.findByIdAndUpdate(id, { $set: { estado: c.estado, ...(c.nota !== undefined ? { nota: c.nota } : {}) } }, { returnDocument: 'after' });
  if (!d) throw noEncontrado('Solicitud');
  return aSolicitud(d);
}

export async function archivar(id: string, archivada: boolean) {
  const d = await SolicitudModel.findByIdAndUpdate(id, archivada ? { $set: { archivadaEn: new Date() } } : { $unset: { archivadaEn: 1 } }, { returnDocument: 'after' });
  if (!d) throw noEncontrado('Solicitud');
  return aSolicitud(d);
}

/**
 * Borrado real (spam o supresión de datos, Ley 21.719). Devuelve solo lo que puede quedar en el registro.
 * Los chats se borran por su propia ruta, con el permiso del asistente (asistente/panel.ts).
 */
export async function borrar(id: string): Promise<{ numero: string; tipo: TipoSolicitud }> {
  const d = await SolicitudModel.findOneAndDelete({ _id: id, tipo: { $ne: 'chat' } });
  if (!d) throw noEncontrado('Solicitud');
  return { numero: d.numero, tipo: d.tipo };
}

const NOMBRE_TIPO: Record<TipoSolicitud, string> = { contacto: 'Contacto', mayorista: 'Lista mayorista', 'reserva-moto': 'Reserva de moto', newsletter: 'Newsletter', chat: 'Chat del asistente' };

/** Cuerpo del correo que recibe el dueño. */
export function textoAviso(s: Solicitud) {
  const datos = Object.entries(s.datos).map(([k, v]) => `${k}: ${v}`).join('\n');
  return [
    `${NOMBRE_TIPO[s.tipo]} · ${s.numero}`,
    s.titulo,
    '',
    datos,
    '',
    'Puedes responder este correo para escribirle al cliente, o verla en el panel: Panel → Solicitudes.',
  ].join('\n');
}
