/**
 * Herramientas de texto del asistente, todas en memoria y sin dependencias: limpieza de datos
 * personales, normalización, plegado fonético, distancia de edición, búsqueda de frases con
 * tolerancia a errores de tipeo, vocabulario para corregir palabras y plantillas con secciones.
 *
 * El texto del cliente nunca se usa como expresión regular ni como consulta a MongoDB.
 */
import { aplicarVariables } from '@motos360/shared';
import { normalizarBusqueda } from '../catalogo/catalogo.service';

export const MARCAS_DATOS = ['[rut]', '[correo]', '[telefono]', '[tarjeta]'] as const;

/** "9.876.543-2" tiene los dígitos de un celular, pero es un RUT. */
const ES_RUT = /^\d{1,2}\.\d{3}\.\d{3}|-\d$/;

/**
 * Reemplaza datos personales que el cliente haya escrito (correo, tarjeta, RUT, teléfono) por una
 * marca, antes de procesar y de guardar (docs/CHATBOT.md, sección 8).
 */
export function quitarDatosPersonales(texto: string): string {
  return texto
    .replace(/[\w.+-]+\s*(?:@|\(?\barroba\b\)?)\s*[\w-]+(?:(?:\.|\s+punto\s+)[\w-]+)+/gi, '[correo]')
    .replace(/\b\d{4}([ .-]?\d{4}){2}[ .-]?\d{1,7}\b/g, '[tarjeta]')
    // Con el +56 pegado o separado ("+56912345678", "(+56) 9 1234 5678"), o un celular sin él
    .replace(/(?<![\d+])\(?\+?56\)?(?:[\s.-]?\d){9}(?!\d)|(?<!\d)9(?:[\s.-]?\d){8}(?!\d)/g, (t) => (ES_RUT.test(t) ? t : '[telefono]'))
    .replace(/\b\d{1,2}\.\d{3}\.\d{3}-?[\dkK]\b|\b\d{1,2}[. ]?\d{3}[. ]?\d{3}\s?-\s?[\dkK]\b/g, '[rut]')
    // Sin puntos ni guion solo se reconoce si dice que es un RUT: puede ser un SKU
    .replace(/(\brut\b\D{0,6})\d[\d. -]{5,11}[\dkK]\b/gi, '$1[rut]');
}

/** Minúsculas, sin tildes, sin signos ni marcas de datos, y sin letras repetidas de más ("holaaa" → "hola"). */
export function normalizar(texto: string): string {
  let t = texto;
  for (const m of MARCAS_DATOS) t = t.split(m).join(' ');
  return normalizarBusqueda(t)
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .replace(/([a-z])\1{2,}/g, '$1')
    .trim();
}

/** Abreviaturas de chat que se leen como la palabra completa. */
const ABREVIATURAS = new Map([['pa', 'para'], ['pal', 'para'], ['q', 'que'], ['xq', 'porque'], ['tmb', 'tambien']]);

export const tokens = (texto: string) => normalizar(texto).split(' ').filter(Boolean).map((w) => ABREVIATURAS.get(w) ?? w);

/** Plural a singular, para que "cascos" encuentre "Casco" (el buscador compara por contenido). */
export const singular = (w: string) => (w.length >= 5 && w.endsWith('s') && !/\d/.test(w) ? w.slice(0, -1) : w);

/**
 * Plegado fonético del español de Chile: lo que suena igual se escribe igual.
 * "pastiyas" = "pastillas", "baterya" = "bateria", "kawazaki" = "kawasaki", "ora" = "hora".
 */
export function plegar(palabra: string): string {
  return palabra
    .replace(/ch/g, '§')
    .replace(/h/g, '')
    .replace(/§/g, 'ch')
    .replace(/ll/g, 'y')
    .replace(/y(?![aeiou])/g, 'i')
    .replace(/v/g, 'b')
    .replace(/z/g, 's')
    .replace(/c([ei])/g, 's$1')
    .replace(/qu/g, 'c')
    .replace(/k/g, 'c')
    .replace(/([a-z])\1/g, '$1');
}

/** Errores de tipeo que se aceptan según el largo: 1–3 letras ninguno, 4–6 uno, 7 o más dos. */
export const toleranciaTipeo = (largo: number) => (largo <= 3 ? 0 : largo <= 6 ? 1 : 2);

