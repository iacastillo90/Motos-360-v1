/**
 * Vista previa de los correos, SOLO con NODE_ENV=development (app.ts no la monta en otro ambiente):
 *   GET /v1/dev/correos                     lista de plantillas
 *   GET /v1/dev/correos/:id                 versión HTML con los datos de ejemplo
 *   GET /v1/dev/correos/:id?formato=texto   versión en texto plano
 * Usa los datos de la tienda que haya en la base local (contenido del sitio). No envía nada.
 */
import { Router } from 'express';
import { esc } from './diseno';
import { PLANTILLAS, armarEjemplo, esIdPlantilla } from './registro';
import { leerDatosTienda } from './tienda';

export function rutasVistaPreviaCorreos() {
  const r = Router();
  r.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex');
    next();
  });

  r.get('/', (req, res) => {
    const filas = Object.entries(PLANTILLAS)
      .map(([id, p]) => `<li><a href="${esc(req.baseUrl)}/${esc(id)}">${esc(id)}</a> (<a href="${esc(req.baseUrl)}/${esc(id)}?formato=texto">texto</a>) · para ${esc(p.para)}: ${esc(p.descripcion)}</li>`)
      .join('\n');
    res.type('html').send(`<!doctype html><meta charset="utf-8"><title>Correos</title><body style="font-family:system-ui;max-width:48rem;margin:2rem auto;line-height:1.6"><h1>Vista previa de correos</h1><ul>${filas}</ul></body>`);
  });

  r.get('/:id', async (req, res) => {
    const id = req.params.id;
    if (!esIdPlantilla(id)) return void res.status(404).json({ error: 'No existe esa plantilla' });
    const c = armarEjemplo(id, await leerDatosTienda());
    if (req.query.formato === 'texto') return void res.type('text/plain').send(`Asunto: ${c.asunto}\n\n${c.texto}`);
    res.type('html').send(c.html);
  });
  return r;
}
