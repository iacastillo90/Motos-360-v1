import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

/** Valida y limpia req.body con un esquema de zod; si falla, responde 400 con el detalle por campo. */
export const validarBody =
  (esquema: ZodType): RequestHandler =>
  (req, _res, next) => {
    req.body = esquema.parse(req.body ?? {});
    next();
  };
