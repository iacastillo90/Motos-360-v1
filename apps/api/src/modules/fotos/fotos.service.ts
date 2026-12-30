/**
 * Fotos subidas desde el panel. Se guardan en MongoDB (GridFS, colección "fotos"),
 * así viven junto a los datos y no se pierden al volver a publicar la API o el sitio.
 */
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import mongoose from 'mongoose';
import sharp, { type Metadata, type OutputInfo } from 'sharp';
import type { FotoSubida } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';

export const MAX_FOTO_BYTES = 5 * 1024 * 1024;
export const PATRON_NOMBRE = /^[a-f0-9]{24}(-480)?\.(webp|jpg)$/;
const FORMATOS = new Set(['jpeg', 'png', 'webp']);

export const bucket = () => {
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

/** Lado máximo aceptado (hallazgo B1: antes 10.000 px, y `sharp` podía usar ~800 MB por subida). */
export const MAX_LADO = 8000;
export const MIN_LADO = 200;
/** Tope de píxeles que `sharp` acepta decodificar: corta antes de reservar memoria aunque el encabezado mienta. */
export const MAX_PIXELES = MAX_LADO * MAX_LADO;
const OPCIONES_SHARP = { limitInputPixels: MAX_PIXELES } as const;

/**
 * Fila de procesamiento: una foto a la vez en todo el proceso (hallazgo B1). Dos subidas
 * simultáneas no suman su memoria; la segunda espera a que termine la primera.
 */
let fila: Promise<unknown> = Promise.resolve();
export function enFila<T>(tarea: () => Promise<T>): Promise<T> {
  const r = fila.then(tarea, tarea);
  fila = r.catch(() => undefined);
  return r;
}

/** Revisa la imagen, la vuelve a dibujar (descarta metadatos y cualquier contenido extra) y la guarda en 1200 y 480 px. */
export async function procesarYGuardar(buf: Buffer, subidaPor?: string): Promise<FotoSubida> {
  if (buf.length > MAX_FOTO_BYTES) throw new ErrorHttp(400, 'La foto pesa más de 5 MB');
  let meta: Metadata;
  try {
    meta = await sharp(buf, OPCIONES_SHARP).metadata();
  } catch {
    throw new ErrorHttp(400, 'Formato no válido. Usa JPG, PNG o WEBP.');
  }
  if (!meta.format || !FORMATOS.has(meta.format)) throw new ErrorHttp(400, 'Formato no válido. Usa JPG, PNG o WEBP.');
  const { width = 0, height = 0 } = meta;
  if (width < MIN_LADO || height < MIN_LADO || width > MAX_LADO || height > MAX_LADO) {
    throw new ErrorHttp(400, `La foto debe medir entre ${MIN_LADO} y ${MAX_LADO.toLocaleString('es-CL')} píxeles por lado`);
  }
  const { grande, chica } = await enFila(async () => {
    // Se decodifica una sola vez: el original baja a 1200 px (sin comprimir) y de ahí salen los dos tamaños
    let plano: { data: Buffer; info: OutputInfo };
    try {
      plano = await sharp(buf, OPCIONES_SHARP)
        .rotate()
        .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
        .raw()
        .toBuffer({ resolveWithObject: true });
    } catch {
      throw new ErrorHttp(400, 'No se pudo leer la foto. Prueba con otro archivo JPG, PNG o WEBP.');
    }
    const { data, info } = plano;
    const desdePlano = () => sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });
    return {
      grande: await desdePlano().webp({ quality: 82 }).toBuffer(),
      chica: await desdePlano().resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(),
    };
  });
  const base = randomBytes(12).toString('hex');
  await guardarArchivo(`${base}.webp`, grande, 'image/webp', { subidaPor });
  await guardarArchivo(`${base}-480.webp`, chica, 'image/webp', { subidaPor });
  return { grande: rutaFoto(`${base}.webp`), chica: rutaFoto(`${base}-480.webp`) };
}

/**
 * Se llama antes de guardar algo que usa fotos: revisa que las que no estaban en `actual` existan y anota que se
 * acaban de asignar. Así la limpieza de fotos sin uso (4.7) no borra una foto que se está guardando en ese momento,
 * y un formulario que quedó abierto con una foto ya borrada recibe un error en vez de publicarla rota.
 */
export async function reservarFotos(nuevo: unknown, actual?: unknown) {
  const nombresEn = (v: unknown) => new Set((JSON.stringify(v) ?? '').match(/[a-f0-9]{24}(?:-480)?\.(?:webp|jpg)/g) ?? []);
  const yaEstaban = nombresEn(actual);
  const db = mongoose.connection.db;
  if (!db) throw new ErrorHttp(503, 'Base de datos no disponible');
  for (const filename of nombresEn(nuevo)) {
    if (yaEstaban.has(filename)) continue;
    const r = await db.collection('fotos.files').updateOne({ filename, 'metadata.limpiandoEn': null }, { $set: { 'metadata.usadaEn': new Date() } });
    if (!r.matchedCount) throw new ErrorHttp(400, 'Una de las fotos ya no está guardada. Súbela de nuevo.');
  }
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
