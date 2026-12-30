/**
 * Exportar e importar productos con Excel (tarea 2.2).
 *
 * - Empareja por "Código web" si la fila lo trae; si no, por SKU (igual que la sincronización 2.5).
 * - Celda vacía o columna que falta = no cambia nada. Excepción: stock 0 sin Visible oculta el producto.
 * - Revisar nunca escribe. Aplicar vuelve a leer el mismo archivo y compara la huella de los cambios:
 *   si algo cambió en la tienda desde la revisión (una venta, una edición), pide revisar de nuevo.
 * - Actualiza productos que existen. Si el archivo trae nombre y precio, los SKU que no están en la
 *   tienda se pueden crear, sin foto. Quedan ocultos, salvo que la fila traiga familia y Visible = Sí.
 *   Nunca borra.
 * - "Motos compatibles" reemplaza la lista completa del producto. "Motos sugeridas" nunca se lee: es una
 *   propuesta a partir del nombre para que el dueño copie lo que esté bien.
 * - Familia y Subcategoría se escriben con el nombre que tienen en el panel y se guardan juntas. Una
 *   subcategoría que no existe es un error, salvo que se acepte crear las que faltan. Las familias nunca se crean.
 */
import { createHash } from 'node:crypto';
import {
  CAMPOS_PLANILLA,
  COLUMNAS_PLANILLA,
  FAMILIA_SIN_ASIGNAR,
  NOMBRE_FAMILIA_SIN_ASIGNAR,
  MAX_FILAS_PLANILLA,
  MAX_NOMBRE,
  MAX_NOMBRE_FAMILIA,
  MAX_PRECIO,
  MAX_STOCK,
  MAX_SUBCATEGORIAS,
  MIN_NOMBRE,
  MOTIVO_PLANILLA,
  leerCompatibilidades,
  limpiarTexto,
  slugDe,
  textoCompatibilidades,
  type CambioCampo,
  type CampoPlanilla,
  type ClaveColumna,
  type Compatibilidad,
  type FilaConCambios,
  type FilaConError,
  type FilaNueva,
  type FilaSinProducto,
  type Subcategoria,
  type SubcategoriaNueva,
  type ResultadoPlanilla,
  type RevisionPlanilla,
} from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { ErrorPlanilla, escribirXlsx, leerCsv, leerXlsx, type Celda, type Fila, type Hoja } from '../../lib/xlsx';
import { aplicarAProducto, conSku, crearImportado, guardarConSku, SIN_FOTO, type Ubicacion } from '../admin/items.service';
import { claveSku } from '../inventario-externo/sincronizacion.service';
import { fijarStock } from '../inventario/inventario.service';
import { invalidarCatalogo } from './cache-publica';
import { FamiliaModel, type IFamilia } from './familia.model';
import { aCompatibilidad, ProductoModel } from './producto.model';
import { motosEnNombre } from './sugerencias-moto';

const vigentes = { eliminadoEn: null };
const MAX_LISTA = 500;
const MAX_SKU = 60;

/* ---------- Exportar ---------- */

export async function exportarProductos(): Promise<Uint8Array> {
  const [familias, productos] = await Promise.all([FamiliaModel.find().lean(), ProductoModel.find(vigentes).sort({ categoria: 1, orden: 1 }).lean()]);
  const fam = new Map(familias.map((f) => [String(f._id), f]));
  const filas = productos.map((p) => {
    const f = fam.get(p.categoria);
    const valores: Record<ClaveColumna, Celda> = {
      sku: p.sku ?? '',
      nombre: p.nombre,
      precio: p.precio,
      precioOferta: p.precioOferta ?? null,
      stock: p.stock ?? 0,
      visible: p.oculto ? 'No' : 'Sí',
      familia: f?.nombre ?? (p.categoria === FAMILIA_SIN_ASIGNAR ? NOMBRE_FAMILIA_SIN_ASIGNAR : p.categoria),
      subcategoria: f?.subcategorias?.find((s) => s.slug === p.subcategoria)?.nombre ?? p.subcategoria,
      marca: p.marca ?? '',
      compatibilidad: textoCompatibilidades(aCompatibilidad(p.compatibilidad)),
      sugeridas: p.compatibilidad?.length ? '' : textoCompatibilidades(motosEnNombre(p.nombre).map((s) => s.moto)),
      codigo: p.slug,
    };
    return COLUMNAS_PLANILLA.map((c) => valores[c.clave]);
  });
  const opciones = familias.sort((a, b) => a.orden - b.orden).flatMap((f) => (f.subcategorias ?? []).map((s) => [f.nombre, s.nombre]));
  return escribirXlsx(
    { nombre: 'Productos', anchos: COLUMNAS_PLANILLA.map((c) => c.ancho), filas: [COLUMNAS_PLANILLA.map((c) => c.titulo), ...filas] },
    // Para copiar los nombres válidos al llenar Familia y Subcategoría. Al subir no se lee: no tiene SKU
    { nombre: 'Familias', anchos: [24, 28], filas: [['Familia', 'Subcategoría'], ...opciones] },
  );
}

