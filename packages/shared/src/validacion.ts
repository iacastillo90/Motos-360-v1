/**
 * Reglas de validación de lo que se envía a la API. La API las aplica siempre;
 * la tienda y el panel las usan para avisar antes de enviar.
 */
import { z } from 'zod';
import { MAX_COMPATIBLES } from './compatibilidad';
import { ESTADOS_SOLICITUD, TIPOS_MOTO } from './tipos';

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
/** Fotos de la galería: subidas al panel o las que vienen con el sitio (/img/...). */
const rutaImagen = z.string().regex(/^(\/v1\/fotos\/[a-f0-9]{24}(-480)?\.(webp|jpg)|\/img\/[a-z0-9/_.-]{1,160}\.(webp|jpg|png))$/, 'Foto no válida');
export const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
/** Forma del id de una familia. Que exista lo revisa la API contra la base. */
export const familiaIdSchema = z.string({ error: 'Elige la familia' }).regex(/^[a-z0-9][a-z0-9-]{0,59}$/, 'Familia no válida');
const textoCorto = (max: number, msg = 'Este campo es obligatorio') => z.string().transform(limpiarTexto).pipe(z.string().min(1, msg).max(max));
const anio = z.number().int('El año debe ser un número entero').min(1950, 'Año no válido').max(2100, 'Año no válido');

/** Lo que el panel puede cambiar de un producto o moto. El id nunca cambia; el SKU va en la ficha. */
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

/** Archivar una solicitud, o devolverla a la lista. */
export const archivarSolicitudSchema = z.object({ archivada: z.boolean({ error: 'Indica si se archiva' }) }).strict();

/** $1.234.567 (formato chileno, sin decimales). */
export const formatearPesos = (n: number) => '$' + Math.round(n).toLocaleString('es-CL');

const compatibilidadSchema = z
  .object({
    marca: textoCorto(40, 'Escribe la marca de la moto'),
    modelo: textoCorto(60, 'Escribe el modelo de la moto'),
    cilindrada: z.number({ error: 'La cilindrada debe ser un número' }).int('La cilindrada debe ser un número entero').min(1, 'Cilindrada no válida').max(3000, 'Cilindrada no válida').optional(),
    anioDesde: anio.optional(),
    anioHasta: anio.optional(),
  })
  .strict()
  .refine((c) => c.anioDesde == null || c.anioHasta == null || c.anioDesde <= c.anioHasta, { message: 'El año "desde" debe ser menor o igual al año "hasta"', path: ['anioDesde'] });

/** Agregar o quitar una moto en varios productos a la vez (panel → Productos → Motos compatibles). */
export const compatibilidadGrupoSchema = z
  .object({
    accion: z.enum(['agregar', 'quitar'], { error: 'Acción no válida' }),
    moto: compatibilidadSchema,
    productos: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/, 'Producto no válido')).min(1, 'Elige al menos un producto').max(1000, 'Máximo 1.000 productos a la vez'),
  })
  .strict();
export type CompatibilidadGrupo = z.infer<typeof compatibilidadGrupoSchema>;

const specSchema = z.object({ nombre: textoCorto(40), valor: textoCorto(120) }).strict();

/** Ficha de un producto: lo que no es "vitrina" (eso va en edicionItemSchema). */
export const fichaProductoSchema = z
  .object({
    categoria: familiaIdSchema,
    subcategoria: z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/, 'Subcategoría no válida'),
    marca: textoCorto(60, 'Escribe la marca (o Genérico)'),
    stock: z.number({ error: 'El stock debe ser un número' }).int('El stock debe ser un número entero').min(0, 'El stock no puede ser negativo').max(1_000_000),
    stockMinimo: z.number({ error: 'El stock mínimo debe ser un número' }).int('El stock mínimo debe ser un número entero').min(0, 'El stock mínimo no puede ser negativo').max(1_000_000),
    sku: z.string().transform(limpiarTexto).pipe(z.string().max(60)).optional(),
    /** Producto manual: la sincronización con el sistema del local no toca su precio ni su stock. */
    manual: z.boolean({ error: 'Marca manual no válida' }),
    compatibilidad: z.array(compatibilidadSchema).max(MAX_COMPATIBLES),
    specs: z.array(specSchema).max(40),
  })
  .partial()
  .strict();
export type EdicionFichaProducto = z.infer<typeof fichaProductoSchema>;

