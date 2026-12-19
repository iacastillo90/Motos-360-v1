/**
 * Fotos subidas desde el panel. Se guardan en MongoDB (GridFS, colección "fotos"),
 * así viven junto a los datos y no se pierden al volver a publicar la API o el sitio.
 */
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import mongoose from 'mongoose';
import sharp, { type Metadata } from 'sharp';
import type { FotoSubida } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';

export const MAX_FOTO_BYTES = 5 * 1024 * 1024;
export const PATRON_NOMBRE = /^[a-f0-9]{24}(-480)?\.(webp|jpg)$/;
const FORMATOS = new Set(['jpeg', 'png', 'webp']);

const bucket = () => {
  const db = mongoose.connection.db;
  if (!db) throw new ErrorHttp(503, 'Base de datos no disponible');
  return new mongoose.mongo.GridFSBucket(db, { bucketName: 'fotos' });
};

export const rutaFoto = (nombre: string) => `/v1/fotos/${nombre}`;

/** Guarda un archivo ya procesado con un nombre fijo (si existe, lo reemplaza). */
export async function guardarArchivo(nombre: string, datos: Buffer, tipo: string, extra: Record<string, unknown> = {}) {
  const b = bucket();
  for (const viejo of await b.find({ filename: nombre }).toArray()) await b.delete(viejo._id);
  await new Promise<void>((ok, mal) => {
    Readable.from(datos)
      .pipe(b.openUploadStream(nombre, { metadata: { contentType: tipo, ...extra } }))
      .on('finish', () => ok())
      .on('error', mal);
  });
}

/** Revisa la imagen, la vuelve a dibujar (descarta metadatos y cualquier contenido extra) y la guarda en 1200 y 480 px. */
export async function procesarYGuardar(buf: Buffer, subidaPor?: string): Promise<FotoSubida> {
  if (buf.length > MAX_FOTO_BYTES) throw new ErrorHttp(400, 'La foto pesa más de 5 MB');
  let meta: Metadata;
  try {
    meta = await sharp(buf).metadata();
  } catch {
    throw new ErrorHttp(400, 'Formato no válido. Usa JPG, PNG o WEBP.');
  }
  if (!meta.format || !FORMATOS.has(meta.format)) throw new ErrorHttp(400, 'Formato no válido. Usa JPG, PNG o WEBP.');
  const { width = 0, height = 0 } = meta;
  if (width < 200 || height < 200 || width > 10000 || height > 10000) {
    throw new ErrorHttp(400, 'La foto debe medir entre 200 y 10.000 píxeles por lado');
  }
  const base = randomBytes(12).toString('hex');
  const hacer = (max: number) =>
    sharp(buf).rotate().resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const [grande, chica] = await Promise.all([hacer(1200), hacer(480)]);
  await guardarArchivo(`${base}.webp`, grande, 'image/webp', { subidaPor });
  await guardarArchivo(`${base}-480.webp`, chica, 'image/webp', { subidaPor });
  return { grande: rutaFoto(`${base}.webp`), chica: rutaFoto(`${base}-480.webp`) };
}

export async function abrirFoto(nombre: string) {
  if (!PATRON_NOMBRE.test(nombre)) return null;
  const b = bucket();
  const [archivo] = await b.find({ filename: nombre }).sort({ uploadDate: -1 }).limit(1).toArray();
  if (!archivo) return null;
  return {
    largo: archivo.length,
    tipo: String(archivo.metadata?.contentType ?? (nombre.endsWith('.webp') ? 'image/webp' : 'image/jpeg')),
    stream: () => b.openDownloadStream(archivo._id),
  };
}