/* ---------- Leer el archivo ---------- */

function leerHojas(datos: Buffer): Hoja[] {
  try {
    if (datos.subarray(0, 2).toString('latin1') === 'PK') return leerXlsx(datos, MAX_FILAS_PLANILLA);
    // Excel antiguo (.xls) o una página web guardada con extensión .xls, como hacen algunos sistemas
    if (datos.subarray(0, 4).toString('hex') === 'd0cf11e0' || /^\s*</.test(datos.subarray(0, 200).toString('latin1').replace(/^\u00ef\u00bb\u00bf/, ''))) {
      throw new ErrorPlanilla('Es un Excel en formato antiguo (.xls). Ábrelo en Excel y guárdalo como "Libro de Excel (.xlsx)".');
    }
    if (datos.includes(0)) throw new ErrorPlanilla('El archivo no es un Excel (.xlsx) ni un CSV');
    return [{ nombre: 'CSV', filas: leerCsv(datos, MAX_FILAS_PLANILLA) }];
  } catch (err) {
    if (err instanceof ErrorPlanilla) throw new ErrorHttp(400, err.message);
    throw err;
  }
}

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const TITULOS = new Map(COLUMNAS_PLANILLA.flatMap((c) => [c.titulo, ...c.alias].map((t) => [normalizar(t), c.clave] as const)));
const NOMBRES = new Map(COLUMNAS_PLANILLA.map((c) => [c.clave, c.titulo]));

type Columnas = Map<ClaveColumna, number>;

/** Busca la fila de títulos entre las primeras 20 (algunos sistemas ponen antes el nombre de la empresa o la fecha). */
function ubicarTitulos(hojas: Hoja[]): { columnas: Columnas; filas: Fila[] } {
  for (const h of hojas) {
    for (let i = 0; i < Math.min(20, h.filas.length); i++) {
      const columnas: Columnas = new Map();
      h.filas[i].celdas.forEach((c, j) => {
        const clave = typeof c === 'string' ? TITULOS.get(normalizar(c)) : undefined;
        if (!clave) return;
        if (columnas.has(clave)) throw new ErrorHttp(400, `El archivo tiene dos columnas para "${NOMBRES.get(clave)}". Deja solo una.`);
        columnas.set(clave, j);
      });
      if ((columnas.has('sku') || columnas.has('codigo')) && columnas.size > 1) return { columnas, filas: h.filas.slice(i + 1) };
    }
  }
  throw new ErrorHttp(400, 'No encontramos los títulos de las columnas. La planilla necesita una columna "SKU" y al menos una de Precio, Precio oferta, Stock, Visible, Familia o Motos compatibles.');
}

const texto = (c: Celda | undefined) => (c == null ? '' : limpiarTexto(String(c)));

/** Número entero desde una celda: 12990, "12.990", "$ 12.990" o "12990,00". undefined = no es válido. */
export function aEntero(c: Celda): number | undefined {
  if (typeof c === 'number') return Math.abs(c - Math.round(c)) < 1e-6 ? Math.round(c) : undefined;
  const s = String(c).replace(/[$\s]/g, '');
  if (/^-?\d{1,3}(\.\d{3})+(,0+)?$/.test(s)) return Number(s.replace(/,.*/, '').replace(/\./g, ''));
  if (/^-?\d+([.,]0{1,2})?$/.test(s)) return Number(s.replace(/[.,].*/, ''));
  return undefined;
}

const SI = new Set(['si', 's', 'true', 'verdadero', '1', 'x']);
const NO = new Set(['no', 'n', 'false', 'falso', '0']);
const SIN_MOTOS = new Set(['0', 'no', 'ninguna', 'sin motos']);
const SIN_OFERTA = new Set(['0', 'no', 'sin oferta']);

const AVISO_SIN_FOTO = 'Se va a mostrar en la tienda sin foto';

/* ---------- Revisar ---------- */

interface SubPorCrear {
  familia: string;
  slug: string;
  nombre: string;
  /** Filas que la usan. */
  filas: number[];
}

/** Familias de la tienda, más las subcategorías que faltan (se agregan a `familias` al encontrarlas). */
interface Arbol {
  familias: IFamilia[];
  porCrear: Map<string, SubPorCrear>;
  /** false = usar una subcategoría que falta es un error de la fila. */
  crearSubs: boolean;
}

const claveSub = (u: Ubicacion) => `${u.categoria}/${u.subcategoria}`;

