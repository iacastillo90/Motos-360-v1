import { Router } from 'express';
import { z } from 'zod';
import { familiaIdSchema, leerMotoParam } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { crearCachePublica, type CachePublica } from './cache-publica';
import * as catalogo from './catalogo.service';

const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
const filtroProductos = z.object({
  familia: familiaIdSchema.optional(),
  subcategoria: z.string().regex(/^[a-z0-9-]{1,60}$/).optional(),
  q: z.string().trim().max(80).optional(),
  oferta: z.enum(['1', 'true']).optional(),
  /** "Marca|Modelo|Año|Cilindrada", igual que en la tienda. Solo la marca es obligatoria. */
  moto: z
    .string()
    .max(200)
    .transform((s, ctx) => {
      const m = leerMotoParam(s);
      if (!m) ctx.addIssue({ code: 'custom', message: 'Moto no válida: usa Marca|Modelo|Año|Cilindrada' });
      return m ?? z.NEVER;
    })
    .optional(),
});

/** Rutas públicas de solo lectura. La tienda revalida en cada visita (ETag), así ve al tiro lo que cambia el dueño. */
export function rutasCatalogo(cache: CachePublica = crearCachePublica()) {
  const r = Router();
  r.use((_req, res, next) => {
    res.set('Cache-Control', 'no-cache');
    next();
  });

  // La ruta más pedida: desde la caché en memoria (cache-publica.ts), invalidada con cada cambio
  r.get('/catalogo', cache.servir('catalogo', catalogo.catalogoPublico));

  r.get('/familias', async (_req, res) => {
    res.json(await catalogo.listarFamilias());
  });

  r.get('/productos', async (req, res) => {
    const f = filtroProductos.parse(req.query);
    if (f.familia && !(await catalogo.existeFamilia(f.familia))) throw new ErrorHttp(400, 'Esa familia no existe', { familia: 'Familia no válida' });
    res.json(await catalogo.listarProductos({ ...f, oferta: !!f.oferta }));
  });

  r.get('/productos/:slug', async (req, res) => {
    res.json(await catalogo.obtenerProducto(slug.parse(req.params.slug)));
  });

  r.get('/motos', async (_req, res) => {
    res.json(await catalogo.listarMotos());
  });

  r.get('/motos/:slug', async (req, res) => {
    res.json(await catalogo.obtenerMoto(slug.parse(req.params.slug)));
  });

  return r;
}
