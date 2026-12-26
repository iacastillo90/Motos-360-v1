/**
 * Lee y escribe planillas .xlsx sencillas: valores y poco más (sin fórmulas, gráficos ni imágenes).
 * Un .xlsx es un ZIP con XML adentro: fflate abre el ZIP y saxen lee el XML.
 *
 * El tamaño descomprimido se limita antes de abrir: un ZIP chico puede traer gigabytes adentro.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { Parser } from 'saxen';

export type Celda = string | number | boolean | null;
export interface Fila {
  /** Número de fila tal como se ve en Excel (parte en 1). */
  numero: number;
  celdas: Celda[];
}
export interface Hoja {
  nombre: string;
  filas: Fila[];
}

export class ErrorPlanilla extends Error {}

const MAX_DESCOMPRIMIDO = 60 * 1024 * 1024;
const MAX_COLUMNAS = 200;
const DANADO = 'No pudimos leer el archivo. Ábrelo en Excel y guárdalo de nuevo como .xlsx';

/* ---------- Leer ---------- */

interface Lector {
  abre?: (etiqueta: string, atributos: () => Record<string, string>) => void;
  cierra?: (etiqueta: string) => void;
  texto?: (t: string) => void;
}

/** Recorre el XML. Las etiquetas llegan sin prefijo: algunos sistemas escriben <x:row> en vez de <row>. */
function recorrer(xml: string, l: Lector) {
  const local = (n: string) => n.slice(n.indexOf(':') + 1);
  const p = new Parser();
  p.on('openTag', (n, atributos, decodificar) =>
    l.abre?.(local(n), () => Object.fromEntries(Object.entries(atributos()).map(([k, v]) => [k, decodificar(v)]))),
  );
  p.on('closeTag', (n) => l.cierra?.(local(n)));
  p.on('text', (t, decodificar) => l.texto?.(decodificar(t)));
  p.on('cdata', (t) => l.texto?.(t));
  p.on('error', (err) => {
    throw err;
  });
  const err = p.parse(xml);
  if (err) throw err;
}

/** "AB12" → 27 (columna contando desde 0). */
export function indiceColumna(ref: string) {
  let n = 0;
  for (const c of ref) {
    const v = c.charCodeAt(0) - 64;
    if (v < 1 || v > 26) break;
    n = n * 26 + v;
  }
  return n - 1;
}

function leerTextos(xml: string): string[] {
  const textos: string[] = [];
  let actual = '';
  let enTexto = false;
  let fonetico = false;
  recorrer(xml, {
    abre: (e) => {
      if (e === 'si') actual = '';
      else if (e === 'rPh') fonetico = true;
      else if (e === 't') enTexto = !fonetico;
    },
    cierra: (e) => {
      if (e === 'si') textos.push(actual);
      else if (e === 'rPh') fonetico = false;
      else if (e === 't') enTexto = false;
    },
    texto: (t) => {
      if (enTexto) actual += t;
    },
  });
  return textos;
}

function valorCelda(tipo: string, v: string, textos: string[]): Celda {
  if (tipo === 's') return textos[Number(v)] ?? '';
  if (tipo === 'inlineStr' || tipo === 'str' || tipo === 'e' || tipo === 'd') return v;
  if (v.trim() === '') return null;
  if (tipo === 'b') return v.trim() === '1';
  const n = Number(v);
  return Number.isFinite(n) ? n : v;
}

function leerFilas(xml: string, textos: string[], maxFilas: number): Fila[] {
  const filas: Fila[] = [];
  let numero = 0;
  let celdas: Celda[] = [];
  let columna = -1;
  let tipo = 'n';
  let valor = '';
  let leyendo = false;
  recorrer(xml, {
    abre: (e, atributos) => {
      if (e === 'row') {
        numero = Number(atributos().r) || numero + 1;
        celdas = [];
        columna = -1;
      } else if (e === 'c') {
        const a = atributos();
        columna = a.r ? indiceColumna(a.r) : columna + 1;
        tipo = a.t ?? 'n';
        valor = '';
      } else if (e === 'v' || e === 't') leyendo = true;
    },
    cierra: (e) => {
      if (e === 'v' || e === 't') leyendo = false;
      else if (e === 'c') {
        if (columna >= 0 && columna < MAX_COLUMNAS) {
          while (celdas.length < columna) celdas.push(null);
          celdas[columna] = valorCelda(tipo, valor, textos);
        }
      } else if (e === 'row' && celdas.some((c) => c !== null && c !== '')) {
        if (filas.length >= maxFilas) throw new ErrorPlanilla(`El archivo tiene más de ${maxFilas.toLocaleString('es-CL')} filas. Divídelo en partes.`);
        filas.push({ numero, celdas });
      }
    },
    texto: (t) => {
      if (leyendo) valor += t;
    },
  });
  return filas;
}

