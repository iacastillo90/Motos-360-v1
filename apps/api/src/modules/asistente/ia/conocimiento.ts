/**
 * Base de conocimiento del modo con IA (tarea 9.3): qué puede leer la IA y cómo se encuentra.
 *
 * - `documentos` arma los textos solo con lo que ya es público: productos y motos visibles, preguntas
 *   frecuentes y contenido del sitio. Clientes, pedidos, conversaciones y usuarios no entran.
 * - `sincronizar` los guarda en MongoDB cuando algo cambia. Atlas genera los vectores del campo `texto`
 *   (índice autoEmbed), así que cambiar de proveedor de IA no obliga a rehacer nada.
 * - `buscarConocimiento` junta la búsqueda por significado de Atlas con la de palabras del modo guiado, que
 *   entiende SKU, sinónimos y errores de tipeo. Sin Atlas, o si falla, queda solo la de palabras.
 */
import { createHash } from 'node:crypto';
import { compatibleCon, textoCompatibilidades, type EstadoBusquedaIa, type MotoBuscada } from '@motos360/shared';
import type { DatosAsistente } from '../datos';
import { buscar } from '../motor';
import { rellenar, tokens } from '../texto';
import { ConocimientoModel } from './ia.model';

export const INDICE_VECTORIAL = 'asistente_vectorial';
const MODELO_VECTORES = 'voyage-4';
const MAX_TEXTO = 1_500;
const ESPERA_BUSQUEDA_MS = 2_500;
/** Cada cuánto se vuelve a mirar si el índice de Atlas está listo. */
const REVISAR_INDICE_MS = 60_000;

export type TipoConocimiento = 'producto' | 'moto' | 'info';
export interface Documento {
  id: string;
  tipo: TipoConocimiento;
  /** Id del producto o de la moto. */
  ref: string;
  texto: string;
}

export function documentos(d: DatosAsistente): Map<string, Documento> {
  const docs = new Map<string, Documento>();
  const agregar = (tipo: TipoConocimiento, ref: string, partes: (string | undefined | false)[]) => {
    const texto = partes.filter(Boolean).join('\n').slice(0, MAX_TEXTO);
    if (texto) docs.set(`${tipo}:${ref}`, { id: `${tipo}:${ref}`, tipo, ref, texto });
  };
  const s = d.sitio;
  const familia = new Map(d.p.familias.map((f) => [f.id as string, f]));
  for (const p of d.p.productos) {
    const f = familia.get(p.categoria);
    agregar('producto', p.id, [
      `${p.nombre}. Marca ${p.marca}.`,
      `Categoría: ${f?.nombre ?? p.categoria}, ${f?.subcategorias.find((x) => x.slug === p.subcategoria)?.nombre ?? p.subcategoria}.`,
      p.sku && `SKU ${p.sku}.`,
      p.descripcion,
      p.specs?.map((x) => `${x.nombre}: ${x.valor}`).join('; '),
      p.compatibilidad.length > 0 && `Motos compatibles: ${textoCompatibilidades(p.compatibilidad)}.`,
    ]);
  }
  for (const m of d.p.motos) {
    agregar('moto', m.id, [
      `Moto 0 km ${m.nombre}. Marca ${m.marca}, modelo ${m.modelo}, año ${m.anio}, tipo ${m.tipo}.`,
      `Cilindrada: ${m.cilindrada} cc. Potencia: ${m.potencia}. Peso: ${m.peso}. Freno: ${m.freno}.`,
      m.descripcion,
    ]);
  }
  const texto = (t: string) => rellenar(t, d.variables, d.banderas);
  // Las que derivan existen porque el sitio no tiene el dato: no son una respuesta
  for (const q of d.p.preguntas) if (!q.derivar) agregar('info', `faq-${q.id}`, [q.titulo, texto(q.respuesta)]);
  s.legales.cambios.forEach((x, i) => agregar('info', `cambios-${i}`, [`Cambios, devoluciones y garantía: ${texto(x.titulo)}`, ...x.parrafos.map(texto)]));
  agregar('info', 'empresa', [`Sobre ${s.marca.nombreCompleto}`, texto(s.nosotros.mision), texto(s.nosotros.vision), ...s.nosotros.valores.map((v) => `${v.titulo}: ${texto(v.texto)}`)]);
  return docs;
}

