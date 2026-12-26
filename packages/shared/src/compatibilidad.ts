/**
 * Compatibilidad de un producto con una moto (marca, modelo, cilindrada y años). Una sola regla para la
 * tienda, la API, el asistente y el servidor MCP. Aquí también está cómo se escribe en el Excel.
 */
import type { Compatibilidad, Producto } from './tipos';

/** Moto que busca el cliente: la marca siempre; modelo, cilindrada y año si los dio. */
export interface MotoBuscada {
  marca: string;
  modelo?: string;
  anio?: number;
  cilindrada?: number;
}

type ConCompatibilidad = Pick<Producto, 'compatibilidad'>;

/** "CB 190R", "cb-190r" y "CB190R" son el mismo modelo; "CB190" y "CB190R" no. */
export const claveMoto = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const mismaMoto = (a: Pick<Compatibilidad, 'marca' | 'modelo'>, b: Pick<Compatibilidad, 'marca' | 'modelo'>) =>
  claveMoto(a.marca) === claveMoto(b.marca) && claveMoto(a.modelo) === claveMoto(b.modelo);

export const mismaCompatibilidad = (a: Compatibilidad, b: Compatibilidad) =>
  mismaMoto(a, b) && a.cilindrada === b.cilindrada && a.anioDesde === b.anioDesde && a.anioHasta === b.anioHasta;

/**
 * Sin años = todos los años del modelo. Sin cilindrada, calza solo si el cliente dio el modelo: con
 * "Honda de 125 cc" no se puede afirmar que sirva una pieza que no dice de qué cilindrada es.
 */
export const coincideCompatibilidad = (c: Compatibilidad, m: MotoBuscada) =>
  claveMoto(c.marca) === claveMoto(m.marca) &&
  (!m.modelo || claveMoto(c.modelo) === claveMoto(m.modelo)) &&
  (!m.cilindrada || (c.cilindrada == null ? !!m.modelo : c.cilindrada === m.cilindrada)) &&
  (!m.anio || ((c.anioDesde ?? -Infinity) <= m.anio && m.anio <= (c.anioHasta ?? Infinity)));

/** El producto tiene cargada al menos una moto compatible. */
export const tieneCompatibilidad = (p: ConCompatibilidad) => p.compatibilidad.length > 0;

export const compatibleCon = (p: ConCompatibilidad, m: MotoBuscada) => p.compatibilidad.some((c) => coincideCompatibilidad(c, m));

/**
 * Se puede decir "sirve para tu moto" sin más preguntas: el cliente dio el modelo y, si la pieza es
 * solo para algunos años, también el año. Con menos datos calza en la búsqueda, pero falta confirmar.
 */
export const compatibilidadSegura = (p: ConCompatibilidad, m: MotoBuscada) =>
  !!m.modelo && p.compatibilidad.some((c) => coincideCompatibilidad(c, m) && (!!m.anio || (c.anioDesde == null && c.anioHasta == null)));

export const textoMoto = (m: MotoBuscada) => [m.marca, m.modelo, m.cilindrada && !m.modelo ? `${m.cilindrada} cc` : '', m.anio].filter(Boolean).join(' ');

/* ---------- Dirección del filtro: ?moto=Marca|Modelo|Año|Cilindrada ---------- */

const enteroEntre = (s: string | undefined, min: number, max: number) => {
  const n = Number(s);
  return s && Number.isInteger(n) && n >= min && n <= max ? n : undefined;
};

export function leerMotoParam(valor: string | null | undefined): MotoBuscada | null {
  const [marca = '', modelo = '', anio, cilindrada] = (valor ?? '').split('|').map((x) => x.trim().slice(0, 60));
  if (!marca) return null;
  const a = enteroEntre(anio, 1950, 2100);
  const cc = enteroEntre(cilindrada, 1, 3000);
  return { marca, ...(modelo ? { modelo } : {}), ...(a ? { anio: a } : {}), ...(cc ? { cilindrada: cc } : {}) };
}

export const escribirMotoParam = (m: MotoBuscada) => [m.marca, m.modelo ?? '', m.anio ?? '', m.cilindrada ?? ''].join('|').replace(/\|+$/, '');

/* ---------- Opciones del filtro ---------- */

