import { Router } from 'express';
import { z } from 'zod';
import { ENTIDADES_AUDITORIA } from '@motos360/shared';
import { exigirPermiso } from '../auth/auth.middleware';
import { listarCambios } from './auditoria.service';

const filtros = z.object({
  entidad: z.enum(ENTIDADES_AUDITORIA).optional().catch(undefined),
  entidadId: z.string().trim().max(120).optional().catch(undefined),
  quien: z.string().trim().toLowerCase().max(160).optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(1000).optional().catch(undefined),
});

/** GET /v1/admin/auditoria — registro de cambios del panel (solo quien tiene auditoria.ver). */
export function rutasAuditoria() {
  const r = Router();
  r.get('/', exigirPermiso('auditoria.ver'), async (req, res) => {
    res.json(await listarCambios(filtros.parse(req.query)));
  });
  return r;
}