/** "domingos" encuentra "domingo". */
const raiz = (w: string) => (w.length >= 5 && w.endsWith('s') ? w.slice(0, -1) : w);
const huella = (t: string) => createHash('sha256').update(t).digest('base64url').slice(0, 22);

let armado: { p: unknown; sitio: string; docs: Map<string, Documento> } | null = null;
let guardado = '';
let enCurso: Promise<void> | null = null;
let indice: { estado: EstadoBusquedaIa; en: number } | null = null;

/** Para las pruebas: olvida lo que hay en memoria. */
export function olvidarConocimiento() {
  armado = null;
  guardado = '';
  enCurso = null;
  indice = null;
}

/** Documentos vigentes: se rearman cuando cambia el catálogo (cargarDatos entrega otro `p`) o el sitio. */
export function documentosVigentes(d: DatosAsistente) {
  const sitio = JSON.stringify([d.variables, d.banderas]);
  if (!armado || armado.p !== d.p || armado.sitio !== sitio) armado = { p: d.p, sitio, docs: documentos(d) };
  return armado.docs;
}

/** Deja en MongoDB los mismos documentos, escribiendo solo los que cambiaron (cada cambio rehace un vector). */
export async function sincronizar(docs: Map<string, Documento>): Promise<void> {
  if (enCurso) return enCurso;
  const huellas = new Map([...docs.values()].map((x) => [x.id, huella(x.texto)]));
  const total = huella([...huellas].flat().join('|'));
  if (total === guardado) return;
  enCurso = (async () => {
    const antes = new Map((await ConocimientoModel.find({}, { huella: 1 }).lean()).map((x) => [x._id, x.huella]));
    const cambios = [...docs.values()].filter((x) => antes.get(x.id) !== huellas.get(x.id));
    if (cambios.length) {
      await ConocimientoModel.bulkWrite(
        cambios.map((x) => ({ updateOne: { filter: { _id: x.id }, update: { $set: { texto: x.texto, huella: huellas.get(x.id)! } }, upsert: true } })),
        { ordered: false },
      );
    }
    const sobran = [...antes.keys()].filter((id) => !docs.has(id));
    if (sobran.length) await ConocimientoModel.deleteMany({ _id: { $in: sobran } });
    guardado = total;
  })().finally(() => {
    enCurso = null;
  });
  return enCurso;
}

/** Revisa el índice de Atlas y lo crea si falta. Fuera de Atlas responde "palabras". */
export async function estadoIndice(revisarYa = false): Promise<EstadoBusquedaIa> {
  if (!revisarYa && indice && Date.now() - indice.en < REVISAR_INDICE_MS) return indice.estado;
  let estado: EstadoBusquedaIa = 'palabras';
  try {
    await ConocimientoModel.createCollection();
    const [actual] = (await ConocimientoModel.collection.listSearchIndexes(INDICE_VECTORIAL).toArray()) as { queryable?: boolean }[];
    if (!actual) {
      await ConocimientoModel.collection.createSearchIndex({
        name: INDICE_VECTORIAL,
        type: 'vectorSearch',
        definition: { fields: [{ type: 'autoEmbed', modality: 'text', path: 'texto', model: MODELO_VECTORES }] },
      });
    }
    estado = actual?.queryable ? 'vectorial' : 'preparando';
  } catch {
    // MongoDB sin búsqueda vectorial (la base local) o usuario sin permiso para crear el índice
  }
  indice = { estado, en: Date.now() };
  return estado;
}