export interface ModeloConRepuestos {
  modelo: string;
  cilindradas: number[];
}
export interface MarcaConRepuestos {
  marca: string;
  modelos: ModeloConRepuestos[];
}

const enOrden = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true });

/** Marcas y modelos que tienen al menos un producto confirmado: así el filtro nunca ofrece una moto sin nada cargado. */
export function motosConRepuestos(productos: ConCompatibilidad[]): MarcaConRepuestos[] {
  const marcas = new Map<string, { marca: string; modelos: Map<string, { modelo: string; cc: Set<number> }> }>();
  for (const c of productos.flatMap((p) => p.compatibilidad)) {
    const marca = marcas.get(claveMoto(c.marca)) ?? { marca: c.marca, modelos: new Map() };
    marcas.set(claveMoto(c.marca), marca);
    const modelo = marca.modelos.get(claveMoto(c.modelo)) ?? { modelo: c.modelo, cc: new Set<number>() };
    marca.modelos.set(claveMoto(c.modelo), modelo);
    if (c.cilindrada != null) modelo.cc.add(c.cilindrada);
  }
  return [...marcas.values()]
    .map((m) => ({ marca: m.marca, modelos: [...m.modelos.values()].map((x) => ({ modelo: x.modelo, cilindradas: [...x.cc].sort((a, b) => a - b) })).sort((a, b) => enOrden(a.modelo, b.modelo)) }))
    .sort((a, b) => enOrden(a.marca, b.marca));
}

/* ---------- Texto del Excel: "Honda CG125 (125 cc, 1990-2005); Yamaha FZ16" ---------- */

/** Marcas que se reconocen al leer el Excel. Las que ya usa el catálogo se suman solas. */
export const MARCAS_MOTO = [
  'Aprilia', 'Bajaj', 'Benelli', 'Beta', 'BMW', 'Bultaco', 'Can-Am', 'CFMoto', 'Daelim', 'Ducati', 'Euromot', 'GasGas', 'Gilera', 'Guerrero', 'Harley-Davidson', 'Haojue', 'Hero',
  'Honda', 'Husqvarna', 'Hyosung', 'Indian', 'Italika', 'Jawa', 'Kawasaki', 'Keeway', 'KTM', 'Kymco', 'Lifan', 'Loncin', 'Motorrad', 'MV Agusta', 'Peugeot', 'Piaggio', 'Polaris',
  'QJ Motor', 'Royal Enfield', 'Sherco', 'Suzuki', 'SYM', 'Takasaki', 'Triumph', 'TVS', 'UM', 'Vespa', 'Voge', 'Yamaha', 'Zanella', 'Zongshen', 'Zontes',
];

const textoAnios = (c: Compatibilidad) =>
  c.anioDesde != null && c.anioHasta != null ? (c.anioDesde === c.anioHasta ? `${c.anioDesde}` : `${c.anioDesde}-${c.anioHasta}`)
    : c.anioDesde != null ? `desde ${c.anioDesde}` : c.anioHasta != null ? `hasta ${c.anioHasta}` : '';

export function textoCompatibilidad(c: Compatibilidad): string {
  const datos = [c.cilindrada != null ? `${c.cilindrada} cc` : '', textoAnios(c)].filter(Boolean).join(', ');
  return `${c.marca} ${c.modelo}${datos ? ` (${datos})` : ''}`;
}
export const textoCompatibilidades = (lista: Compatibilidad[]) => lista.map(textoCompatibilidad).join('; ');

const EJEMPLO = 'Ejemplo: Honda CG125 (125 cc, 1990-2005); Yamaha FZ16';

