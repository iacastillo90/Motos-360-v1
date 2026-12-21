import { Router } from 'express';
import { ErrorHttp } from '../../lib/errores';
import type { Limites } from '../../middlewares/limites';
import { validarBody } from '../../middlewares/validar';
import { errorClienteSchema, registrarErrorCliente, type ErrorCliente } from './errores-cliente.service';

/** Más que esto no es un reporte de error de la tienda (el JSON general admite hasta 64 kB). */
const MAX_BYTES = 4 * 1024;

/** POST /v1/errores-cliente — errores no manejados del navegador que manda la tienda (6.6). */
export function rutasErroresCliente(limites: Limites) {
  const r = Router();
  r.post(
    '/',
    limites.erroresCliente,
    (req, _res, next) => {
      if (Number(req.get('content-length') ?? 0) > MAX_BYTES) throw new ErrorHttp(413, 'El reporte es demasiado grande');
      next();
    },
    validarBody(errorClienteSchema),
    (req, res) => {
      registrarErrorCliente(req.body as ErrorCliente, req.log, String(req.id));
      res.status(204).end();
    },
  );
  return r;
}