async function porSignificado(consulta: string): Promise<string[]> {
  if ((await estadoIndice()) !== 'vectorial') return [];
  try {
    const r = await ConocimientoModel.aggregate<{ _id: string }>(
      [{ $vectorSearch: { index: INDICE_VECTORIAL, path: 'texto', query: consulta, numCandidates: 200, limit: 12 } }, { $project: { _id: 1 } }] as never,
      { maxTimeMS: ESPERA_BUSQUEDA_MS },
    );
    return r.map((x) => x._id);
  } catch {
    // Límite de Atlas o corte: esta respuesta sale con la búsqueda por palabras
    return [];
  }
}

/** Por palabras: productos con el buscador del modo guiado; motos e información, por palabras en común. */
function porPalabras(consulta: string, d: DatosAsistente, docs: Map<string, Documento>, moto?: MotoBuscada): string[] {
  const todas = tokens(consulta);
  const palabras = todas.filter((w) => !d.p.relleno.has(w)).map(raiz);
  const productos = todas.length ? (buscar(todas, d)?.lista ?? []) : [];
  // Con moto conocida, primero los que tienen la compatibilidad cargada para ella
  const orden = moto ? [...productos].sort((a, b) => Number(sirve(b, moto)) - Number(sirve(a, moto))) : productos;
  // Las palabras con que el dueño dice que se hace cada pregunta: "a qué hora abren" no aparece en la respuesta
  const claves = new Map(d.p.preguntas.map((q) => [`info:faq-${q.id}`, q.palabras.join(' ')]));
  const otros = [...docs.values()]
    .filter((x) => x.tipo !== 'producto')
    .map((x) => {
      const suyas = new Set(tokens(`${x.texto} ${claves.get(x.id) ?? ''}`).map(raiz));
      return { id: x.id, n: palabras.filter((w) => suyas.has(w)).length };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  const ids: string[] = [];
  for (let i = 0; i < 8; i++) {
    if (orden[i]) ids.push(`producto:${orden[i].id}`);
    if (otros[i]) ids.push(otros[i].id);
  }
  return ids;
}

const sirve = (p: DatosAsistente['p']['productos'][number], m: MotoBuscada) => p.compatibilidad.length > 0 && compatibleCon(p, m);

export interface Pistas {
  /** Lo que mostraría el modo guiado para el mismo texto. */
  guiado?: string[];
  /** Lo último que se le mostró al cliente. Pesa menos: sirve para "¿y ese cuánto vale?", no para una pregunta nueva. */
  vistos?: string[];
  /** La pregunta previa, cuando la de ahora es muy corta para entenderse sola ("¿y para la CB190R?"). */
  anterior?: string;
}

/**
 * Los documentos más útiles para la consulta: junta las búsquedas por posición (reciprocal rank fusion).
 */
export async function buscarConocimiento(consulta: string, d: DatosAsistente, moto?: MotoBuscada, { guiado = [], vistos = [], anterior = '' }: Pistas = {}): Promise<Documento[]> {
  const docs = documentosVigentes(d);
  // Lo recién publicado se encuentra igual por palabras: no hace falta esperar a que se guarde
  void sincronizar(docs).catch(() => {});
  const puntos = new Map<string, number>();
  const listas: [string[], number][] = [
    [await porSignificado(`${anterior} ${consulta}`.trim()), 1],
    [porPalabras(consulta, d, docs, moto), 1],
    [anterior ? porPalabras(anterior, d, docs, moto) : [], 0.8],
    [guiado, 1],
    [vistos, 0.7],
  ];
  for (const [lista, peso] of listas) lista.forEach((id, i) => puntos.set(id, (puntos.get(id) ?? 0) + peso / (20 + i)));
  const topes: Record<TipoConocimiento, number> = { producto: 6, moto: 4, info: 4 };
  // Un documento que ya no está publicado no pasa, aunque su vector siga en la base
  return [...puntos]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => docs.get(id))
    .filter((x) => x !== undefined)
    .filter((x) => topes[x.tipo]-- > 0);
}
