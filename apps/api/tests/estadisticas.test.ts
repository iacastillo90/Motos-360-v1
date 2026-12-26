/**
 * Estadísticas del panel (tarea 4.13): lo que manda la tienda (POST /v1/medicion), los contadores del asistente
 * y lo que responden /v1/admin/estadisticas y su Excel. Las cifras tienen que cuadrar con lo que se mandó.
 */
import { randomBytes } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { nuevoPedidoSchema, type EstadisticasAsistente, type EstadisticasProductos, type EstadisticasVentas, type EstadisticasVisitas, type EstadisticasZonas } from '@motos360/shared';
import { leerXlsx } from '../src/lib/xlsx';
import { fechaLocal, iniciosDePeriodo } from '../src/lib/zona-horaria';
import { contar, MAX_CLAVES_DIA } from '../src/modules/estadisticas/contador.service';
import { estadisticasVisitas, estadisticasVentas } from '../src/modules/estadisticas/estadisticas.service';
import { ConteoModel, PresenciaModel } from '../src/modules/estadisticas/medicion.model';
import { paginaDe, registrarMedicion } from '../src/modules/estadisticas/medicion.service';
import { inicioDe, periodosDe } from '../src/modules/estadisticas/periodos';
import { MotoModel } from '../src/modules/catalogo/moto.model';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { resumenPanel } from '../src/modules/resumen/resumen.service';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { app, cliente, conRol } from './ayuda';

const P = 'motor-baterias-02';
const a = app();
type Agente = Awaited<ReturnType<typeof conRol>>;
let dueno: Agente;
let vendedor: Agente;
const visita = () => randomBytes(16).toString('hex');
const medir = (eventos: object[], id = visita()) => cliente(a).post('/v1/medicion').send({ visita: id, eventos });
const leer = async <T>(seccion: string, por = 'dia', c = dueno) => (await c.get(`/v1/admin/estadisticas/${seccion}?por=${por}`).expect(200)).body as T;

let n = 0;
const venta = (total: number, pagadoEn: Date, extra: object = {}) =>
  PedidoModel.create({
    numero: `P-9999-${String(++n).padStart(4, '0')}`,
    token: visita(),
    estado: 'pagado',
    lineas: [{ productoId: P, nombre: 'Batería', imagen: '', precioUnitario: total / 2, cantidad: 2 }],
    subtotal: total,
    total,
    cliente: { nombre: 'Rosa Privada', email: 'rosa@correo.cl', telefono: '+56 9 0000 0000' },
    despacho: { tipo: 'retiro' },
    pago: { metodo: 'mercadopago', estado: 'approved', pagadoEn },
    historial: [],
    ...extra,
  });

beforeAll(async () => {
  await cargarCatalogoInicial();
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.asistente.activo': true } });
  dueno = await conRol('dueno', a);
  vendedor = await conRol('vendedor', a);
});
beforeEach(async () => {
  await Promise.all([ConteoModel.deleteMany({}), PresenciaModel.deleteMany({}), PedidoModel.deleteMany({})]);
});

describe('periodos', () => {
  const ahora = new Date('2026-12-26T18:00:00Z');
  it('30 días, 12 semanas desde el lunes y 12 meses, terminando hoy', () => {
    const dias = periodosDe('dia', ahora);
    expect(dias).toHaveLength(30);
    expect(dias[0]).toEqual({ desde: '2026-11-27', hasta: '2026-11-27' });
    expect(dias.at(-1)).toEqual({ desde: '2026-12-26', hasta: '2026-12-26' });
    const semanas = periodosDe('semana', ahora);
    expect(semanas.at(-1)).toEqual({ desde: '2026-12-21', hasta: '2026-12-26' });
    expect(semanas.at(-2)).toEqual({ desde: '2026-12-14', hasta: '2026-12-20' });
    const meses = periodosDe('mes', ahora);
    expect(meses[0]).toEqual({ desde: '2026-01-01', hasta: '2026-01-31' });
    expect(meses[1].hasta).toBe('2026-02-28');
    expect(meses.at(-1)).toEqual({ desde: '2026-12-01', hasta: '2026-12-26' });
  });
  it('el día es el de Chile y el domingo es de la semana que termina', () => {
    expect(periodosDe('dia', new Date('2026-12-27T01:00:00Z')).at(-1)!.desde).toBe('2026-12-26');
    expect(inicioDe('semana', '2026-12-27')).toBe('2026-12-21');
  });
});

