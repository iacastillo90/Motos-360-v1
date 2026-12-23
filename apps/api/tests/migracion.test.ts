import { beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import type { CatalogoPublico } from '@motos360/shared';
import { cargarCatalogoInicial, MOTOS_SEMILLA, PRODUCTOS_SEMILLA } from '../src/seed/seed';
import { editadoDespues, migrarDesdePhp, type ArchivoPhp } from '../src/seed/migracion';
import { cliente } from './ayuda';

const N = 'a1b2c3d4e5f60718293a4b5c';

describe('migración desde el panel PHP de Hostinger', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });

  const p0 = PRODUCTOS_SEMILLA[0];
  const p1 = PRODUCTOS_SEMILLA[1];
  const pOferta = PRODUCTOS_SEMILLA.find((p) => p.precioOferta)!;
  const m0 = MOTOS_SEMILLA[1];
  const archivo: ArchivoPhp = {
    productos: {
      [p0.id]: { nombre: 'Título del dueño', precio: 15990, foto: { grande: `/api/foto.php?f=${N}.webp`, chica: `/api/foto.php?f=${N}-480.webp` }, editado: '2026-12-18T05:00:00-03:00' },
      [p1.id]: { oculto: true, editado: '2026-12-18T06:00:00-03:00' },
      [pOferta.id]: { precio: pOferta.precio, precioOferta: null, editado: '2026-12-18T07:00:00-03:00' },
      'producto-que-ya-no-existe': { precio: 1000 },
    },
    motos: { [m0.id]: { precio: 0, descripcion: 'Consultar disponibilidad.', editado: '2026-12-18T08:00:00-03:00' } },
  };

  it('aplica precios, títulos, fotos y ocultos tal como estaban', async () => {
    const foto = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#123456' } }).webp().toBuffer();
    const pedidas: string[] = [];
    const r = await migrarDesdePhp(archivo, async (n) => (pedidas.push(n), foto), { escribir: true });
    expect(r).toMatchObject({ modo: 'escritura', aplicados: 4, saltados: [], fotos: 1, ocultos: 1, noEncontrados: ['producto:producto-que-ya-no-existe'], errores: [] });
    expect(pedidas.sort()).toEqual([`${N}-480.webp`, `${N}.webp`]);

    const c = (await cliente().get('/v1/catalogo').expect(200)).body as CatalogoPublico;
    expect(c.productos.find((p) => p.id === p0.id)).toMatchObject({ nombre: 'Título del dueño', precio: 15990, imagen: `/v1/fotos/${N}.webp`, imagenSm: `/v1/fotos/${N}-480.webp` });
    expect(c.productos.find((p) => p.id === p1.id)).toBeUndefined();
    expect(c.productos.find((p) => p.id === pOferta.id)!.precioOferta).toBeUndefined();
    expect(c.motos.find((m) => m.id === m0.id)).toMatchObject({ precio: 0, descripcion: 'Consultar disponibilidad.' });
    await cliente().get(`/v1/fotos/${N}-480.webp`).expect(200);
  });

  it('conserva la fecha del cambio y se puede repetir', async () => {
    const r = await migrarDesdePhp(archivo, async () => Buffer.from(await sharp({ create: { width: 300, height: 300, channels: 3, background: '#000' } }).webp().toBuffer()), { escribir: true });
    expect(r.errores).toEqual([]);
    expect(r.saltados).toEqual([]);
    const { ProductoModel } = await import('../src/modules/catalogo/producto.model');
    const d = await ProductoModel.findOne({ slug: p0.id }).lean();
    expect(d!.editadoEn!.toISOString()).toBe('2026-12-18T08:00:00.000Z');
  });

  it('sin escribir: true es una prueba en seco y no guarda nada (ni fotos)', async () => {
    const N2 = 'f0e1d2c3b4a5968778695a4b';
    const r = await migrarDesdePhp(
      { productos: { [PRODUCTOS_SEMILLA[5].id]: { precio: 1, foto: { grande: `/api/foto.php?f=${N2}.webp`, chica: `/api/foto.php?f=${N2}-480.webp` } } } },
      async () => Buffer.from('x'),
    );
    expect(r).toMatchObject({ modo: 'prueba', aplicados: 1, fotos: 1 });
    expect(r.detalle).toEqual([expect.stringMatching(new RegExp(`^producto:${PRODUCTOS_SEMILLA[5].id}: precio \\$.+ → \\$1, .*foto$`))]);
    await cliente().get(`/v1/fotos/${N2}.webp`).expect(404);
    const p = (await cliente().get(`/v1/productos/${PRODUCTOS_SEMILLA[5].id}`).expect(200)).body;
    expect(p.precio).toBe(PRODUCTOS_SEMILLA[5].precio);
  });

  it('reporta datos malos sin cortar la migración', async () => {
    const r = await migrarDesdePhp({ productos: { [PRODUCTOS_SEMILLA[6].id]: { precio: -5 }, [PRODUCTOS_SEMILLA[9].id]: { precio: 999 } } }, async () => Buffer.alloc(0), { escribir: true });
    expect(r.aplicados).toBe(1);
    expect(r.errores).toHaveLength(1);
  });

  it('no pisa lo que el dueño editó en el panel nuevo después del PHP (M8), salvo con forzar', async () => {
    const id = PRODUCTOS_SEMILLA[8].id;
    // El dueño cambia el precio en el panel nuevo hoy
    const api = cliente();
    const { ProductoModel } = await import('../src/modules/catalogo/producto.model');
    await ProductoModel.updateOne({ slug: id }, { $set: { precio: 77777, editadoEn: new Date() } });
    const viejo = { productos: { [id]: { precio: 1234, editado: '2026-12-01T10:00:00-03:00' } } };

    const prueba = await migrarDesdePhp(viejo, async () => Buffer.alloc(0));
    expect(prueba.saltados).toHaveLength(1);
    expect(prueba.saltados[0]).toMatch(new RegExp(`^producto:${id} \\(editado en el panel nuevo`));
    const r = await migrarDesdePhp(viejo, async () => Buffer.alloc(0), { escribir: true });
    expect(r).toMatchObject({ aplicados: 0, errores: [] });
    expect((await api.get(`/v1/productos/${id}`).expect(200)).body.precio).toBe(77777);

    const f = await migrarDesdePhp(viejo, async () => Buffer.alloc(0), { escribir: true, forzar: true });
    expect(f).toMatchObject({ aplicados: 1, saltados: [] });
    expect((await cliente().get(`/v1/productos/${id}`).expect(200)).body.precio).toBe(1234);
  });

  describe('cuando el Excel se subió antes (completar)', () => {
    const sinFoto = async () => Buffer.alloc(0);
    const [a, b, c] = PRODUCTOS_SEMILLA.filter((p) => !p.precioOferta).slice(20, 23);
    const leer = async (id: string) => (await import('../src/modules/catalogo/producto.model')).ProductoModel.findOne({ slug: id }).lean();
    const cambiar = async (id: string, set: object) => (await import('../src/modules/catalogo/producto.model')).ProductoModel.updateOne({ slug: id }, { $set: set });

    it('conserva el precio del Excel y trae nombre, descripción y oculto', async () => {
      await cambiar(a.id, { precio: 5940, sku: '399', editadoEn: new Date('2026-12-22T12:00:00Z') });
      const php: ArchivoPhp = { productos: { [a.id]: { precio: 7000, precioOferta: 6500, nombre: 'Nombre del dueño', descripcion: 'Texto del dueño', oculto: true, editado: '2026-12-18T02:00:00Z' } } };
      expect((await migrarDesdePhp(php, sinFoto)).saltados).toHaveLength(1);
      const r = await migrarDesdePhp(php, sinFoto, { escribir: true, completar: true });
      expect(r).toMatchObject({ aplicados: 1, saltados: [], errores: [] });
      const d = await leer(a.id);
      expect(d).toMatchObject({ precio: 5940, sku: '399', nombre: 'Nombre del dueño', descripcion: 'Texto del dueño', oculto: true });
      expect(d!.precioOferta ?? null).toBeNull();
      expect(d!.editadoEn!.toISOString()).toBe('2026-12-22T12:00:00.000Z');
      // Repetirla no cambia nada más
      expect((await migrarDesdePhp(php, sinFoto, { completar: true })).detalle).toEqual([`producto:${a.id}: sin cambios`]);
    });

    it('si el PHP es más nuevo, aplica lo suyo sin devolver al original lo que no menciona', async () => {
      await cambiar(b.id, { precio: 5940, editadoEn: new Date('2026-12-22T12:00:00Z') });
      await migrarDesdePhp({ productos: { [b.id]: { descripcion: 'Editado después', editado: '2026-12-23T12:00:00Z' } } }, sinFoto, { escribir: true, completar: true });
      expect(await leer(b.id)).toMatchObject({ precio: 5940, descripcion: 'Editado después' });
      await migrarDesdePhp({ productos: { [b.id]: { precio: 8000, editado: '2026-12-24T12:00:00Z' } } }, sinFoto, { escribir: true, completar: true });
      expect(await leer(b.id)).toMatchObject({ precio: 8000, descripcion: 'Editado después' });
    });

    it('trae la oferta del dueño si sigue bajo el precio del Excel, salvo que el panel nuevo tenga otra', async () => {
      const [x, y] = PRODUCTOS_SEMILLA.filter((p) => !p.precioOferta).slice(23, 25);
      const editadoEn = new Date('2026-12-22T12:00:00Z');
      await cambiar(x.id, { precio: 28790, editadoEn });
      await cambiar(y.id, { precio: 28790, precioOferta: 25000, editadoEn });
      const php = { precio: 27990, precioOferta: 23792, editado: '2026-12-18T02:00:00Z' };
      await migrarDesdePhp({ productos: { [x.id]: php, [y.id]: php } }, sinFoto, { escribir: true, completar: true });
      expect(await leer(x.id)).toMatchObject({ precio: 28790, precioOferta: 23792 });
      expect(await leer(y.id)).toMatchObject({ precio: 28790, precioOferta: 25000 });
    });

    it('conserva la foto que ya está en el panel nuevo, sin descargar la del PHP', async () => {
      const foto = { grande: `/v1/fotos/${N}.webp`, chica: `/v1/fotos/${N}-480.webp` };
      await cambiar(c.id, { imagen: foto.grande, imagenLg: foto.grande, imagenSm: foto.chica, editadoEn: new Date('2026-12-22T12:00:00Z') });
      const php = { precio: 9000, foto: { grande: '/api/foto.php?f=ffffffffffffffffffffffff.webp', chica: '/api/foto.php?f=ffffffffffffffffffffffff-480.webp' }, editado: '2026-12-18T02:00:00Z' };
      const r = await migrarDesdePhp({ productos: { [c.id]: php } }, () => Promise.reject(new Error('no debía pedirla')), { escribir: true, completar: true });
      expect(r).toMatchObject({ aplicados: 1, fotos: 0, errores: [] });
      expect(await leer(c.id)).toMatchObject({ precio: 9000, imagenLg: foto.grande, imagenSm: foto.chica });
    });
  });

  it('avisa si queda una oferta de muestra muy por debajo del precio del dueño', async () => {
    const p = PRODUCTOS_SEMILLA.filter((x) => x.precioOferta && x.id !== pOferta.id)[0];
    const r = await migrarDesdePhp({ productos: { [p.id]: { precio: p.precioOferta! * 10 } } }, async () => Buffer.alloc(0));
    expect(r.avisos).toEqual([expect.stringContaining(`producto:${p.id}: queda con la oferta de muestra`)]);
  });

  it('un producto borrado en el panel nuevo sale como no encontrado también en la prueba', async () => {
    const { ProductoModel } = await import('../src/modules/catalogo/producto.model');
    const id = PRODUCTOS_SEMILLA[30].id;
    await ProductoModel.updateOne({ slug: id }, { $set: { eliminadoEn: new Date() } });
    expect(await migrarDesdePhp({ productos: { [id]: { precio: 1 } } }, async () => Buffer.alloc(0))).toMatchObject({ aplicados: 0, noEncontrados: [`producto:${id}`] });
  });

  it('editadoDespues: compara la fecha del panel nuevo con la del PHP', () => {
    const php = '2026-12-18T05:00:00-03:00';
    expect(editadoDespues(null, php)).toBe(false);
    expect(editadoDespues(new Date('2026-12-18T08:00:00.000Z'), php)).toBe(false); // la que dejó la migración
    expect(editadoDespues(new Date('2026-12-18T08:00:00.900Z'), php)).toBe(false); // holgura de 1 s
    expect(editadoDespues(new Date('2026-12-19T00:00:00.000Z'), php)).toBe(true);
    expect(editadoDespues(new Date('2026-12-19T00:00:00.000Z'), undefined)).toBe(true);
    expect(editadoDespues(new Date('2026-12-19T00:00:00.000Z'), 'no-es-fecha')).toBe(true);
  });
});
