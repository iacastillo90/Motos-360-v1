/** Tarea 2.2: exportar e importar productos con Excel. */
import { zipSync, strToU8 } from 'fflate';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { COLUMNAS_PLANILLA, FAMILIA_SIN_ASIGNAR, MAX_PLANILLA_MB, MOTIVO_PLANILLA, SUBCATEGORIA_SIN_ASIGNAR, type ResultadoPlanilla, type RevisionPlanilla } from '@motos360/shared';
import { escribirXlsx, indiceColumna, leerCsv, leerXlsx, letraColumna, type Celda } from '../src/lib/xlsx';
import { CambioModel } from '../src/modules/auditoria/cambio.model';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { aEntero } from '../src/modules/catalogo/planilla.service';
import { FamiliaModel } from '../src/modules/catalogo/familia.model';
import { MovimientoModel } from '../src/modules/inventario/movimiento.model';
import { cargarCatalogoInicial, PRODUCTOS_SEMILLA } from '../src/seed/seed';
import { ADMIN, admin, cliente } from './ayuda';

type Agente = Awaited<ReturnType<typeof admin>>;
let c: Agente;
const [A, B, C, D] = PRODUCTOS_SEMILLA.map((p) => p.id);
const TODOS = 'sku,precio,precioOferta,stock,visible,familia';

const xlsx = (filas: Celda[][]) => Buffer.from(escribirXlsx({ nombre: 'Hoja', anchos: filas[0].map(() => 10), filas }));
const producto = async (slug: string) => (await ProductoModel.findOne({ slug }).lean())!;
const revisar = (archivo: Buffer, nombre = 'bodega.xlsx') => c.post('/v1/admin/catalogo/importar/revisar').attach('archivo', archivo, nombre);
const revision = async (archivo: Buffer, nombre?: string) => (await revisar(archivo, nombre).expect(200)).body as RevisionPlanilla;
const aplicar = (archivo: Buffer, huella: string, campos = TODOS, crear?: 'si' | 'no') => {
  const r = c.post('/v1/admin/catalogo/importar/aplicar').field('huella', huella).field('campos', campos);
  return (crear ? r.field('crear', crear) : r).attach('archivo', archivo, 'bodega.xlsx');
};

beforeAll(async () => {
  await cargarCatalogoInicial();
  c = await admin();
});

beforeEach(async () => {
  await MovimientoModel.deleteMany({});
  await CambioModel.deleteMany({ accion: { $in: ['item.importado', 'item.creado'] } });
  await ProductoModel.deleteMany({ categoria: FAMILIA_SIN_ASIGNAR });
  // Primero sin SKU: una prueba los deja intercambiados y no se pueden repetir ni por un momento
  await ProductoModel.updateMany({}, { $unset: { sku: 1 } });
  for (const p of PRODUCTOS_SEMILLA.slice(0, 4)) {
    await ProductoModel.updateOne({ slug: p.id }, { $set: { sku: `SKU-${p.id}`, precio: 10000, 'original.precio': 10000, stock: 5, oculto: false, editadoEn: null }, $unset: { precioOferta: 1, 'original.precioOferta': 1 } });
  }
});