interface Plan {
  cambios: FilaConCambios[];
  errores: FilaConError[];
  sinProducto: FilaSinProducto[];
  nuevos: FilaNueva[];
  filas: number;
  sinCambios: number;
  campos: CampoPlanilla[];
  /** Familia y subcategoría elegidas, por número de fila (en la revisión va solo el nombre). */
  ubicaciones: Map<number, Ubicacion>;
  /** Subcategorías que faltan en la tienda, en el orden en que se crean. */
  porCrear: (SubPorCrear & { nombreFamilia: string })[];
  /** Motos compatibles ya leídas, por número de fila (en la revisión va solo el texto). */
  motos: Map<number, Compatibilidad[]>;
}

/** "Repuestos / Frenos", o la dirección si la familia ya no existe. */
function nombreUbicacion(u: Ubicacion, familias: IFamilia[]): string {
  if (u.categoria === FAMILIA_SIN_ASIGNAR) return NOMBRE_FAMILIA_SIN_ASIGNAR;
  const f = familias.find((x) => x._id === u.categoria);
  return `${f?.nombre ?? u.categoria} / ${f?.subcategorias?.find((s) => s.slug === u.subcategoria)?.nombre ?? u.subcategoria}`;
}

/**
 * Lee Familia y Subcategoría de una fila, por nombre o por dirección. undefined = no cambia nada.
 * `actual` es dónde está hoy el producto (no viene en los nuevos). Los problemas quedan en `errores`.
 */
function leerUbicacion(fila: number, familia: string, sub: string, actual: Ubicacion | undefined, arbol: Arbol, errores: string[]): Ubicacion | undefined {
  const { familias, porCrear } = arbol;
  if (!familia && !sub) return undefined;
  const sinFamilia = !actual || actual.categoria === FAMILIA_SIN_ASIGNAR;
  if ([NOMBRE_FAMILIA_SIN_ASIGNAR, FAMILIA_SIN_ASIGNAR].some((x) => normalizar(x) === normalizar(familia))) {
    if (!sinFamilia) errores.push('Familia: un producto que ya tiene familia no puede quedar sin ella');
    return undefined;
  }
  // Lo mismo que entrega la descarga no es un cambio, aunque esa familia ya no exista
  if (actual && !sinFamilia && sub && normalizar(`${familia} / ${sub}`) === normalizar(nombreUbicacion(actual, familias))) return undefined;

  const es = (nombre: string, slug: string, escrito: string) => normalizar(nombre) === normalizar(escrito) || slug === escrito.toLowerCase();
  const listar = (nombres: string[]) => nombres.join(', ') || 'ninguna';
  if (!familia && sinFamilia) {
    errores.push('Familia: falta escribirla junto a la subcategoría');
    return undefined;
  }
  const f = familias.find((x) => (familia ? es(x.nombre, x._id, familia) : x._id === actual!.categoria));
  if (!f) {
    errores.push(`Familia: no existe "${(familia || actual!.categoria).slice(0, 60)}". Opciones: ${listar(familias.map((x) => x.nombre))}`);
    return undefined;
  }
  if (!sub) {
    if (f._id === actual?.categoria) return undefined;
    errores.push(`Subcategoría: falta escribirla. Opciones en ${f.nombre}: ${listar(f.subcategorias.map((s: Subcategoria) => s.nombre))}`);
    return undefined;
  }
  let s = f.subcategorias.find((x) => es(x.nombre, x.slug, sub));
  if (!s) {
    if (!normalizar(sub)) errores.push(`Subcategoría: "${sub.slice(0, 60)}" no es un nombre válido`);
    else if (sub.length > MAX_NOMBRE_FAMILIA) errores.push(`Subcategoría: máximo ${MAX_NOMBRE_FAMILIA} caracteres`);
    else if (f.subcategorias.length >= MAX_SUBCATEGORIAS) errores.push(`Subcategoría: no existe "${sub}" y ${f.nombre} ya llega al máximo de ${MAX_SUBCATEGORIAS}`);
    else {
      s = { slug: slugLibreEn(f, sub), nombre: sub };
      f.subcategorias.push(s);
      porCrear.set(claveSub({ categoria: f._id, subcategoria: s.slug }), { familia: f._id, ...s, filas: [] });
    }
    if (!s) return undefined;
  }
  const nueva = porCrear.get(claveSub({ categoria: f._id, subcategoria: s.slug }));
  if (nueva) {
    nueva.filas.push(fila);
    if (!arbol.crearSubs) {
      const existentes = f.subcategorias.filter((x) => !porCrear.has(claveSub({ categoria: f._id, subcategoria: x.slug })));
      errores.push(`Subcategoría: no existe "${sub}" en ${f.nombre}. Opciones: ${listar(existentes.map((x) => x.nombre))}`);
    }
  }
  return f._id === actual?.categoria && s.slug === actual.subcategoria ? undefined : { categoria: f._id, subcategoria: s.slug };
}

/** Dirección para una subcategoría nueva. Puede estar tomada por otra a la que después le cambiaron el nombre. */
function slugLibreEn(f: IFamilia, nombre: string): string {
  const base = slugDe(nombre).slice(0, 56).replace(/-+$/, '');
  const usado = (s: string) => f.subcategorias.some((x) => x.slug === s);
  let slug = base;
  for (let n = 2; usado(slug); n++) slug = `${base}-${n}`;
  return slug;
}

