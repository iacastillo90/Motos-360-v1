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
    expect(r.detalle).toEqual([`producto:${PRODUCTOS_SEMILLA[5].id}: precio, foto`]);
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