export const fichaMotoSchema = z
  .object({
    tipo: z.enum(TIPOS_MOTO, { error: 'Tipo de moto no válido' }),
    marca: textoCorto(60),
    modelo: textoCorto(60),
    anio,
    cilindrada: z.number().int().min(0).max(3000),
    potencia: z.string().transform(limpiarTexto).pipe(z.string().max(60)),
    peso: z.string().transform(limpiarTexto).pipe(z.string().max(60)),
    freno: z.string().transform(limpiarTexto).pipe(z.string().max(80)),
    galeria: z.array(rutaImagen).max(12),
  })
  .partial()
  .strict();
export type EdicionFichaMoto = z.infer<typeof fichaMotoSchema>;

const nombre = z.string().transform(limpiarTexto).pipe(z.string().min(MIN_NOMBRE, `El nombre debe tener entre ${MIN_NOMBRE} y ${MAX_NOMBRE} caracteres`).max(MAX_NOMBRE, `El nombre debe tener entre ${MIN_NOMBRE} y ${MAX_NOMBRE} caracteres`));
const precio = z.number({ error: 'El precio debe ser un número' }).int('El precio debe ser un número entero en pesos').min(0).max(MAX_PRECIO);
const descripcion = z.string().transform(limpiarParrafos).pipe(z.string().max(MAX_DESCRIPCION, `La descripción es muy larga (máximo ${MAX_DESCRIPCION} caracteres)`));
const fotoNueva = z.object({ grande: rutaFoto, chica: rutaFoto }).strict();

/** Producto nuevo creado desde el panel. La URL se arma sola con el nombre. */
export const nuevoProductoSchema = z
  .object({
    nombre,
    categoria: familiaIdSchema,
    subcategoria: z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/, 'Elige la subcategoría'),
    marca: textoCorto(60, 'Escribe la marca (o Genérico)').default('Genérico'),
    precio,
    precioOferta: precio.positive().optional(),
    stock: z.number().int().min(0).max(1_000_000).default(0),
    sku: z.string().transform(limpiarTexto).pipe(z.string().max(60)).optional(),
    descripcion: descripcion.optional().default(''),
    foto: fotoNueva.optional(),
    compatibilidad: z.array(compatibilidadSchema).max(MAX_COMPATIBLES).optional().default([]),
    specs: z.array(specSchema).max(40).optional().default([]),
  })
  .strict()
  .refine((p) => p.precioOferta == null || p.precioOferta < p.precio, { message: 'La oferta debe ser menor que el precio normal', path: ['precioOferta'] });
export type NuevoProducto = z.infer<typeof nuevoProductoSchema>;

export const nuevaMotoSchema = z
  .object({
    nombre,
    tipo: z.enum(TIPOS_MOTO, { error: 'Elige el tipo de moto' }),
    marca: textoCorto(60),
    modelo: textoCorto(60),
    anio,
    cilindrada: z.number().int().min(0).max(3000),
    potencia: z.string().transform(limpiarTexto).pipe(z.string().max(60)).optional().default(''),
    peso: z.string().transform(limpiarTexto).pipe(z.string().max(60)).optional().default(''),
    freno: z.string().transform(limpiarTexto).pipe(z.string().max(80)).optional().default(''),
    precio,
    descripcion: descripcion.optional().default(''),
    foto: fotoNueva.optional(),
  })
  .strict();
export type NuevaMoto = z.infer<typeof nuevaMotoSchema>;

/** Familias: el nombre y la lista de subcategorías (en orden). */
/** Tope de subcategorías por familia. */
export const MAX_SUBCATEGORIAS = 40;
/** Largo máximo del nombre de una familia o subcategoría. */
export const MAX_NOMBRE_FAMILIA = 60;

export const familiaSchema = z
  .object({
    nombre: textoCorto(MAX_NOMBRE_FAMILIA),
    subcategorias: z
      .array(z.object({ slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/, 'Dirección de subcategoría no válida'), nombre: textoCorto(MAX_NOMBRE_FAMILIA) }).strict())
      .min(1, 'Cada familia necesita al menos una subcategoría')
      .max(MAX_SUBCATEGORIAS)
      .refine((l) => new Set(l.map((s) => s.slug)).size === l.length, 'Hay dos subcategorías con la misma dirección'),
  })
  .strict();

export type DatosFamilia = z.infer<typeof familiaSchema>;

/** Convierte un nombre en una dirección web: "Pastillas de freno CBF" → "pastillas-de-freno-cbf". */
export const slugDe = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'item';
