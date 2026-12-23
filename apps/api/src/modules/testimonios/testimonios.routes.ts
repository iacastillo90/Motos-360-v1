import { Router, type Request } from 'express';
import { z } from 'zod';
import { cambioTestimonioSchema, ESTADOS_TESTIMONIO, nuevoTestimonioSchema, type CambioTestimonio, type NuevoTestimonio } from '@motos360/shared';
import type { Cartero } from '../../lib/correo';
import type { Limites } from '../../middlewares/limites';
import { validarBody } from '../../middlewares/validar';
import { registrarCambio } from '../auditoria/auditoria.service';
import { exigirPermiso } from '../auth/auth.middleware';
import * as testimonios from './testimonios.service';

/** Si un bot llenó el campo trampa, se responde como si todo saliera bien, sin guardar nada. */
const esBot = (req: Request) => typeof req.body?.sitioWeb === 'string' && req.body.sitioWeb.length > 0;
const idTestimonio = z.string().regex(/^[a-f0-9]{24}$/, 'Testimonio no válido');
const filtro = z.object({ estado: z.enum(ESTADOS_TESTIMONIO).optional() });

/** POST /v1/testimonios — el cliente deja su testimonio (queda por revisar, nunca se publica solo). */
export function rutasTestimonios(limites: Limites, cartero: Cartero, avisarA: string[]) {
  const r = Router();
  r.use(limites.formularios);
  r.post('/', validarBody(nuevoTestimonioSchema), async (req, res) => {
    if (esBot(req)) return void res.status(201).json({ ok: true });
    const d = await testimonios.recibir(req.body as NuevoTestimonio, req.ip);
    // Aviso al dueño, sin hacer esperar al cliente
    if (cartero.activo && avisarA.length) {
      void cartero.enviar({
        para: avisarA,
        asunto: `Nuevo testimonio de ${d.nombre}${d.alertas.length ? ' (con alertas del filtro)' : ''}`,
        texto: `${d.nombre}${d.detalle ? ` · ${d.detalle}` : ''} dejó un testimonio en el sitio. Revísalo en el panel, sección Testimonios, para publicarlo o rechazarlo.\n\n«${d.texto}»`,
      });
    }
    res.status(201).json({ ok: true });
  });
  return r;
}

/** /v1/admin/testimonios — revisar, aprobar, rechazar y borrar (permiso testimonios.gestionar). */
export function rutasTestimoniosAdmin() {
  const r = Router();
  r.get('/', exigirPermiso('testimonios.gestionar'), async (req, res) => {
    const { estado } = filtro.parse(req.query);
    res.json(await testimonios.listar(estado));
  });
  r.patch('/:id', exigirPermiso('testimonios.gestionar'), validarBody(cambioTestimonioSchema), async (req, res) => {
    const cambio = req.body as CambioTestimonio;
    const t = await testimonios.cambiarEstado(idTestimonio.parse(req.params.id), cambio, req.sesion?.email);
    await registrarCambio(req, { accion: `testimonio.${t.estado}`, entidad: 'testimonio', entidadId: t.id, detalle: { alertas: t.alertas.join(', ') || null } });
    res.json(t);
  });
  /** Borrado real: en el registro queda solo el id, nunca los datos de la persona (Ley 21.719). */
  r.delete('/:id', exigirPermiso('testimonios.gestionar'), async (req, res) => {
    const t = await testimonios.borrar(idTestimonio.parse(req.params.id));
    await registrarCambio(req, { accion: 'testimonio.borrado', entidad: 'testimonio', entidadId: t.id });
    res.json({ ok: true });
  });
  return r;
}
