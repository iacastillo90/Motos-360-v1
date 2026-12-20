/**
 * POST /mcp   ← mensajes JSON-RPC 2.0 (uno o un lote de hasta 20)
 * GET  /mcp   → 405 (este servidor no abre un canal SSE)
 * GET  /.well-known/mcp/server-card.json → ficha del servidor
 *
 * Abierto a cualquier origen (es de solo lectura y no usa cookies), con su propio límite de uso.
 */
import cors from 'cors';
import express, { Router, type Request } from 'express';
import type { Limites } from '../../middlewares/limites';
import { obtenerSitio } from '../sitio/sitio.service';
import { atender, fichaServidor, type Contexto } from './mcp.service';

const LOTE_MAXIMO = 20;

/** Dirección pública de la API según la solicitud (para armar enlaces de imágenes). También la usa el asistente. */
export const contexto = (req: Request): Contexto => ({ urlApi: `${req.protocol}://${req.get('host')}` });

export function rutasMcp(limites: Limites) {
  const r = Router();
  const abierto = cors({
    origin: '*',
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept', 'Mcp-Protocol-Version', 'Mcp-Session-Id'],
    maxAge: 86400,
  });

  // Solo estas rutas quedan abiertas a cualquier origen; el resto de la API sigue con su lista de CORS
  const PROPIAS = ['/mcp', '/.well-known/mcp'];
  r.use(PROPIAS, abierto, (_req, res, next) => {
    res.set('X-Robots-Tag', 'noindex');
    next();
  });

  r.get('/.well-known/mcp/server-card.json', async (req, res) => {
    const { contenido } = await obtenerSitio();
    res.set('Cache-Control', 'public, max-age=3600');
    res.json(fichaServidor(`${contexto(req).urlApi}/mcp`, contenido.marca.url.replace(/\/$/, ''), contenido.marca.nombreCompleto));
  });

  r.all('/mcp', (req, res, next) => {
    if (req.method === 'POST' || req.method === 'OPTIONS') return next();
    res.set('Allow', 'POST, OPTIONS').status(405).json({ error: 'Usa POST con JSON-RPC 2.0. Ficha del servidor: /.well-known/mcp/server-card.json' });
  });

  r.post('/mcp', limites.mcp, express.json({ limit: '64kb' }), async (req, res) => {
    const cuerpo: unknown = req.body;
    const ctx = contexto(req);
    const esLote = Array.isArray(cuerpo);
    if (esLote && cuerpo.length === 0) {
      res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Lote vacío' } });
      return;
    }
    const mensajes = esLote ? cuerpo.slice(0, LOTE_MAXIMO) : [cuerpo];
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
