/**
 * Modo con IA del asistente (tarea 9.3): configuración del dueño, tokens cifrados, topes de gasto y la llamada.
 * Cualquier problema (sin token, tope alcanzado, proveedor caído, respuesta que no pasa la revisión) devuelve
 * null y el cliente recibe la respuesta del modo guiado, como si la IA no existiera.
 */
import type { Logger } from 'pino';
import {
  FICHAS_IA, type ConfigIa, type PanelIa, type ProveedorIaId, type PruebaConexionIa,
} from '@motos360/shared';
import { ErrorHttp } from '../../../lib/errores';
import { fechaLocal } from '../../../lib/zona-horaria';
import { invalidarCatalogo } from '../../catalogo/cache-publica';
import type { DatosAsistente } from '../datos';
import { responderConversada, type EstadoChat, type Respuesta } from '../motor';
import { cifrar, descifrar } from './cifrado';
import { buscarConocimiento, documentosVigentes, estadoIndice, sincronizar } from './conocimiento';
import { armarPeticion, revisarSalida, type Turno } from './conversar';
import { configDe, leerDoc } from './estado';
import { AsistenteIaModel, GastoIaModel, type IAsistenteIa } from './ia.model';
import { costoMaximo, ErrorIa, type ConectarIa, type ConectorIa, type PeticionIa } from './proveedores';

export interface OpcionesIa {
  /** IA_CLAVE_CIFRADO. Sin ella no se guardan ni se leen tokens. */
  clave?: string;
  conectar: ConectarIa;
  /** Respuestas de prueba: no pide token. */
  simulada?: boolean;
  log: Logger;
}

const contexto = (p: ProveedorIaId) => `asistente-ia:${p}`;

/** Sin los restos de sumar y restar decimales. */
const redondear = (usd: number) => Math.max(0, Math.round(usd * 1e8) / 1e8);

async function gasto(hoy = fechaLocal(new Date())) {
  const dias = await GastoIaModel.find({ _id: { $gte: `${hoy.slice(0, 7)}-01`, $lte: hoy } }).lean();
  return { hoyUsd: redondear(dias.find((x) => x._id === hoy)?.usd ?? 0), mesUsd: redondear(dias.reduce((t, x) => t + x.usd, 0)), respuestasMes: dias.reduce((t, x) => t + x.respuestas, 0) };
}

const sumarGasto = (dia: string, usd: number, respuestas = 0) => GastoIaModel.updateOne({ _id: dia }, { $inc: { usd, respuestas } }, { upsert: true });

/**
 * Llama a la IA sin pasar los topes, aunque lleguen muchos mensajes a la vez: primero aparta lo más que puede
 * costar, después mira el total (que ya incluye lo apartado por las demás) y al final deja el costo real. Si no se
 * sabe cuánto cobró (se cortó la espera, o la API se cayó a medias), queda contado lo apartado.
 * null = no cabe en el tope.
 */
async function completarConTope(conector: ConectorIa, c: ConfigIa, p: PeticionIa): Promise<string | null> {
  const dia = fechaLocal(new Date());
  const apartado = costoMaximo(c.proveedor, c.modelo, p);
  await sumarGasto(dia, apartado);
  const g = await gasto(dia);
  if (g.hoyUsd > c.topeDiarioUsd || g.mesUsd > c.topeMensualUsd) {
    await sumarGasto(dia, -apartado);
    return null;
  }
  try {
    const r = await conector.completar(p);
    await sumarGasto(dia, r.usd === null ? 0 : r.usd - apartado, 1);
    return r.texto;
  } catch (e) {
    if (e instanceof ErrorIa && e.usd !== null) await sumarGasto(dia, e.usd - apartado, e.usd > 0 ? 1 : 0).catch(() => {});
    throw e;
  }
}

/** Documentos de lo que respondería el modo guiado: la pregunta frecuente o las tarjetas que mostraría. */
const deGuiado = (r: Respuesta) => [
  ...(r.intencion.startsWith('faq:') ? [`info:faq-${r.intencion.slice(4)}`] : []),
  ...r.bloques.flatMap((b) => (b.tipo === 'productos' ? b.productos.map((p) => `producto:${p.id}`) : b.tipo === 'motos' ? b.motos.map((m) => `moto:${m.id}`) : [])),
];

