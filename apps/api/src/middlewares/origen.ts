import type { RequestHandler } from 'express';
import { prohibido } from '../lib/errores';

/**
 * Protección CSRF para todo lo que cambia datos:
 * - si el navegador manda Origin, tiene que ser uno de CORS_ORIGINS;
 * - el cliente tiene que mandar el encabezado X-Motos360: 1 (un formulario de otro sitio no puede).
 */
export const exigirMismoOrigen =
  (origenes: string[]): RequestHandler =>
  (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origen = req.get('origin');
    if (origen && !origenes.includes(origen.replace(/\/$/, ''))) throw prohibido('Origen no permitido');
    if (req.get('x-motos360') !== '1') throw prohibido();
    next();
  };