describe('POST /v1/medicion', () => {
  it('sin mediciones, el panel lo dice en vez de inventar', async () => {
    const e = await leer<EstadisticasVisitas>('visitas');
    expect(e).toMatchObject({ medidoDesde: null, enLinea: 0, hoy: 0, semana: 0, mes: 0, paginas: [] });
    expect(e.periodos).toHaveLength(30);
  });

  it('cuenta visitas una vez, páginas todas, y quién está en línea', async () => {
    const id = visita();
    await medir([{ t: 'pagina', ruta: '/' }, { t: 'pagina', ruta: '/repuestos/' }], id).expect(204);
    await medir([{ t: 'pagina', ruta: '/' }], id).expect(204);
    await medir([], id).expect(204);
    await medir([{ t: 'pagina', ruta: '/' }]).expect(204);
    const e = await leer<EstadisticasVisitas>('visitas');
    expect(e).toMatchObject({ medidoDesde: fechaLocal(new Date()), enLinea: 2, hoy: 2, semana: 2, mes: 2 });
    expect(e.periodos.at(-1)).toMatchObject({ visitas: 2, paginas: 4 });
    expect(e.paginas).toEqual([{ ruta: '/', vistas: 3 }, { ruta: '/repuestos', vistas: 1 }]);
  });

  it('volver después de 30 minutos es otra visita, y a los 3 minutos ya no está en línea', async () => {
    const id = visita();
    const t0 = new Date('2026-12-26T15:00:00Z');
    const mas = (min: number) => new Date(t0.getTime() + min * 60_000);
    await registrarMedicion({ visita: id, eventos: [] }, t0);
    await registrarMedicion({ visita: id, eventos: [] }, mas(29));
    expect((await estadisticasVisitas({ por: 'dia', verMontos: true, ahora: mas(31) })).enLinea).toBe(1);
    const despues = await estadisticasVisitas({ por: 'dia', verMontos: true, ahora: mas(33) });
    expect(despues).toMatchObject({ enLinea: 0, hoy: 1 });
    await registrarMedicion({ visita: id, eventos: [] }, mas(60));
    expect((await estadisticasVisitas({ por: 'dia', verMontos: true, ahora: mas(60) })).hoy).toBe(2);
  });

  it('envíos de la misma visita al mismo tiempo no pierden ni repiten nada', async () => {
    const id = visita();
    await Promise.all(Array.from({ length: 20 }, () => registrarMedicion({ visita: id, eventos: [{ t: 'pagina', ruta: '/motos' }] })));
    expect(await leer<EstadisticasVisitas>('visitas')).toMatchObject({ hoy: 1, paginas: [{ ruta: '/motos', vistas: 20 }] });
  });

  it('no guarda datos personales: ni número de pedido, ni correo o teléfono buscado, ni IP', async () => {
    expect(paginaDe('/pedido/P-2612-0001')).toBe('/pedido');
    expect(paginaDe('/motos/yamaha-r3')).toBe('/motos/ficha');
    await medir([
      { t: 'pagina', ruta: '/pedido/P-2612-0001' },
      { t: 'busqueda', texto: 'casco juan@correo.cl', resultados: 0 },
      { t: 'busqueda', texto: '+56 9 8765 4321', resultados: 0 },
    ]).expect(204);
    const todo = JSON.stringify([await ConteoModel.find().lean(), await PresenciaModel.find().lean()]);
    expect(todo).not.toMatch(/2612-0001|juan|8765|127\.0\.0\.1|ipHash/);
    expect((await leer<EstadisticasProductos>('productos')).busquedas).toEqual([{ texto: 'casco', n: 1, sinResultados: 1 }]);
  });

  it('rechaza lo mal formado y exige el origen de la tienda', async () => {
    await medir([{ t: 'pagina', ruta: 'https://otro.cl' }]).expect(400);
    await medir([{ t: 'producto', id: '$where' }]).expect(400);
    await medir([{ t: 'zona', id: 'pie', n: 1000 }]).expect(400);
    await medir(Array(31).fill({ t: 'pagina', ruta: '/' })).expect(400);
    await cliente(a).post('/v1/medicion').send({ visita: 'rosa', eventos: [] }).expect(400);
    await cliente(a).post('/v1/medicion').set('Origin', 'https://otro.cl').send({ visita: visita(), eventos: [] }).expect(403);
    expect(await ConteoModel.countDocuments()).toBe(0);
  });

  it('con el tope de claves del día, lo nuevo se ignora y lo que ya se contaba sigue', async () => {
    const dia = fechaLocal(new Date());
    await ConteoModel.insertMany(Array.from({ length: MAX_CLAVES_DIA }, (_, i) => ({ _id: `${dia}|busqueda|x${i}`, dia, tipo: 'busqueda', clave: `x${i}`, n: 1, creadoEn: new Date() })));
    await contar([{ tipo: 'busqueda', clave: 'nueva' }, { tipo: 'busqueda', clave: 'x5' }, { tipo: 'pagina', clave: '/' }]);
    expect(await ConteoModel.findById(`${dia}|busqueda|nueva`)).toBeNull();
    expect((await ConteoModel.findById(`${dia}|busqueda|x5`))!.n).toBe(2);
    expect(await ConteoModel.findById(`${dia}|pagina|/`)).not.toBeNull();
  });
});

