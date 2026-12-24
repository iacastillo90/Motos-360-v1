/** Tarea 2.3: compatibilidad de repuestos por moto (regla, texto del Excel, propuestas, carga en grupo y filtro). */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  compatibilidadSegura, compatibleCon, escribirMotoParam, leerCompatibilidades, leerMotoParam, motosConRepuestos, textoCompatibilidades,
  type Compatibilidad, type Producto, type RevisionPlanilla, type SugerenciaMoto,
} from '@motos360/shared';
import { escribirXlsx, leerXlsx, type Celda } from '../src/lib/xlsx';
import { CambioModel } from '../src/modules/auditoria/cambio.model';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { motosEnNombre } from '../src/modules/catalogo/sugerencias-moto';
import { cargarCatalogoInicial, PRODUCTOS_SEMILLA } from '../src/seed/seed';
import { admin, app, cliente, conRol } from './ayuda';

const [A, B, C, D] = PRODUCTOS_SEMILLA.filter((p) => p.categoria === 'repuestos' && p.subcategoria === 'frenos').map((p) => p.id);
const pieza = (...compatibilidad: Compatibilidad[]) => ({ compatibilidad });
const de = async (id: string) => (await ProductoModel.findOne({ slug: id }).lean())!.compatibilidad;
const cg: Compatibilidad = { marca: 'Honda', modelo: 'CG125', cilindrada: 125, anioDesde: 1990, anioHasta: 2005 };

describe('regla', () => {
  it('compara sin espacios, guiones ni mayúsculas, pero no confunde modelos parecidos', () => {
    const p = pieza({ marca: 'Honda', modelo: 'CB 190R' });
    expect(compatibleCon(p, { marca: 'honda', modelo: 'cb-190r' })).toBe(true);
    expect(compatibleCon(p, { marca: 'Honda', modelo: 'CB190' })).toBe(false);
    expect(compatibleCon(p, { marca: 'Yamaha', modelo: 'CB190R' })).toBe(false);
  });

  it('filtra por cilindrada y no supone la que no está anotada', () => {
    expect(compatibleCon(pieza(cg), { marca: 'Honda', cilindrada: 125 })).toBe(true);
    expect(compatibleCon(pieza(cg), { marca: 'Honda', cilindrada: 150 })).toBe(false);
    const sinCc = pieza({ marca: 'Honda', modelo: 'CB1' });
    expect(compatibleCon(sinCc, { marca: 'Honda', cilindrada: 125 })).toBe(false);
    expect(compatibleCon(sinCc, { marca: 'Honda', modelo: 'CB1', cilindrada: 125 })).toBe(true);
  });

  it('solo es segura con el modelo y, si la pieza es de ciertos años, con el año', () => {
    expect(compatibilidadSegura(pieza(cg), { marca: 'Honda' })).toBe(false);
    expect(compatibilidadSegura(pieza(cg), { marca: 'Honda', modelo: 'CG125' })).toBe(false);
    expect(compatibilidadSegura(pieza(cg), { marca: 'Honda', modelo: 'CG125', anio: 2000 })).toBe(true);
    expect(compatibilidadSegura(pieza(cg), { marca: 'Honda', modelo: 'CG125', anio: 2010 })).toBe(false);
    expect(compatibilidadSegura(pieza({ marca: 'Honda', modelo: 'Navi' }), { marca: 'Honda', modelo: 'Navi' })).toBe(true);
  });

  it('lee y escribe la dirección ?moto=, e ignora lo que no es un año o una cilindrada', () => {
    const m = { marca: 'Honda', modelo: 'CG125', anio: 2000, cilindrada: 125 };
    expect(leerMotoParam(escribirMotoParam(m))).toEqual(m);
    expect(escribirMotoParam({ marca: 'Honda', cilindrada: 125 })).toBe('Honda|||125');
    expect(leerMotoParam('Honda|CG125|abc|-3')).toEqual({ marca: 'Honda', modelo: 'CG125' });
    expect(leerMotoParam('|CG125')).toBeNull();
    expect(leerMotoParam(null)).toBeNull();
  });

  it('las opciones salen de lo confirmado, sin repetir la misma moto escrita distinto', () => {
    expect(motosConRepuestos([pieza(cg, { marca: 'Yamaha', modelo: 'FZ16' }), pieza({ marca: 'HONDA', modelo: 'CG 125', cilindrada: 125 }), pieza()])).toEqual([
      { marca: 'Honda', modelos: [{ modelo: 'CG125', cilindradas: [125] }] },
      { marca: 'Yamaha', modelos: [{ modelo: 'FZ16', cilindradas: [] }] },
    ]);
  });
});

