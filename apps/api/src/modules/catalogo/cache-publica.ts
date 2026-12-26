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
  generacion: number;
  json: Buffer;
  br: Buffer;
  gzip: Buffer;
  etag: string;
  vence: number;
}

/**
 * Sube con cada invalidación. Es global (una por proceso) aunque cada app tenga su propia caché:
 * una entrada solo vale si se armó en la generación actual, y una lectura que empezó antes de
 * invalidar no guarda su resultado (podría ser viejo).
 */
let generacion = 0;

/**
 * Olvida todo lo guardado, en todas las cachés del proceso. Llamarla DESPUÉS de que la escritura en
 * MongoDB terminó: así ninguna lectura posterior puede ver el dato anterior.
 */
export function invalidarCatalogo() {
  generacion++;
}

async function armar(datos: unknown, gen: number): Promise<Entrada> {
  const json = Buffer.from(JSON.stringify(datos));
  // Brotli 5: ~1 ms para los ~90 kB del catálogo y casi el mismo tamaño que 9 (que tarda ~9 ms).
  // Importa porque la sincronización o una venta invalidan seguido y cada fallo vuelve a comprimir.
  const [br, gz] = await Promise.all([
    comprimirBr(json, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: json.length } }),
    comprimirGzip(json, { level: 6 }),
  ]);
  const etag = `"${createHash('sha1').update(json).digest('base64url')}"`;
  return { generacion: gen, json, br, gzip: gz, etag, vence: 0 };
}

export interface OpcionesCache {
  /** Apagada: cada petición consulta MongoDB (igual con ETag, 304 y compresión). */
  activa?: boolean;
  ttlMs?: number;
}

export type CachePublica = ReturnType<typeof crearCachePublica>;

/** Una caché por app (crearApp la crea); todas obedecen a invalidarCatalogo(). */
export function crearCachePublica({ activa = true, ttlMs = TTL_CACHE_MS }: OpcionesCache = {}) {
  const entradas = new Map<string, Entrada>();
  const enCurso = new Map<string, Promise<Entrada>>();

  /** Devuelve la entrada vigente o la arma; varias peticiones a la vez comparten la misma consulta. */
  async function obtener(clave: string, cargar: () => Promise<unknown>): Promise<{ e: Entrada; acierto: boolean }> {
    const gen = generacion;
    if (!activa) return { e: await armar(await cargar(), gen), acierto: false };
    const e = entradas.get(clave);
    if (e && e.generacion === gen && e.vence > Date.now()) return { e, acierto: true };
    // Una carga que empezó antes de la última invalidación no sirve: se arma otra
    const clavePorGen = `${clave}#${gen}`;
    let p = enCurso.get(clavePorGen);
    if (!p) {
      const nueva = cargar().then((d) => armar(d, gen));
      p = nueva;
      enCurso.set(clavePorGen, nueva);
      nueva
        .then(
          (lista) => {
            if (lista.generacion === generacion) entradas.set(clave, { ...lista, vence: Date.now() + ttlMs });
          },
          () => {},
        )
        .finally(() => enCurso.delete(clavePorGen));
    }
    return { e: await p, acierto: false };
  }

  /**
   * Ruta GET pública servida desde la caché. `Cache-Control: no-cache` hace que el navegador
   * revalide en cada visita (responde 304 sin consultar la base), así lo que cambia el dueño se ve al tiro.
   */
  function servir(clave: string, cargar: () => Promise<unknown>): RequestHandler {
    return async (req, res) => {
      const { e, acierto } = await obtener(clave, cargar);
      res.set({ 'Cache-Control': 'no-cache', ETag: e.etag, Vary: 'Accept-Encoding', 'X-Cache': !activa ? 'BYPASS' : acierto ? 'HIT' : 'MISS' });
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

  const datos = new Map<string, { generacion: number; valor: unknown; vence: number }>();
  const datosEnCurso = new Map<string, Promise<unknown>>();

  /**
   * Los mismos datos públicos ya leídos de MongoDB (no la respuesta HTTP), con la misma regla de
   * vigencia: valen hasta `invalidarCatalogo()` o hasta el TTL. Lo usa el servidor MCP (hallazgo M10),
   * que en cada herramienta leía el catálogo completo. Quien lo usa no debe modificar lo que recibe.
   */
  async function recordar<T>(clave: string, cargar: () => Promise<T>): Promise<T> {
    const gen = generacion;
    if (!activa) return cargar();
    const e = datos.get(clave);
    if (e && e.generacion === gen && e.vence > Date.now()) return e.valor as T;
    const clavePorGen = `${clave}#${gen}`;
    let p = datosEnCurso.get(clavePorGen) as Promise<T> | undefined;
    if (!p) {
      const nueva = cargar();
      p = nueva;
      datosEnCurso.set(clavePorGen, nueva);
      nueva
        .then(
          (valor) => {
            if (gen === generacion) datos.set(clave, { generacion: gen, valor, vence: Date.now() + ttlMs });
          },
          () => {},
        )
        .finally(() => datosEnCurso.delete(clavePorGen));
    }
    return p;
  }

  return { servir, recordar, activa };
}
