/**
 * Lo que el motor necesita para responder: contenido del sitio, configuración del asistente y
 * catálogo publicado, más el vocabulario y las frases ya preparadas.
 *
 * El catálogo y el vocabulario quedan en memoria (hallazgo M10 de docs/AUDITORIA-SEGURIDAD.md) y se
 * rehacen cuando cambia el catálogo (ultimoCambio), el sitio o la configuración, o a los 30 segundos
 * (el stock publicado también cambia con las ventas y el margen de la 2.5).
 */
import {
  asistenteConfigSchema, asistenteDelSitio, claveMoto, formatearPesos, mismaMoto, motosConRepuestos, variablesDe, type AsistenteSitio, type ConfigAsistente, type Familia,
  type Moto, type PreguntaFrecuente, type Producto, type Sitio,
} from '@motos360/shared';
import { listarFamilias, listarMotos, listarProductos, normalizarBusqueda, textoBuscable, ultimoCambio } from '../catalogo/catalogo.service';
import { datosSitio, type Contexto } from '../agentes/mcp.service';
import { obtenerSitio } from '../sitio/sitio.service';
import { AsistenteConfigModel } from './asistente.model';
import { frase, normalizar, singular, tokens, Vocabulario } from './texto';

const VIGENCIA_MS = 30_000;

export interface ModeloBuscador {
  marca: string;
  modelo: string;
  /** Modelo normalizado y sin espacios: "CB 190R" → "cb190r". */
  junto: string;
  anios: number[];
}

export interface Preparado {
  productos: Producto[];
  motos: Moto[];
  familias: Familia[];
  buscable: Map<string, string>;
  /** Solo nombre, marca y subcategoría (búsqueda estricta, para lo que sobra de una pregunta frecuente). */
  nombres: Map<string, string>;
  /** Qué es cada producto (primera palabra del nombre y subcategoría, en singular): "casco", "tablero", "bateria". */
  nucleos: Set<string>;
  /** Piezas que la tienda conoce aunque hoy no tenga ninguna publicada (subcategorías y sinónimos): "neumatico", "tablero". */
  piezas: Set<string>;
  vocab: Vocabulario;
  relleno: Set<string>;
  sinonimos: { variante: string[]; termino: string[] }[];
  palabras: Record<keyof ConfigAsistente['palabras'], string[][]>;
  preguntas: (PreguntaFrecuente & { frases: string[][] })[];
  fuera: { id: string; frases: string[][]; respuesta: string }[];
  marcasBuscador: { marca: string; tokens: string[] }[];
  modelosBuscador: ModeloBuscador[];
  /** Motos a la venta: claves para reconocerlas en el texto (marca, modelo). */
  clavesMotos: { moto: Moto; claves: string[] }[];
}

export interface DatosAsistente {
  sitio: Sitio;
  asistente: AsistenteSitio;
  config: ConfigAsistente;
  variables: Record<string, string>;
  banderas: Record<string, boolean>;
  enlaces: ReturnType<typeof datosSitio>;
  /** Número de WhatsApp al que se deriva (sitio.asistente.whatsappDerivacion o el primero del contacto). */
  whatsapp: string;
  p: Preparado;
}

let cache: { clave: string; en: number; p: Preparado } | null = null;

/** Para las pruebas: olvida el catálogo en memoria. */
export const olvidarCache = () => {
  cache = null;
};

export async function leerConfig(): Promise<{ config: ConfigAsistente; actualizado: string | null }> {
  const d = await AsistenteConfigModel.findById('principal').lean();
  const r = asistenteConfigSchema.safeParse(d?.contenido ?? {});
  // Un documento que ya no valida (por ejemplo, de una versión anterior) no deja al asistente sin responder
  return { config: r.success ? r.data : asistenteConfigSchema.parse({}), actualizado: d?.updatedAt?.toISOString() ?? null };
}