/** Lee "Motos compatibles". undefined = celda vacía, no cambia nada. Acepta una moto por línea, además del punto y coma. */
function leerMotos(c: Celda | undefined, marcas: string[], errores: string[]): Compatibilidad[] | undefined {
  if (texto(c) === '') return undefined;
  if (SIN_MOTOS.has(normalizar(texto(c)))) return [];
  const r = leerCompatibilidades(String(c), marcas);
  errores.push(...r.errores.map((e) => `Motos compatibles: ${e}`));
  return r.errores.length ? undefined : r.lista;
}

async function planificar(datos: Buffer, crearSubs: boolean): Promise<Plan> {
  const { columnas, filas } = ubicarTitulos(leerHojas(datos));
  const [familias, productos] = await Promise.all([
    FamiliaModel.find().sort({ orden: 1 }).lean<IFamilia[]>(),
    ProductoModel.find(vigentes).select('slug nombre sku precio precioOferta stock oculto categoria subcategoria imagenLg compatibilidad').lean(),
  ]);
  const arbol: Arbol = { familias, porCrear: new Map(), crearSubs };
  const porCodigo = new Map(productos.map((p) => [p.slug, p]));
  const porSku = new Map<string, typeof productos>();
  for (const p of productos) {
    if (p.sku?.trim()) porSku.set(claveSku(p.sku), [...(porSku.get(claveSku(p.sku)) ?? []), p]);
  }

  const plan: Plan = { cambios: [], errores: [], sinProducto: [], nuevos: [], filas: filas.length, sinCambios: 0, campos: CAMPOS_PLANILLA.filter((c) => columnas.has(c) || (c === 'familia' && columnas.has('subcategoria'))), ubicaciones: new Map(), porCrear: [], motos: new Map() };
  const marcasMoto = [...new Set(productos.flatMap((p) => (p.compatibilidad ?? []).map((c) => c.marca)))];
  const vistos = new Map<string, number>();
  /** Con nombre y precio en el archivo, un SKU que no está en la tienda se puede crear. */
  const puedeCrear = columnas.has('nombre') && columnas.has('precio');
  const nuevosVistos = new Map<string, number>();

  for (const { numero, celdas } of filas) {
    const celda = (c: ClaveColumna) => (columnas.has(c) ? celdas[columnas.get(c)!] : undefined);
    const vacia = (c: ClaveColumna) => texto(celda(c)) === '';
    const codigo = texto(celda('codigo'));
    const sku = texto(celda('sku'));
    const nombre = texto(celda('nombre'));
    const errores: string[] = [];
    const falla = () => plan.errores.push({ fila: numero, referencia: (sku || codigo || nombre || 'sin datos').slice(0, 120), errores });

    if (!codigo && !sku) {
      errores.push('Falta el SKU');
      falla();
      continue;
    }
    const mismos = codigo ? [] : (porSku.get(claveSku(sku)) ?? []);
    if (mismos.length > 1) {
      errores.push(`${mismos.length} productos de la tienda tienen este SKU. Corrígelo en sus fichas o agrega la columna "Código web".`);
      falla();
      continue;
    }
    const p = codigo ? porCodigo.get(codigo) : mismos[0];
    if (!p) {
      if (codigo) {
        errores.push(`No hay un producto con el código web "${codigo.slice(0, 80)}"`);
        falla();
      } else if (!puedeCrear) plan.sinProducto.push({ fila: numero, sku: sku.slice(0, 120), ...(nombre ? { nombre: nombre.slice(0, 120) } : {}) });
      else {
        const nuevo = filaNueva(numero, sku, nombre, celda, nuevosVistos, arbol, plan.ubicaciones, marcasMoto, errores);
        if (nuevo) plan.nuevos.push(nuevo);
        else falla();
      }
      continue;
    }
    const antes = vistos.get(p.slug);
    if (antes !== undefined) {
      errores.push(`El producto está repetido: ya aparece en la fila ${antes}`);
      falla();
      continue;
    }
    vistos.set(p.slug, numero);

    const cambios: CambioCampo[] = [];
    const avisos: string[] = [];
    const anotar = (campo: CampoPlanilla, a: CambioCampo['antes'], d: CambioCampo['despues']) => {
      if (a !== d) cambios.push({ campo, antes: a, despues: d });
    };
    const entero = (campo: 'precio' | 'precioOferta' | 'stock', max: number) => {
      const n = aEntero(celda(campo)!);
      const que = NOMBRES.get(campo);
      if (n === undefined) errores.push(`${que}: "${texto(celda(campo)).slice(0, 40)}" no es un número entero`);
      else if (n < 0) errores.push(`${que}: no puede ser negativo`);
      else if (n > max) errores.push(`${que}: es demasiado alto`);
      else return n;
      return undefined;
    };

    if (sku.length > MAX_SKU) errores.push(`SKU: máximo ${MAX_SKU} caracteres`);
    // Un SKU que solo cambia en mayúsculas es el mismo SKU cuando la fila se encontró por él
    else if (sku && codigo) anotar('sku', p.sku ?? null, sku);

    let precio = p.precio;
    if (!vacia('precio')) {
      const n = entero('precio', MAX_PRECIO);
      if (n !== undefined) {
        precio = n;
        anotar('precio', p.precio, n);
        if (n !== p.precio && n === 0) avisos.push('El precio queda en 0: la tienda mostrará "A consultar"');
        else if (p.precio > 0 && (n > p.precio * 2 || n < p.precio / 2)) avisos.push('El precio cambia mucho: revisa que esté bien escrito');
      }
    }
    let oferta = p.precioOferta ?? null;
    if (!vacia('precioOferta')) {
      if (SIN_OFERTA.has(normalizar(texto(celda('precioOferta'))))) oferta = null;
      else oferta = entero('precioOferta', MAX_PRECIO) ?? oferta;
      anotar('precioOferta', p.precioOferta ?? null, oferta);
    }
    if (!errores.length && oferta !== null && oferta >= precio && cambios.some((c) => c.campo === 'precio' || c.campo === 'precioOferta')) {
      errores.push(`La oferta ($${oferta.toLocaleString('es-CL')}) debe ser menor que el precio ($${precio.toLocaleString('es-CL')}). Escribe 0 en la oferta para quitarla.`);
    }
    let stock: number | undefined;
    if (!vacia('stock')) {
      stock = entero('stock', MAX_STOCK);
      if (stock !== undefined) anotar('stock', p.stock ?? 0, stock);
    }
    const ubicacion = leerUbicacion(numero, texto(celda('familia')), texto(celda('subcategoria')), p, arbol, errores);
    if (ubicacion) {
      plan.ubicaciones.set(numero, ubicacion);
      anotar('familia', nombreUbicacion(p, familias), nombreUbicacion(ubicacion, familias));
    }
    // El mismo texto que entrega la descarga no es un cambio, aunque se haya escrito a mano en la ficha
    const motosAntes = textoCompatibilidades(aCompatibilidad(p.compatibilidad));
    if (texto(celda('compatibilidad')) !== motosAntes) {
      const motos = leerMotos(celda('compatibilidad'), marcasMoto, errores);
      if (motos) {
        plan.motos.set(numero, motos);
        anotar('compatibilidad', motosAntes || null, textoCompatibilidades(motos) || null);
      }
    }
    if (vacia('visible')) {
      // Agotado en el archivo y sin decir si se ve: se oculta (decisión del 23-dic-2026). Con stock no se vuelve a mostrar solo.
      if (stock === 0 && !p.oculto) {
        anotar('visible', true, false);
        avisos.push('Sin stock en el archivo: se oculta en la tienda');
      }
    } else {
      const v = normalizar(texto(celda('visible')));
      if (SI.has(v) && p.categoria === FAMILIA_SIN_ASIGNAR && !ubicacion) errores.push('Visible: para mostrarlo en la tienda, escribe también su Familia y Subcategoría');
      else if (SI.has(v)) {
        anotar('visible', !p.oculto, true);
        if (p.oculto && p.imagenLg === SIN_FOTO) avisos.push(AVISO_SIN_FOTO);
      }
      else if (NO.has(v)) anotar('visible', !p.oculto, false);
      else errores.push('Visible: escribe Sí o No');
    }

    if (errores.length) falla();
    else if (cambios.length) plan.cambios.push({ fila: numero, id: p.slug, nombre: p.nombre, ...(p.sku ? { sku: p.sku } : {}), cambios, avisos });
    else plan.sinCambios++;
  }

  // Ocultar los agotados es un cambio de Visible aunque el archivo no traiga esa columna: así se puede elegir
  if (!plan.campos.includes('visible') && plan.cambios.some((f) => f.cambios.some((c) => c.campo === 'visible'))) {
    plan.campos = CAMPOS_PLANILLA.filter((c) => c === 'visible' || plan.campos.includes(c));
  }
  rechazarSkuRepetidos(plan, productos);
  rechazarNuevosConSkuUsado(plan);
  plan.errores.sort((a, b) => a.fila - b.fila);
  plan.porCrear = subcategoriasUtiles(arbol, plan.errores);
  return plan;
}