describe('productos y zonas', () => {
  it('ordena lo visto, buscado, preguntado y agregado; lo que no está en el catálogo no sale', async () => {
    const moto = (await MotoModel.findOne().lean())!.slug;
    await medir([
      ...Array(3).fill({ t: 'producto', id: P }), { t: 'producto', id: moto }, ...Array(5).fill({ t: 'producto', id: 'inventado-99' }),
      { t: 'carro', id: P }, { t: 'whatsapp', id: moto }, { t: 'whatsapp', id: moto },
      { t: 'busqueda', texto: ' Batería ', resultados: 4 }, { t: 'busqueda', texto: 'bateria', resultados: 0 },
    ]).expect(204);
    await contar([{ tipo: 'chat-ficha', clave: P }]);
    const e = await leer<EstadisticasProductos>('productos', 'semana');
    expect(e.vistos.map((p) => [p.id, p.tipo, p.n])).toEqual([[P, 'producto', 3], [moto, 'moto', 1]]);
    expect(e.vistos[0].nombre).toMatch(/bater/i);
    expect(e.busquedas).toEqual([{ texto: 'bateria', n: 2, sinResultados: 1 }]);
    expect(e.preguntados.map((p) => [p.id, p.n, p.whatsapp, p.asistente])).toEqual([[moto, 2, 2, 0], [P, 1, 0, 1]]);
    expect(e.alCarro.map((p) => p.id)).toEqual([P]);
  });

  it('suma los clics por zona y descarta las zonas que no existen', async () => {
    await medir([{ t: 'zona', id: 'inicio-ofertas', n: 7 }, { t: 'zona', id: 'pie', n: 2 }, { t: 'zona', id: 'constructor', n: 9 }]).expect(204);
    const e = await leer<EstadisticasZonas>('zonas', 'mes');
    expect(e.total).toBe(9);
    expect(e.zonas.map((z) => [z.id, z.pagina, z.toques])).toEqual([['inicio-ofertas', 'Inicio', 7], ['pie', 'Todas las páginas', 2]]);
  });
});