describe('lector y escritor de planillas', () => {
  it('lo que se escribe se lee igual: ceros a la izquierda, tildes, signos y vacíos', () => {
    const filas: Celda[][] = [['SKU', 'Nombre'], ['00123', 'Piñón <15T> & "cadena"'], ['', 12990], [null, '=1+1']];
    expect(leerXlsx(escribirXlsx({ nombre: 'A & B', anchos: [10, 10], filas }), 100)).toEqual([
      { nombre: 'A & B', filas: [{ numero: 1, celdas: ['SKU', 'Nombre'] }, { numero: 2, celdas: ['00123', 'Piñón <15T> & "cadena"'] }, { numero: 3, celdas: [null, 12990] }, { numero: 4, celdas: [null, '=1+1'] }] },
    ]);
  });

  it('lee textos compartidos, texto con formato, prefijos y filas salteadas, como los escriben otros sistemas', () => {
    const zip = zipSync(
      Object.fromEntries(
        Object.entries({
          'xl/workbook.xml': '<x:workbook xmlns:x="m" xmlns:r="r"><x:sheets><x:sheet name="Stock" sheetId="7" r:id="rId9"/></x:sheets></x:workbook>',
          'xl/_rels/workbook.xml.rels': '<Relationships xmlns="p"><Relationship Id="rId9" Target="/xl/worksheets/hoja.xml"/></Relationships>',
          'xl/sharedStrings.xml': '<sst xmlns="m"><si><t>SKU</t></si><si><r><t>Bat</t></r><r><t>ería &amp; más</t></r><rPh sb="0" eb="1"><t>no</t></rPh></si></sst>',
          'xl/worksheets/hoja.xml': '<x:worksheet xmlns:x="m"><x:sheetData><x:row r="3"><x:c r="A3" t="s"><x:v>0</x:v></x:c><x:c r="C3" t="s"><x:v>1</x:v></x:c></x:row><x:row r="9"><x:c r="B9"><x:f>1+1</x:f><x:v>2</x:v></x:c><x:c r="C9" t="b"><x:v>1</x:v></x:c></x:row></x:sheetData></x:worksheet>',
        }).map(([n, s]) => [n, strToU8(s)]),
      ),
    );
    expect(leerXlsx(zip, 100)).toEqual([{ nombre: 'Stock', filas: [{ numero: 3, celdas: ['SKU', null, 'Batería & más'] }, { numero: 9, celdas: [null, 2, true] }] }]);
  });

  it('rechaza un ZIP que se infla demasiado, uno dañado y demasiadas filas', () => {
    const bomba = zipSync({ 'xl/workbook.xml': new Uint8Array(61 * 1024 * 1024) });
    expect(bomba.length).toBeLessThan(200_000);
    expect(() => leerXlsx(bomba, 100)).toThrow(/demasiado grande/);
    expect(() => leerXlsx(strToU8('PK basura'), 100)).toThrow(/No pudimos leer/);
    expect(() => leerXlsx(xlsx([['a'], ['b'], ['c']]), 2)).toThrow(/más de 2 filas/);
  });

  it('lee CSV con ; o coma, comillas y la codificación de Excel en Windows', () => {
    expect(leerCsv(strToU8('\ufeffSKU;Nombre\r\n001;"Kit ""A""; rojo"\r\n\r\n002;x'), 10)).toEqual([
      { numero: 1, celdas: ['SKU', 'Nombre'] }, { numero: 2, celdas: ['001', 'Kit "A"; rojo'] }, { numero: 4, celdas: ['002', 'x'] },
    ]);
    expect(leerCsv(Buffer.from('SKU,Título\n1,ñandú', 'latin1'), 10)[1].celdas).toEqual(['1', 'ñandú']);
  });

  it('columnas y números', () => {
    for (const i of [0, 25, 26, 27, 701, 702]) expect(indiceColumna(`${letraColumna(i)}12`)).toBe(i);
    expect([12990, '12990', '12.990', '$ 1.234.567', '12990,00', '0', '-5', 12990.0000001].map(aEntero)).toEqual([12990, 12990, 12990, 1234567, 12990, 0, -5, 12990]);
    expect([12.5, '12.99', '12,990', 'abc', '1.2.3', '#N/A', true].map(aEntero)).toEqual(Array(7).fill(undefined));
  });
});

describe('exportar', () => {
  it('descarga todos los productos con las columnas definidas, y volver a subirlo no cambia nada', async () => {
    await ProductoModel.updateOne({ slug: B }, { $set: { oculto: true, precioOferta: 9000 } });
    const r = await c.get('/v1/admin/catalogo/exportar').buffer(true).parse((res, cb) => {
      const partes: Buffer[] = [];
      res.on('data', (d: Buffer) => partes.push(d)).on('end', () => cb(null, Buffer.concat(partes)));
    }).expect(200);
    expect(r.headers['content-disposition']).toMatch(/motos360-productos-\d{4}-\d\d-\d\d\.xlsx/);
    const [{ filas }, opciones] = leerXlsx(r.body, 1000);
    expect(opciones.nombre).toBe('Familias');
    expect(opciones.filas.map((f) => f.celdas)).toContainEqual(['Repuestos', 'Frenos']);
    expect(filas[0].celdas).toEqual(COLUMNAS_PLANILLA.map((x) => x.titulo));
    expect(filas).toHaveLength(PRODUCTOS_SEMILLA.length + 1);
    const col = (t: string) => filas[0].celdas.indexOf(t);
    const b = filas.find((f) => f.celdas[col('Código web')] === B)!.celdas;
    expect([b[col('SKU')], b[col('Precio')], b[col('Precio oferta')], b[col('Stock')], b[col('Visible')], b[col('Subcategoría')]]).toEqual([`SKU-${B}`, 10000, 9000, 5, 'No', 'Frenos']);

    const rev = await revision(r.body);
    expect(rev).toMatchObject({ filas: PRODUCTOS_SEMILLA.length, sinCambios: PRODUCTOS_SEMILLA.length, cambios: [], totalErrores: 0, totalSinProducto: 0 });
  });
});