export function crearServicioIa({ clave, conectar, simulada = false, log }: OpcionesIa) {
  function conectorDe(doc: Partial<IAsistenteIa>, c: ConfigIa): ConectorIa {
    if (simulada) return conectar(c.proveedor, c.modelo, 'simulada');
    const guardado = doc.tokens?.[c.proveedor];
    if (!guardado) throw new ErrorIa(`Falta el token de ${FICHAS_IA[c.proveedor].nombre}.`);
    const token = clave ? descifrar(guardado.dato, clave, contexto(c.proveedor)) : null;
    if (!token) throw new ErrorIa('No se pudo leer el token guardado porque cambió la llave de cifrado. Vuelve a pegarlo.');
    return conectar(c.proveedor, c.modelo, token);
  }

  async function avisarFalla(e: unknown) {
    const mensaje = e instanceof ErrorIa ? e.message : 'Falló la respuesta con IA.';
    log.warn(e instanceof ErrorIa ? { motivo: mensaje } : { err: e }, 'Asistente con IA: respondió el modo guiado');
    await AsistenteIaModel.updateOne({ _id: 'principal' }, { $set: { ultimoError: { mensaje, en: new Date() } } }).catch(() => {});
  }

  async function panel(d: DatosAsistente): Promise<PanelIa> {
    const [doc, g, busqueda] = await Promise.all([leerDoc(), gasto(), estadoIndice(true)]);
    return {
      config: configDe(doc),
      tokens: Object.fromEntries(Object.entries(doc.tokens ?? {}).map(([k, t]) => [k, { final: t.final, guardado: t.guardado.toISOString() }])),
      puedeGuardarTokens: !!clave,
      simulada,
      gasto: g,
      conocimiento: { documentos: documentosVigentes(d).size, busqueda },
      ultimoError: doc.ultimoError ? { mensaje: doc.ultimoError.mensaje, en: doc.ultimoError.en.toISOString() } : null,
    };
  }

  return {
    panel,

    async guardar(c: ConfigIa, d: DatosAsistente, editadoPor?: string) {
      const doc = await leerDoc();
      if (c.modo === 'ia') {
        try {
          conectorDe(doc, c);
        } catch (e) {
          throw new ErrorHttp(400, e instanceof ErrorIa ? e.message : 'No se pudo encender la IA.', { token: 'Guarda primero el token de este proveedor' });
        }
        await sincronizar(documentosVigentes(d));
      }
      await AsistenteIaModel.updateOne({ _id: 'principal' }, { $set: { config: c, editadoPor }, $unset: { ultimoError: 1 } }, { upsert: true });
      // GET /v1/sitio dice si responde una IA
      invalidarCatalogo();
      return panel(d);
    },

    async guardarToken(proveedor: ProveedorIaId, token: string, editadoPor?: string) {
      if (!clave) throw new ErrorHttp(409, 'Falta configurar IA_CLAVE_CIFRADO en la API: sin esa llave no se guardan tokens.');
      const t = { dato: cifrar(token, clave, contexto(proveedor)), final: token.slice(-4), guardado: new Date() };
      await AsistenteIaModel.updateOne({ _id: 'principal' }, { $set: { [`tokens.${proveedor}`]: t, editadoPor }, $unset: { ultimoError: 1 } }, { upsert: true });
    },

    /** Si el modo con IA estaba usando ese token, vuelve al guiado. */
    async borrarToken(proveedor: ProveedorIaId, editadoPor?: string) {
      const c = configDe(await leerDoc());
      const apagar = c.modo === 'ia' && c.proveedor === proveedor;
      await AsistenteIaModel.updateOne(
        { _id: 'principal' },
        { $unset: { [`tokens.${proveedor}`]: 1 }, $set: { editadoPor, ...(apagar ? { config: { ...c, modo: 'guiado' } } : {}) } },
      );
      if (apagar) invalidarCatalogo();
      return { apagado: apagar };
    },

    /** Una llamada mínima con la configuración guardada (cuenta para el gasto). */
    async probarConexion(): Promise<PruebaConexionIa> {
      const doc = await leerDoc();
      const c = configDe(doc);
      try {
        const r = await completarConTope(conectorDe(doc, c), c, {
          sistema: 'Prueba de conexión. Responde con un JSON con el campo "ok" en true.',
          mensajes: [{ de: 'cliente', texto: JSON.stringify({ datos: [], pregunta: 'prueba' }) }],
          esquema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false },
        });
        if (r === null) return { ok: false, mensaje: 'El gasto llegó al tope de hoy o del mes. Súbelo, o prueba cuando empiece el siguiente.' };
        return { ok: true, mensaje: `Conexión lista con ${FICHAS_IA[c.proveedor].nombre}.` };
      } catch (e) {
        if (!(e instanceof ErrorIa)) throw e;
        return { ok: false, mensaje: e.message };
      }
    },

    /**
     * Respuesta con IA a un texto del cliente (ya sin datos personales), o null si tiene que responder el modo
     * guiado. `base` es lo que respondería el modo guiado. El botón "Probar" también pasa por aquí y cuenta para el gasto.
     */
    async responder(x: { texto: string; historial: Turno[]; base: Respuesta; previo: EstadoChat; d: DatosAsistente; numero: string }): Promise<Respuesta | null> {
      const { texto, historial, base, previo, d, numero } = x;
      // Saludar, pedir el menú o pedir una persona no necesita IA
      if (['saludo', 'menu', 'despedida', 'vendedor'].includes(base.intencion)) return null;
      // Un accidente, un robo o una crisis: el teléfono de ayuda sale siempre del texto revisado, nunca de la IA
      if (d.p.preguntas.some((q) => q.prioridad && base.intencion === `faq:${q.id}`)) return null;
      const doc = await leerDoc();
      const c = configDe(doc);
      if (c.modo !== 'ia') return null;
      try {
        const conector = conectorDe(doc, c);
        const moto = base.estado.moto;
        // "¿y de aceite?" se entiende con la pregunta anterior
        const anterior = texto.split(/\s+/).length < 4 ? historial.filter((t) => t.de === 'cliente' && !t.texto.startsWith('[Botón]')).at(-1)?.texto : undefined;
        const docs = await buscarConocimiento(texto, d, moto, { guiado: deGuiado(base), vistos: previo.vistos.slice(-4).reverse().map((id) => `producto:${id}`), anterior });
        const { peticion, datos, delCliente } = armarPeticion(texto, historial, docs, d, moto);
        const crudo = await completarConTope(conector, c, peticion);
        if (crudo === null) return null;
        const salida = revisarSalida(crudo, docs, datos, delCliente);
        if (!salida) {
          log.warn({ proveedor: c.proveedor, modelo: c.modelo }, 'Asistente con IA: la respuesta no pasó la revisión');
          return null;
        }
        return responderConversada(salida, base, previo, d, numero, texto);
      } catch (e) {
        await avisarFalla(e);
        return null;
      }
    },
  };
}
export type ServicioIa = ReturnType<typeof crearServicioIa>;