/** Distancia de Damerau-Levenshtein (transposiciones de letras vecinas). Corta en cuanto pasa de `max`. */
export function distancia(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = b.length;
  let antes = new Array<number>(n + 1).fill(0);
  let fila = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const nueva = new Array<number>(n + 1).fill(0);
    nueva[0] = i;
    let minimo = i;
    for (let j = 1; j <= n; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, antes[j - 2] + 1);
      nueva[j] = d;
      if (d < minimo) minimo = d;
    }
    if (minimo > max) return max + 1;
    antes = fila;
    fila = nueva;
  }
  return fila[n];
}

const digitos = (s: string) => s.replace(/\D/g, '');

/**
 * Dos palabras (ya normalizadas) son "la misma" con tolerancia a tipeo. Si tienen números, los números
 * tienen que ser iguales ("cb190" ≈ "cb190r", pero "cb190" ≠ "cb150").
 */
export function parecidas(a: string, b: string, conocida?: (w: string) => boolean): boolean {
  if (a === b) return true;
  const da = digitos(a);
  const db = digitos(b);
  if ((da || db) && da !== db) return false;
  const pa = plegar(a);
  const pb = plegar(b);
  if (pa === pb) return true;
  // Una palabra que ya existe tal cual ("yamaha") no se toma por otra parecida ("llamar")
  if (conocida?.(a)) return false;
  const tol = toleranciaTipeo(Math.min(pa.length, pb.length));
  // En palabras cortas, otra primera letra es otra palabra ("talla" no es "falla")
  if (tol === 1 && pa[0] !== pb[0]) return false;
  return tol > 0 && distancia(pa, pb, tol) <= tol;
}

/** Frase ya partida en palabras normalizadas. */
export const frase = (t: string) => tokens(t);

/**
 * Busca una frase (palabras seguidas) dentro del mensaje, con tolerancia a tipeo.
 * Devuelve las posiciones de las palabras que calzaron, o null.
 */
export function buscarFrase(mensaje: string[], f: string[], conocida?: (w: string) => boolean): number[] | null {
  if (!f.length || f.length > mensaje.length) return null;
  for (let i = 0; i + f.length <= mensaje.length; i++) {
    let ok = true;
    for (let j = 0; j < f.length && ok; j++) ok = parecidas(mensaje[i + j], f[j], conocida);
    if (ok) return f.map((_, j) => i + j);
  }
  return null;
}

/** Palabras de relleno que se aceptan entre dos palabras de una frase. */
const MAX_SALTO = 3;
/** Relleno que cambia la pregunta: "cuánto vale el aceite" pide un precio, no "cuánto aceite" lleva. */
const SIN_SALTO = new Set(['vale', 'valen', 'cuesta', 'cuestan', 'sale', 'salen', 'precio', 'precios']);

/**
 * Como buscarFrase, para las preguntas frecuentes, donde el cliente escribe la misma idea de muchas formas:
 * no distingue plural de singular y acepta relleno en medio ("que aceite" calza en "que tipo de aceite").
 */
export function buscarFraseConRelleno(mensaje: string[], f: string[], relleno: ReadonlySet<string>, conocida?: (w: string) => boolean): number[] | null {
  if (!f.length || f.length > mensaje.length) return null;
  const igual = (a: string, b: string) => singular(a) === singular(b) || parecidas(a, b, conocida);
  for (let i = 0; i + f.length <= mensaje.length; i++) {
    const pos: number[] = [];
    let k = i;
    for (const w of f) {
      for (let s = 0; pos.length && s < MAX_SALTO && k < mensaje.length && relleno.has(mensaje[k]) && !SIN_SALTO.has(mensaje[k]) && !igual(mensaje[k], w); s++) k++;
      if (k >= mensaje.length || !igual(mensaje[k], w)) break;
      pos.push(k++);
    }
    if (pos.length === f.length) return pos;
  }
  return null;
}

/** Largo máximo del tramo donde pueden quedar repartidas las palabras de una frase. */
const MAX_TRAMO = 8;

/**
 * Las palabras de una frase que no son relleno, en cualquier orden y cerca unas de otras ("cada cuanto la
 * bujia" calza en "la bujía se cambia cada cuánto"). Pide al menos dos, para no responder por una suelta, y
 * acepta errores de tipeo solo en palabras largas ("cagá" no es "casa").
 */