export async function guardarConfig(contenido: ConfigAsistente, editadoPor?: string) {
  const limpio = asistenteConfigSchema.parse(contenido);
  await AsistenteConfigModel.updateOne({ _id: 'principal' }, { $set: { contenido: limpio, editadoPor } }, { upsert: true });
  olvidarCache();
  return leerConfig();
}

/** Datos del sitio que se pueden usar en las plantillas (los de VARIABLES_TEXTO más VARIABLES_ASISTENTE). */
export function variablesAsistente(s: Sitio, a: AsistenteSitio, c: ConfigAsistente) {
  const base = variablesDe(s);
  const cambios = s.legales.cambios[0]?.parrafos[0] ?? '';
  const variables: Record<string, string> = {
    ...base,
    costoRM: formatearPesos(s.tienda.costoRM),
    costoRegiones: s.tienda.regionesPorPagar ? c.frases.regionesPorPagar : formatearPesos(s.tienda.costoRegiones),
    mediosPago: s.mediosPago.join(', '),
    despachoTexto: s.comercial.despacho,
    mayoristas: s.inicio.mayoristas.map((m) => m.titulo.toLowerCase()).join(', '),
    mision: s.nosotros.mision,
    marcas: s.marcas.map((m) => m.nombre).join(', '),
    instagram: s.contacto.instagramTexto,
    horasParaPagar: String(s.tienda.horasParaPagar),
    feriados: a.feriados,
    horarioHumano: a.horarioHumano,
  };
  variables.cambios = cambios.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (t, k: string) => variables[k] ?? t);
  const banderas = {
    ventaEnLinea: s.tienda.ventaEnLinea,
    retiroEnLocal: s.tienda.retiroEnLocal,
    regionesPorPagar: s.tienda.regionesPorPagar,
    hayEnvioGratis: s.comercial.envioGratisMinimo > 0,
  };
  return { variables, banderas };
}

