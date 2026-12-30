/**
 * Tarea 4.7: limpieza manual de fotos sin uso. Lo importante es lo que NO se borra: una foto usada en
 * cualquier parte (producto, moto, valores originales, producto borrado, sitio, pedido, familia o una
 * colección que todavía no existe) ni una recién subida o recién asignada.
 */
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FotosSinUso } from '@motos360/shared';
import { CambioModel } from '../src/modules/auditoria/cambio.model';
import { MotoModel } from '../src/modules/catalogo/moto.model';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { guardarArchivo, rutaFoto } from '../src/modules/fotos/fotos.service';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial, MOTOS_SEMILLA, PRODUCTOS_SEMILLA } from '../src/seed/seed';
import { ADMIN, app, cliente, conRol } from './ayuda';

const DIA = 24 * 3600 * 1000;
const db = () => mongoose.connection.db!;
let dueno: Awaited<ReturnType<typeof conRol>>;

/** Guarda una foto en sus dos tamaños, como si se hubiera subido hace `dias`. */
async function foto(dias = 30) {
  const id = randomBytes(12).toString('hex');
  const f = { id, grande: rutaFoto(`${id}.webp`), chica: rutaFoto(`${id}-480.webp`) };
  for (const n of [`${id}.webp`, `${id}-480.webp`]) await guardarArchivo(n, Buffer.from('contenido'), 'image/webp', { subidaPor: ADMIN.email });
  await db().collection('fotos.files').updateMany({ filename: { $regex: `^${id}` } }, { $set: { uploadDate: new Date(Date.now() - dias * DIA) } });
  return f;
}
const listar = async () => (await dueno.get('/v1/admin/fotos/sin-uso').expect(200)).body as FotosSinUso;
const idsListados = async () => (await listar()).fotos.map((f) => f.id);
const borrar = async (ids: string[]) => (await dueno.post('/v1/admin/fotos/sin-uso/borrar').send({ ids }).expect(200)).body;
const archivos = (id: string) => db().collection('fotos.files').countDocuments({ filename: { $regex: `^${id}` } });
const enFoto = (f: { grande: string; chica: string }) => ({ foto: { grande: f.grande, chica: f.chica } });

beforeAll(async () => {
  await cargarCatalogoInicial();
  dueno = await conRol('dueno', app());
});
beforeEach(async () => {
  await db().collection('fotos.files').deleteMany({});
  await db().collection('fotos.chunks').deleteMany({});
});

describe('lista y borrado', () => {
  it('muestra la foto sin uso con sus datos y la borra completa, con registro', async () => {
    const [vieja, otra] = [await foto(60), await foto(30)];
    const l = await listar();
    expect(l).toMatchObject({ total: 2, enUso: 0, recientes: 0, bytes: 36 });
    expect(l.fotos[0]).toMatchObject({ id: vieja.id, grande: vieja.grande, chica: vieja.chica, bytes: 18, subidaPor: ADMIN.email });

    expect(await borrar([vieja.id])).toEqual({ borradas: 1, bytes: 18, conservadas: 0 });
    expect(await archivos(vieja.id)).toBe(0);
    expect(await archivos(otra.id)).toBe(2);
    expect(await db().collection('fotos.chunks').countDocuments()).toBe(2);
    await cliente().get(vieja.grande).expect(404);
    expect(await CambioModel.findOne({ accion: 'foto.borrada' }).lean()).toMatchObject({ quien: ADMIN.email, entidad: 'foto', entidadId: vieja.grande });
    // Lo que ya no está se informa como conservado, no como error
    expect(await borrar([vieja.id])).toEqual({ borradas: 0, bytes: 0, conservadas: 1 });
  });

  it('haberla subido (registro de cambios) no cuenta como uso', async () => {
    const png = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#d41a23' } }).png().toBuffer();
    const r = await dueno.post('/v1/admin/fotos').attach('foto', png, { filename: 'x.png', contentType: 'image/png' }).expect(201);
    expect(await listar()).toMatchObject({ total: 0, recientes: 1 });
    await db().collection('fotos.files').updateMany({}, { $set: { uploadDate: new Date(Date.now() - 8 * DIA) } });
    expect((await listar()).fotos.map((f) => f.grande)).toEqual([r.body.grande]);
  });

  it('una recién subida no aparece ni se borra aunque se pida', async () => {
    const f = await foto(6);
    expect(await listar()).toMatchObject({ total: 0, recientes: 1 });
    expect(await borrar([f.id])).toMatchObject({ borradas: 0, conservadas: 1 });
    expect(await archivos(f.id)).toBe(2);
  });

  it('no toca un archivo con otro tipo de nombre', async () => {
    await guardarArchivo('logo-especial.webp', Buffer.from('x'), 'image/webp');
    await db().collection('fotos.files').updateMany({}, { $set: { uploadDate: new Date(0) } });
    expect(await listar()).toMatchObject({ total: 0, enUso: 0 });
  });

  it('valida lo que llega y solo entra el dueño', async () => {
    const f = await foto();
    for (const body of [{}, { ids: [] }, { ids: ['x'] }, { ids: [{ $ne: null }] }, { ids: [f.id], todas: true }, { ids: Array(201).fill(f.id) }]) {
      await dueno.post('/v1/admin/fotos/sin-uso/borrar').send(body).expect(400);
    }
    const vendedor = await conRol('vendedor', app());
    await vendedor.get('/v1/admin/fotos/sin-uso').expect(403);
    await vendedor.post('/v1/admin/fotos/sin-uso/borrar').send({ ids: [f.id] }).expect(403);
    await cliente().post('/v1/admin/fotos/sin-uso/borrar').send({ ids: [f.id] }).expect(401);
    expect(await archivos(f.id)).toBe(2);
  });
});