export function buscarPalabrasSueltas(mensaje: string[], f: string[], relleno: ReadonlySet<string>, conocida?: (w: string) => boolean): number[] | null {
  const claves = [...new Set(f.filter((w) => !relleno.has(w)))];
  if (claves.length < 2) return null;
  const pos: number[] = [];
  const igual = (a: string, b: string) => plegar(singular(a)) === plegar(singular(b)) || (Math.min(a.length, b.length) >= 7 && parecidas(a, b, conocida));
  for (const w of claves) {
    const i = mensaje.findIndex((m, k) => !pos.includes(k) && igual(m, w));
    if (i < 0) return null;
    pos.push(i);
  }
  return Math.max(...pos) - Math.min(...pos) < MAX_TRAMO ? pos : null;
}

/** La mejor coincidencia de una lista de frases: la que más palabras cubre. */
export function mejorFrase(mensaje: string[], frases: string[][], conocida?: (w: string) => boolean): { posiciones: number[]; largo: number } | null {
  let mejor: { posiciones: number[]; largo: number } | null = null;
  for (const f of frases) {
    const p = buscarFrase(mensaje, f, conocida);
    if (p && (!mejor || p.length > mejor.largo)) mejor = { posiciones: p, largo: p.length };
  }
  return mejor;
}

/** Todas las posiciones que cubren las frases de una lista (para sacarlas antes de buscar productos). */
export function posicionesDe(mensaje: string[], frases: string[][], conocida?: (w: string) => boolean): Set<number> {
  const s = new Set<number>();
  for (const f of frases) for (const i of buscarFrase(mensaje, f, conocida) ?? []) s.add(i);
  return s;
}

/**
 * Palabras conocidas (catálogo, marcas y modelos, sinónimos, palabras clave) para corregir errores
 * de tipeo. Se arma en memoria y se rehace cuando cambia el catálogo o la configuración.
 */
export class Vocabulario {
  private readonly frecuencia = new Map<string, number>();
  private readonly porPlegado = new Map<string, string>();
  private lista: { palabra: string; plegada: string }[] = [];

  agregar(texto: string, peso = 1) {
    for (const w of tokens(texto)) this.frecuencia.set(w, (this.frecuencia.get(w) ?? 0) + peso);
  }

  /** Llamar después de agregar todo. */
  cerrar() {
    this.lista = [...this.frecuencia.keys()].map((palabra) => ({ palabra, plegada: plegar(palabra) }));
    for (const { palabra, plegada } of this.lista) {
      const ya = this.porPlegado.get(plegada);
      if (!ya || this.frecuencia.get(palabra)! > this.frecuencia.get(ya)!) this.porPlegado.set(plegada, palabra);
    }
    return this;
  }

  get tamano() {
    return this.lista.length;
  }

  /** La palabra está tal cual en el vocabulario. */
  conoce(w: string) {
    return this.frecuencia.has(w);
  }

  /**
   * La palabra del vocabulario más parecida, o la misma si ya es conocida o no hay ninguna cerca.
   * Nunca corrige palabras cortas (1–3 letras) ni las que tienen números (SKU, medidas, años).
   */
  corregir(w: string): string {
    if (this.frecuencia.has(w) || w.length <= 3 || /\d/.test(w)) return w;
    const p = plegar(w);
    const igual = this.porPlegado.get(p);
    if (igual) return igual;
    const tol = toleranciaTipeo(p.length);
    let mejor: { palabra: string; d: number; f: number } | null = null;
    for (const x of this.lista) {
      if (Math.abs(x.plegada.length - p.length) > tol || /\d/.test(x.palabra)) continue;
      const d = distancia(p, x.plegada, tol);
      if (d > tol || toleranciaTipeo(x.plegada.length) < d) continue;
      const f = this.frecuencia.get(x.palabra)!;
      if (!mejor || d < mejor.d || (d === mejor.d && f > mejor.f)) mejor = { palabra: x.palabra, d, f };
    }
    return mejor?.palabra ?? w;
  }
}

/**
 * Plantilla de respuesta: secciones {{#dato}}…{{/dato}} (si el dato está activo o no está vacío) y
 * {{^dato}}…{{/dato}} (si no), y después los datos entre llaves dobles.
 */
export function rellenar(plantilla: string, variables: Record<string, string>, banderas: Record<string, boolean> = {}): string {
  const activo = (k: string) => banderas[k] ?? !!variables[k];
  const conSecciones = plantilla.replace(/\{\{([#^])([a-zA-Z]+)\}\}([\s\S]*?)\{\{\/\2\}\}/g, (_t, tipo: string, k: string, dentro: string) =>
    (tipo === '#') === activo(k) ? dentro : '',
  );
  return aplicarVariables(conSecciones, variables).replace(/[ \t]{2,}/g, ' ').replace(/\s+([.,])/g, '$1').trim();
}
