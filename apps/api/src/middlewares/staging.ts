import type { RequestHandler } from 'express';

/**
 * Ambiente de pruebas (tarea 8.1, ver docs/STAGING.md): con AMBIENTE=staging la API pide a los buscadores
 * que no la indexen. Agrega `X-Robots-Tag: noindex, nofollow` a todas las respuestas y su /robots.txt
 * bloquea todo (incluido el MCP). En producción (sin AMBIENTE o con otro valor) no hace nada.
 *
 * La variable se lee aquí y no en config/env.ts a propósito: solo cambia encabezados, no la configuración.
 */
export const esStaging = (ambiente = process.env.AMBIENTE) => ambiente?.trim().toLowerCase() === 'staging';

export const noIndexarEnStaging =
  (ambiente = process.env.AMBIENTE): RequestHandler =>
  (req, res, next) => {
    if (!esStaging(ambiente)) return next();
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (req.method === 'GET' && req.path === '/robots.txt') {
      res.type('text/plain').send('# Ambiente de pruebas (staging): no indexar\nUser-agent: *\nDisallow: /\n');
      return;
    }
    next();
  };
