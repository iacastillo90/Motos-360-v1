/**
 * Contenido del sitio que el dueño edita desde el panel (sección "Sitio"):
 * contacto, condiciones comerciales, cifras, textos, testimonios, marcas, buscador por moto y páginas legales.
 *
 * Los textos pueden llevar datos entre llaves dobles, que se reemplazan al mostrarlos, por ejemplo
 * "Despacho {{despacho}}" o "Escríbenos a {{email}}". Ver VARIABLES_TEXTO.
 */
import { z } from 'zod';
import { limpiarParrafos, limpiarTexto } from './validacion';
import { MAX_HORAS_RESERVA } from './reservas';
import { asistenteSitioSchema } from './asistente-sitio';

const t = (max: number, msg = 'Este campo es obligatorio') => z.string().transform(limpiarTexto).pipe(z.string().min(1, msg).max(max));
const tOpc = (max: number) => z.string().transform(limpiarTexto).pipe(z.string().max(max));
const parrafo = (max: number) => z.string().transform(limpiarParrafos).pipe(z.string().min(1, 'Este texto no puede quedar vacío').max(max));
const url = z.string().trim().url('Escribe una dirección web completa (https://...)').max(400).refine((u) => /^https:\/\//.test(u), 'La dirección debe empezar con https://');
const tarjeta = z.object({ titulo: t(60), texto: parrafo(240) }).strict();
const tarjetas = (n: number) => z.array(tarjeta).length(n, `Deben ser exactamente ${n}`);

export const sitioSchema = z
  .object({
    marca: z.object({ nombre: t(40), nombreCompleto: t(80), lema: t(80), url }).strict(),
    contacto: z
      .object({
        whatsapps: z
          .array(z.object({ numero: z.string().regex(/^\d{8,15}$/, 'El número va solo con dígitos y código de país, por ejemplo 56912345678'), texto: t(30) }).strict())
          .min(1, 'Deja al menos un WhatsApp')
          .max(4),
        telefono: z.string().regex(/^\+?\d{8,15}$/, 'El teléfono va con dígitos, por ejemplo +56226656175'),
        telefonoTexto: t(30),
        email: z.string().trim().toLowerCase().email('Escribe un correo válido'),
        direccion: t(80),
        region: t(80),
        horarioSemana: t(80),
        horarioSabado: tOpc(80),
        instagram: url,
        instagramTexto: t(40),
        mapsLink: url,
        mapsEmbed: url,
      })
      .strict(),
    comercial: z
      .object({
        /** Monto en pesos sobre el cual el envío es gratis en la RM. */
        envioGratisMinimo: z.number().int().min(0).max(100_000_000),
        cuotas: t(60),
        garantia: t(60),
        despacho: t(80),
        /** Texto de la franja de arriba de todas las páginas. */
        anuncio: t(120),
      })
      .strict(),
    cifras: z
      .object({
        repuestosEnStock: t(20),
        despacho: t(20),
        garantiaMeses: z.number().int().min(0).max(120),
        aniosEnRubro: t(20),
        regionesDespacho: z.number().int().min(0).max(16),
        cuotasSinInteres: z.number().int().min(0).max(48),
        respuestaMayorista: t(20),
      })
      .strict(),
    inicio: z
      .object({
        etiqueta: t(60),
        titulo: t(60),
        destacado: t(12),
        texto: parrafo(300),
        beneficios: tarjetas(5),
        pasos: tarjetas(3),
        calidad: tarjetas(3),
        mayoristas: tarjetas(4),
      })
      .strict(),
    nosotros: z.object({ mision: parrafo(400), vision: parrafo(400), valores: tarjetas(4) }).strict(),
    testimonios: z.array(z.object({ nombre: t(60), detalle: t(80), texto: parrafo(400), producto: t(60) }).strict()).max(12),
    /** Marcas del carrusel "Marcas que trabajamos". logo: foto subida al panel (opcional). */
    marcas: z
      .array(z.object({ nombre: t(40), logo: z.string().regex(/^\/v1\/fotos\/[a-f0-9]{24}(-480)?\.(webp|jpg)$/, 'Logo no válido').optional() }).strict())
      .max(24),
    mediosPago: z.array(t(40)).max(12),
    /** Venta en línea: si está activa, qué despachos se ofrecen y cuánto cuestan. */
    tienda: z
      .object({
        /** false = la tienda solo cotiza por WhatsApp (sin carro). */
        ventaEnLinea: z.boolean(),
        retiroEnLocal: z.boolean(),
        /** Despacho en la Región Metropolitana, en pesos (gratis sobre comercial.envioGratisMinimo). */
        costoRM: z.number().int().min(0).max(1_000_000),
        /** Despacho a regiones, en pesos. Si regionesPorPagar, se paga al recibir. */
        costoRegiones: z.number().int().min(0).max(1_000_000),
        regionesPorPagar: z.boolean(),
        /** Horas que se guarda el stock mientras el cliente paga (máximo 24: hallazgo A2 de la auditoría). */
        horasParaPagar: z.number().int().min(1).max(MAX_HORAS_RESERVA, `Máximo ${MAX_HORAS_RESERVA} horas`),
      })
      .strict()
      .default({ ventaEnLinea: false, retiroEnLocal: true, costoRM: 3990, costoRegiones: 0, regionesPorPagar: true, horasParaPagar: 2 }),
    /** Marcas, modelos y años del buscador por moto. */
    buscador: z
      .array(
        z
          .object({
            marca: t(40),
            modelos: z
              .array(z.object({ modelo: t(40), anios: z.array(z.number().int().min(1950).max(2100)).min(1, 'Agrega al menos un año').max(60) }).strict())
              .min(1, 'Agrega al menos un modelo')
              .max(80),
          })
          .strict(),
      )
      .max(60),
    legales: z
      .object({
        aviso: tOpc(300),
        terminos: z.array(z.object({ titulo: t(80), parrafos: z.array(parrafo(1500)).min(1).max(10) }).strict()).min(1).max(30),
        privacidad: z.array(z.object({ titulo: t(80), parrafos: z.array(parrafo(1500)).min(1).max(10) }).strict()).min(1).max(30),
        cambios: z.array(z.object({ titulo: t(80), parrafos: z.array(parrafo(1500)).min(1).max(10) }).strict()).min(1).max(30),
      })
      .strict(),
    /** Asistente de la tienda (opcional: sin esta sección rigen los valores por defecto, ver asistenteDelSitio). */
    asistente: asistenteSitioSchema.optional(),
  })
  .strict();

export type Sitio = z.infer<typeof sitioSchema>;
export type SeccionLegal = Sitio['legales']['terminos'][number];
export type TarjetaTexto = Sitio['inicio']['beneficios'][number];

/** Datos que se pueden usar entre llaves dobles en los textos del sitio. */
export const VARIABLES_TEXTO = [
  'nombre', 'nombreCompleto', 'direccion', 'region', 'email', 'whatsapp', 'telefono', 'horario',
  'envioGratis', 'cuotas', 'garantia', 'despacho', 'garantiaMeses', 'cuotasSinInteres', 'repuestosEnStock',
  'aniosEnRubro', 'regionesDespacho', 'respuestaMayorista',
] as const;

/** Valores de cada variable para un contenido dado. */
export function variablesDe(s: Sitio): Record<(typeof VARIABLES_TEXTO)[number], string> {
  return {
    nombre: s.marca.nombre,
    nombreCompleto: s.marca.nombreCompleto,
    direccion: s.contacto.direccion,
    region: s.contacto.region,
    email: s.contacto.email,
    whatsapp: s.contacto.whatsapps.map((w) => w.texto).join(' / '),
    telefono: s.contacto.telefonoTexto,
    horario: [s.contacto.horarioSemana, s.contacto.horarioSabado].filter(Boolean).join(' · '),
    envioGratis: '$' + Math.round(s.comercial.envioGratisMinimo).toLocaleString('es-CL'),
    cuotas: s.comercial.cuotas,
    garantia: s.comercial.garantia,
    despacho: s.cifras.despacho,
    garantiaMeses: String(s.cifras.garantiaMeses),
    cuotasSinInteres: String(s.cifras.cuotasSinInteres),
    repuestosEnStock: s.cifras.repuestosEnStock,
    aniosEnRubro: s.cifras.aniosEnRubro,
    regionesDespacho: String(s.cifras.regionesDespacho),
    respuestaMayorista: s.cifras.respuestaMayorista,
  };
}

/** Reemplaza {{variable}} por su valor. Una variable desconocida queda tal cual, para que se note. */
export const aplicarVariables = (texto: string, v: Record<string, string>) =>
  texto.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (todo, k: string) => v[k] ?? todo);
