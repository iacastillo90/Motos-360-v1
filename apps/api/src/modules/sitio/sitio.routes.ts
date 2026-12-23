import { Router } from 'express';
import { sitioSchema } from '@motos360/shared';
import { validarBody } from '../../middlewares/validar';
import { registrarCambio } from '../auditoria/auditoria.service';
import { exigirPermiso } from '../auth/auth.middleware';
import { crearCachePublica, type CachePublica } from '../catalogo/cache-publica';
import { guardarSitio, obtenerSitio, sitioPublico } from './sitio.service';

/** GET /v1/sitio — contenido público (contacto, textos, testimonios, buscador, legales...). */
export function rutasSitioPublico(cache: CachePublica = crearCachePublica()) {
  const r = Router();
  // Desde la caché en memoria: se invalida al guardar en el editor del sitio (guardarSitio) y al
  // aprobar o sacar un testimonio de la portada (testimonios.service)
  r.get('/', cache.servir('sitio', sitioPublico));
  return r;
}

/** GET y PUT /v1/admin/sitio — el panel lo edita completo (permiso sitio.editar). Siempre lee de MongoDB, sin caché. */
export function rutasSitioAdmin() {
  const r = Router();
  r.get('/', exigirPermiso('sitio.editar'), async (_req, res) => {
    res.json(await obtenerSitio());
  });
  r.put('/', exigirPermiso('sitio.editar'), validarBody(sitioSchema), async (req, res) => {
    const s = await guardarSitio(req.body, req.sesion?.email);
    await registrarCambio(req, { accion: 'sitio.editado', entidad: 'sitio', entidadId: 'sitio' });
    req.log.info({ usuario: req.sesion?.email }, 'Contenido del sitio editado');
    res.json(s);
  });
  return r;
}
