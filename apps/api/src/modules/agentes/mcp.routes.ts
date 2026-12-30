/**
 * POST /mcp   ← mensajes JSON-RPC 2.0 (uno o un lote de hasta LOTE_MAXIMO)
 * GET  /mcp   → 405 (este servidor no abre un canal SSE)
 * GET  /.well-known/mcp/server-card.json → ficha del servidor
 *
 * Abierto a cualquier origen (es de solo lectura y no usa cookies), con su propio límite de uso, que
 * vale para /mcp y para todo /.well-known/mcp (hallazgo M10). Las lecturas del catálogo y del sitio
 * pasan por la caché pública (cache-publica.ts), así un lote no consulta MongoDB una vez por mensaje.
 */
import cors from 'cors';
import express, { Router, type Request } from 'express';
import type { Limites } from '../../middlewares/limites';
import type { CachePublica } from '../catalogo/cache-publica';
import { obtenerSitio } from '../sitio/sitio.service';
import { atender, fichaServidor, type Contexto } from './mcp.service';

/** Mensajes por lote (hallazgo M10: antes 20, y cada uno podía leer todo el catálogo). */
export const LOTE_MAXIMO = 5;

/**
 * Dirección pública de la API (para armar enlaces de imágenes). Con `urlPublica` (API_PUBLIC_URL)
 * se usa esa; sin ella, la de la solicitud. También la usa el asistente.
 */
export const contexto = (req: Request, urlPublica?: string): Contexto => ({ urlApi: urlPublica?.replace(/\/$/, '') ?? `${req.protocol}://${req.get('host')}` });

/**
 * `cache`: la caché pública de la app; sin ella, cada herramienta lee de MongoDB.
 * `urlPublica`: API_PUBLIC_URL. La ficha del servidor se guarda una hora en cachés compartidas, así
 * que su dirección sale de aquí y no de la cabecera Host, que la elige quien pide (hallazgo B9).
 */
export function rutasMcp(limites: Limites, cache?: Pick<CachePublica, 'recordar'>, urlPublica?: string) {
  const leer: Contexto['leer'] = cache ? (clave, cargar) => cache.recordar(clave, cargar) : undefined;
  const r = Router();
  const abierto = cors({
    origin: '*',
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept', 'Mcp-Protocol-Version', 'Mcp-Session-Id'],
    maxAge: 86400,
  });

  // Solo estas rutas quedan abiertas a cualquier origen; el resto de la API sigue con su lista de CORS
  const PROPIAS = ['/mcp', '/.well-known/mcp'];
  // El límite va después de CORS: las consultas previas (OPTIONS) las responde cors y no cuentan
  r.use(PROPIAS, abierto, limites.mcp, (_req, res, next) => {
    res.set('X-Robots-Tag', 'noindex');
    next();
  });

  r.get('/.well-known/mcp/server-card.json', async (req, res) => {
    const { contenido } = await (leer ?? ((_c, f) => f()))('mcp:sitio', obtenerSitio);
    // Sin API_PUBLIC_URL (desarrollo) la dirección sale del Host: entonces no se deja guardar en cachés compartidas
    res.set('Cache-Control', urlPublica ? 'public, max-age=3600' : 'private, no-store');
    res.json(fichaServidor(`${contexto(req, urlPublica).urlApi}/mcp`, contenido.marca.url.replace(/\/$/, ''), contenido.marca.nombreCompleto));
  });

  r.all('/mcp', (req, res, next) => {
    if (req.method === 'POST' || req.method === 'OPTIONS') return next();
    res.set('Allow', 'POST, OPTIONS').status(405).json({ error: 'Usa POST con JSON-RPC 2.0. Ficha del servidor: /.well-known/mcp/server-card.json' });
  });

  r.post('/mcp', express.json({ limit: '64kb' }), async (req, res) => {
    const cuerpo: unknown = req.body;
    const ctx: Contexto = { ...contexto(req, urlPublica), leer };
    const esLote = Array.isArray(cuerpo);
    if (esLote && cuerpo.length === 0) {
      res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Lote vacío' } });
      return;
    }
    if (esLote && cuerpo.length > LOTE_MAXIMO) {
      res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: `Lote demasiado grande: hasta ${LOTE_MAXIMO} mensajes` } });
      return;
    }
    const mensajes = esLote ? cuerpo : [cuerpo];
    const respuestas = (await Promise.all(mensajes.map((m) => atender(m, ctx)))).filter((x) => x !== null);
    if (!respuestas.length) {
      res.status(202).end();
      return;
    }
    res.json(esLote ? respuestas : respuestas[0]);
  });

  // JSON mal formado: error JSON-RPC (-32700) y no el error general de la API
  r.use('/mcp', ((err, _req, res, next) => {
    if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido' } });
      return;
    }
    if (err?.type === 'entity.too.large') {
      res.status(413).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Mensaje demasiado grande' } });
      return;
    }
    next(err);
  }) as express.ErrorRequestHandler);

  return r;
}