/** Las que faltan y usa al menos una fila que se aplicaría al crearlas, por familia y en orden alfabético. */
function subcategoriasUtiles({ familias, porCrear, crearSubs }: Arbol, errores: FilaConError[]): Plan['porCrear'] {
  // Sin aceptar crearlas, la subcategoría que falta es en sí un error de la fila: ese no cuenta
  const malas = new Set(errores.filter((e) => e.errores.length > (crearSubs ? 0 : 1)).map((e) => e.fila));
  return familias.flatMap((f) =>
    [...porCrear.values()]
      .filter((s) => s.familia === f._id)
      .map((s) => ({ ...s, nombreFamilia: f.nombre, filas: s.filas.filter((n) => !malas.has(n)) }))
      .filter((s) => s.filas.length)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  );
}

/** Revisa una fila con un SKU que no está en la tienda. Devuelve el producto a crear o deja los motivos en `errores`. */
function filaNueva(
  numero: number,
  sku: string,
  nombre: string,
  celda: (c: ClaveColumna) => Celda | undefined,
  vistos: Map<string, number>,
  arbol: Arbol,
  ubicaciones: Map<number, Ubicacion>,
  marcasMoto: string[],
  errores: string[],
): FilaNueva | undefined {
  const avisos: string[] = [];
  const previo = vistos.get(claveSku(sku));
  if (previo !== undefined) errores.push(`El SKU está repetido: ya aparece en la fila ${previo}`);
  else vistos.set(claveSku(sku), numero);
  if (sku.length > MAX_SKU) errores.push(`SKU: máximo ${MAX_SKU} caracteres`);
  if (!nombre) errores.push('No está en la tienda y no trae nombre para crearlo');
  else if (nombre.length < MIN_NOMBRE || nombre.length > MAX_NOMBRE) errores.push(`Nombre: debe tener entre ${MIN_NOMBRE} y ${MAX_NOMBRE} caracteres`);

  let precio: number | undefined;
  if (texto(celda('precio')) === '') errores.push('No está en la tienda y no trae precio para crearlo');
  else {
    precio = aEntero(celda('precio')!);
    if (precio === undefined) errores.push(`Precio: "${texto(celda('precio')).slice(0, 40)}" no es un número entero`);
    else if (precio < 0) errores.push('Precio: no puede ser negativo');
    else if (precio > MAX_PRECIO) errores.push('Precio: es demasiado alto');
    else if (precio === 0) avisos.push('El precio es 0: la tienda mostrará "A consultar"');
  }

  let stock = 0;
  if (texto(celda('stock')) !== '') {
    const n = aEntero(celda('stock')!);
    if (n === undefined) errores.push(`Stock: "${texto(celda('stock')).slice(0, 40)}" no es un número entero`);
    else if (n < 0) errores.push('Stock: no puede ser negativo');
    else if (n > MAX_STOCK) errores.push('Stock: es demasiado alto');
    else stock = n;
  }
  if (texto(celda('precioOferta')) !== '' && !SIN_OFERTA.has(normalizar(texto(celda('precioOferta'))))) avisos.push('La oferta no se copia al crear: agrégala en su ficha');

  const ubicacion = leerUbicacion(numero, texto(celda('familia')), texto(celda('subcategoria')), undefined, arbol, errores);
  const motos = leerMotos(celda('compatibilidad'), marcasMoto, errores);
  let visible = false;
  const v = normalizar(texto(celda('visible')));
  if (SI.has(v)) {
    visible = !!ubicacion;
    if (ubicacion) avisos.push(AVISO_SIN_FOTO);
    else if (!errores.length) avisos.push('Queda oculto: para mostrarlo, escribe también su Familia y Subcategoría');
  } else if (v && !NO.has(v)) errores.push('Visible: escribe Sí o No');

  if (errores.length || precio === undefined) return undefined;
  if (ubicacion) ubicaciones.set(numero, ubicacion);
  return { fila: numero, sku, nombre, precio, stock, ...(ubicacion ? { familia: nombreUbicacion(ubicacion, arbol.familias) } : {}), ...(motos?.length ? { compatibilidad: motos } : {}), visible, avisos };
}