function leerUna(texto: string, marcas: string[]): Compatibilidad | string {
  const partes = /^([^()]+?)\s*(?:\(([^()]*)\))?$/.exec(texto);
  const cita = `"${texto.slice(0, 60)}"`;
  if (!partes) return `no se entiende ${cita}. ${EJEMPLO}`;
  const [, nombre, datos = ''] = partes;
  // La marca más larga que calza al comienzo: puede tener más de una palabra (Royal Enfield)
  const palabras = nombre.trim().split(/\s+/);
  let marca: string | undefined;
  let modelo = '';
  for (let n = Math.min(3, palabras.length); n >= 1 && !marca; n--) {
    marca = marcas.find((m) => claveMoto(m) === claveMoto(palabras.slice(0, n).join(' ')));
    modelo = palabras.slice(n).join(' ');
  }
  if (!marca) return `en ${cita} no se reconoce la marca. Escribe la marca y el modelo, separando cada moto con punto y coma. ${EJEMPLO}`;
  if (!claveMoto(modelo)) return `en ${cita} falta el modelo`;
  // Dos motos sin separar quedarían como un modelo que nadie va a encontrar
  if (/[,/]/.test(modelo) || modelo.split(' ').some((w) => MARCAS_MOTO.some((m) => m.length > 2 && claveMoto(m) === claveMoto(w)))) {
    return `en ${cita} hay más de una moto. Sepáralas con punto y coma y repite la marca. ${EJEMPLO}`;
  }
  if (modelo.length > 60) return `en ${cita} el modelo es muy largo (máximo 60 caracteres)`;
  if (/\b(19|20)\d\d\s*(?:-|–|a|al)\s*((19|20)\d\d)?$/i.test(modelo) || /\s(19[5-9]\d|20[0-3]\d)$/.test(modelo) || /\d\s*cc$/i.test(modelo)) {
    return `en ${cita} escribe los años y la cilindrada entre paréntesis. ${EJEMPLO}`;
  }
  const c: Compatibilidad = { marca, modelo };
  for (const d of datos.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)) {
    const cc = /^(\d{2,4})\s*cc$/.exec(d);
    const rango = /^(\d{4})(?:\s*[-–]\s*(\d{4}))?$/.exec(d);
    const abierto = /^(desde|hasta)\s+(\d{4})$/.exec(d);
    if (cc && c.cilindrada == null) c.cilindrada = Number(cc[1]);
    else if ((rango || abierto) && c.anioDesde == null && c.anioHasta == null) {
      if (rango) [c.anioDesde, c.anioHasta] = [Number(rango[1]), Number(rango[2] ?? rango[1])];
      else c[abierto![1] === 'desde' ? 'anioDesde' : 'anioHasta'] = Number(abierto![2]);
    } else return `en ${cita} no se entiende "${d.slice(0, 30)}". ${EJEMPLO}`;
  }
  if (c.cilindrada != null && c.cilindrada > 3000) return `en ${cita} la cilindrada no es válida`;
  if ([c.anioDesde, c.anioHasta].some((a) => a != null && (a < 1950 || a > 2100))) return `en ${cita} el año no es válido`;
  if (c.anioDesde != null && c.anioHasta != null && c.anioDesde > c.anioHasta) return `en ${cita} el primer año debe ser menor que el último`;
  return c;
}

export const MAX_COMPATIBLES = 200;

/** Lee las motos de una celda. Si algo no se entiende, lo dice en `errores` en vez de adivinar. */
export function leerCompatibilidades(texto: string, marcasExtra: string[] = []): { lista: Compatibilidad[]; errores: string[] } {
  const marcas = [...MARCAS_MOTO, ...marcasExtra];
  const lista: Compatibilidad[] = [];
  const errores: string[] = [];
  for (const t of texto.split(/[;\n]/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean)) {
    const c = leerUna(t, marcas);
    if (typeof c === 'string') errores.push(c);
    else if (!lista.some((x) => mismaCompatibilidad(x, c))) lista.push(c);
  }
  if (lista.length > MAX_COMPATIBLES) errores.push(`máximo ${MAX_COMPATIBLES} motos por producto`);
  return { lista, errores };
}

/* ---------- Carga en grupo desde el panel ---------- */

/** Moto que el nombre del producto parece indicar. Es solo una propuesta: nada se publica hasta que el dueño la confirma. */
export interface SugerenciaMoto {
  /** Producto (su dirección). */
  id: string;
  moto: Compatibilidad;
  /** Por qué hay que mirarla con más cuidado (años en el nombre, más de una moto...). */
  avisos: string[];
}

export interface ResultadoCompatibilidad {
  /** Productos que cambiaron. Los que ya tenían esa moto (o no la tenían, al quitar) no vienen. */
  cambiados: string[];
}
