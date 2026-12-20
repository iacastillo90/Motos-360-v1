/**
 * PDF de los documentos tributarios (boleta, factura o nota de crédito) que se suben en el panel (3.5A).
 *
 * Se guardan en MongoDB (GridFS, colección "documentos"), igual que las fotos del panel, pero NO son
 * públicos: se leen con sesión del panel y el permiso pedidos.ver (GET /v1/documentos/:nombre). Solo se
 * acepta un PDF de hasta MAX_PDF_BYTES; el nombre lo pone la API (24 caracteres hexadecimales + .pdf).
 */
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { Router, type RequestHandler } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { RUTA_PDF_DOCUMENTO } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { exigirPermiso } from '../auth/auth.middleware';

export const MAX_PDF_BYTES = 5 * 1024 * 1024;
const PATRON_NOMBRE = /^[a-f0-9]{24}\.pdf$/;

const bucket = () => {
  const db = mongoose.connection.db;
  if (!db) throw new ErrorHttp(503, 'Base de datos no disponible');
  return new mongoose.mongo.GridFSBucket(db, { bucketName: 'documentos' });
};

const nombreDe = (ruta: string) => (RUTA_PDF_DOCUMENTO.test(ruta) ? ruta.split('/').pop()! : null);

/** Guarda un PDF y devuelve su ruta (/v1/documentos/<id>.pdf). */
export async function guardarPdf(buf: Buffer, meta: { pedido: string; subidoPor?: string }) {
  if (buf.length > MAX_PDF_BYTES) throw new ErrorHttp(400, 'El PDF pesa más de 5 MB');
  // Todo PDF empieza con "%PDF-": así no se guarda otra cosa con extensión .pdf
  if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new ErrorHttp(400, 'El archivo no es un PDF');
  const nombre = `${randomBytes(12).toString('hex')}.pdf`;
  await new Promise<void>((ok, mal) => {
    Readable.from(buf)
      .pipe(bucket().openUploadStream(nombre, { metadata: { contentType: 'application/pdf', ...meta } }))
      .on('finish', () => ok())
      .on('error', mal);
  });
  return `/v1/documentos/${nombre}`;
}

/** true si la ruta corresponde a un PDF subido para ese pedido. */
export async function existePdf(ruta: string, pedido: string) {
  const nombre = nombreDe(ruta);
  if (!nombre) return false;
  return (await bucket().find({ filename: nombre, 'metadata.pedido': pedido }).limit(1).toArray()).length > 0;
}

async function abrirPdf(nombre: string) {
  if (!PATRON_NOMBRE.test(nombre)) return null;
  const b = bucket();
  const [archivo] = await b.find({ filename: nombre }).limit(1).toArray();
  if (!archivo) return null;
  return { largo: archivo.length, stream: () => b.openDownloadStream(archivo._id) };
}

const subida = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PDF_BYTES, files: 1, fields: 5 },
  fileFilter: (_req, f, cb) => cb(null, f.mimetype === 'application/pdf'),
});

/** Recibe el campo "pdf" (multipart) con mensajes propios si falta, pesa mucho o no es PDF. */
export const recibirPdf: RequestHandler = (req, res, next) => {
  subida.single('pdf')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) return next(new ErrorHttp(400, err.code === 'LIMIT_FILE_SIZE' ? 'El PDF pesa más de 5 MB' : 'No se pudo recibir el PDF'));
    if (err) return next(err);
    if (!req.file) return next(new ErrorHttp(400, 'Sube el documento en PDF'));
    next();
  });
};

/** GET /v1/documentos/:nombre: el PDF, solo con sesión del panel y permiso para ver pedidos (va detrás de exigirSesion). */
export function rutasDocumentosPdf() {
  const r = Router();
  r.get('/:nombre', exigirPermiso('pedidos.ver'), async (req, res) => {
    const f = await abrirPdf(String(req.params.nombre));
    if (!f) {
      res.status(404).json({ error: 'Documento no encontrado' });
      return;
    }
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Length': String(f.largo),
      'Content-Disposition': `inline; filename="${req.params.nombre}"`,
      'Cache-Control': 'private, no-store',
    });
    f.stream().on('error', () => res.destroy()).pipe(res);
  });
  return r;
}