describe('ventas', () => {
  it('cuadra con el Resumen: mismas reglas, sin anulados y restando lo devuelto en parte', async () => {
    const ahora = new Date();
    const { dia } = iniciosDePeriodo(ahora);
    await venta(10_000, ahora);
    await venta(20_000, dia, { pago: { estado: 'approved', pagadoEn: dia, reversa: { situacion: 'reembolso-parcial', monto: 5000, en: ahora } } });
    await venta(99_000, ahora, { estado: 'cancelado' });
    await venta(99_000, ahora, { pago: { estado: 'approved', pagadoEn: ahora, reversa: { situacion: 'contracargo', monto: 99_000, en: ahora } } });
    await venta(7000, new Date(dia.getTime() - 1));
    const e = await leer<EstadisticasVentas>('ventas');
    const r = await resumenPanel({ verMontos: true, verCatalogo: false, verSolicitudes: false });
    expect(e.hoy).toEqual({ pedidos: 2, unidades: 4, monto: 25_000 });
    for (const [mio, suyo] of [[e.hoy, r.ventas.dia], [e.semana, r.ventas.semana], [e.mes, r.ventas.mes]] as const) {
      expect([mio.pedidos, mio.monto]).toEqual([suyo.pedidos, suyo.monto]);
    }
    expect(e.periodos.at(-1)).toMatchObject({ pedidos: 2, monto: 25_000 });
    expect(e.periodos.at(-2)).toMatchObject({ pedidos: 1, monto: 7000 });
    expect(e.productos).toEqual([expect.objectContaining({ id: P, n: 6 })]);
  });

  it('por semana y por mes suma los mismos pedidos, también el primer día del mes', async () => {
    const ahora = new Date('2026-12-26T18:00:00Z');
    await venta(1000, new Date('2026-12-01T03:00:00Z')); // 00:00 del 1-dic en Chile
    await venta(2000, new Date('2026-12-01T02:59:59Z')); // todavía 30-nov
    const e = await estadisticasVentas({ por: 'mes', verMontos: true, ahora });
    expect(e.periodos.slice(-2).map((p) => p.monto)).toEqual([2000, 1000]);
    expect(e.mes.monto).toBe(1000);
    expect((await estadisticasVentas({ por: 'semana', verMontos: true, ahora })).total.monto).toBe(3000);
  });

  it('el vendedor ve cantidades, sin ningún monto, tampoco en el Excel', async () => {
    await venta(43_210, new Date(), { conAsistente: true });
    expect(await leer<EstadisticasVentas>('ventas', 'dia', vendedor)).toMatchObject({ verMontos: false, hoy: { pedidos: 1, unidades: 2 } });
    for (const s of ['ventas', 'asistente']) expect(JSON.stringify(await leer(s, 'dia', vendedor))).not.toMatch(/monto(Compras)?"|43210|21605/);
    const bajar = async (c: Agente) => {
      const r = await c.get('/v1/admin/estadisticas/ventas/exportar').buffer(true).parse((res, cb) => {
        const partes: Buffer[] = [];
        res.on('data', (d: Buffer) => partes.push(d));
        res.on('end', () => cb(null, Buffer.concat(partes)));
      }).expect(200);
      expect(r.headers['content-disposition']).toMatch(/motos360-estadisticas-ventas-\d{4}-\d\d-\d\d\.xlsx/);
      return leerXlsx(r.body as Buffer, 1000);
    };
    const suyo = await bajar(vendedor);
    expect(JSON.stringify(suyo)).not.toMatch(/43210|21605|\$/);
    const completo = await bajar(dueno);
    expect(completo.map((h) => h.nombre)).toEqual(['Por día', 'Productos vendidos', 'Pedidos']);
    expect(completo[0].filas.at(-1)!.celdas.slice(2)).toEqual([1, 2, 43_210, 43_210]);
    expect(JSON.stringify(completo)).not.toMatch(/Rosa|rosa@/);
  });
});

describe('asistente', () => {
  it('cuenta iniciadas, al vendedor y compras; borrar el chat no borra la estadística', async () => {
    const c = cliente(a);
    const uno = (await c.post('/v1/asistente/mensajes').send({ accion: { tipo: 'texto', texto: 'busco una bateria' } }).expect(200)).body;
    const conversacion = { id: uno.conversacion.id, token: uno.conversacion.token };
    await c.post('/v1/asistente/mensajes').send({ conversacion, accion: { tipo: 'texto', texto: 'gracias' } }).expect(200);
    for (let i = 0; i < 2; i++) await c.post('/v1/asistente/eventos').send({ conversacion, evento: 'ver_ficha', productoId: P }).expect(200);
    for (let i = 0; i < 2; i++) await c.post('/v1/asistente/mensajes').send({ conversacion, accion: { tipo: 'boton', id: 'whatsapp_si' } }).expect(200);
    await c.post('/v1/asistente/mensajes').send({ accion: { tipo: 'texto', texto: 'hola' } }).expect(200);
    await venta(30_000, new Date(), { conAsistente: true });
    await venta(50_000, new Date());
    const e = await leer<EstadisticasAsistente>('asistente');
    expect(e.total).toMatchObject({ iniciadas: 2, vendedor: 1, compras: 1, montoCompras: 30_000 });
    expect(e.periodos.at(-1)).toMatchObject({ iniciadas: 2, vendedor: 1, compras: 1 });
    const p = await leer<EstadisticasProductos>('productos');
    expect(p.preguntados).toEqual([expect.objectContaining({ id: P, whatsapp: 0, asistente: 1 })]);
    expect(p.temasAsistente[0]).toMatchObject({ n: 1 });
    // Los contadores del asistente no son mediciones de la tienda
    expect(p.medidoDesde).toBeNull();
  });

  it('una falla al contar no corta la conversación', async () => {
    const espia = vi.spyOn(ConteoModel, 'updateOne').mockImplementation(() => { throw new Error('caída'); });
    await cliente(a).post('/v1/asistente/mensajes').send({ accion: { tipo: 'texto', texto: 'hola' } }).expect(200);
    espia.mockRestore();
  });

  it('el pedido acepta conAsistente y nada más sobre la conversación', () => {
    const base = { items: [{ productoId: P, cantidad: 1 }], cliente: { nombre: 'Ana Rojas', email: 'ana@correo.cl', telefono: '+56 9 1111 2222' }, despacho: { tipo: 'retiro' }, aceptaTerminos: true };
    expect(nuevoPedidoSchema.safeParse({ ...base, conAsistente: true }).success).toBe(true);
    expect(nuevoPedidoSchema.safeParse({ ...base, conAsistente: 'A-2612-0001' }).success).toBe(false);
  });
});

describe('rutas del panel', () => {
  it('todas las secciones y su Excel responden en los tres periodos', async () => {
    await medir([{ t: 'pagina', ruta: '/' }, { t: 'producto', id: P }, { t: 'zona', id: 'menu', n: 1 }]);
    for (const s of ['visitas', 'productos', 'ventas', 'asistente', 'zonas'])
      for (const por of ['dia', 'semana', 'mes']) {
        await dueno.get(`/v1/admin/estadisticas/${s}?por=${por}`).expect(200);
        await dueno.get(`/v1/admin/estadisticas/${s}/exportar?por=${por}`).expect(200);
      }
  });
  it('sección o periodo desconocido', async () => {
    await dueno.get('/v1/admin/estadisticas/otra').expect(404);
    await dueno.get('/v1/admin/estadisticas/visitas?por=siglo').expect(400);
    await cliente(a).get('/v1/admin/estadisticas/visitas').expect(401);
  });
});