describe('texto del Excel', () => {
  it('lo que se descarga se vuelve a leer igual', () => {
    const lista: Compatibilidad[] = [cg, { marca: 'Royal Enfield', modelo: 'Classic 350', anioDesde: 2020 }, { marca: 'Yamaha', modelo: 'MT-03', anioHasta: 2015 }, { marca: 'Suzuki', modelo: 'GN125', anioDesde: 2010, anioHasta: 2010 }];
    const texto = textoCompatibilidades(lista);
    expect(texto).toBe('Honda CG125 (125 cc, 1990-2005); Royal Enfield Classic 350 (desde 2020); Yamaha MT-03 (hasta 2015); Suzuki GN125 (2010)');
    expect(leerCompatibilidades(texto)).toEqual({ lista, errores: [] });
  });

  it('acepta una moto por línea y no repite', () => {
    expect(leerCompatibilidades('honda CG125\nYamaha FZ16;; Honda cg-125').lista).toEqual([{ marca: 'Honda', modelo: 'CG125' }, { marca: 'Yamaha', modelo: 'FZ16' }]);
  });

  it.each([
    ['CG125', /no se reconoce la marca/],
    ['Honda', /falta el modelo/],
    ['Honda CG125 1990-2005', /entre paréntesis/],
    ['Honda CG125 2005', /entre paréntesis/],
    ['Honda CG125, Yamaha FZ16', /más de una moto/],
    ['Honda CG125 Yamaha FZ16', /más de una moto/],
    ['Honda NXR125/150', /más de una moto/],
    ['Honda CG125 (roja)', /no se entiende "roja"/],
    ['Honda CG125 (2005-1990)', /menor que el último/],
    ['Honda CG125 (1890)', /año no es válido/],
    ['Honda CG125 (125 cc', /no se entiende/],
  ])('"%s" es un error, no se adivina', (t, error) => {
    const r = leerCompatibilidades(t);
    expect(r.lista).toEqual([]);
    expect(r.errores.join()).toMatch(error);
  });
});

describe('propuestas a partir del nombre', () => {
  const textos = (n: string) => motosEnNombre(n).map((x) => `${x.moto.marca} ${x.moto.modelo}`);

  it.each([
    ['FILTRO AIRE GN125 HIBARI', ['Suzuki GN125']],
    ['CABLE ACELERADOR CB 190 R', ['Honda CB190R']],
    ['CUBETA DIRECCION YAMAHA YZF R-15 / ICHIBAN', ['Yamaha YZF-R15']],
    ['CBF FOCO DEL FZ 2.0', ['Yamaha FZ 2.0']],
    ['FILTRO ACEITE PULSAR 200NS GUANGBO', ['Bajaj Pulsar NS200']],
    ['CERCHA PARTIDA YAM YBR125/XTZ125 (M.V)', ['Yamaha YBR125', 'Yamaha XTZ125']],
    ['CBF FILTRO AIRE FZ16 2.0', ['Yamaha FZ 2.0']],
    ['CBF BIELA ELITE NEW 125', ['Honda New Elite 125']],
    // No proponer es mejor que proponer mal
    ['CBF PASTILLAS FRENO RV 2002 (304)/ V STORM', []],
    ['CDI GY6 GUANGBO', []],
    ['FILTRO AIRE UNIVERSAL CG125', []],
    ['BIELA COMPLETA LIFAN CG125', []],
    ['BATERIA QUICK YTZ8V-BS', []],
    ['CADENA TR. EK 428H114JP', []],
  ])('%s', (nombre, esperado) => expect(textos(nombre)).toEqual(esperado));

  it('avisa si el nombre parece traer años u otra moto', () => {
    expect(motosEnNombre('PISTON COMPLETO YAMAHA YZ80 9301')[0].avisos.join()).toMatch(/años/);
    expect(motosEnNombre('PISTON COMPLETO YAMAHA 0.50 DT125 79 / 86')[0].avisos.join()).toMatch(/años/);
    expect(motosEnNombre('KIT TRANSMISION NXR125/150')[0].avisos.join()).toMatch(/otra moto/);
    expect(motosEnNombre('CABLE TACOMETRO EN/GN125 HIBARI')[0].avisos.join()).toMatch(/otra moto/);
    expect(motosEnNombre('CBF FOCO DELANTERO YZF R15 V2')[0].avisos.join()).toMatch(/versión/);
    expect(motosEnNombre('CBF FOCO DEL FZ 2.0')[0].avisos).toEqual([]);
    expect(motosEnNombre('FILTRO AIRE KAWASAKI Z400 / HIBARI')[0].avisos).toEqual([]);
  });
});

