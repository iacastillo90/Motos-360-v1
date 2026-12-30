/**
 * Testimonios de clientes (4.10): los deja el cliente desde la tienda (/testimonio), el panel los
 * aprueba o rechaza y la portada muestra solo los aprobados. Mientras no haya ninguno aprobado, la
 * portada sigue mostrando los de ejemplo que se editan en Sitio → Testimonios.
 *
 * El filtro automático (revisarTestimonio) no publica ni borra nada: marca lo sospechoso
 * (groserías, gestos ofensivos, enlaces, datos de contacto, gritos o relleno) para que quien revisa
 * lo vea antes de aprobar. Aprobar uno marcado exige confirmarlo.
 */
import { z } from 'zod';
import { limpiarParrafos, limpiarTexto } from './validacion';

export const ESTADOS_TESTIMONIO = ['pendiente', 'aprobado', 'rechazado'] as const;
export type EstadoTestimonio = (typeof ESTADOS_TESTIMONIO)[number];

export const NOMBRE_ESTADO_TESTIMONIO: Record<EstadoTestimonio, string> = {
  pendiente: 'Por revisar',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
};

export const ALERTAS_TESTIMONIO = ['groserias', 'gestos', 'enlaces', 'contacto', 'mayusculas', 'relleno'] as const;
export type AlertaTestimonio = (typeof ALERTAS_TESTIMONIO)[number];

export const NOMBRE_ALERTA_TESTIMONIO: Record<AlertaTestimonio, string> = {
  groserias: 'Groserías o insultos',
  gestos: 'Gestos o emojis ofensivos',
  enlaces: 'Enlaces o publicidad',
  contacto: 'Correo, teléfono o RUT',
  mayusculas: 'Todo en mayúsculas',
  relleno: 'Letras o signos repetidos',
};

/** Cuántos aprobados muestra la portada como máximo (los más nuevos primero). */
export const MAX_TESTIMONIOS_PORTADA = 12;

const t = (max: number, msg = 'Este campo es obligatorio') => z.string().transform(limpiarTexto).pipe(z.string().min(1, msg).max(max));
const opcional = (max: number) => z.string().transform(limpiarTexto).pipe(z.string().max(max)).optional().default('');

/** Lo que manda el cliente desde la tienda. */
export const nuevoTestimonioSchema = z
  .object({
    nombre: t(60, 'Escribe tu nombre (puede ser solo el nombre y la inicial)'),
    /** Comuna, ciudad o tipo de cliente ("Taller · Maipú"). */
    detalle: opcional(80),
    /** Qué compró (opcional). */
    producto: opcional(60),
    /** Nota de 1 a 5 estrellas. */
    estrellas: z.number({ error: 'Elige de 1 a 5 estrellas' }).int().min(1, 'Elige de 1 a 5 estrellas').max(5, 'Elige de 1 a 5 estrellas'),
    texto: z
      .string()
      .transform(limpiarParrafos)
      .pipe(z.string().min(20, 'Cuéntanos un poco más (al menos 20 letras)').max(400, 'Máximo 400 caracteres')),
    consentimiento: z.literal(true, 'Necesitamos tu permiso para publicarlo'),
    /** Campo trampa: los bots lo llenan, las personas no lo ven. */
    sitioWeb: z.string().max(200).optional(),
  })
  .strict();
export type NuevoTestimonio = z.infer<typeof nuevoTestimonioSchema>;

/** Cambio de estado desde el panel. `confirmar` permite aprobar uno con alertas. */
export const cambioTestimonioSchema = z
  .object({
    estado: z.enum(ESTADOS_TESTIMONIO, 'Estado no válido'),
    confirmar: z.boolean().optional(),
  })
  .strict();
export type CambioTestimonio = z.infer<typeof cambioTestimonioSchema>;

/** Testimonio tal como lo ve el panel. */
export interface TestimonioPanel {
  id: string;
  nombre: string;
  detalle: string;
  producto: string;
  estrellas: number;
  texto: string;
  estado: EstadoTestimonio;
  alertas: AlertaTestimonio[];
  creadoEn: string;
  revisadoPor?: string;
  revisadoEn?: string;
}

