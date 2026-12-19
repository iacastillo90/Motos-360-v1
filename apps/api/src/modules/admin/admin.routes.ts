import { Router } from 'express';
import { z } from 'zod';
import { edicionItemSchema, estadoSolicitudSchema, TIPOS_SOLICITUD, ESTADOS_SOLICITUD } from '@motos360/shared';
import { validarBody } from '../../middlewares/validar';
import { subirFoto } from '../fotos/fotos.routes';
import * as solicitudes from '../solicitudes/solicitudes.service';
import * as items from './items.service';

const tipo = z.enum(['producto', 'moto']);
const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/, 'Producto no válido');

/** Rutas del panel. Todas exigen sesión (se monta detrás de exigirAdmin). */
export function rutasAdmin() {
  const r = Router();
  r.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  r.get('/items', async (_req, res) => {
    res.json(await items.listarItems());
  });

  r.get('/items/:tipo/:slug', async (req, res) => {
    res.json(await items.obtenerItem(tipo.parse(req.params.tipo), slug.parse(req.params.slug)));
  });

  /** Reemplaza la edición del producto o moto (lo que no viene vuelve al original). */
  r.put('/items/:tipo/:slug', validarBody(edicionItemSchema), async (req, res) => {
    const item = await items.editarItem(tipo.parse(req.params.tipo), slug.parse(req.params.slug), req.body);
    req.log.info({ tipo: item.tipo, id: item.id, usuario: req.sesion?.email }, 'Producto editado');
    res.json(item);
  });

  r.post('/items/:tipo/:slug/restaurar', async (req, res) => {
    const item = await items.restaurarItem(tipo.parse(req.params.tipo), slug.parse(req.params.slug));
    req.log.info({ tipo: item.tipo, id: item.id, usuario: req.sesion?.email }, 'Producto restaurado');
    res.json(item);
  });

  r.post('/fotos', ...subirFoto);

  const filtro = z.object({
    tipo: z.enum(TIPOS_SOLICITUD).optional(),
    estado: z.enum(ESTADOS_SOLICITUD).optional(),
    pagina: z.coerce.number().int().min(1).max(1000).default(1),
  });
  r.get('/solicitudes', async (req, res) => {
    res.json(await solicitudes.listar(filtro.parse(req.query)));
  });

  r.patch('/solicitudes/:id', validarBody(estadoSolicitudSchema), async (req, res) => {
    res.json(await solicitudes.cambiarEstado(z.string().regex(/^[a-f0-9]{24}$/).parse(req.params.id), req.body));
  });

  return r;
}