describe('API', () => {
  let c: Awaited<ReturnType<typeof admin>>;
  const grupo = (accion: string, moto: object, productos: string[]) => c.post('/v1/admin/catalogo/compatibilidad').send({ accion, moto, productos });

  beforeAll(async () => {
    await cargarCatalogoInicial();
    c = await admin();
  });
  beforeEach(async () => {
    await ProductoModel.updateMany({}, { $set: { compatibilidad: [], oculto: false } });
    await CambioModel.deleteMany({});
  });

  it('propone sin guardar nada ni mostrarlo en la tienda, y deja de proponer lo confirmado', async () => {
    await ProductoModel.updateOne({ slug: A }, { $set: { nombre: 'PASTILLAS FRENO GN125' } });
    const sug = async () => ((await c.get('/v1/admin/catalogo/compatibilidad/sugerencias').expect(200)).body as SugerenciaMoto[]).filter((s) => s.id === A);
    expect(await sug()).toEqual([{ id: A, moto: { marca: 'Suzuki', modelo: 'GN125', cilindrada: 125 }, avisos: [] }]);
    expect(await de(A)).toEqual([]);
    expect((await cliente().get(`/v1/productos/${A}`)).body.compatibilidad).toEqual([]);
    await grupo('agregar', { marca: 'Suzuki', modelo: 'GN 125', anioDesde: 1995 }, [A]).expect(200);
    expect(await sug()).toEqual([]);
  });

  it('agrega una moto a varios productos sin tocar las que tenían, la registra y se puede deshacer', async () => {
    const otra = { marca: 'Yamaha', modelo: 'FZ16' };
    await ProductoModel.updateOne({ slug: A }, { $set: { compatibilidad: [otra] } });
    await ProductoModel.updateOne({ slug: B }, { $set: { compatibilidad: [{ ...cg, modelo: 'CG 125' }] } });
    const r = await grupo('agregar', cg, [A, B, C]).expect(200);
    expect(r.body.cambiados.sort()).toEqual([A, C].sort());
    expect(await de(A)).toEqual([otra, cg]);
    expect(await de(B)).toHaveLength(1);
    expect(await CambioModel.find({ accion: 'item.moto-agregada' }).lean()).toMatchObject([{ detalle: { moto: 'Honda CG125 (125 cc, 1990-2005)' } }, {}]);

    // Deshacer quita solo esa moto con esos años
    await ProductoModel.updateOne({ slug: C }, { $push: { compatibilidad: { marca: 'Honda', modelo: 'CG125' } } });
    expect((await grupo('quitar', cg, r.body.cambiados).expect(200)).body.cambiados).toHaveLength(2);
    expect(await de(A)).toEqual([otra]);
    expect(await de(C)).toEqual([{ marca: 'Honda', modelo: 'CG125' }]);
    expect(await de(B)).toHaveLength(1);
  });

  it('valida la moto, los productos y el permiso', async () => {
    await grupo('agregar', { marca: 'Honda', modelo: '' }, [A]).expect(400);
    await grupo('agregar', { ...cg, cilindrada: 0 }, [A]).expect(400);
    await grupo('agregar', { ...cg, anioDesde: 2010 }, [A]).expect(400);
    await grupo('agregar', cg, []).expect(400);
    await grupo('borrar', cg, [A]).expect(400);
    await grupo('agregar', cg, [A, 'no-existe']).expect(409);
    expect(await de(A)).toEqual([]);
    const v = await conRol('vendedor');
    await v.post('/v1/admin/catalogo/compatibilidad').send({ accion: 'agregar', moto: cg, productos: [A] }).expect(403);
    await v.get('/v1/admin/catalogo/compatibilidad/sugerencias').expect(403);
    await cliente().post('/v1/admin/catalogo/compatibilidad').send({ accion: 'agregar', moto: cg, productos: [A] }).expect(401);
  });

  it('la ficha guarda la cilindrada', async () => {
    await c.patch(`/v1/admin/items/producto/${A}/ficha`).send({ compatibilidad: [cg] }).expect(200);
    expect((await cliente().get(`/v1/productos/${A}`)).body.compatibilidad).toEqual([cg]);
  });

  it('GET /v1/productos?moto= y el MCP entregan solo lo confirmado', async () => {
    await grupo('agregar', cg, [A, B]).expect(200);
    await ProductoModel.updateOne({ slug: B }, { $set: { oculto: true } });
    const ids = async (moto: string) => ((await cliente().get('/v1/productos').query({ moto }).expect(200)).body as Producto[]).map((p) => p.id);
    expect(await ids('Honda|CG125|2000')).toEqual([A]);
    expect(await ids('honda|||125')).toEqual([A]);
    expect(await ids('Honda|CG125|2010')).toEqual([]);
    await cliente().get('/v1/productos').query({ moto: '|CG125' }).expect(400);

    const mcp = async (moto: unknown) =>
      (await cliente(app()).post('/mcp').send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'buscar_productos', arguments: { moto } } }).expect(200)).body.result;
    expect((await mcp({ marca: 'Honda', modelo: 'CG125', anio: 2000 })).structuredContent.productos.map((p: Producto) => p.id)).toEqual([A]);
    expect((await mcp({ modelo: 'CG125' })).isError).toBe(true);
  });

  describe('Excel', () => {
    const xlsx = (...filas: Celda[][]) => Buffer.from(escribirXlsx({ nombre: 'Productos', anchos: [], filas }));
    const revisar = async (f: Buffer) => (await c.post('/v1/admin/catalogo/importar/revisar').attach('archivo', f, 'motos.xlsx').expect(200)).body as RevisionPlanilla;
    const aplicar = (f: Buffer, huella: string, campos: string, crear = 'no') =>
      c.post('/v1/admin/catalogo/importar/aplicar').field('huella', huella).field('campos', campos).field('crear', crear).attach('archivo', f, 'motos.xlsx').expect(200);

    it('descarga lo confirmado y lo sugerido por separado, y volver a subirlo no confirma nada', async () => {
      await ProductoModel.updateOne({ slug: A }, { $set: { nombre: 'PASTILLAS FRENO GN125' } });
      // Un modelo escrito a mano en la ficha que el Excel no sabría leer: igual no es un cambio
      await ProductoModel.updateOne({ slug: B }, { $set: { nombre: 'DISCO FZ16', compatibilidad: [{ marca: 'Rara', modelo: 'X (importada)' }] } });
      const r = await c.get('/v1/admin/catalogo/exportar').buffer(true).parse((res, cb) => {
        const partes: Buffer[] = [];
        res.on('data', (d: Buffer) => partes.push(d)).on('end', () => cb(null, Buffer.concat(partes)));
      });
      const { filas } = leerXlsx(r.body, 1000)[0];
      const col = (t: string) => filas[0].celdas.indexOf(t);
      const celdas = (id: string) => filas.find((f) => f.celdas[col('Código web')] === id)!.celdas;
      const vacio = (v: Celda | undefined) => v ?? '';
      expect([vacio(celdas(A)[col('Motos compatibles')]), celdas(A)[col('Motos sugeridas (sin confirmar)')]]).toEqual(['', 'Suzuki GN125 (125 cc)']);
      expect([celdas(B)[col('Motos compatibles')], vacio(celdas(B)[col('Motos sugeridas (sin confirmar)')])]).toEqual(['Rara X (importada)', '']);
      expect(await revisar(r.body)).toMatchObject({ cambios: [], totalErrores: 0 });
    });

    it('reemplaza, quita con 0, respeta la celda vacía y marca las que no se entienden', async () => {
      const antes = [{ marca: 'Yamaha', modelo: 'FZ16' }];
      await ProductoModel.updateMany({ slug: { $in: [A, B, C] } }, { $set: { compatibilidad: antes } });
      const f = xlsx(['Código web', 'Motos compatibles'], [A, 'Honda CG125 (125 cc, 1990-2005)\nYamaha FZ16'], [B, 0], [C, ''], [D, 'la de Juan']);
      const rev = await revisar(f);
      expect(rev.cambios.map((x) => x.cambios)).toEqual([
        [{ campo: 'compatibilidad', antes: 'Yamaha FZ16', despues: 'Honda CG125 (125 cc, 1990-2005); Yamaha FZ16' }],
        [{ campo: 'compatibilidad', antes: 'Yamaha FZ16', despues: null }],
      ]);
      expect(rev.errores[0].errores.join()).toMatch(/Motos compatibles: en "la de Juan" no se reconoce la marca/);
      expect(await de(A)).toEqual(antes);
      await aplicar(f, rev.huella, 'compatibilidad');
      expect(await de(A)).toEqual([cg, ...antes]);
      expect(await de(B)).toEqual([]);
      expect(await de(C)).toEqual(antes);
    });

    it('un producto nuevo se crea con sus motos', async () => {
      const f = xlsx(['SKU', 'Producto', 'Precio', 'Motos compatibles'], ['MOTO-1', 'FILTRO AIRE CG125 PRUEBA', 5000, 'Honda CG125'], ['MOTO-2', 'FILTRO AIRE FZ16 PRUEBA', 5000, '']);
      const rev = await revisar(f);
      expect(rev.nuevos.map((n) => n.compatibilidad)).toEqual([[{ marca: 'Honda', modelo: 'CG125' }], undefined]);
      await aplicar(f, rev.huella, '', 'si');
      expect((await ProductoModel.findOne({ sku: 'MOTO-1' }).lean())!.compatibilidad).toEqual([{ marca: 'Honda', modelo: 'CG125' }]);
      expect((await ProductoModel.findOne({ sku: 'MOTO-2' }).lean())!.compatibilidad).toEqual([]);
    });
  });
});