/** Testimonio público (portada): lo mismo que los de ejemplo del sitio. */
export interface TestimonioPublico {
  nombre: string;
  detalle: string;
  texto: string;
  producto: string;
  estrellas: number;
}

/* ---------- Filtro automático ---------- */

/**
 * Palabras que marcan un testimonio, ya normalizadas (minúsculas, sin tildes, sin letras repetidas).
 * Se buscan como palabra completa para no marcar "computador" por "puta". No están "raja" ni "pico":
 * en Chile "la raja" es un elogio y "y pico" es una cantidad.
 */
const GROSERIAS = [
  'weon', 'wn', 'hueon', 'huevon', 'aweonao', 'aweonado', 'ahueonao', 'ahuevonado', 'weona', 'hueona', 'wea', 'weas', 'huea', 'hueas',
  'conchetumare', 'conchetumadre', 'conchesumare', 'conchesumadre', 'conchatumare', 'conchatumadre', 'conchadesumadre', 'ctm', 'csm', 'ctmr', 'ctmre', 'chuchetumare', 'chuchesumare', 'chucha', 'chuchas',
  'puta', 'putas', 'puto', 'putos', 'putamadre', 'hdp', 'hijodeputa', 'hijueputa', 'jueputa', 'perra', 'zorra', 'maraca', 'maracas',
  'culiao', 'culiado', 'culiaos', 'culiados', 'culia', 'ql', 'qlo', 'qlos', 'qliao', 'kliao', 'culo', 'ojete',
  'culiada', 'culiar', 'maricon', 'maricones', 'marica', 'fleto', 'coño', 'pene', 'penes',
  'mierda', 'mierdas', 'mierd', 'merda', 'mirda', 'mrd', 'cagar', 'cagada', 'cagado', 'cagon', 'cagones', 'cagaron', 'cago',
  'pendejo', 'pendeja', 'idiota', 'idiotas', 'estupido', 'estupida', 'estupidos', 'imbecil', 'imbeciles', 'tarado', 'tarada', 'tarados', 'retrasado', 'retrasados', 'mongolico', 'mongolicos', 'subnormal',
  'cabron', 'cabrones', 'verga', 'pichula', 'sacowea', 'sacohuea', 'chupala', 'chupalo', 'pajero', 'pajera', 'pajeros',
  'ladron', 'ladrones', 'ladrona', 'estafa', 'estafado', 'estafada', 'estafan', 'estafaron', 'estafadores', 'estafador', 'rateros', 'ratero',
  'fuck', 'fucking', 'shit', 'bitch', 'asshole', 'motherfucker', 'wtf',
];

/** Frases de varias palabras (se buscan sobre el texto normalizado con espacios). */
const FRASES = ['hijo de puta', 'hija de puta', 'saco de wea', 'saco de huea', 'la concha de', 'concha de tu m', 'concha de su m', 'concha tu m', 'concha su m', 'a la cresta', 'por la cresta'];

/** Emojis de gestos ofensivos o de doble sentido. */
const EMOJIS_GESTOS = ['🖕', '🍆', '💩', '🤬', '🔞', '🍑', '💦', '👅', '🤮', '😡', '👊', '🔪', '💣'];
/** Gestos dibujados con letras: 8==D, 8===>, (.)(.) y parecidos. */
const GESTOS_TEXTO = [/8\s*=+\s*[d>]/i, /\(\s*\.\s*\)\s*\(\s*\.\s*\)/, /\bq{3,}\b/i, /\.{1,3}\|{1,2}\.{1,3}(?=\s|$)/, /[╭┌]∩[╮┐]/];

/** Enlaces y dominios (menos el del propio local, que un cliente puede nombrar). */
const ENLACE = /(https?:\/\/|www\.|bit\.ly|t\.me\/|wa\.me\/|\b(?!motos360\.cl\b)[a-z0-9-]{2,}\.(cl|com|net|org|info|xyz|site|online|shop|store)\b)/i;
const CORREO = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
/** Celular o fijo de Santiago, o 8 dígitos o más seguidos. Un precio con puntos ("$1.250.000") no cuenta. */
const TELEFONO = /(\+?56[\s-]*)?\b[29][\s-]?\d{4}[\s-]?\d{4}\b|\b\d{8,}\b/;
const RUT = /\b\d{1,2}\.?\d{3}\.?\d{3}-[\dk]\b/i;

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '€': 'e', '!': 'i', '|': 'l' };