describe('importar', () => {
  it('revisa sin cambiar nada y después aplica por SKU, con movimiento de stock y registro', async () => {
    const archivo = xlsx([
      ['Bodega Lira 683', null, null],
      ['Código SKU', 'Precio de venta', 'Stock disponible', 'Visible'],
      [`  sku-${A} `, '12.990', 8, 'no'],
      ['NO-ESTA', 1000, 1, 'Sí'],
    ]);
    const rev = await revision(archivo);
    expect(rev.cambios).toEqual([
      { fila: 3, id: A, nombre: expect.any(String), sku: `SKU-${A}`, avisos: [], cambios: [{ campo: 'precio', antes: 10000, despues: 12990 }, { campo: 'stock', antes: 5, despues: 8 }, { campo: 'visible', antes: true, despues: false }] },
    ]);
    expect(rev.sinProducto).toEqual([{ fila: 4, sku: 'NO-ESTA' }]);
    expect(rev.campos).toEqual(['sku', 'precio', 'stock', 'visible']);
    expect(await producto(A)).toMatchObject({ precio: 10000, stock: 5, oculto: false });

    const r = (await aplicar(archivo, rev.huella).expect(200)).body as ResultadoPlanilla;
    expect(r).toEqual({ aplicados: 1, creados: 0, subcategoriasCreadas: 0, fallidos: [] });
    const p = await producto(A);
    expect(p).toMatchObject({ precio: 12990, stock: 8, oculto: true, sku: `SKU-${A}` });
    expect(p.editadoEn).toBeTruthy();
    expect(p.original.precio).toBe(10000);
    expect(await MovimientoModel.find({ producto: A }).lean()).toMatchObject([{ tipo: 'ajuste', cantidad: 3, stockAntes: 5, stockDespues: 8, motivo: MOTIVO_PLANILLA, quien: ADMIN.email }]);
    expect(await CambioModel.find({ accion: 'item.importado' }).lean()).toMatchObject([{ entidadId: A, quien: ADMIN.email, detalle: { archivo: 'bodega.xlsx', precio: 12990, stock: 8, visible: false } }]);
  });

  it('lee el Excel de stock del dueño tal como lo entrega su sistema', async () => {
    const rev = await revision(xlsx([['Producto', 'SKU', 'Stock', 'Precio Venta Bruto'], ['PASTILLA DE PRUEBA', `SKU-${A}`, 12, 5940]]));
    expect(rev.campos).toEqual(['sku', 'precio', 'stock']);
    expect(rev.cambios).toMatchObject([{ id: A, cambios: [{ campo: 'precio', antes: 10000, despues: 5940 }, { campo: 'stock', antes: 5, despues: 12 }] }]);
  });

  it('pone el SKU la primera vez usando el código web, y conserva foto y descripción editadas', async () => {
    const foto = '/v1/fotos/0123456789abcdef01234567.webp';
    await ProductoModel.updateOne({ slug: A }, { $set: { imagen: foto, imagenLg: foto, imagenSm: foto, descripcion: 'Editada' }, $unset: { sku: 1 } });
    const archivo = xlsx([['Código web', 'SKU', 'Precio'], [A, '00077', 11000]]);
    await aplicar(archivo, (await revision(archivo)).huella).expect(200);
    expect(await producto(A)).toMatchObject({ sku: '00077', precio: 11000, imagen: foto, imagenSm: foto, descripcion: 'Editada' });
  });

  it('celda vacía no cambia nada y 0 en la oferta la quita', async () => {
    await ProductoModel.updateMany({ slug: { $in: [A, B] } }, { $set: { precioOferta: 9000 } });
    const archivo = xlsx([['SKU', 'Precio', 'Precio oferta', 'Stock'], [`SKU-${A}`, null, 0, null], [`SKU-${B}`, null, null, null]]);
    const rev = await revision(archivo);
    expect(rev.sinCambios).toBe(1);
    await aplicar(archivo, rev.huella).expect(200);
    expect((await producto(A)).precioOferta).toBeUndefined();
    expect((await producto(B)).precioOferta).toBe(9000);
  });

  it('aplica solo los datos elegidos', async () => {
    const archivo = xlsx([['SKU', 'Precio', 'Stock'], [`SKU-${A}`, 11000, 1], [`SKU-${B}`, null, 2]]);
    const r = await aplicar(archivo, (await revision(archivo)).huella, 'precio').expect(200);
    expect(r.body).toEqual({ aplicados: 1, creados: 0, subcategoriasCreadas: 0, fallidos: [] });
    expect(await producto(A)).toMatchObject({ precio: 11000, stock: 5 });
    expect(await MovimientoModel.countDocuments()).toBe(0);
  });

  it('si hubo una venta después de revisar, no aplica nada y pide revisar de nuevo', async () => {
    const archivo = xlsx([['SKU', 'Precio', 'Stock'], [`SKU-${A}`, 11000, 9], [`SKU-${B}`, 11000, 9]]);
    const rev = await revision(archivo);
    await ProductoModel.updateOne({ slug: B }, { $inc: { stock: -1 } });
    const r = await aplicar(archivo, rev.huella).expect(409);
    expect(r.body.error).toMatch(/Revísalo de nuevo/);
    expect(await producto(A)).toMatchObject({ precio: 10000, stock: 5 });
  });

  it('un SKU no puede quedar en dos productos, pero sí se pueden intercambiar', async () => {
    const choque = await revision(xlsx([['Código web', 'SKU', 'Precio'], [A, `sku-${C}`, 1], [B, 'NUEVO', null], [D, 'nuevo', null]]));
    expect(choque.cambios).toEqual([]);
    expect(choque.errores.map((e) => e.fila)).toEqual([2, 3, 4]);
    const cambio = xlsx([['Código web', 'SKU'], [A, `SKU-${B}`], [B, `SKU-${A}`]]);
    await aplicar(cambio, (await revision(cambio)).huella).expect(200);
    expect([(await producto(A)).sku, (await producto(B)).sku]).toEqual([`SKU-${B}`, `SKU-${A}`]);
    // En ronda de tres, y con uno que toma el que otro deja
    const ronda = xlsx([['Código web', 'SKU'], [A, `SKU-${A}`], [B, `SKU-${C}`], [C, `SKU-${B}`], [D, 'OTRO']]);
    const r = await aplicar(ronda, (await revision(ronda)).huella).expect(200);
    expect(r.body).toMatchObject({ aplicados: 4, fallidos: [] });
    expect((await Promise.all([A, B, C, D].map(producto))).map((p) => p.sku)).toEqual([`SKU-${A}`, `SKU-${C}`, `SKU-${B}`, 'OTRO']);
  });

  it('archivo de 160 filas con errores: los informa por fila y aplica solo las buenas', async () => {
    const lote = PRODUCTOS_SEMILLA.slice(0, 160);
    await Promise.all(lote.map((p, i) => ProductoModel.updateOne({ slug: p.id }, { $set: { sku: `L-${i}`, precio: 5000, stock: 5, manual: i === 20 }, $unset: { precioOferta: 1 } })));
    const filas: Celda[][] = lote.map((_, i) => [`L-${i}`, 6000, null, 7, 'Sí']);
    filas[0][1] = 'doce mil';
    filas[1][1] = -5;
    filas[2][2] = 6000;
    filas[3][3] = 2.5;
    filas[4][4] = 'quizás';
    filas[5][0] = null;
    filas[6][0] = 'L-7';
    filas[8][0] = 'OTRO';
    filas[9][1] = 50000;
    const archivo = xlsx([['SKU', 'Precio', 'Precio oferta', 'Stock', 'Visible'], ...filas]);
    const rev = await revision(archivo);
    expect(rev.filas).toBe(160);
    expect(rev.errores.map((e) => [e.fila, e.errores[0]])).toEqual([
      [2, 'Precio: "doce mil" no es un número entero'],
      [3, 'Precio: no puede ser negativo'],
      [4, expect.stringMatching(/La oferta \(\$6\.000\) debe ser menor/)],
      [5, 'Stock: "2.5" no es un número entero'],
      [6, 'Visible: escribe Sí o No'],
      [7, 'Falta el SKU'],
      [9, 'El producto está repetido: ya aparece en la fila 8'],
    ]);
    expect(rev.sinProducto).toEqual([{ fila: 10, sku: 'OTRO' }]);
    expect(rev.cambios).toHaveLength(152);
    expect(rev.cambios.find((f) => f.fila === 11)!.avisos[0]).toMatch(/cambia mucho/);
    const r = await aplicar(archivo, rev.huella).expect(200);
    expect(r.body).toEqual({ aplicados: 152, creados: 0, subcategoriasCreadas: 0, fallidos: [] });
    expect(await ProductoModel.countDocuments({ precio: 6000, stock: 7 })).toBe(151);
    expect(await producto(lote[0].id)).toMatchObject({ precio: 5000, stock: 5 });
  });

  it('crea los SKU nuevos del Excel del dueño solo si se pide: ocultos, sin foto y sin familia', async () => {
    const archivo = xlsx([
      ['Producto', 'SKU', 'Stock', 'Precio Venta Bruto'],
      ['PASTILLA DE PRUEBA', `SKU-${A}`, 12, 5940],
      ['BATERIA QUICK YTX4L-BS', '74431122522874', 3, 21500],
      ['CBF EMPAQ COMP WY150', '00156', null, 4600],
      ['SIN PRECIO', 'N-3', 1, null],
      [null, 'N-4', 1, 100],
      ['BATERIA REPETIDA', '74431122522874', 1, 1],
      ['REGALO DE PRUEBA', 'N-5', 0, 0],
      ['STOCK RARO', 'N-6', 'mucho', 100],
    ]);
    const rev = await revision(archivo);
    expect(rev.cambios).toMatchObject([{ fila: 2, id: A }]);
    expect(rev.nuevos).toEqual([
      { fila: 3, sku: '74431122522874', nombre: 'BATERIA QUICK YTX4L-BS', precio: 21500, stock: 3, visible: false, avisos: [] },
      { fila: 4, sku: '00156', nombre: 'CBF EMPAQ COMP WY150', precio: 4600, stock: 0, visible: false, avisos: [] },
      { fila: 8, sku: 'N-5', nombre: 'REGALO DE PRUEBA', precio: 0, stock: 0, visible: false, avisos: [expect.stringMatching(/A consultar/)] },
    ]);
    expect(rev.totalNuevos).toBe(3);
    expect(rev.totalSinProducto).toBe(0);
    expect(rev.errores.map((e) => [e.fila, e.errores[0]])).toEqual([
      [5, 'No está en la tienda y no trae precio para crearlo'],
      [6, 'No está en la tienda y no trae nombre para crearlo'],
      [7, 'El SKU está repetido: ya aparece en la fila 3'],
      [9, 'Stock: "mucho" no es un número entero'],
    ]);

    // Sin pedir que cree, solo actualiza lo que ya existe
    expect((await aplicar(archivo, rev.huella).expect(200)).body).toEqual({ aplicados: 1, creados: 0, subcategoriasCreadas: 0, fallidos: [] });
    expect(await ProductoModel.countDocuments({ categoria: FAMILIA_SIN_ASIGNAR })).toBe(0);

    const otra = await revision(archivo);
    expect(otra.cambios).toEqual([]);
    expect((await aplicar(archivo, otra.huella, '', 'si').expect(200)).body).toEqual({ aplicados: 0, creados: 3, subcategoriasCreadas: 0, fallidos: [] });
    const p = (await ProductoModel.findOne({ sku: '74431122522874' }).lean())!;
    expect(p).toMatchObject({
      slug: 'bateria-quick-ytx4l-bs', nombre: 'BATERIA QUICK YTX4L-BS', precio: 21500, stock: 3, oculto: true, demo: false,
      categoria: FAMILIA_SIN_ASIGNAR, subcategoria: SUBCATEGORIA_SIN_ASIGNAR, marca: 'Genérico', imagen: '/img/placeholder.webp',
      creadoEnPanel: true, editadoEn: null, original: { nombre: 'BATERIA QUICK YTX4L-BS', precio: 21500 },
    });
    expect(p.precioOferta).toBeUndefined();
    expect(await MovimientoModel.find({ producto: p.slug }).lean()).toMatchObject([{ tipo: 'entrada', cantidad: 3, stockDespues: 3, quien: ADMIN.email }]);
    expect(await MovimientoModel.countDocuments({ producto: 'cbf-empaq-comp-wy150' })).toBe(0);
    expect(await CambioModel.countDocuments({ accion: 'item.creado', 'detalle.archivo': 'bodega.xlsx' })).toBe(3);

    // No salen en la tienda; el panel los muestra como "Sin familia"
    await cliente().get(`/v1/productos/${p.slug}`).expect(404);
    expect(((await cliente().get('/v1/productos').expect(200)).body as { id: string }[]).some((x) => x.id === p.slug)).toBe(false);
    expect((await c.get(`/v1/admin/items/producto/${p.slug}`).expect(200)).body).toMatchObject({ grupo: 'Sin familia', subgrupo: 'Por asignar', oculto: true });

    // Subir el mismo archivo otra vez no crea nada: ya están en la tienda
    const tercera = await revision(archivo);
    expect([tercera.totalNuevos, tercera.cambios.length]).toEqual([0, 0]);
  });

  it('un agotado (stock 0) en un archivo sin columna Visible se oculta; con Visible manda esa columna', async () => {
    await ProductoModel.updateOne({ slug: C }, { $set: { stock: 0 } });
    const archivo = xlsx([
      ['Producto', 'SKU', 'Stock', 'Precio Venta Bruto'],
      ['AGOTADO', `SKU-${A}`, 0, 10000],
      ['YA ESTABA EN CERO', `SKU-${C}`, 0, 10000],
      ['CON STOCK', `SKU-${B}`, 4, 10000],
      ['NUEVO AGOTADO', 'N-0', 0, 5000],
    ]);
    const rev = await revision(archivo);
    expect(rev.campos).toEqual(['sku', 'precio', 'stock', 'visible']);
    expect(rev.cambios).toEqual([
      { fila: 2, id: A, nombre: expect.any(String), sku: `SKU-${A}`, avisos: ['Sin stock en el archivo: se oculta en la tienda'], cambios: [{ campo: 'stock', antes: 5, despues: 0 }, { campo: 'visible', antes: true, despues: false }] },
      { fila: 3, id: C, nombre: expect.any(String), sku: `SKU-${C}`, avisos: ['Sin stock en el archivo: se oculta en la tienda'], cambios: [{ campo: 'visible', antes: true, despues: false }] },
      { fila: 4, id: B, nombre: expect.any(String), sku: `SKU-${B}`, avisos: [], cambios: [{ campo: 'stock', antes: 5, despues: 4 }] },
    ]);
    expect(rev.nuevos).toMatchObject([{ sku: 'N-0', stock: 0 }]);
    expect((await aplicar(archivo, rev.huella, TODOS, 'si').expect(200)).body).toEqual({ aplicados: 3, creados: 1, subcategoriasCreadas: 0, fallidos: [] });
    expect(await producto(A)).toMatchObject({ stock: 0, oculto: true });
    expect(await producto(C)).toMatchObject({ stock: 0, oculto: true });
    expect(await producto(B)).toMatchObject({ stock: 4, oculto: false });
    expect(await ProductoModel.findOne({ sku: 'N-0' }).lean()).toMatchObject({ stock: 0, oculto: true });
    await cliente().get(`/v1/productos/${A}`).expect(404);

    // Vuelve a tener stock: no se muestra solo (lo decide el dueño)
    const repuesto = xlsx([['SKU', 'Stock'], [`SKU-${A}`, 3]]);
    await aplicar(repuesto, (await revision(repuesto)).huella).expect(200);
    expect(await producto(A)).toMatchObject({ stock: 3, oculto: true });

    // Con columna Visible, manda esa columna aunque el stock sea 0
    await ProductoModel.updateOne({ slug: D }, { $set: { oculto: false } });
    const conVisible = await revision(xlsx([['SKU', 'Stock', 'Visible'], [`SKU-${D}`, 0, 'Sí']]));
    expect(conVisible.cambios).toMatchObject([{ id: D, avisos: [], cambios: [{ campo: 'stock', despues: 0 }] }]);
  });

  it('un producto creado desde el Excel no se muestra hasta tener familia', async () => {
    const archivo = xlsx([['Nombre', 'SKU', 'Precio'], ['Producto importado', 'IMP-1', 9990]]);
    await aplicar(archivo, (await revision(archivo)).huella, '', 'si').expect(200);
    const slug = 'producto-importado';
    expect((await c.put(`/v1/admin/items/producto/${slug}`).send({ precio: 9990 }).expect(400)).body.error).toMatch(/familia/);
    await c.post(`/v1/admin/items/producto/${slug}/restaurar`).expect(400);
    const visible = await revision(xlsx([['SKU', 'Visible'], ['IMP-1', 'Sí']]));
    expect(visible.errores[0].errores[0]).toMatch(/escribe también su Familia/);
    // Guardar la ficha sin elegir familia funciona (por ejemplo, el stock)
    await c.patch(`/v1/admin/items/producto/${slug}/ficha`).send({ categoria: FAMILIA_SIN_ASIGNAR, subcategoria: SUBCATEGORIA_SIN_ASIGNAR, stock: 4 }).expect(200);
    await c.patch(`/v1/admin/items/producto/${slug}/ficha`).send({ categoria: FAMILIA_SIN_ASIGNAR, subcategoria: 'bujias' }).expect(400);
    await c.patch(`/v1/admin/items/producto/${slug}/ficha`).send({ categoria: 'repuestos', subcategoria: 'bujias' }).expect(200);
    await c.put(`/v1/admin/items/producto/${slug}`).send({ precio: 9990 }).expect(200);
    await cliente().get(`/v1/productos/${slug}`).expect(200);
    await ProductoModel.deleteOne({ slug });
  });

  it('pone familia y muestra en la tienda muchos productos de una vez, con el Excel que se descarga', async () => {
    const alta = xlsx([['Producto', 'SKU', 'Stock', 'Precio Venta Bruto'], ['Lote uno', 'L-1', 2, 1000], ['Lote dos', 'L-2', 2, 1000], ['Lote tres', 'L-3', 2, 1000]]);
    await aplicar(alta, (await revision(alta)).huella, '', 'si').expect(200);

    const archivo = xlsx([
      ['SKU', 'Visible', 'Familia', 'Subcategoría'],
      ['L-1', 'Sí', ' REPUESTOS ', 'bujias'],
      ['L-2', 'No', 'Sin familia', 'por-asignar'],
      ['L-3', 'Sí', 'Sin familia', 'por-asignar'],
      [`SKU-${A}`, null, 'Repuestos', 'Frenos'],
      [`SKU-${B}`, null, null, 'Bujías'],
    ]);
    const rev = await revision(archivo);
    expect(rev.campos).toEqual(['sku', 'visible', 'familia']);
    expect(rev.cambios).toEqual([
      { fila: 2, id: 'lote-uno', nombre: 'Lote uno', sku: 'L-1', avisos: [expect.stringMatching(/sin foto/)], cambios: [{ campo: 'familia', antes: 'Sin familia', despues: 'Repuestos / Bujías' }, { campo: 'visible', antes: false, despues: true }] },
      { fila: 6, id: B, nombre: expect.any(String), sku: `SKU-${B}`, avisos: [], cambios: [{ campo: 'familia', antes: 'Repuestos / Frenos', despues: 'Repuestos / Bujías' }] },
    ]);
    expect(rev.sinCambios).toBe(2);
    expect(rev.errores).toMatchObject([{ fila: 4, errores: [expect.stringMatching(/escribe también su Familia/)] }]);

    // Mostrar sin aplicar la familia no se puede: esa fila se informa y no cambia
    const parcial = (await aplicar(archivo, rev.huella, 'visible').expect(200)).body as ResultadoPlanilla;
    expect(parcial).toMatchObject({ aplicados: 0, fallidos: [{ fila: 2, errores: [expect.stringMatching(/familia/)] }] });
    expect(await producto('lote-uno')).toMatchObject({ oculto: true, categoria: FAMILIA_SIN_ASIGNAR });

    expect((await aplicar(archivo, rev.huella).expect(200)).body).toEqual({ aplicados: 2, creados: 0, subcategoriasCreadas: 0, fallidos: [] });
    expect(await producto('lote-uno')).toMatchObject({ categoria: 'repuestos', subcategoria: 'bujias', oculto: false });
    expect(await producto(B)).toMatchObject({ categoria: 'repuestos', subcategoria: 'bujias' });
    await cliente().get('/v1/productos/lote-uno').expect(200);
    expect(await CambioModel.find({ accion: 'item.importado', entidadId: 'lote-uno' }).lean()).toMatchObject([{ detalle: { familia: 'Repuestos / Bujías', visible: true } }]);
    await ProductoModel.deleteOne({ slug: 'lote-uno' });
    await ProductoModel.updateOne({ slug: B }, { $set: { subcategoria: 'frenos' } });
  });

  it('crea productos con familia y visibles si el archivo lo dice', async () => {
    const archivo = xlsx([
      ['Nombre', 'SKU', 'Precio', 'Visible', 'Familia', 'Subcategoría'],
      ['Nuevo visible', 'V-1', 1000, 'Sí', 'Repuestos', 'Frenos'],
      ['Nuevo con familia', 'V-2', 1000, null, 'Repuestos', 'Frenos'],
      ['Nuevo sin familia', 'V-3', 1000, 'Sí', null, null],
      ['Nuevo malo', 'V-4', 1000, 'quizás', 'Repuestos', 'Frenos'],
    ]);
    const rev = await revision(archivo);
    expect(rev.nuevos).toMatchObject([
      { sku: 'V-1', familia: 'Repuestos / Frenos', visible: true, avisos: [expect.stringMatching(/sin foto/)] },
      { sku: 'V-2', familia: 'Repuestos / Frenos', visible: false, avisos: [] },
      { sku: 'V-3', visible: false, avisos: [expect.stringMatching(/Queda oculto/)] },
    ]);
    expect(rev.errores).toMatchObject([{ fila: 5, errores: ['Visible: escribe Sí o No'] }]);
    expect((await aplicar(archivo, rev.huella, '', 'si').expect(200)).body).toEqual({ aplicados: 0, creados: 3, subcategoriasCreadas: 0, fallidos: [] });
    expect(await ProductoModel.findOne({ sku: 'V-1' }).lean()).toMatchObject({ categoria: 'repuestos', subcategoria: 'frenos', oculto: false });
    expect(await ProductoModel.findOne({ sku: 'V-2' }).lean()).toMatchObject({ categoria: 'repuestos', oculto: true });
    expect(await ProductoModel.findOne({ sku: 'V-3' }).lean()).toMatchObject({ categoria: FAMILIA_SIN_ASIGNAR, oculto: true });
    await ProductoModel.deleteMany({ sku: { $in: ['V-1', 'V-2'] } });
  });

  it('explica una familia o subcategoría mal escrita, con las opciones', async () => {
    const error = async (familia: Celda, sub: Celda) => (await revision(xlsx([['SKU', 'Familia', 'Subcategoría'], [`SKU-${A}`, familia, sub]]))).errores[0]?.errores[0];
    expect(await error('Repuesto', 'Frenos')).toMatch(/no existe "Repuesto". Opciones: Repuestos, /);
    expect(await error('Repuestos', 'Freno')).toMatch(/no existe "Freno" en Repuestos. Opciones: .*Frenos/);
    expect(await error('Accesorios', null)).toMatch(/falta escribirla/);
    expect(await error('Sin familia', null)).toMatch(/no puede quedar sin ella/);
    expect(await error('Repuestos', null)).toBeUndefined();
  });

  it('crea las subcategorías que faltan solo si se acepta, y solo las que se usan', async () => {
    const original = (await FamiliaModel.findById('repuestos').lean())!.subcategorias;
    const subs = async () => (await FamiliaModel.findById('repuestos').lean())!.subcategorias.slice(original.length);
    const enviar = (ruta: string, archivo: Buffer, datos: Record<string, string>) =>
      c.post(`/v1/admin/catalogo/importar/${ruta}`).field({ crearSubcategorias: 'si', ...datos }).attach('archivo', archivo, 'bodega.xlsx');
    try {
      // Una subcategoría renombrada conserva su dirección: la nueva no puede usar la misma
      await FamiliaModel.updateOne({ _id: 'repuestos' }, { $push: { subcategorias: { slug: 'cables-y-piolas', nombre: 'Controles' } } });
      original.push({ slug: 'cables-y-piolas', nombre: 'Controles' });
      const archivo = xlsx([
        ['SKU', 'Nombre', 'Precio', 'Visible', 'Familia', 'Subcategoría'],
        [`SKU-${A}`, null, null, null, 'Repuestos', 'Tensores de Cadena'],
        ['S-1', 'Nuevo uno', 1000, 'Sí', 'repuestos', 'tensores de cadena'],
        ['S-2', 'Nuevo dos', 1000, 'No', 'Repuestos', 'Cables y piolas'],
        ['S-3', 'Nuevo malo', 'abc', 'No', 'Repuestos', 'Solo en fila mala'],
        [`SKU-${B}`, null, null, null, 'Repuestos', '???'],
        [`SKU-${C}`, null, null, null, 'Inventada', 'Algo'],
      ]);

      const sin = await revision(archivo);
      const faltan = [
        { fila: 4, familia: 'Repuestos', nombre: 'Cables y piolas', productos: 1 },
        { fila: 2, familia: 'Repuestos', nombre: 'Tensores de Cadena', productos: 2 },
      ];
      expect(sin).toMatchObject({ crearSubcategorias: false, subcategoriasNuevas: faltan, cambios: [], nuevos: [], totalErrores: 6 });
      expect(sin.errores[0].errores).toEqual([expect.stringMatching(/no existe "Tensores de Cadena" en Repuestos. Opciones: (?!.*Tensores)/)]);

      const con = (await enviar('revisar', archivo, {}).expect(200)).body as RevisionPlanilla;
      expect(con).toMatchObject({ crearSubcategorias: true, subcategoriasNuevas: faltan, cambios: [{ fila: 2, cambios: [{ campo: 'familia', despues: 'Repuestos / Tensores de Cadena' }] }] });
      expect(con.nuevos).toMatchObject([{ sku: 'S-1', familia: 'Repuestos / Tensores de Cadena', visible: true }, { sku: 'S-2', familia: 'Repuestos / Cables y piolas' }]);
      expect(con.errores.map((e) => [e.fila, e.errores[0]])).toEqual([[5, expect.stringMatching(/Precio/)], [6, expect.stringMatching(/no es un nombre válido/)], [7, expect.stringMatching(/no existe "Inventada"/)]]);
      expect(await subs()).toEqual([]);

      // La huella de una revisión no sirve para aplicar con la otra opción
      await enviar('aplicar', archivo, { huella: sin.huella, campos: 'familia' }).expect(409);
      expect(await subs()).toEqual([]);

      // Sin crear productos, solo se crea la que usa el producto existente
      expect((await enviar('aplicar', archivo, { huella: con.huella, campos: 'familia' }).expect(200)).body).toEqual({ aplicados: 1, creados: 0, subcategoriasCreadas: 1, fallidos: [] });
      expect(await subs()).toEqual([{ slug: 'tensores-de-cadena', nombre: 'Tensores de Cadena' }]);
      expect(await producto(A)).toMatchObject({ categoria: 'repuestos', subcategoria: 'tensores-de-cadena' });

      const resto = (await enviar('revisar', archivo, {}).expect(200)).body as RevisionPlanilla;
      expect((await enviar('aplicar', archivo, { huella: resto.huella, crear: 'si' }).expect(200)).body).toEqual({ aplicados: 0, creados: 2, subcategoriasCreadas: 1, fallidos: [] });
      expect((await subs())[1]).toEqual({ slug: 'cables-y-piolas-2', nombre: 'Cables y piolas' });
      expect(await ProductoModel.findOne({ sku: 'S-2' }).lean()).toMatchObject({ subcategoria: 'cables-y-piolas-2' });
      expect(JSON.stringify((await cliente().get('/v1/catalogo').expect(200)).body)).toContain('tensores-de-cadena');
      expect(await CambioModel.find({ accion: 'familia.editada', 'detalle.archivo': 'bodega.xlsx' }).lean()).toMatchObject([{ entidadId: 'repuestos', detalle: { subcategoriasNuevas: 'Tensores de Cadena' } }, { detalle: { subcategoriasNuevas: 'Cables y piolas' } }]);
    } finally {
      await FamiliaModel.updateOne({ _id: 'repuestos' }, { $set: { subcategorias: original.filter((s) => s.nombre !== 'Controles') } });
      await ProductoModel.deleteMany({ sku: { $in: ['S-1', 'S-2'] } });
      await ProductoModel.updateOne({ slug: A }, { $set: { subcategoria: PRODUCTOS_SEMILLA[0].subcategoria } });
    }
  });

  it('un producto nuevo no puede llevarse el SKU que otra fila le pone a uno existente', async () => {
    const rev = await revision(xlsx([['Código web', 'SKU', 'Nombre', 'Precio'], [A, 'X-1', null, null], [null, 'x-1', 'Nuevo X', 1000]]));
    expect(rev.cambios).toMatchObject([{ id: A, cambios: [{ campo: 'sku', despues: 'X-1' }] }]);
    expect(rev.nuevos).toEqual([]);
    expect(rev.errores).toMatchObject([{ fila: 3, errores: [expect.stringMatching(/también quedaría en/)] }]);
  });

  it('revisa un archivo del tamaño del Excel del dueño (2.417 SKU nuevos) y la familia de paso no se puede crear', async () => {
    const filas: Celda[][] = Array.from({ length: 2417 }, (_, i) => [`REPUESTO DE PRUEBA ${i}`, String(900000 + i), (i % 7) + 1, 1000 + i]);
    const rev = await revision(xlsx([['Producto', 'SKU', 'Stock', 'Precio Venta Bruto'], ...filas]));
    expect([rev.filas, rev.totalNuevos, rev.nuevos.length, rev.totalErrores]).toEqual([2417, 2417, 500, 0]);
    await c.post('/v1/admin/familias').send({ nombre: 'Sin familia', subcategorias: [{ slug: 'x', nombre: 'X' }] }).expect(409);
  });

  it('acepta CSV y explica los archivos que no sirven', async () => {
    const csv = await revision(Buffer.from(`SKU;Precio\nSKU-${A};$ 12.990\n`), 'precios.csv');
    expect(csv.cambios[0].cambios).toEqual([{ campo: 'precio', antes: 10000, despues: 12990 }]);
    const error = async (b: Buffer) => (await revisar(b).expect(400)).body.error as string;
    expect(await error(Buffer.from('d0cf11e0a1b11ae1', 'hex'))).toMatch(/\.xls/);
    expect(await error(Buffer.from('<html><table></table></html>'))).toMatch(/\.xls/);
    expect(await error(Buffer.from([1, 0, 2]))).toMatch(/no es un Excel/);
    expect(await error(Buffer.from('a'))).toMatch(/títulos/);
    expect(await error(xlsx([['Nombre', 'Precio'], ['x', 1]]))).toMatch(/"SKU"/);
    expect(await error(xlsx([['SKU', 'Precio', 'Precio venta'], ['x', 1, 2]]))).toMatch(/dos columnas/);
    expect(await error(Buffer.alloc(MAX_PLANILLA_MB * 1024 * 1024 + 1))).toBe('El archivo pesa más de 5 MB');
    await aplicar(xlsx([['SKU', 'Precio'], ['x', 1]]), 'corta').expect(400);
    await aplicar(xlsx([['SKU', 'Precio'], ['x', 1]]), 'a'.repeat(64), 'nombre').expect(400);
    await aplicar(xlsx([['SKU', 'Precio'], ['x', 1]]), 'a'.repeat(64), '').expect(400);
    await aplicar(xlsx([['SKU', 'Precio'], ['x', 1]]), 'a'.repeat(64), 'precio', 'tal vez' as 'si').expect(400);
    await cliente().post('/v1/admin/catalogo/importar/revisar').expect(401);
  });
});
