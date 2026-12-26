import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { ErrorHttp } from '../lib/errores';
import { reportarError } from '../lib/reportar-error';

/** Convierte los errores de zod en { campo: mensaje }. */
export function camposDeZod(e: ZodError): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const i of e.issues) {
    const k = i.path.join('.') || 'general';
    campos[k] ??= i.message;
  }
  return campos;
}

export const rutaNoEncontrada: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
};

export const manejarErrores: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ErrorHttp) {
    res.status(err.status).json({ error: err.message, ...(err.campos ? { campos: err.campos } : {}) });
    return;
  }
  if (err instanceof ZodError) {
    const campos = camposDeZod(err);
    res.status(400).json({ error: Object.values(campos)[0] ?? 'Datos no válidos', campos });
    return;
  }
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'La foto pesa más de 5 MB' : 'No se pudo recibir la foto';
    res.status(400).json({ error: msg });
    return;
  }
  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({ error: 'Identificador no válido' });
    return;
  }
  // JSON mal formado o cuerpo demasiado grande (body-parser)
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'El cuerpo no es un JSON válido' });
    return;
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ error: 'La solicitud es demasiado grande' });
    return;
  }
  // El id (también en la cabecera X-Request-Id) permite al soporte encontrar el error en el log; nada interno sale
  const id = req.id === undefined ? undefined : String(req.id);
  reportarError(err, { log: req.log, origen: 'api', idSolicitud: id, extra: { metodo: req.method, ruta: req.path } });
  res.status(500).json({ error: 'Algo falló en el servidor. Intenta de nuevo.', ...(id ? { id } : {}) });
};
