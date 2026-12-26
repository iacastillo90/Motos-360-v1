/**
 * Conversaciones del asistente: cada una es una solicitud de tipo "chat" (número A-2612-0042) con su
 * puntaje de intención de compra, etiqueta, acciones y mensajes (tarea 5.3, docs/CHATBOT.md 5 y 7.3).
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  calcularPuntaje, NOMBRE_ETIQUETA, textoMoto, type BloqueAsistente, type BotonAsistente, type MensajeAsistente,
  type RespuestaAsistente, type Solicitud,
} from '@motos360/shared';
import { ErrorHttp, noEncontrado } from '../../lib/errores';
import type { Contexto } from '../agentes/mcp.service';
import { SolicitudModel, type IChat, type SolicitudDoc } from '../solicitudes/solicitud.model';
import { aSolicitud, hashIp, siguienteNumero } from '../solicitudes/solicitudes.service';
import { SinRespuestaModel } from './asistente.model';
import { contar } from '../estadisticas/contador.service';
import { cargarDatos, type DatosAsistente } from './datos';
import type { ServicioIa } from './ia/servicio';
import { estadoInicial, responder, type EstadoChat, type Respuesta } from './motor';
import { normalizar, quitarDatosPersonales, rellenar } from './texto';
import { enlaceWhatsapp, mensajeWhatsapp } from './whatsapp';

const DIA = 24 * 60 * 60 * 1000;
const MAX_GUARDADOS = 60;

const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

async function datosActivos(ctx: Contexto) {
  const d = await cargarDatos(ctx);
  if (!d.asistente.activo) throw new ErrorHttp(503, d.config.frases.apagado);
  return d;
}

/** La conversación existe y el token es el suyo (nadie escribe en la conversación de otro). */
async function abrir(ref: { id: string; token: string }): Promise<SolicitudDoc & { chat: IChat }> {
  const doc = await SolicitudModel.findOne({ numero: ref.id, tipo: 'chat' });
  const esperado = doc?.chat?.tokenHash ? Buffer.from(doc.chat.tokenHash, 'hex') : null;
  const recibido = Buffer.from(hashToken(ref.token), 'hex');
  if (!doc?.chat || !esperado || esperado.length !== recibido.length || !timingSafeEqual(esperado, recibido)) throw noEncontrado('Conversación');
  return doc as SolicitudDoc & { chat: IChat };
}

const estadoDe = (c: IChat): EstadoChat => ({ ...estadoInicial(), ...(c.estado as Partial<EstadoChat>) });

/** Texto corto de lo que respondió el asistente, para el historial del panel. */
function resumenRespuesta(bloques: BloqueAsistente[]) {
  return bloques
    .map((b) => {
      switch (b.tipo) {
        case 'texto':
          return b.texto;
        case 'productos':
          return `[${b.total} producto(s): ${b.productos.map((p) => p.nombre).join(', ')}]`;
        case 'motos':
          return `[${b.total} moto(s): ${b.motos.map((m) => m.nombre).join(', ')}]`;
        case 'whatsapp':
          return '[Botón de WhatsApp]';
        case 'contacto':
          return '[Formulario de nombre y teléfono]';
        case 'enlace':
          return `[${b.texto}]`;
      }
    })
    .join(' ')
    .slice(0, 600);
}

/** Recalcula puntaje, etiqueta, datos del panel, título y vencimiento. Devuelve la oferta si recién pasó el umbral. */
function actualizar(doc: SolicitudDoc & { chat: IChat }, d: DatosAsistente, estado: EstadoChat): RespuestaAsistente['oferta'] {
  const c = doc.chat;
  // Si el cliente vuelve a escribir en una conversación archivada, vuelve a la lista del panel (4.8)
  doc.archivadaEn = undefined;
  const { puntaje, etiqueta } = calcularPuntaje(c.acciones, d.config);
  c.puntaje = puntaje;
  c.etiqueta = etiqueta;
  let oferta: RespuestaAsistente['oferta'];
  if (etiqueta === 'lista-para-comprar' && !estado.ofertaHecha && !estado.derivo) {
    estado.ofertaHecha = true;
    const botones: BotonAsistente[] = (['whatsapp_si', 'whatsapp_no'] as const).map((id) => ({ id, texto: d.config.botones[id] }));
    oferta = { texto: d.config.frases.oferta, botones };
  }
  c.estado = { ...estado };
  doc.markModified('chat.estado');
  const conContacto = !!doc.telefono;
  c.expiraEn = new Date(Date.now() + (conContacto ? d.config.retencion.diasConContacto : d.config.retencion.diasSinContacto) * DIA);
  const vistos = estado.vistos.map((id) => d.p.productos.find((p) => p.id === id)?.nombre).filter(Boolean);
  const datos: Record<string, string> = {
    Busca: estado.busca ?? '',
    Moto: estado.moto ? textoMoto(estado.moto) : '',
    'Productos vistos': vistos.slice(-5).join(', '),
    Puntaje: String(puntaje),
    Etiqueta: NOMBRE_ETIQUETA[etiqueta],
    'Derivó a WhatsApp': estado.derivo ? 'Sí' : 'No',
  };
  for (const [k, v] of Object.entries(datos)) {
    if (v) doc.datos.set(k, v);
    else doc.datos.delete(k);
  }
  doc.titulo = ['Chat', estado.busca, estado.moto ? textoMoto(estado.moto) : ''].filter(Boolean).join(' · ').slice(0, 160);
  return oferta;
}

