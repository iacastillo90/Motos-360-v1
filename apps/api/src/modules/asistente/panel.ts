/**
 * Panel → Asistente (tarea 5.5): configuración, preguntas sin respuesta y botón "Probar".
 * Solo el dueño (permiso asistente.configurar). Las conversaciones se ven en Solicitudes (tipo "chat").
 */
import {
  asistenteDelSitio, type AsistenteSitio, type ConfigAsistente, type ConversionSinRespuesta,
  type EstadoSinRespuesta, type PanelAsistente, type PreguntaSinRespuesta, type PruebaAsistente,
} from '@motos360/shared';
import { ErrorHttp, noEncontrado } from '../../lib/errores';
import type { Contexto } from '../agentes/mcp.service';
import { SolicitudModel } from '../solicitudes/solicitud.model';
import { guardarSitio, obtenerSitio } from '../sitio/sitio.service';
import type { ServicioIa } from './ia/servicio';
import { SinRespuestaModel, type ISinRespuesta } from './asistente.model';
import { probar } from './conversaciones';
import { guardarConfig, leerConfig } from './datos';
import { normalizar } from './texto';

const POR_PAGINA = 50;

async function resumen(): Promise<PanelAsistente['resumen']> {
  const [conversaciones, listasParaComprar, sinRespuesta] = await Promise.all([
    SolicitudModel.countDocuments({ tipo: 'chat' }),
    SolicitudModel.countDocuments({ tipo: 'chat', 'chat.etiqueta': 'lista-para-comprar' }),
    SinRespuestaModel.countDocuments({ estado: 'pendiente' }),
  ]);
  return { conversaciones, listasParaComprar, sinRespuesta };
}

export async function leerPanel(): Promise<PanelAsistente> {
  const [{ contenido }, { config, actualizado }, r] = await Promise.all([obtenerSitio(), leerConfig(), resumen()]);
  return { sitio: asistenteDelSitio(contenido), config, actualizado, resumen: r };
}

/**
 * Guarda la configuración del motor y, si cambió, la sección "asistente" del sitio (el interruptor y
 * los textos públicos que lee el widget desde GET /v1/sitio). Devuelve si se encendió o apagó.
 */
export async function guardarPanel(e: { sitio: AsistenteSitio; config: ConfigAsistente }, editadoPor?: string) {
  const { contenido } = await obtenerSitio();
  const antes = asistenteDelSitio(contenido);
  if (JSON.stringify(antes) !== JSON.stringify(e.sitio)) await guardarSitio({ ...contenido, asistente: e.sitio }, editadoPor);
  await guardarConfig(e.config, editadoPor);
  return { panel: await leerPanel(), cambioActivo: antes.activo !== e.sitio.activo };
}

const aPregunta = (d: ISinRespuesta & { _id: unknown }): PreguntaSinRespuesta => ({
  id: String(d._id),
  texto: d.texto,
  veces: d.veces,
  primeraVez: d.primeraVez.toISOString(),
  ultimaVez: d.ultimaVez.toISOString(),
  ultimaConversacion: d.ultimaConversacion ?? '',
  estado: d.estado,
});

export async function listarSinRespuesta(f: { estado: EstadoSinRespuesta; pagina: number }) {
  const filtro = { estado: f.estado };
  const [total, docs, pendientes] = await Promise.all([
    SinRespuestaModel.countDocuments(filtro),
    SinRespuestaModel.find(filtro).sort({ veces: -1, ultimaVez: -1 }).skip((f.pagina - 1) * POR_PAGINA).limit(POR_PAGINA).lean(),
    SinRespuestaModel.countDocuments({ estado: 'pendiente' }),
  ]);
  return { total, pagina: f.pagina, porPagina: POR_PAGINA, pendientes, preguntas: docs.map(aPregunta) };
}

export async function cambiarEstadoSinRespuesta(id: string, estado: EstadoSinRespuesta) {
  const d = await SinRespuestaModel.findByIdAndUpdate(id, { $set: { estado } }, { returnDocument: 'after' }).lean();
  if (!d) throw noEncontrado('Pregunta');
  return aPregunta(d);
}

const igual = (a: string, b: string) => normalizar(a) === normalizar(b);
const sumar = (lista: string[], palabra: string) => (lista.some((x) => igual(x, palabra)) ? lista : [...lista, palabra]);

/**
 * Convierte una pregunta sin respuesta en palabra clave de una pregunta frecuente, en una pregunta
 * frecuente nueva o en variante de un sinónimo, y la marca como resuelta.
 */
export async function convertirSinRespuesta(id: string, c: ConversionSinRespuesta, editadoPor?: string) {
  const d = await SinRespuestaModel.findById(id).lean();
  if (!d) throw noEncontrado('Pregunta');
  const { config } = await leerConfig();
  const nueva: ConfigAsistente = structuredClone(config);
  let detalle: string;
  switch (c.destino) {
    case 'pregunta': {
      const q = nueva.preguntas.find((x) => x.id === c.preguntaId);
      if (!q) throw noEncontrado('Pregunta frecuente');
      q.palabras = sumar(q.palabras, c.palabra);
      detalle = q.id;
      break;
    }
    case 'pregunta-nueva': {
      if (nueva.preguntas.some((x) => x.id === c.pregunta.id)) throw new ErrorHttp(409, 'Ya hay una pregunta frecuente con ese identificador', { 'pregunta.id': 'Usa otro identificador' });
      nueva.preguntas.push({ ...c.pregunta, palabras: [c.palabra], derivar: false, enlaces: [], siguientes: [] });
      detalle = c.pregunta.id;
      break;
    }
    case 'sinonimo': {
      const s = nueva.sinonimos.find((x) => igual(x.termino, c.termino));
      if (s) s.variantes = sumar(s.variantes, c.palabra);
      else nueva.sinonimos.push({ termino: c.termino, variantes: [c.palabra] });
      detalle = c.termino;
      break;
    }
  }
  // guardarConfig vuelve a validar todo (topes de largo incluidos): si no cabe, responde 400 sin tocar nada
  const r = await guardarConfig(nueva, editadoPor);
  const pregunta = await cambiarEstadoSinRespuesta(id, 'resuelta');
  return { config: r.config, actualizado: r.actualizado, pregunta, detalle };
}

export async function probarTexto(texto: string, ctx: Contexto, ia?: ServicioIa): Promise<PruebaAsistente> {
  const r = await probar(texto, ctx, undefined, ia);
  return { intencion: r.intencion, bloques: r.bloques, botones: r.botones, sinRespuesta: !!r.sinRespuesta, ia: r.ia };
}

/**
 * Borra de verdad una conversación (solicitud de tipo "chat"), para atender una solicitud de supresión
 * de datos (Ley 21.719, docs/CHATBOT.md 8). Solo chats: los formularios no se borran desde aquí.
 */
export async function borrarConversacion(numero: string) {
  const r = await SolicitudModel.deleteOne({ numero, tipo: 'chat' });
  if (!r.deletedCount) throw noEncontrado('Conversación');
}