/** Hojas del libro en su orden, con las filas que tienen algún valor. */
export function leerXlsx(datos: Uint8Array, maxFilas: number): Hoja[] {
  try {
    let total = 0;
    const zip = unzipSync(datos, {
      filter: (f) => {
        if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/i.test(f.name)) return false;
        total += f.originalSize;
        if (total > MAX_DESCOMPRIMIDO) throw new ErrorPlanilla('El archivo es demasiado grande. Divídelo en partes.');
        return true;
      },
    });
    const partes = new Map(Object.entries(zip).map(([n, d]) => [n.toLowerCase(), d]));
    const parte = (n: string) => {
      const d = partes.get(n.toLowerCase());
      return d ? strFromU8(d) : undefined;
    };
    const libro = parte('xl/workbook.xml');
    const relaciones = parte('xl/_rels/workbook.xml.rels');
    if (!libro || !relaciones) throw new ErrorPlanilla(DANADO);

    const destinos = new Map<string, string>();
    recorrer(relaciones, {
      abre: (e, atributos) => {
        if (e !== 'Relationship') return;
        const a = atributos();
        destinos.set(a.Id, a.Target.startsWith('/') ? a.Target.slice(1) : `xl/${a.Target}`);
      },
    });
    const lista: { nombre: string; ruta: string }[] = [];
    recorrer(libro, {
      abre: (e, atributos) => {
        if (e !== 'sheet') return;
        const a = atributos();
        const id = Object.entries(a).find(([k]) => k.endsWith(':id'))?.[1] ?? '';
        lista.push({ nombre: a.name ?? '', ruta: destinos.get(id) ?? '' });
      },
    });
    const xmlTextos = parte('xl/sharedStrings.xml');
    const textos = xmlTextos ? leerTextos(xmlTextos) : [];
    return lista.flatMap(({ nombre, ruta }) => {
      const xml = parte(ruta);
      return xml ? [{ nombre, filas: leerFilas(xml, textos, maxFilas) }] : [];
    });
  } catch (err) {
    if (err instanceof ErrorPlanilla) throw err;
    throw new ErrorPlanilla(DANADO);
  }
}

/* ---------- Escribir ---------- */

export interface HojaNueva {
  nombre: string;
  /** Anchos de columna, en caracteres. */
  anchos: number[];
  /** La primera fila son los títulos: van en negrita, fijos al bajar y con filtro. */
  filas: Celda[][];
}

const escapar = (s: string) =>
  s
    // Caracteres de control que el XML no permite
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function letraColumna(i: number): string {
  return (i >= 26 ? letraColumna(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

// Estilos: 1 = título en negrita, 2 = texto (Excel no le quita los ceros a "00123"), 3 = número con puntos
const ESTILOS = `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function xmlHoja(h: HojaNueva) {
  const celda = (v: Celda, f: number, c: number) => {
    const ref = `${letraColumna(c)}${f + 1}`;
    if (v === null) return '';
    // Texto vacío: la celda queda con formato de texto y un SKU escrito ahí conserva sus ceros
    if (v === '') return `<c r="${ref}" s="2"/>`;
    if (typeof v === 'number') return `<c r="${ref}" s="3"><v>${v}</v></c>`;
    return `<c r="${ref}" s="${f === 0 ? 1 : 2}" t="inlineStr"><is><t xml:space="preserve">${escapar(String(v))}</t></is></c>`;
  };
  const filas = h.filas.map((f, i) => `<row r="${i + 1}">${f.map((v, c) => celda(v, i, c)).join('')}</row>`).join('');
  const cols = h.anchos.map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join('');
  const rango = `A1:${letraColumna(h.anchos.length - 1)}${Math.max(1, h.filas.length)}`;
  return `${XML}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${filas}</sheetData><autoFilter ref="${rango}"/></worksheet>`;
}

export function escribirXlsx(...hojas: HojaNueva[]): Uint8Array {
  const n = (i: number) => i + 1;
  const archivos: Record<string, string> = {
    '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${n(i)}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${hojas.map((h, i) => `<sheet name="${escapar(h.nombre)}" sheetId="${n(i)}" r:id="rId${n(i)}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${n(i)}" Type="${REL}/worksheet" Target="worksheets/sheet${n(i)}.xml"/>`).join('')}<Relationship Id="rId${n(hojas.length)}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': ESTILOS,
    ...Object.fromEntries(hojas.map((h, i) => [`xl/worksheets/sheet${n(i)}.xml`, xmlHoja(h)])),
  };
  return zipSync(Object.fromEntries(Object.entries(archivos).map(([n, s]) => [n, strToU8(s)])));
}

/* ---------- CSV ---------- */

/** Lee un CSV: separador ; , o tabulación (el que más aparece en los títulos), con comillas. */
export function leerCsv(datos: Uint8Array, maxFilas: number): Fila[] {
  let texto: string;
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(datos);
  } catch {
    // Excel en Windows guarda el CSV en su propia codificación, no en UTF-8
    texto = new TextDecoder('windows-1252').decode(datos);
  }
  const primera = texto.split(/\r?\n/).find((l) => l.trim()) ?? '';
  const separador = [';', ',', '\t'].reduce((a, b) => (primera.split(b).length > primera.split(a).length ? b : a));
  const filas: Fila[] = [];
  let celdas: Celda[] = [];
  let valor = '';
  let comillas = false;
  let numero = 1;
  const cerrarFila = () => {
    celdas.push(valor);
    if (celdas.some((c) => String(c).trim())) {
      if (filas.length >= maxFilas) throw new ErrorPlanilla(`El archivo tiene más de ${maxFilas.toLocaleString('es-CL')} filas. Divídelo en partes.`);
      filas.push({ numero, celdas: celdas.slice(0, MAX_COLUMNAS) });
    }
    numero++;
    celdas = [];
    valor = '';
  };
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c !== '"') valor += c;
      else if (texto[i + 1] === '"') {
        valor += '"';
        i++;
      } else comillas = false;
    } else if (c === '"' && valor === '') comillas = true;
    else if (c === separador) {
      celdas.push(valor);
      valor = '';
    } else if (c === '\n') cerrarFila();
    else if (c !== '\r') valor += c;
  }
  if (valor || celdas.length) cerrarFila();
  return filas;
}