/** Un producto nuevo no puede usar el SKU que otra fila le pone a un producto que ya existe. */
function rechazarNuevosConSkuUsado(plan: Plan) {
  const usados = new Map(plan.cambios.flatMap((f) => (skuNuevo(f) ? [[claveSku(skuNuevo(f)!), f.nombre] as const] : [])));
  const chocan = plan.nuevos.filter((n) => usados.has(claveSku(n.sku)));
  for (const n of chocan) plan.errores.push({ fila: n.fila, referencia: n.sku, errores: [`El SKU ${n.sku} también quedaría en "${usados.get(claveSku(n.sku))}"`] });
  plan.nuevos = plan.nuevos.filter((n) => !chocan.includes(n));
}

const skuNuevo = (f: FilaConCambios) => f.cambios.find((c) => c.campo === 'sku')?.despues as string | undefined;

/**
 * Un SKU no puede quedar en dos productos. Se repasa hasta que no haya cambios, porque al rechazar
 * una fila su producto conserva el SKU que tenía y puede chocar con otra.
 */
function rechazarSkuRepetidos(plan: Plan, productos: { slug: string; nombre: string; sku?: string }[]) {
  for (;;) {
    const nuevos = new Map(plan.cambios.map((f) => [f.id, skuNuevo(f)]));
    const duenos = new Map<string, string[]>();
    for (const p of productos) {
      const s = nuevos.get(p.slug) ?? p.sku;
      if (s?.trim()) duenos.set(claveSku(s), [...(duenos.get(claveSku(s)) ?? []), p.slug]);
    }
    const chocan = plan.cambios.filter((f) => skuNuevo(f) && duenos.get(claveSku(skuNuevo(f)!))!.length > 1);
    if (!chocan.length) return;
    const nombre = new Map(productos.map((p) => [p.slug, p.nombre]));
    for (const f of chocan) {
      const s = skuNuevo(f)!;
      const otro = duenos.get(claveSku(s))!.find((x) => x !== f.id)!;
      plan.errores.push({ fila: f.fila, referencia: s, errores: [`El SKU ${s} también quedaría en "${nombre.get(otro)}"`] });
    }
    plan.cambios = plan.cambios.filter((f) => !chocan.includes(f));
  }
}