function preparar(s: Sitio, c: ConfigAsistente, productos: Producto[], motos: Moto[], familias: Familia[]): Preparado {
  const vocab = new Vocabulario();
  const buscable = new Map<string, string>();
  const nombres = new Map<string, string>();
  const nucleos = new Set<string>();
  // Además del texto del buscador, las medidas y viscosidades sin guion ("10w-40" también como "10w40")
  const conJuntos = (texto: string) => {
    const junto = texto.match(/\b[a-z0-9]+(?:[-/.][a-z0-9]+)+\b/g)?.map((x) => x.replace(/[-/.]/g, '')) ?? [];
    return junto.length ? `${texto} ${junto.join(' ')}` : texto;
  };
  for (const p of productos) {
    buscable.set(p.id, conJuntos(textoBuscable(p)));
    nombres.set(p.id, conJuntos(normalizarBusqueda(`${p.nombre} ${p.marca} ${p.subcategoria}`)));
    vocab.agregar(`${p.nombre} ${p.marca} ${p.subcategoria.replace(/-/g, ' ')}`, 3);
    vocab.agregar(p.descripcion ?? '', 1);
    for (const w of [tokens(p.nombre)[0] ?? '', ...(p.subcategoria === 'general' ? [] : p.subcategoria.split('-'))]) if (/^[a-z]{3,}$/.test(w)) nucleos.add(singular(w));
  }
  for (const f of familias) {
    vocab.agregar(f.nombre, 2);
    for (const sc of f.subcategorias) vocab.agregar(sc.nombre, 2);
  }
  for (const m of motos) vocab.agregar(`${m.nombre} ${m.marca} ${m.modelo} ${m.tipo}`, 2);
  // Además de las motos del buscador, las que ya tienen repuestos confirmados (2.3)
  const confirmadas = motosConRepuestos(productos)
    .map((b) => ({ marca: b.marca, modelos: b.modelos.filter((m) => !s.buscador.some((x) => x.modelos.some((y) => mismaMoto({ marca: x.marca, modelo: y.modelo }, { marca: b.marca, modelo: m.modelo })))) }));
  for (const b of s.buscador) {
    vocab.agregar(b.marca, 3);
    for (const m of b.modelos) vocab.agregar(m.modelo, 2);
  }
  for (const b of confirmadas) {
    vocab.agregar(b.marca, 3);
    for (const m of b.modelos) vocab.agregar(m.modelo, 2);
  }
  for (const x of c.sinonimos) {
    vocab.agregar(x.termino, 2);
    for (const v of x.variantes) vocab.agregar(v, 1);
  }
  for (const lista of Object.values(c.palabras)) for (const w of lista) vocab.agregar(w, 1);
  for (const q of c.preguntas) for (const w of q.palabras) vocab.agregar(w, 1);
  for (const q of c.fueraDeAlcance) for (const w of q.palabras) vocab.agregar(w, 1);
  for (const w of c.relleno) vocab.agregar(w, 1);
  vocab.cerrar();

  const frases = (l: string[]) => l.map(frase).filter((f) => f.length > 0);
  const palabras = Object.fromEntries(Object.entries(c.palabras).map(([k, l]) => [k, frases(l)])) as Preparado['palabras'];
  return {
    productos,
    motos,
    familias,
    buscable,
    nombres,
    nucleos,
    piezas: new Set([...familias.flatMap((f) => f.subcategorias.map((s) => tokens(s.nombre)[0] ?? '')), ...c.sinonimos.map((x) => tokens(x.termino)[0] ?? '')].filter((w) => w.length >= 5).map(singular)),
    vocab,
    relleno: new Set(c.relleno.flatMap(tokens)),
    sinonimos: c.sinonimos
      .flatMap((x) => x.variantes.map((v) => ({ variante: frase(v), termino: frase(x.termino) })))
      .filter((x) => x.variante.length > 0)
      .sort((a, b) => b.variante.length - a.variante.length),
    palabras,
    preguntas: c.preguntas.map((q) => ({ ...q, frases: frases(q.palabras) })),
    fuera: c.fueraDeAlcance.map((q) => ({ id: q.id, frases: frases(q.palabras), respuesta: q.respuesta })),
    marcasBuscador: [...s.buscador, ...confirmadas.filter((b) => !s.buscador.some((x) => claveMoto(x.marca) === claveMoto(b.marca)))].map((b) => ({ marca: b.marca, tokens: frase(b.marca) })),
    modelosBuscador: [
      ...s.buscador.flatMap((b) => b.modelos.map((m) => ({ marca: b.marca, modelo: m.modelo, junto: normalizar(m.modelo).replace(/ /g, ''), anios: m.anios }))),
      ...confirmadas.flatMap((b) => b.modelos.map((m) => ({ marca: b.marca, modelo: m.modelo, junto: normalizar(m.modelo).replace(/ /g, ''), anios: [] }))),
    ],
    clavesMotos: motos.map((m) => ({ moto: m, claves: [normalizar(m.modelo).replace(/ /g, ''), normalizar(m.marca).replace(/ /g, '')] })),
  };
}

export async function cargarDatos(ctx: Contexto): Promise<DatosAsistente> {
  const [{ contenido: sitio, actualizado }, { config, actualizado: configEn }, cambio] = await Promise.all([obtenerSitio(), leerConfig(), ultimoCambio()]);
  const clave = `${cambio}|${actualizado}|${configEn}`;
  if (!cache || cache.clave !== clave || Date.now() - cache.en > VIGENCIA_MS) {
    const [productos, motos, familias] = await Promise.all([listarProductos(), listarMotos(), listarFamilias()]);
    cache = { clave, en: Date.now(), p: preparar(sitio, config, productos, motos, familias) };
  }
  const asistente = asistenteDelSitio(sitio);
  const { variables, banderas } = variablesAsistente(sitio, asistente, config);
  const numeros = sitio.contacto.whatsapps.map((w) => w.numero);
  const whatsapp = numeros.includes(asistente.whatsappDerivacion) ? asistente.whatsappDerivacion : (numeros[0] ?? '');
  return { sitio, asistente, config, variables, banderas, enlaces: datosSitio(sitio, ctx), whatsapp, p: cache.p };
}