function anotar(c: IChat, de: 'cliente' | 'asistente', texto: string) {
  c.mensajes.push({ de, texto, en: new Date() });
  if (c.mensajes.length > MAX_GUARDADOS) c.mensajes.splice(0, c.mensajes.length - MAX_GUARDADOS);
}

async function guardarSinRespuesta(texto: string, numero: string) {
  const t = normalizar(texto).slice(0, 300);
  if (!t) return;
  await SinRespuestaModel.updateOne(
    { texto: t },
    { $inc: { veces: 1 }, $set: { ultimaVez: new Date(), ultimaConversacion: numero }, $setOnInsert: { primeraVez: new Date(), estado: 'pendiente' } },
    { upsert: true },
  );
}

/**
 * Suma en las estadísticas (4.13) lo que esta conversación avanzó recién. Son contadores por día, sin la
 * conversación ni el cliente: siguen ahí cuando el chat se borra por su plazo. Cada paso cuenta una vez por chat.
 */
function contarAvance(antes: { nueva?: boolean; etiquetaAntes: IChat['etiqueta']; derivoAntes: boolean; buscaAntes?: string }, c: IChat, ficha?: string) {
  const ahora = estadoDe(c);
  const lista = 'lista-para-comprar';
  return contar([
    ...(antes.nueva ? [{ tipo: 'chat' as const, clave: 'iniciadas' }] : []),
    ...(c.etiqueta === lista && antes.etiquetaAntes !== lista ? [{ tipo: 'chat' as const, clave: 'listas' }] : []),
    ...(ahora.derivo && !antes.derivoAntes ? [{ tipo: 'chat' as const, clave: 'vendedor' }] : []),
    ...(ahora.busca && ahora.busca !== antes.buscaAntes ? [{ tipo: 'chat-tema' as const, clave: ahora.busca.slice(0, 80) }] : []),
    ...(ficha ? [{ tipo: 'chat-ficha' as const, clave: ficha }] : []),
  ]);
}

/** POST /v1/asistente/mensajes: un botón o un texto del cliente. */
export async function atenderMensaje(m: MensajeAsistente, ctx: Contexto, ip?: string, ia?: ServicioIa): Promise<RespuestaAsistente> {
  const d = await datosActivos(ctx);
  let doc: SolicitudDoc & { chat: IChat };
  let token: string | undefined;
  if (m.conversacion) doc = await abrir(m.conversacion);
  else {
    token = randomBytes(24).toString('hex');
    doc = new SolicitudModel({
      numero: await siguienteNumero('chat'),
      tipo: 'chat',
      titulo: 'Chat',
      nombre: '',
      email: '',
      datos: m.pagina ? { 'Página de inicio': m.pagina } : {},
      ipHash: hashIp(ip),
      chat: { tokenHash: hashToken(token), expiraEn: new Date(Date.now() + d.config.retencion.diasSinContacto * DIA), estado: estadoInicial(), acciones: [], mensajes: [] },
    }) as SolicitudDoc & { chat: IChat };
  }
  const c = doc.chat;
  const conversacion = { id: doc.numero, ...(token ? { token } : {}) };

  // Tope de mensajes por conversación: sugiere seguir por WhatsApp o empezar de nuevo
  if (c.totalMensajes >= d.config.maxMensajes) {
    const estado = estadoDe(c);
    return {
      conversacion,
      intencion: 'limite',
      bloques: [
        { tipo: 'texto', texto: d.config.frases.limiteConversacion },
        ...(d.whatsapp ? [{ tipo: 'whatsapp' as const, texto: d.config.frases.abrirWhatsapp, url: enlaceWhatsapp(d.whatsapp, mensajeWhatsapp(d, estado, doc.numero)) }] : []),
      ],
      botones: [],
    };
  }

  const entrada = m.accion.tipo === 'texto' ? { tipo: 'texto' as const, texto: quitarDatosPersonales(m.accion.texto).slice(0, 300) } : m.accion;
  const previo = estadoDe(c);
  const etiquetaAntes = c.etiqueta;
  const guiada: Respuesta = responder(entrada, previo, d, doc.numero);
  // Modo con IA (9.3): solo para lo que el cliente escribe. Los botones siguen siendo del modo guiado
  const historial = c.mensajes.map((x) => ({ de: x.de, texto: x.texto }));
  const conversada = entrada.tipo === 'texto' && ia ? await ia.responder({ texto: entrada.texto, historial, base: guiada, previo, d, numero: doc.numero }) : null;
  const r = conversada ?? guiada;
  c.totalMensajes += 1;
  for (const a of r.acciones) c.acciones.push({ ...a, en: new Date() });
  anotar(c, 'cliente', entrada.tipo === 'texto' ? entrada.texto : `[Botón] ${entrada.id}`);
  anotar(c, 'asistente', resumenRespuesta(r.bloques));
  const oferta = actualizar(doc, d, r.estado);
  await doc.save();
  await contarAvance({ nueva: !!token, etiquetaAntes, derivoAntes: previo.derivo, buscaAntes: previo.busca }, c);
  if (r.sinRespuesta) await guardarSinRespuesta(r.sinRespuesta, doc.numero);
  return { conversacion, intencion: r.intencion, bloques: r.bloques, botones: r.botones, ...(conversada ? { ia: true } : {}), ...(oferta ? { oferta } : {}) };
}

