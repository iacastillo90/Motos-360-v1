/**
 * 2.5b y 3.5B: conexión con Bsale (API v1), probada con respuestas de ejemplo (tests/bsale-ejemplos.ts),
 * sin token real ni red.
 * - Inventario: stock disponible de la sucursal de la web, por SKU, con todas las páginas; precio de
 *   la lista normal con IVA y, si se configura, la oferta de la lista de oferta.
 * - Errores: un 401, una página rara o una caída lanzan error (nunca una lista a medias) y el mensaje
 *   no lleva el token.
 * - Ventas en línea como consumo de stock; boleta, factura y nota de crédito (3.5B, sin usar todavía).
 * - La sincronización con Bsale actualiza precio, oferta y stock en nuestra base.
 * - Variables de entorno: con INVENTARIO_PROVEEDOR=bsale se exigen token, sucursal y lista.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { leerEnv } from '../src/config/env';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { crearConexionBsale, netoDesdeBruto } from '../src/modules/inventario-externo/bsale';
import { crearInventarioExterno, inventarioDesdeEnv } from '../src/modules/inventario-externo/inventario-externo';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { CONSUMO_CREADO, DEVOLUCION_CREADA, DOCUMENTO_CREADO, DOCUMENTO_DETALLES, LISTA_NORMAL, LISTA_OFERTA, SUCURSAL, TOKEN, fetchBsale, rutasInventario } from './bsale-ejemplos';
import { ORIGEN } from './ayuda';

const conexion = (f: typeof globalThis.fetch, extra: Partial<Parameters<typeof crearConexionBsale>[0]> = {}) =>
  crearConexionBsale({ token: TOKEN, sucursalId: SUCURSAL, listaPreciosId: LISTA_NORMAL, fetch: f, ivaId: 1, tipoNotaCreditoId: 9, ...extra });

describe('Bsale: inventario', () => {
  it('lee el stock disponible de la sucursal por SKU, con todas las páginas, y el precio de la lista normal', async () => {
    const { fetch, llamadas } = fetchBsale(rutasInventario);
    const filas = await conexion(fetch).listarProductos();
    expect(filas).toEqual([
      { sku: 'BAT-12N7', precio: 24990, stock: 10, nombre: 'Batería 12N7-3B' },
      { sku: 'BAT-YTX5L', precio: 31990, stock: 3, nombre: 'Batería YTX5L-BS' },
    ]);
    // Token en la cabecera access_token en todas las llamadas, y nunca en la URL
    expect(llamadas.every((l) => l.token === TOKEN && !l.url.href.includes(TOKEN))).toBe(true);
    const stocks = llamadas.filter((l) => l.url.pathname === '/v1/stocks.json');
    expect(stocks.map((l) => l.url.searchParams.get('offset'))).toEqual(['0', '2']);
    expect(stocks[0].url.searchParams.get('officeid')).toBe(String(SUCURSAL));
    expect(stocks[0].url.searchParams.get('expand')).toBe('[variant]');
    expect(stocks[0].url.searchParams.get('limit')).toBe('50');
    // Sin lista de oferta configurada no se pide y las filas no traen precioOferta
    expect(llamadas.some((l) => l.url.pathname.includes(`/price_lists/${LISTA_OFERTA}/`))).toBe(false);
  });

  it('con lista de oferta: oferta solo si es menor que el precio normal (si no, null)', async () => {
    const { fetch } = fetchBsale(rutasInventario);
    const filas = await conexion(fetch, { listaOfertaId: LISTA_OFERTA }).listarProductos();
    expect(filas.map((f) => [f.sku, f.precioOferta])).toEqual([
      ['BAT-12N7', 21990],
      ['BAT-YTX5L', null],
    ]);
  });

  it('un 401 lanza error claro sin el token, y nunca devuelve una lista a medias', async () => {
    const { fetch } = fetchBsale(() => [401, { error: 'Unauthorized' }]);
    const err = await conexion(fetch).listarProductos().catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/401.*token no es válido/);
    expect((err as Error).message).not.toContain(TOKEN);

    // Primera página bien y la segunda con error: lanza (la sincronización no toca nada)
    const { fetch: f2 } = fetchBsale((m, url) => (url.searchParams.get('offset') === '2' ? [503, 'caído'] : rutasInventario(m, url)));
    await expect(conexion(f2).listarProductos()).rejects.toThrow(/503/);

    // Página sin "items"
    const { fetch: f3 } = fetchBsale((m, url) => (url.pathname === '/v1/stocks.json' ? [200, { count: 1 }] : rutasInventario(m, url)));
    await expect(conexion(f3).listarProductos()).rejects.toThrow(/sin "items"/);

    // Sin red
    const sinRed = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof globalThis.fetch;
    await expect(conexion(sinRed).listarProductos()).rejects.toThrow(/Bsale no respondió/);
  });

  it('sin token no se arma la conexión', () => {
    expect(() => crearConexionBsale({ token: '', sucursalId: 1, listaPreciosId: 1 })).toThrow(/BSALE_TOKEN/);
  });
});

describe('Bsale: ventas en línea y documentos (3.5B)', () => {
  it('informa cada venta como consumo de stock en la sucursal de la web', async () => {
    const { fetch, llamadas } = fetchBsale((m, url) => (m === 'POST' && url.pathname === '/v1/stocks/consumptions.json' ? [201, CONSUMO_CREADO] : undefined));
    await conexion(fetch).proveedor.informarVenta!('BAT-12N7', 2, 'P-2612-0007');
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].cuerpo).toEqual({ note: 'Venta web P-2612-0007', officeId: SUCURSAL, details: [{ quantity: 2, code: 'BAT-12N7' }] });
  });

  it('si Bsale no recibe la venta, lanza error (la tienda lo registra para revisarlo)', async () => {
    const { fetch } = fetchBsale(() => [422, { error: 'Stock insuficiente' }]);
    await expect(conexion(fetch).informarVenta('BAT-12N7', 2, 'P-1')).rejects.toThrow(/422.*Stock insuficiente/);
  });

  it('emite la boleta de un pedido con valores netos, el IVA de la cuenta, el despacho y sin volver a descontar stock', async () => {
    const { fetch, llamadas } = fetchBsale((m, url) => (m === 'POST' && url.pathname === '/v1/documents.json' ? [201, DOCUMENTO_CREADO] : undefined));
    const fecha = new Date('2026-12-23T15:00:00Z');
    const doc = await conexion(fetch).emitirDocumento({ numero: 'P-2612-0007', fecha, lineas: [{ sku: 'BAT-12N7', cantidad: 2, precio: 24990 }], despacho: 7000 });
    expect(doc).toEqual({ id: 3812, numero: 10457, total: 56980, neto: 47882, iva: 9098, urlPdf: DOCUMENTO_CREADO.urlPdf, urlPublica: DOCUMENTO_CREADO.urlPublicView });
    const c = llamadas[0].cuerpo as Record<string, unknown>;
    expect(c).toMatchObject({ codeSii: 39, officeId: SUCURSAL, priceListId: LISTA_NORMAL, declareSii: 0, dispatch: 0, emissionDate: 1798038000 });
    expect(c.details).toEqual([
      { code: 'BAT-12N7', quantity: 2, netUnitValue: netoDesdeBruto(24990), taxId: '[1]' },
      { comment: 'Despacho', quantity: 1, netUnitValue: netoDesdeBruto(7000), taxId: '[1]' },
    ]);
    expect(c.references).toEqual([{ number: 'P-2612-0007', referenceDate: 1798038000, reason: 'Pedido web' }]);
    expect(c.client).toBeUndefined();
    expect(netoDesdeBruto(24990)).toBe(21000);
  });

  it('emite factura con los datos del cliente y solo declara al SII si se pide', async () => {
    const { fetch, llamadas } = fetchBsale(() => [201, DOCUMENTO_CREADO]);
    await conexion(fetch).emitirDocumento(
      {
        numero: 'P-2612-0008',
        fecha: new Date('2026-12-23T15:00:00Z'),
        lineas: [{ sku: 'BAT-YTX5L', cantidad: 1, precio: 31990 }],
        factura: { rut: '76.123.456-7', razonSocial: 'Taller Los Andes SpA', giro: 'Taller mecánico', direccion: 'Lira 683', comuna: 'Santiago', ciudad: 'Santiago' },
        email: 'compras@taller.cl',
      },
      { declarar: true },
    );
    const c = llamadas[0].cuerpo as Record<string, unknown>;
    expect(c).toMatchObject({ codeSii: 33, declareSii: 1 });
    expect(c.client).toEqual({ code: '76.123.456-7', company: 'Taller Los Andes SpA', companyOrPerson: 1, activity: 'Taller mecánico', address: 'Lira 683', municipality: 'Santiago', city: 'Santiago', email: 'compras@taller.cl' });
  });

  it('sin el id del IVA no emite documentos', async () => {
    const { fetch } = fetchBsale(() => [201, DOCUMENTO_CREADO]);
    await expect(conexion(fetch, { ivaId: undefined }).emitirDocumento({ numero: 'P-1', fecha: new Date(), lineas: [{ sku: 'X', cantidad: 1, precio: 1000 }] })).rejects.toThrow(/BSALE_IVA_ID/);
  });

  it('nota de crédito: lee las líneas del documento y devuelve todo con su id de detalle', async () => {
    const { fetch, llamadas } = fetchBsale((m, url) => {
      if (m === 'GET' && url.pathname === '/v1/documents/3812/details.json') return [200, DOCUMENTO_DETALLES];
      if (m === 'POST' && url.pathname === '/v1/returns.json') return [201, DEVOLUCION_CREADA];
      return undefined;
    });
    const r = await conexion(fetch).emitirNotaCredito(3812, 'Pedido anulado', null, { fecha: new Date('2026-12-23T15:00:00Z') });
    expect(r).toEqual({ devolucionId: 420, notaCreditoId: 3813 });
    const c = llamadas[1].cuerpo as Record<string, unknown>;
    expect(c).toMatchObject({ documentTypeId: 9, officeId: SUCURSAL, referenceDocumentId: 3812, motive: 'Pedido anulado', declareSii: 0, priceAdjustment: 0, editTexts: 0, type: 0 });
    expect(c.details).toEqual([
      { documentDetailId: 7001, quantity: 2, unitValue: 20999.16 },
      { documentDetailId: 7002, quantity: 1, unitValue: 5882.35 },
    ]);
    expect((c.client as { code: string }).code).toBe('66666666-6');
  });
});

describe('Bsale: sincronización con la tienda', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
    await ProductoModel.updateOne({ slug: 'motor-baterias-01' }, { $set: { sku: 'bat-12n7', precio: 19990, stock: 1 }, $unset: { precioOferta: 1 } });
    await ProductoModel.updateOne({ slug: 'motor-baterias-02' }, { $set: { sku: 'BAT-YTX5L', precio: 31990, precioOferta: 29990, stock: 3 } });
  });

  it('actualiza precio, oferta y stock desde Bsale (gana Bsale), con la lista de oferta', async () => {
    const { fetch } = fetchBsale(rutasInventario);
    const inv = crearInventarioExterno({ proveedor: conexion(fetch, { listaOfertaId: LISTA_OFERTA }).proveedor });
    expect(inv.informaVentas).toBe(true);
    expect(inv.margen).toBe(0);
    const r = await inv.sincronizar('prueba');
    expect(r.resultado).toBe('ok');
    const a = await ProductoModel.findOne({ slug: 'motor-baterias-01' }).lean();
    expect(a).toMatchObject({ precio: 24990, precioOferta: 21990, stock: 10 });
    // La lista de oferta no trae oferta válida para esta: se quita la del panel
    const b = await ProductoModel.findOne({ slug: 'motor-baterias-02' }).lean();
    expect(b!.precioOferta ?? null).toBeNull();
    expect(b).toMatchObject({ precio: 31990, stock: 3 });
    expect(r.cambios).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'motor-baterias-01', precioAntes: 19990, precioDespues: 24990, ofertaAntes: null, ofertaDespues: 21990, stockAntes: 1, stockDespues: 10 }),
        expect.objectContaining({ id: 'motor-baterias-02', ofertaAntes: 29990, ofertaDespues: null }),
      ]),
    );
  });

  it('sin lista de oferta, la oferta del panel no se toca', async () => {
    await ProductoModel.updateOne({ slug: 'motor-baterias-02' }, { $set: { precioOferta: 28990 } });
    const { fetch } = fetchBsale(rutasInventario);
    const r = await crearInventarioExterno({ proveedor: conexion(fetch).proveedor }).sincronizar('prueba');
    expect(r.resultado).toBe('ok');
    expect((await ProductoModel.findOne({ slug: 'motor-baterias-02' }).lean())!.precioOferta).toBe(28990);
  });

  it('si Bsale falla, no se toca ningún producto', async () => {
    const antes = await ProductoModel.findOne({ slug: 'motor-baterias-01' }).lean();
    const { fetch } = fetchBsale(() => [500, { error: 'Error interno' }]);
    const r = await crearInventarioExterno({ proveedor: conexion(fetch).proveedor }).sincronizar('prueba');
    expect(r.resultado).toBe('error');
    expect(r.error).toMatch(/500/);
    const despues = await ProductoModel.findOne({ slug: 'motor-baterias-01' }).lean();
    expect(despues).toMatchObject({ precio: antes!.precio, stock: antes!.stock, precioOferta: antes!.precioOferta });
  });
});

describe('Bsale: variables de entorno', () => {
  const base = { NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN };

  it('con INVENTARIO_PROVEEDOR=bsale exige token, sucursal y lista de precios', () => {
    expect(() => leerEnv({ ...base, INVENTARIO_PROVEEDOR: 'bsale' })).toThrow(/BSALE_TOKEN[\s\S]*BSALE_SUCURSAL_ID[\s\S]*BSALE_LISTA_PRECIOS_ID/);
    expect(() => leerEnv({ ...base, INVENTARIO_PROVEEDOR: 'bsale', BSALE_TOKEN: 'x', BSALE_SUCURSAL_ID: 'uno', BSALE_LISTA_PRECIOS_ID: '3' })).toThrow(/BSALE_SUCURSAL_ID debe ser un número entero/);
  });

  it('los campos vacíos del .env cuentan como no definidos y arma el proveedor Bsale', () => {
    const env = leerEnv({ ...base, INVENTARIO_PROVEEDOR: 'bsale', BSALE_TOKEN: TOKEN, BSALE_SUCURSAL_ID: '2', BSALE_LISTA_PRECIOS_ID: '3', BSALE_LISTA_OFERTA_ID: '', BSALE_IVA_ID: '', BSALE_API_URL: '' });
    expect(env.BSALE_LISTA_OFERTA_ID).toBeUndefined();
    expect(env.BSALE_SUCURSAL_ID).toBe(2);
    const inv = inventarioDesdeEnv(env);
    expect(inv.proveedor?.nombre).toBe('bsale');
    expect(inv.informaVentas).toBe(true);
  });

  it('en producción no acepta el token de ejemplo', () => {
    const prod = { ...base, NODE_ENV: 'production', JWT_SECRET: 'q'.repeat(64), IP_HASH_SECRET: 'h'.repeat(40) };
    expect(() => leerEnv({ ...prod, INVENTARIO_PROVEEDOR: 'bsale', BSALE_TOKEN: 'cambia-esto', BSALE_SUCURSAL_ID: '2', BSALE_LISTA_PRECIOS_ID: '3' })).toThrow(/BSALE_TOKEN/);
  });
});