const huellaDe = (p: Plan) => createHash('sha256').update(JSON.stringify([p.cambios, p.nuevos, [...p.ubicaciones], p.porCrear])).digest('hex');

/** Vista previa: qué cambiaría, qué filas tienen errores y qué SKU no están en la tienda. No escribe nada. */
export async function revisarPlanilla(datos: Buffer, archivo: string, crearSubcategorias: boolean): Promise<RevisionPlanilla> {
  const p = await planificar(datos, crearSubcategorias);
  return {
    archivo,
    filas: p.filas,
    sinCambios: p.sinCambios,
    cambios: p.cambios,
    errores: p.errores.slice(0, MAX_LISTA),
    totalErrores: p.errores.length,
    sinProducto: p.sinProducto.slice(0, MAX_LISTA),
    totalSinProducto: p.sinProducto.length,
    nuevos: p.nuevos.slice(0, MAX_LISTA),
    totalNuevos: p.nuevos.length,
    subcategoriasNuevas: p.porCrear.map((s): SubcategoriaNueva => ({ fila: s.filas[0], familia: s.nombreFamilia, nombre: s.nombre, productos: s.filas.length })),
    crearSubcategorias,
    campos: p.campos,
    huella: huellaDe(p),
  };
}

/* ---------- Aplicar ---------- */

export interface ProductoAplicado {
  id: string;
  cambios: CambioCampo[];
}

export interface ProductoCreado {
  id: string;
  fila: FilaNueva;
}

/**
 * Aplica los cambios revisados, solo de los `campos` elegidos, y crea los productos nuevos si `crear`.
 * Con `crearSubcategorias` (igual que en la revisión), antes crea las subcategorías que usan esos productos.
 * `alAplicar`, `alCrear` y `alCrearSubs` reciben cada producto o familia (para el registro de cambios) y
 * `alFallar`, cada error inesperado. Un producto que falla no detiene a los demás.
 */
export async function aplicarPlanilla(
  datos: Buffer,
  huella: string,
  campos: CampoPlanilla[],
  crear: boolean,
  crearSubcategorias: boolean,
  por: string,
  alAplicar: (p: ProductoAplicado) => Promise<void>,
  alCrear: (p: ProductoCreado) => Promise<void>,
  alCrearSubs: (familia: string, nombres: string[]) => Promise<void>,
  alFallar: (err: unknown, id: string) => void,
): Promise<ResultadoPlanilla> {
  const plan = await planificar(datos, crearSubcategorias);
  if (huellaDe(plan) !== huella) {
    throw new ErrorHttp(409, 'La tienda cambió desde que revisaste el archivo (por ejemplo, por una venta). Revísalo de nuevo antes de aplicar.');
  }
  const r: ResultadoPlanilla = { aplicados: 0, creados: 0, subcategoriasCreadas: 0, fallidos: [] };
  if (crearSubcategorias) r.subcategoriasCreadas = await crearSubs(plan, campos, crear, alCrearSubs);
  // Los que cambian de SKU en este archivo: pueden soltar el suyo para que lo tome otra fila (intercambios)
  const cambianSku = new Set(campos.includes('sku') ? plan.cambios.filter((f) => skuNuevo(f)).map((f) => f.id) : []);
  for (const f of plan.cambios) {
    const elegidos = f.cambios.filter((c) => campos.includes(c.campo));
    if (!elegidos.length) continue;
    const hechos: CambioCampo[] = [];
    const errores: string[] = [];
    try {
      const deFicha = elegidos.filter((c) => c.campo !== 'stock');
      if (deFicha.length) {
        await guardarDatos(f.id, deFicha, plan.ubicaciones.get(f.fila), plan.motos.get(f.fila), cambianSku);
        cambianSku.delete(f.id);
        hechos.push(...deFicha);
      }
      const stock = elegidos.find((c) => c.campo === 'stock');
      if (stock) {
        // Solo si el stock sigue siendo el revisado: una venta de este mismo segundo no se pisa
        const mov = await fijarStock(f.id, stock.despues as number, por, MOTIVO_PLANILLA, { $and: [{ stock: stock.antes }] });
        if (mov) hechos.push(stock);
        else errores.push('El stock cambió mientras se aplicaba: no se tocó');
      }
    } catch (err) {
      if (!(err instanceof ErrorHttp)) alFallar(err, f.id);
      errores.push(err instanceof ErrorHttp ? err.message : 'No se pudo guardar. Intenta de nuevo con esta fila.');
    }
    if (hechos.length) {
      r.aplicados++;
      await alAplicar({ id: f.id, cambios: hechos });
    }
    if (errores.length) r.fallidos.push({ fila: f.fila, referencia: f.sku ?? f.nombre, errores });
  }
  if (crear) {
    for (const n of plan.nuevos) {
      try {
        const id = await crearImportado(n, plan.ubicaciones.get(n.fila), por);
        r.creados++;
        await alCrear({ id, fila: n });
      } catch (err) {
        if (!(err instanceof ErrorHttp)) alFallar(err, n.sku);
        r.fallidos.push({ fila: n.fila, referencia: n.sku, errores: [err instanceof ErrorHttp ? err.message : 'No se pudo crear. Intenta de nuevo con esta fila.'] });
      }
    }
    if (r.creados) invalidarCatalogo();
  }
  return r;
}