/** POST /v1/asistente/eventos: la tienda avisa que vio una ficha o agregó al carro con el chat abierto. */
export async function registrarEvento(e: { conversacion: { id: string; token: string }; evento: 'ver_ficha' | 'agregar_carro'; productoId: string }, ctx: Contexto) {
  const d = await datosActivos(ctx);
  const doc = await abrir(e.conversacion);
  const c = doc.chat;
  // Pasado el tope, o con un producto que no está publicado, se ignora sin error
  if (c.eventos >= d.config.maxEventos || !d.p.productos.some((p) => p.id === e.productoId)) return {};
  c.eventos += 1;
  const estado = estadoDe(c);
  const etiquetaAntes = c.etiqueta;
  let fichaNueva = false;
  // Ver la misma ficha dos veces no suma dos veces
  if (!c.acciones.some((a) => a.tipo === e.evento && a.producto === e.productoId)) {
    c.acciones.push({ tipo: e.evento, producto: e.productoId, en: new Date() });
    fichaNueva = e.evento === 'ver_ficha';
  }
  estado.vistos = [...estado.vistos.filter((x) => x !== e.productoId), e.productoId].slice(-10);
  const oferta = actualizar(doc, d, estado);
  await doc.save();
  await contarAvance({ etiquetaAntes, derivoAntes: estado.derivo, buscaAntes: estado.busca }, c, fichaNueva ? e.productoId : undefined);
  return oferta ? { oferta } : {};
}

/**
 * POST /v1/asistente/contacto: nombre y teléfono, solo con consentimiento explícito (el esquema exige
 * consentimiento: true). Devuelve el enlace de WhatsApp con el mensaje armado.
 */
export async function guardarContacto(
  b: { conversacion: { id: string; token: string }; nombre: string; telefono: string },
  ctx: Contexto,
): Promise<{ enlaceWhatsapp: string; texto: string; solicitud: Solicitud; avisar: boolean }> {
  const d = await datosActivos(ctx);
  const doc = await abrir(b.conversacion);
  const c = doc.chat;
  doc.nombre = b.nombre;
  doc.telefono = b.telefono;
  c.consentimiento = { en: new Date(), version: d.asistente.versionAviso };
  if (!c.acciones.some((a) => a.tipo === 'contacto')) c.acciones.push({ tipo: 'contacto', en: new Date() });
  const antes = estadoDe(c);
  const etiquetaAntes = c.etiqueta;
  const estado = { ...antes, cliente: b.nombre, derivo: true };
  doc.datos.set('Nombre', b.nombre);
  doc.datos.set('Teléfono', b.telefono);
  actualizar(doc, d, estado);
  const avisar = d.config.avisarPorCorreo && c.etiqueta === 'lista-para-comprar' && !c.avisado;
  if (avisar) c.avisado = true;
  await doc.save();
  await contarAvance({ etiquetaAntes, derivoAntes: antes.derivo, buscaAntes: antes.busca }, c);
  const texto = mensajeWhatsapp(d, estado, doc.numero);
  return {
    enlaceWhatsapp: d.whatsapp ? enlaceWhatsapp(d.whatsapp, texto) : '',
    texto: rellenar(d.config.frases.contactoGuardado, { ...d.variables, cliente: b.nombre }),
    solicitud: aSolicitud(doc),
    avisar,
  };
}

/** Prueba un texto contra el motor sin guardar nada (botón "Probar" del panel y evaluación 5.6). */
export async function probar(texto: string, ctx: Contexto, estado: EstadoChat = estadoInicial(), ia?: ServicioIa): Promise<Respuesta & { ia: boolean }> {
  const d = await cargarDatos(ctx);
  const limpio = quitarDatosPersonales(texto).slice(0, 300);
  const numero = 'A-0000-0000';
  const base = responder({ tipo: 'texto', texto: limpio }, estado, d, numero);
  const conversada = ia ? await ia.responder({ texto: limpio, historial: [], base, previo: estado, d, numero }) : null;
  return { ...(conversada ?? base), ia: !!conversada };
}
