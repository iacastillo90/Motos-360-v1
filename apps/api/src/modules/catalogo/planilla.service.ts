/**
 * Exportar e importar productos con Excel (tarea 2.2).
 *
 * - Empareja por "Código web" si la fila lo trae; si no, por SKU (igual que la sincronización 2.5).
 * - Celda vacía o columna que falta = no cambia nada.
 * - Revisar nunca escribe. Aplicar vuelve a leer el mismo archivo y compara la huella de los cambios:
 *   si algo cambió en la tienda desde la revisión (una venta, una edición), pide revisar de nuevo.
 * - Solo actualiza productos que existen: no crea ni borra.
 */
import { createHash } from 'node:crypto';
import {
  CAMPOS_PLANILLA,
  COLUMNAS_PLANILLA,
  MAX_FILAS_PLANILLA,
  MAX_PRECIO,
  MAX_STOCK,
  MOTIVO_PLANILLA,
  limpiarTexto,
  type CambioCampo,
  type CampoPlanilla,
  type ClaveColumna,
  type FilaConCambios,
  type FilaConError,
  type FilaSinProducto,
  type ResultadoPlanilla,
  type RevisionPlanilla,
} from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { ErrorPlanilla, escribirXlsx, leerCsv, leerXlsx, type Celda, type Fila, type Hoja } from '../../lib/xlsx';
import { aplicarAProducto } from '../admin/items.service';
import { claveSku } from '../inventario-externo/sincronizacion.service';
import { fijarStock } from '../inventario/inventario.service';
import { invalidarCatalogo } from './cache-publica';
import { FamiliaModel } from './familia.model';
import { ProductoModel } from './producto.model';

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
      familia: f?.nombre ?? p.categoria,
      subcategoria: f?.subcategorias?.find((s) => s.slug === p.subcategoria)?.nombre ?? p.subcategoria,
      marca: p.marca ?? '',
      codigo: p.slug,
    };
    return COLUMNAS_PLANILLA.map((c) => valores[c.clave]);
  });
  return escribirXlsx({ nombre: 'Productos', anchos: COLUMNAS_PLANILLA.map((c) => c.ancho), filas: [COLUMNAS_PLANILLA.map((c) => c.titulo), ...filas] });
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
  throw new ErrorHttp(400, 'No encontramos los títulos de las columnas. La planilla necesita una columna "SKU" y al menos una de Precio, Precio oferta, Stock o Visible.');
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
const SIN_OFERTA = new Set(['0', 'no', 'sin oferta']);

/* ---------- Revisar ---------- */

interface Plan {
  cambios: FilaConCambios[];
  errores: FilaConError[];
  sinProducto: FilaSinProducto[];
  filas: number;
  sinCambios: number;
  campos: CampoPlanilla[];
}

async function planificar(datos: Buffer): Promise<Plan> {
  const { columnas, filas } = ubicarTitulos(leerHojas(datos));
  const productos = await ProductoModel.find(vigentes).select('slug nombre sku precio precioOferta stock oculto').lean();
  const porCodigo = new Map(productos.map((p) => [p.slug, p]));
  const porSku = new Map<string, typeof productos>();
  for (const p of productos) {
    if (p.sku?.trim()) porSku.set(claveSku(p.sku), [...(porSku.get(claveSku(p.sku)) ?? []), p]);
  }

  const plan: Plan = { cambios: [], errores: [], sinProducto: [], filas: filas.length, sinCambios: 0, campos: CAMPOS_PLANILLA.filter((c) => columnas.has(c)) };
  const vistos = new Map<string, number>();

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
      } else plan.sinProducto.push({ fila: numero, sku: sku.slice(0, 120), ...(nombre ? { nombre: nombre.slice(0, 120) } : {}) });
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
    if (!vacia('stock')) {
      const n = entero('stock', MAX_STOCK);
      if (n !== undefined) anotar('stock', p.stock ?? 0, n);
    }
    if (!vacia('visible')) {
      const v = normalizar(texto(celda('visible')));
      if (SI.has(v)) anotar('visible', !p.oculto, true);
      else if (NO.has(v)) anotar('visible', !p.oculto, false);
      else errores.push('Visible: escribe Sí o No');
    }

    if (errores.length) falla();
    else if (cambios.length) plan.cambios.push({ fila: numero, id: p.slug, nombre: p.nombre, ...(p.sku ? { sku: p.sku } : {}), cambios, avisos });
    else plan.sinCambios++;
  }

  rechazarSkuRepetidos(plan, productos);
  plan.errores.sort((a, b) => a.fila - b.fila);
  return plan;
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

const huellaDe = (p: Plan) => createHash('sha256').update(JSON.stringify(p.cambios)).digest('hex');

/** Vista previa: qué cambiaría, qué filas tienen errores y qué SKU no están en la tienda. No escribe nada. */
export async function revisarPlanilla(datos: Buffer, archivo: string): Promise<RevisionPlanilla> {
  const p = await planificar(datos);
  return {
    archivo,
    filas: p.filas,
    sinCambios: p.sinCambios,
    cambios: p.cambios,
    errores: p.errores.slice(0, MAX_LISTA),
    totalErrores: p.errores.length,
    sinProducto: p.sinProducto.slice(0, MAX_LISTA),
    totalSinProducto: p.sinProducto.length,
    campos: p.campos,
    huella: huellaDe(p),
  };
}

/* ---------- Aplicar ---------- */

export interface ProductoAplicado {
  id: string;
  cambios: CambioCampo[];
}

/**
 * Aplica los cambios revisados, solo de los `campos` elegidos. `alAplicar` recibe cada producto
 * actualizado (para el registro de cambios) y `alFallar`, cada error inesperado. Un producto que falla no detiene a los demás.
 */
export async function aplicarPlanilla(
  datos: Buffer,
  huella: string,
  campos: CampoPlanilla[],
  por: string,
  alAplicar: (p: ProductoAplicado) => Promise<void>,
  alFallar: (err: unknown, id: string) => void,
): Promise<ResultadoPlanilla> {
  const plan = await planificar(datos);
  if (huellaDe(plan) !== huella) {
    throw new ErrorHttp(409, 'La tienda cambió desde que revisaste el archivo (por ejemplo, por una venta). Revísalo de nuevo antes de aplicar.');
  }
  const r: ResultadoPlanilla = { aplicados: 0, fallidos: [] };
  for (const f of plan.cambios) {
    const elegidos = f.cambios.filter((c) => campos.includes(c.campo));
    if (!elegidos.length) continue;
    const hechos: CambioCampo[] = [];
    const errores: string[] = [];
    try {
      const deFicha = elegidos.filter((c) => c.campo !== 'stock');
      if (deFicha.length) {
        await guardarDatos(f.id, deFicha);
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
  return r;
}

/** Guarda SKU, precio, oferta y visibilidad igual que el editor del panel ("Restaurar original" sigue funcionando). */
async function guardarDatos(slug: string, cambios: CambioCampo[]) {
  const p = await ProductoModel.findOne({ slug, ...vigentes });
  if (!p) throw new ErrorHttp(409, 'El producto se borró mientras se aplicaba');
  const nuevo = new Map(cambios.map((c) => [c.campo, c.despues]));
  if (nuevo.has('sku')) p.sku = nuevo.get('sku') as string;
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
  await p.save();
  invalidarCatalogo();
}
