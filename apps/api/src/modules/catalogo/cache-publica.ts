/**
 * Caché en memoria de las lecturas públicas más pedidas: GET /v1/catalogo y GET /v1/sitio
 * (auditoría de rendimiento, R15 / tarea T4).
 *
 * - Guarda el cuerpo ya serializado, comprimido en brotli y gzip, con un ETag fuerte. Un 304 o un
 *   200 desde la caché no toca MongoDB.
 * - Un único punto de invalidación: `invalidarCatalogo()`. Lo llama cada servicio que escribe
 *   productos, motos, familias, stock, precios o el contenido del sitio (panel, inventario 4.2,
 *   pedidos, sincronización 2.5, editor del sitio, seed y migración). Ver la lista en docs/PANEL.md.
 * - TTL corto (`TTL_CACHE_MS`) como red de seguridad: con varias instancias de la API, una escritura
 *   en una instancia no invalida la memoria de las otras, que pueden mostrar el dato viejo como mucho
 *   ese tiempo. Lo mismo pasa con cambios hechos fuera de la API (scripts, consola de Atlas).
 * - Solo se cachean respuestas públicas, iguales para todos: nunca algo que dependa de la sesión.
 *   El checkout y la creación de pedidos NO leen de aquí: leen precio, stock y costos de MongoDB.
 */
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import type { RequestHandler } from 'express';

/** Vida máxima de una entrada aunque nadie la invalide (red de seguridad con varias instancias). */
export const TTL_CACHE_MS = 30_000;

const comprimirBr = promisify(brotliCompress);
const comprimirGzip = promisify(gzip);

interface Entrada {
  json: Buffer;
  br: Buffer;
  gzip: Buffer;
  etag: string;
  vence: number;
}

/** Sube con cada invalidación: una lectura que empezó antes no guarda su resultado (podría ser viejo). */
let generacion = 0;
const entradas = new Map<string, Entrada>();
const enCurso = new Map<string, Promise<Entrada>>();

/**
 * Olvida todo lo guardado. Llamarla DESPUÉS de que la escritura en MongoDB terminó: así ninguna
 * lectura posterior puede ver el dato anterior.
 */
export function invalidarCatalogo() {
  generacion++;
  entradas.clear();
  enCurso.clear();
}

async function armar(datos: unknown): Promise<Entrada> {
  const json = Buffer.from(JSON.stringify(datos));
  // Brotli 5: ~1 ms para los ~90 kB del catálogo y casi el mismo tamaño que 9 (que tarda ~9 ms).
  // Importa porque la sincronización o una venta invalidan seguido y cada fallo vuelve a comprimir.
  const [br, gz] = await Promise.all([
    comprimirBr(json, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: json.length } }),
    comprimirGzip(json, { level: 6 }),
  ]);
  const etag = `"${createHash('sha1').update(json).digest('base64url')}"`;
  return { json, br, gzip: gz, etag, vence: Date.now() + TTL_CACHE_MS };
}

/** Devuelve la entrada vigente o la arma; varias peticiones a la vez comparten la misma consulta. */
async function obtener(clave: string, cargar: () => Promise<unknown>): Promise<{ e: Entrada; acierto: boolean }> {
  const e = entradas.get(clave);
  if (e && e.vence > Date.now()) return { e, acierto: true };
  let p = enCurso.get(clave);
  if (!p) {
    const gen = generacion;
    const nueva = cargar().then(armar);
    p = nueva;
    enCurso.set(clave, nueva);
    nueva.then(
      (lista) => {
        if (gen === generacion) entradas.set(clave, lista);
      },
      () => {},
    ).finally(() => {
      if (enCurso.get(clave) === nueva) enCurso.delete(clave);
    });
  }
  return { e: await p, acierto: false };
}

/**
 * Ruta GET pública servida desde la caché. `Cache-Control: no-cache` hace que el navegador revalide
 * en cada visita (responde 304 sin consultar la base), así lo que cambia el dueño se ve al tiro.
 */
export function servirDesdeCache(clave: string, cargar: () => Promise<unknown>): RequestHandler {
  return async (req, res) => {
    const { e, acierto } = await obtener(clave, cargar);
    res.set({ 'Cache-Control': 'no-cache', ETag: e.etag, Vary: 'Accept-Encoding', 'X-Cache': acierto ? 'HIT' : 'MISS' });
    res.type('application/json');
    if (req.fresh) {
      res.status(304).end();
      return;
    }
    // Brotli si el cliente lo acepta (es más chico), si no gzip. Sin Accept-Encoding va sin comprimir.
    const acepta = (c: string) => !!req.headers['accept-encoding'] && req.acceptsEncodings(c) === c;
    const codificacion = acepta('br') ? 'br' : acepta('gzip') ? 'gzip' : 'identity';
    if (codificacion === 'br' || codificacion === 'gzip') {
      // Ya va comprimido: el middleware compression no lo vuelve a comprimir si hay Content-Encoding
      res.set('Content-Encoding', codificacion);
      res.send(codificacion === 'br' ? e.br : e.gzip);
      return;
    }
    res.send(e.json);
  };
}
