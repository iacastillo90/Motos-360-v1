/**
 * Reglas de validación de lo que se envía a la API. La API las aplica siempre;
 * la tienda y el panel las usan para avisar antes de enviar.
 */
import { z } from 'zod';
import { ESTADOS_SOLICITUD } from './tipos';

export const MAX_PRECIO = 500_000_000;
export const MAX_DESCRIPCION = 3000;
export const MIN_NOMBRE = 3;
export const MAX_NOMBRE = 120;

/** Quita etiquetas HTML y deja un solo espacio entre palabras. */
export const limpiarTexto = (s: string) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
/** Como limpiarTexto, pero conserva los saltos de línea (para descripciones y mensajes). */
export const limpiarParrafos = (s: string) =>
  s.replace(/<[^>]*>/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

const pesos = (campo: string) =>
  z.number({ error: `${campo} debe ser un número` })
    .int(`${campo} debe ser un número entero en pesos`)
    .min(0, `${campo} no puede ser negativo`)
    .max(MAX_PRECIO, `${campo} es demasiado alto`);

const rutaFoto = z.string().regex(/^\/v1\/fotos\/[a-f0-9]{24}(-480)?\.(webp|jpg)$/, 'Foto no válida');

/** Lo que el panel puede cambiar de un producto o moto. El id y el SKU nunca cambian. */
export const edicionItemSchema = z
  .object({
    nombre: z
      .string()
      .transform(limpiarTexto)
      .pipe(z.string().min(MIN_NOMBRE, `El nombre debe tener entre ${MIN_NOMBRE} y ${MAX_NOMBRE} caracteres`).max(MAX_NOMBRE, `El nombre debe tener entre ${MIN_NOMBRE} y ${MAX_NOMBRE} caracteres`)),
    precio: pesos('El precio'),
    /** null = sin oferta. Solo productos. */
    precioOferta: pesos('El precio de oferta').positive('El precio de oferta debe ser mayor que cero').nullable(),
    descripcion: z
      .string()
      .transform(limpiarParrafos)
      .pipe(z.string().max(MAX_DESCRIPCION, `La descripción es muy larga (máximo ${MAX_DESCRIPCION} caracteres)`)),
    foto: z.object({ grande: rutaFoto, chica: rutaFoto }),
    oculto: z.boolean(),
  })
  .partial()
  .strict()
  .refine((c) => c.precioOferta == null || c.precio == null || c.precioOferta < c.precio, {
    message: 'La oferta debe ser menor que el precio normal',
    path: ['precioOferta'],
  });
export type EdicionItem = z.infer<typeof edicionItemSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Escribe un correo válido'),
  clave: z.string().min(1, 'Escribe la clave').max(200),
});

const texto = (max: number, msg = 'Este campo es obligatorio') => z.string().transform(limpiarTexto).pipe(z.string().min(1, msg).max(max));
const textoOpcional = (max: number) => z.string().transform(limpiarTexto).pipe(z.string().max(max)).optional().default('');
const email = z.string().trim().toLowerCase().email('Escribe un correo válido').max(160);
const telefono = z.string().transform(limpiarTexto).pipe(z.string().regex(/^[+0-9 ()-]{8,20}$/, 'Escribe un teléfono válido'));

/** Campo trampa: los bots lo llenan, las personas no lo ven. */
const trampa = { sitioWeb: z.string().max(200).optional() };

export const contactoSchema = z.object({
  nombre: texto(80),
  email,
  telefono: telefono.optional(),
  motivo: textoOpcional(60),
  mensaje: z.string().transform(limpiarParrafos).pipe(z.string().min(5, 'Cuéntanos un poco más').max(2000)),
  ...trampa,
});

export const mayoristaSchema = z.object({
  razonSocial: texto(120),
  rut: z.string().transform(limpiarTexto).pipe(z.string().regex(/^[0-9.]{7,12}-[0-9kK]$/, 'Escribe el RUT con guion, por ejemplo 76.123.456-7')),
  tipoNegocio: texto(60),
  contacto: texto(80),
  ciudad: texto(80),
  email,
  telefono,
  intereses: z.array(texto(40)).max(12).optional().default([]),
  volumen: textoOpcional(60),
  comentarios: z.string().transform(limpiarParrafos).pipe(z.string().max(2000)).optional().default(''),
  ...trampa,
});

export const reservaMotoSchema = z.object({
  motoId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/, 'Moto no válida'),
  nombre: texto(80),
  /** Opcional: la reserva se confirma por teléfono. */
  email: email.optional().or(z.literal('')).default(''),
  telefono,
  fechaVisita: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha no válida').optional().or(z.literal('')).default(''),
  comentario: z.string().transform(limpiarParrafos).pipe(z.string().max(1000)).optional().default(''),
  ...trampa,
});

export const newsletterSchema = z.object({ email, ...trampa });

export const estadoSolicitudSchema = z.object({
  estado: z.enum(ESTADOS_SOLICITUD),
  nota: z.string().transform(limpiarParrafos).pipe(z.string().max(1000)).optional(),
});

/** $1.234.567 (formato chileno, sin decimales). */
export const formatearPesos = (n: number) => '$' + Math.round(n).toLocaleString('es-CL');
