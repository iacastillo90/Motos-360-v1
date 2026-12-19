import { Router } from 'express';
import { sitioSchema } from '@motos360/shared';
import { validarBody } from '../../middlewares/validar';
import { guardarSitio, obtenerSitio } from './sitio.service';

/** GET /v1/sitio — contenido público (contacto, textos, testimonios, buscador, legales...). */
export function rutasSitioPublico() {
  const r = Router();
  r.get('/', async (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.json(await obtenerSitio());
  });
  return r;
}

/** GET y PUT /v1/admin/sitio — el panel lo edita completo. */
export function rutasSitioAdmin() {
  const r = Router();
  r.get('/', async (_req, res) => {
    res.json(await obtenerSitio());
  });
  r.put('/', validarBody(sitioSchema), async (req, res) => {
    const s = await guardarSitio(req.body, req.sesion?.email);
    req.log.info({ usuario: req.sesion?.email }, 'Contenido del sitio editado');
    res.json(s);
  });
  return r;
}