/** Crea las subcategorías que faltan, solo las que usan los productos que se van a guardar. */
async function crearSubs(plan: Plan, campos: CampoPlanilla[], crear: boolean, alCrearSubs: (familia: string, nombres: string[]) => Promise<void>): Promise<number> {
  const filas = new Set([...(campos.includes('familia') ? plan.cambios : []), ...(crear ? plan.nuevos : [])].map((f) => f.fila));
  const creadas = new Map<string, string[]>();
  for (const s of plan.porCrear.filter((x) => x.filas.some((n) => filas.has(n)))) {
    // La condición evita repetirla si otra persona la creó recién
    const w = await FamiliaModel.updateOne({ _id: s.familia, 'subcategorias.slug': { $ne: s.slug } }, { $push: { subcategorias: { slug: s.slug, nombre: s.nombre } } });
    if (w.modifiedCount) creadas.set(s.familia, [...(creadas.get(s.familia) ?? []), s.nombre]);
  }
  if (creadas.size) invalidarCatalogo();
  for (const [familia, nombres] of creadas) await alCrearSubs(familia, nombres);
  return [...creadas.values()].flat().length;
}

/** Guarda SKU, familia, motos compatibles, precio, oferta y visibilidad igual que el editor del panel ("Restaurar original" sigue funcionando). */
async function guardarDatos(slug: string, cambios: CambioCampo[], ubicacion: Ubicacion | undefined, motos: Compatibilidad[] | undefined, cambianSku: Set<string>) {
  const p = await ProductoModel.findOne({ slug, ...vigentes });
  if (!p) throw new ErrorHttp(409, 'El producto se borró mientras se aplicaba');
  const nuevo = new Map(cambios.map((c) => [c.campo, c.despues]));
  if (nuevo.has('sku')) {
    p.sku = nuevo.get('sku') as string;
    p.stockDeMuestra = false;
  }
  // Antes que la visibilidad: un producto sin familia no se puede mostrar
  if (nuevo.has('familia') && ubicacion) {
    p.categoria = ubicacion.categoria;
    p.subcategoria = ubicacion.subcategoria;
  }
  if (nuevo.has('compatibilidad') && motos) p.set('compatibilidad', motos);
  if (nuevo.has('precio') || nuevo.has('precioOferta') || nuevo.has('visible')) {
    const conFotoPropia = p.imagenLg !== p.original.imagenLg || p.imagenSm !== p.original.imagenSm;
    aplicarAProducto(p, {
      nombre: p.nombre,
      descripcion: p.descripcion,
      ...(conFotoPropia ? { foto: { grande: p.imagenLg, chica: p.imagenSm } } : {}),
      precio: (nuevo.get('precio') as number | undefined) ?? p.precio,
      precioOferta: nuevo.has('precioOferta') ? (nuevo.get('precioOferta') as number | null) : (p.precioOferta ?? null),
      oculto: nuevo.has('visible') ? !nuevo.get('visible') : p.oculto,
    });
  }
  const sku = nuevo.get('sku') as string | undefined;
  if (sku) {
    // Lo tiene otro producto que recibe el suyo más abajo en el mismo archivo: lo suelta ahora
    const otro = await conSku(sku, slug);
    if (otro && cambianSku.has(otro.slug)) await ProductoModel.updateOne({ slug: otro.slug }, { $unset: { sku: 1 } });
  }
  await guardarConSku(p.sku, () => p.save());
  invalidarCatalogo();
}