/** Quita las letras repetidas, pero la "rr" se conserva: "perra" no es lo mismo que "pera" (una pieza de la moto). */
const sinRepetidas = (s: string) => s.replace(/([a-qs-zñ])\1+/g, '$1').replace(/r{3,}/g, 'rr');

/**
 * Minúsculas, sin tildes (la ñ se conserva), sin letras invisibles y sin letras repetidas ("weoooon" → "weon"). Dentro de una palabra, los
 * números y signos que imitan letras se leen como letras ("p4j3r0" → "pajero"); los signos del
 * borde no ("puta!" sigue siendo "puta").
 */
export function normalizarParaFiltro(texto: string): string {
  const limpio = texto
    .normalize('NFKD')
    .toLowerCase()
    .replace(/n\u0303/g, 'ñ')
    .replace(/[\u0300-\u036f\u00ad\u200b-\u200f\u2060\ufeff]/g, '')
    .split(/\s+/)
    .map((palabra) =>
      palabra
        .replace(/^[^a-zñ0-9@$€]+|[^a-zñ0-9@$€]+$/g, '')
        .replace(/[0134578@$€!|]/g, (c) => LEET[c] ?? c)
        .replace(/[^a-zñ]+/g, ' '),
    )
    .join(' ');
  return sinRepetidas(limpio).replace(/\s+/g, ' ').trim();
}

/** Une letras sueltas separadas por espacios ("c t m", o "h.u.e.v.o.n" ya sin puntos) para detectarlas igual. */
function unirLetrasSueltas(texto: string): string {
  return texto.replace(/(?<![a-zñ])(?:[a-zñ] ){2,}[a-zñ](?![a-zñ])/g, (m) => m.replace(/ /g, ''));
}

const PALABRAS = new Set(GROSERIAS.map(sinRepetidas));

/** Revisa un texto y devuelve las alertas que encontró (vacío = nada sospechoso). */
export function revisarTestimonio(partes: { nombre?: string; detalle?: string; producto?: string; texto: string }): AlertaTestimonio[] {
  const crudo = [partes.nombre, partes.detalle, partes.producto, partes.texto].filter(Boolean).join('\n');
  const alertas = new Set<AlertaTestimonio>();

  const normal = unirLetrasSueltas(normalizarParaFiltro(crudo.replace(/[._*-]/g, ' ')));
  // También con los signos de en medio quitados: "pu-ta", "m*erda"
  const palabras = `${normal} ${normalizarParaFiltro(crudo.replace(/(?<=\p{L})[._*-]+(?=\p{L})/gu, ''))}`.split(' ');
  const pegado = normal.replace(/\s/g, '');
  if (palabras.some((p) => PALABRAS.has(p) || PALABRAS.has(p.replace(/(es|s)$/, ''))) || FRASES.some((f) => ` ${normal} `.includes(` ${f}`)) || /(conchetumar|conchesumar|hijodeput|hijueput|chuchetumar)/.test(pegado)) {
    alertas.add('groserias');
  }

  if (EMOJIS_GESTOS.some((e) => crudo.includes(e)) || GESTOS_TEXTO.some((re) => re.test(crudo))) alertas.add('gestos');
  if (ENLACE.test(crudo)) alertas.add('enlaces');
  if (CORREO.test(crudo) || TELEFONO.test(crudo) || RUT.test(crudo)) alertas.add('contacto');

  const letras = partes.texto.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '');
  if (letras.length >= 20 && letras.replace(/[^A-ZÁÉÍÓÚÑ]/g, '').length / letras.length > 0.7) alertas.add('mayusculas');
  const emojis = partes.texto.match(/\p{Extended_Pictographic}/gu)?.length ?? 0;
  if (/(.)\1{5,}/u.test(partes.texto) || /([!?¡¿.])\1{3,}/.test(partes.texto) || emojis > 5) alertas.add('relleno');

  return ALERTAS_TESTIMONIO.filter((a) => alertas.has(a));
}