describe('una foto en uso nunca aparece ni se borra', () => {
  const p = PRODUCTOS_SEMILLA[0].id;
  const moto = MOTOS_SEMILLA[0].id;
  const base = { stock: 1, precio: 1000, nombre: 'Producto' };
  const USOS: [string, (f: Awaited<ReturnType<typeof foto>>) => Promise<unknown>][] = [
    ['producto (solo el tamaño chico)', (f) => ProductoModel.updateOne({ slug: p }, { $set: { imagenSm: f.chica } })],
    ['producto oculto', (f) => ProductoModel.updateOne({ slug: PRODUCTOS_SEMILLA[1].id }, { $set: { imagen: f.grande, oculto: true } })],
    ['producto borrado del panel', (f) => ProductoModel.updateOne({ slug: PRODUCTOS_SEMILLA[2].id }, { $set: { imagen: f.grande, eliminadoEn: new Date() } })],
    ['foto original de un producto editado', (f) => ProductoModel.updateOne({ slug: PRODUCTOS_SEMILLA[3].id }, { $set: { 'original.imagenLg': f.grande } })],
    ['foto principal de una moto', (f) => MotoModel.updateOne({ slug: moto }, { $set: { imagenPrincipal: f.grande } })],
    ['galería de una moto', (f) => MotoModel.updateOne({ slug: moto }, { $push: { imagenes: f.grande } })],
    ['galería original de una moto', (f) => MotoModel.updateOne({ slug: moto }, { $push: { 'original.imagenes': f.grande } })],
    ['logo de marca en el contenido del sitio', (f) => SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.prueba': [{ logo: f.grande }] } })],
    ['familia', (f) => db().collection('familias').updateOne({}, { $set: { imagen: f.chica } })],
    ['línea de un pedido antiguo', (f) => db().collection('pedidos').insertOne({ numero: `P-${f.id}`, lineas: [{ ...base, imagen: f.chica }] })],
    ['dirección completa dentro de un texto', (f) => db().collection('solicitudes').insertOne({ numero: `S-${f.id}`, mensaje: `mira https://api.motos360.cl${f.grande}?v=1` })],
    ['una colección que todavía no existe', (f) => db().collection('coleccion_futura').insertOne({ a: { b: [f.grande] } })],
  ];
  for (const [donde, usar] of USOS) {
    it(donde, async () => {
      const [usada, libre] = [await foto(), await foto()];
      await usar(usada);
      expect(await idsListados()).toEqual([libre.id]);
      expect(await borrar([usada.id, libre.id])).toMatchObject({ borradas: 1, conservadas: 1 });
      expect(await archivos(usada.id)).toBe(2);
      // La que se conserva no queda marcada
      expect(await db().collection('fotos.files').countDocuments({ 'metadata.limpiandoEn': { $exists: true } })).toBe(0);
    });
  }

  it('con el catálogo vacío no lista ni borra nada', async () => {
    const f = await foto();
    const copia = await db().collection('productos').find().toArray();
    await db().collection('productos').deleteMany({});
    try {
      await dueno.get('/v1/admin/fotos/sin-uso').expect(409);
      await dueno.post('/v1/admin/fotos/sin-uso/borrar').send({ ids: [f.id] }).expect(409);
      expect(await archivos(f.id)).toBe(2);
    } finally {
      await db().collection('productos').insertMany(copia);
    }
  });
});

describe('guardar mientras se limpia', () => {
  const p = PRODUCTOS_SEMILLA[5].id;

  it('asignar una foto antigua la protege aunque después se reemplace', async () => {
    const f = await foto();
    await dueno.put(`/v1/admin/items/producto/${p}`).send(enFoto(f)).expect(200);
    await dueno.post(`/v1/admin/items/producto/${p}/restaurar`).expect(200);
    expect(await listar()).toMatchObject({ total: 0, recientes: 1 });
    expect(await borrar([f.id])).toMatchObject({ borradas: 0 });
  });

  it('una foto que se está borrando o que ya no existe no se puede guardar en ninguna parte', async () => {
    const f = await foto();
    await db().collection('fotos.files').updateMany({}, { $set: { 'metadata.limpiandoEn': new Date() } });
    const fantasma = { grande: rutaFoto(`${'a'.repeat(24)}.webp`), chica: rutaFoto(`${'a'.repeat(24)}-480.webp`) };
    const sitio = (await dueno.get('/v1/admin/sitio').expect(200)).body.contenido;
    for (const x of [f, fantasma]) {
      const r = await dueno.put(`/v1/admin/items/producto/${p}`).send(enFoto(x)).expect(400);
      expect(r.body.error).toMatch(/Súbela de nuevo/);
      await dueno.put(`/v1/admin/items/moto/${MOTOS_SEMILLA[1].id}`).send(enFoto(x)).expect(400);
      await dueno.patch(`/v1/admin/items/moto/${MOTOS_SEMILLA[1].id}/ficha`).send({ galeria: [x.grande] }).expect(400);
      await dueno.post('/v1/admin/productos').send({ nombre: 'Con foto perdida', categoria: PRODUCTOS_SEMILLA[0].categoria, subcategoria: PRODUCTOS_SEMILLA[0].subcategoria, precio: 1000, ...enFoto(x) }).expect(400);
      await dueno.post('/v1/admin/motos').send({ nombre: 'Moto foto perdida', tipo: MOTOS_SEMILLA[0].tipo, marca: 'X', modelo: 'Y', anio: 2026, cilindrada: 200, precio: 1000, ...enFoto(x) }).expect(400);
      await dueno.put('/v1/admin/sitio').send({ ...sitio, marcas: [{ nombre: 'Prueba', logo: x.grande }] }).expect(400);
    }
    expect(await ProductoModel.countDocuments({ nombre: 'Con foto perdida' })).toBe(0);
  });

  it('un producto que ya tenía una foto perdida se puede seguir editando', async () => {
    const perdida = { grande: rutaFoto(`${'b'.repeat(24)}.webp`), chica: rutaFoto(`${'b'.repeat(24)}-480.webp`) };
    await ProductoModel.updateOne({ slug: p }, { $set: { imagen: perdida.grande, imagenLg: perdida.grande, imagenSm: perdida.chica } });
    await dueno.put(`/v1/admin/items/producto/${p}`).send({ precio: 7777, ...enFoto(perdida) }).expect(200);
  });

  it('guardar justo entre la revisión y el borrado: el producto no queda con una foto que ya no existe', async () => {
    const f = await foto();
    // El borrado de cada archivo es lo último que hace la limpieza: ahí, ya revisada la base, llega el guardado
    const borrarArchivo = mongoose.mongo.GridFSBucket.prototype.delete;
    let estado = 0;
    const espia = vi.spyOn(mongoose.mongo.GridFSBucket.prototype, 'delete').mockImplementation(async function (this: mongoose.mongo.GridFSBucket, id) {
      if (!estado) estado = (await dueno.put(`/v1/admin/items/producto/${p}`).send(enFoto(f))).status;
      return borrarArchivo.call(this, id);
    });
    try {
      expect(await borrar([f.id])).toMatchObject({ borradas: 1 });
    } finally {
      espia.mockRestore();
    }
    expect(estado).toBe(400);
    expect((await ProductoModel.findOne({ slug: p }).lean())!.imagen).not.toBe(f.grande);
  });
});
