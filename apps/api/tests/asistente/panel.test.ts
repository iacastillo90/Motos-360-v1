/**
 * Panel → Asistente (tarea 5.5): configuración (solo el dueño), conversaciones en Solicitudes para
 * ambos roles con filtro por etiqueta, preguntas sin respuesta (ambos las ven y marcan; solo el dueño
 * las convierte) y botón "Probar" (solo el dueño).
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asistenteConfigSchema, type PanelAsistente, type PreguntaSinRespuesta, type RespuestaAsistente, type Solicitud } from '@motos360/shared';
import { SinRespuestaModel } from '../../src/modules/asistente/asistente.model';
import { guardarConfig, olvidarCache } from '../../src/modules/asistente/datos';
import { CambioModel } from '../../src/modules/auditoria/cambio.model';
import { SitioModel } from '../../src/modules/sitio/sitio.model';
import { SolicitudModel } from '../../src/modules/solicitudes/solicitud.model';
import { cargarCatalogoInicial, SITIO_SEMILLA } from '../../src/seed/seed';
import { app, cliente, conRol } from '../ayuda';

type Agente = Awaited<ReturnType<typeof conRol>>;
let dueno: Agente;
let vendedor: Agente;
let tienda: ReturnType<typeof cliente>;

const panel = async () => (await dueno.get('/v1/admin/asistente').expect(200)).body as PanelAsistente;
const guardar = (c: Agente, p: Pick<PanelAsistente, 'sitio' | 'config'>) => c.put('/v1/admin/asistente').send({ sitio: p.sitio, config: p.config });

async function decir(texto: string, conv?: { id: string; token: string }) {
  const r = await tienda.post('/v1/asistente/mensajes').send({ ...(conv ? { conversacion: conv } : {}), accion: { tipo: 'texto', texto } });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body as RespuestaAsistente;
}

const sinRespuesta = async (c: Agente = dueno, q = '') => (await c.get(`/v1/admin/asistente/sin-respuesta${q}`).expect(200)).body as { total: number; pendientes: number; preguntas: PreguntaSinRespuesta[] };

beforeAll(async () => {
  await cargarCatalogoInicial();
  const a = app();
  dueno = await conRol('dueno', a);
  vendedor = await conRol('vendedor', a);
  tienda = cliente(a);
});

beforeEach(async () => {
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { contenido: { ...SITIO_SEMILLA } } });
  await guardarConfig(asistenteConfigSchema.parse({}));
  await SinRespuestaModel.deleteMany({});
  await SolicitudModel.deleteMany({ tipo: 'chat' });
  olvidarCache();
});

describe('configuración: GET y PUT /v1/admin/asistente', () => {
  it('parte apagado con los valores por defecto (preguntas, sinónimos, pesos y umbral)', async () => {
    const p = await panel();
    expect(p.sitio.activo).toBe(false);
    expect(p.config.umbral).toBe(40);
    expect(p.config.pesos.agregar_carro).toBe(25);
    expect(p.config.preguntas.map((q) => q.id)).toContain('despacho-costo');
    expect(p.config.sinonimos.length).toBeGreaterThan(10);
    expect(p.resumen).toEqual({ conversaciones: 0, listasParaComprar: 0, sinRespuesta: 0 });
  });

  it('el dueño lo enciende: la tienda empieza a atender y queda en el registro de cambios', async () => {
    await tienda.post('/v1/asistente/mensajes').send({ accion: { tipo: 'texto', texto: 'hola' } }).expect(503);
    const p = await panel();
    const r = await guardar(dueno, { ...p, sitio: { ...p.sitio, activo: true, horarioHumano: 'de lunes a viernes desde las 09:30' } }).expect(200);
    expect((r.body as PanelAsistente).sitio).toMatchObject({ activo: true, horarioHumano: 'de lunes a viernes desde las 09:30' });
    // Se guarda en el sitio: el widget lo lee desde GET /v1/sitio
    expect((await tienda.get('/v1/sitio').expect(200)).body.contenido.asistente.activo).toBe(true);
    expect((await decir('hola')).intencion).toBe('saludo');
    expect(await CambioModel.findOne({ accion: 'asistente.encendido' }).lean()).toMatchObject({ entidad: 'asistente', quien: 'dueno@motos360.cl' });

    await guardar(dueno, { ...p, sitio: { ...p.sitio, activo: false } }).expect(200);
    await tienda.post('/v1/asistente/mensajes').send({ accion: { tipo: 'texto', texto: 'hola' } }).expect(503);
    expect(await CambioModel.findOne({ accion: 'asistente.apagado' }).lean()).not.toBeNull();
  });

  it('editar umbral, pesos, sinónimos y preguntas frecuentes cambia lo que responde', async () => {
    const p = await panel();
    const config = {
      ...p.config,
      umbral: 10,
      pesos: { ...p.config.pesos, despacho: 15 },
      sinonimos: [...p.config.sinonimos, { termino: 'bateria', variantes: ['pila de moto'] }],
      preguntas: [...p.config.preguntas, { id: 'estacionamiento', titulo: '¿Tienen estacionamiento?', palabras: ['estacionamiento', 'donde estaciono'], respuesta: 'Sí, frente al local.', derivar: false, enlaces: [], siguientes: [] }],
    };
    await guardar(dueno, { sitio: { ...p.sitio, activo: true }, config }).expect(200);
    const despues = await panel();
    expect(despues.config.umbral).toBe(10);
    expect(despues.actualizado).not.toBeNull();

    expect((await decir('tienen estacionamiento?')).intencion).toBe('faq:estacionamiento');
    // Con umbral 10, preguntar el despacho (15 puntos) ya deja la conversación lista para comprar
    const r = await decir('cuanto cuesta el envio');
    expect(r.oferta).toBeDefined();
    const doc = await SolicitudModel.findOne({ numero: r.conversacion.id }).lean();
    expect(doc?.chat).toMatchObject({ puntaje: 15, etiqueta: 'lista-para-comprar' });
  });

  it('valida con el esquema de shared: 400 con el detalle y no guarda nada', async () => {
    const p = await panel();
    const r = await guardar(dueno, { ...p, config: { ...p.config, umbral: 0 } }).expect(400);
    expect(JSON.stringify(r.body)).toMatch(/umbral/);
    await dueno.put('/v1/admin/asistente').send({ config: p.config }).expect(400);
    await dueno.put('/v1/admin/asistente').send({ sitio: p.sitio, config: p.config, otro: 1 }).expect(400);
    await guardar(dueno, { ...p, sitio: { ...p.sitio, whatsappDerivacion: '+56 9 1234' } }).expect(400);
    expect((await panel()).config.umbral).toBe(40);
    expect((await panel()).actualizado).not.toBeNull(); // el beforeEach guardó los valores por defecto
  });

  it('el vendedor no ve ni edita la configuración (403) y no toca nada', async () => {
    const p = await panel();
    await vendedor.get('/v1/admin/asistente').expect(403);
    await guardar(vendedor, { ...p, sitio: { ...p.sitio, activo: true } }).expect(403);
    await vendedor.post('/v1/admin/asistente/probar').send({ texto: 'hola' }).expect(403);
    expect((await panel()).sitio.activo).toBe(false);
  });
});

describe('conversaciones: solicitudes de tipo "chat" para ambos roles', () => {
  it('cada conversación queda con su puntaje y etiqueta, y se filtra por etiqueta', async () => {
    const p = await panel();
    await guardar(dueno, { ...p, sitio: { ...p.sitio, activo: true } }).expect(200);
    const consulta = await decir('cual es el horario');
    const lista = await decir('cuanto cuesta el envio');
    const conv = { id: lista.conversacion.id, token: lista.conversacion.token! };
    await tienda.post('/v1/asistente/eventos').send({ conversacion: conv, evento: 'agregar_carro', productoId: 'motor-baterias-02' }).expect(200);
    await tienda.post('/v1/asistente/eventos').send({ conversacion: conv, evento: 'ver_ficha', productoId: 'motor-baterias-02' }).expect(200);

    for (const c of [dueno, vendedor]) {
      const todas = (await c.get('/v1/admin/solicitudes?tipo=chat').expect(200)).body.solicitudes as Solicitud[];
      expect(todas.map((s) => s.numero).sort()).toEqual([consulta.conversacion.id, lista.conversacion.id].sort());
      const listas = (await c.get('/v1/admin/solicitudes?tipo=chat&etiqueta=lista-para-comprar').expect(200)).body.solicitudes as Solicitud[];
      expect(listas.map((s) => s.numero)).toEqual([lista.conversacion.id]);
      expect(listas[0].chat).toMatchObject({ puntaje: 45, etiqueta: 'lista-para-comprar' });
      expect(listas[0].chat!.mensajes[0]).toMatchObject({ de: 'cliente', texto: 'cuanto cuesta el envio' });
      const consultas = (await c.get('/v1/admin/solicitudes?etiqueta=consulta').expect(200)).body.solicitudes as Solicitud[];
      expect(consultas.map((s) => s.numero)).toEqual([consulta.conversacion.id]);
      // La conversación nunca entrega el token al panel
      expect(JSON.stringify(todas)).not.toMatch(/token/i);
    }
    expect((await panel()).resumen).toMatchObject({ conversaciones: 2, listasParaComprar: 1 });
    await vendedor.get('/v1/admin/solicitudes?etiqueta=otra').expect(400);
  });
});

describe('borrar una conversación (supresión, Ley 21.719)', () => {
  it('solo el dueño la borra de verdad, queda en el registro, y no borra otras solicitudes', async () => {
    const p = await panel();
    await guardar(dueno, { ...p, sitio: { ...p.sitio, activo: true } }).expect(200);
    const r = await decir('cual es el horario');
    const numero = r.conversacion.id;
    await vendedor.delete(`/v1/admin/asistente/conversaciones/${numero}`).expect(403);
    expect(await SolicitudModel.countDocuments({ numero })).toBe(1);
    await dueno.delete(`/v1/admin/asistente/conversaciones/${numero}`).expect(200);
    expect(await SolicitudModel.countDocuments({ numero })).toBe(0);
    expect(await CambioModel.findOne({ accion: 'asistente.conversacion-borrada' }).lean()).toMatchObject({ entidadId: numero });
    // La conversación borrada ya no responde a su token
    await tienda.post('/v1/asistente/mensajes').send({ conversacion: { id: numero, token: r.conversacion.token }, accion: { tipo: 'texto', texto: 'hola' } }).expect(404);
    await dueno.delete(`/v1/admin/asistente/conversaciones/${numero}`).expect(404);
    await dueno.delete('/v1/admin/asistente/conversaciones/K-2612-0001').expect(400);
  });
});

describe('preguntas sin respuesta', () => {
  async function sembrar() {
    const p = await panel();
    await guardar(dueno, { ...p, sitio: { ...p.sitio, activo: true } }).expect(200);
    await decir('venden pilas de moto');
    await decir('venden pilas de moto');
    await decir('xqzv wpt');
    const { preguntas } = await sinRespuesta();
    return preguntas;
  }

  it('se listan por veces, se marcan como resueltas o ignoradas y se pueden reabrir', async () => {
    const preguntas = await sembrar();
    expect(preguntas.map((q) => [q.texto, q.veces])).toEqual([['venden pilas de moto', 2], ['xqzv wpt', 1]]);
    expect(preguntas[0].ultimaConversacion).toMatch(/^A-\d{4}-\d{4}/);

    const ignorada = await dueno.patch(`/v1/admin/asistente/sin-respuesta/${preguntas[1].id}`).send({ estado: 'ignorada' }).expect(200);
    expect(ignorada.body.estado).toBe('ignorada');
    expect((await sinRespuesta()).preguntas.map((q) => q.texto)).toEqual(['venden pilas de moto']);
    expect((await sinRespuesta(dueno, '?estado=ignorada')).preguntas.map((q) => q.texto)).toEqual(['xqzv wpt']);
    await dueno.patch(`/v1/admin/asistente/sin-respuesta/${preguntas[1].id}`).send({ estado: 'pendiente' }).expect(200);
    expect((await sinRespuesta()).pendientes).toBe(2);

    await dueno.patch(`/v1/admin/asistente/sin-respuesta/${preguntas[1].id}`).send({ estado: 'otra' }).expect(400);
    await dueno.patch('/v1/admin/asistente/sin-respuesta/000000000000000000000000').send({ estado: 'resuelta' }).expect(404);
    await dueno.patch('/v1/admin/asistente/sin-respuesta/no-es-id').send({ estado: 'resuelta' }).expect(400);
  });

  it('convertir en sinónimo: la próxima vez encuentra el producto y la pregunta queda resuelta', async () => {
    const [q] = await sembrar();
    const r = await dueno.post(`/v1/admin/asistente/sin-respuesta/${q.id}/convertir`).send({ destino: 'sinonimo', termino: 'bateria', palabra: 'pilas' }).expect(200);
    expect(r.body.pregunta.estado).toBe('resuelta');
    expect(r.body.config.sinonimos.find((s: { termino: string }) => s.termino === 'bateria').variantes).toContain('pilas');
    const despues = await decir('venden pilas de moto');
    expect(despues.intencion).toBe('productos');
    expect(despues.bloques.some((b) => b.tipo === 'productos' && b.productos.some((p) => /bater/i.test(p.nombre)))).toBe(true);
    expect((await sinRespuesta()).preguntas.map((x) => x.texto)).toEqual(['xqzv wpt']);
    expect(await CambioModel.findOne({ accion: 'asistente.sinonimo' }).lean()).toMatchObject({ detalle: { destino: 'bateria', palabra: 'pilas' } });

    // Un término nuevo crea el grupo; repetir la misma variante no la duplica
    await decir('tienen ponchos');
    const ponchos = (await sinRespuesta()).preguntas.find((x) => x.texto === 'tienen ponchos')!;
    await dueno.post(`/v1/admin/asistente/sin-respuesta/${ponchos.id}/convertir`).send({ destino: 'sinonimo', termino: 'chaqueta', palabra: 'poncho' }).expect(200);
    const r2 = await dueno.post(`/v1/admin/asistente/sin-respuesta/${ponchos.id}/convertir`).send({ destino: 'sinonimo', termino: 'Impermeable', palabra: 'poncho' }).expect(200);
    const sin = r2.body.config.sinonimos as { termino: string; variantes: string[] }[];
    expect(sin.find((s) => s.termino === 'chaqueta')!.variantes.filter((v) => v === 'poncho')).toHaveLength(1);
    expect(sin.find((s) => s.termino === 'Impermeable')).toEqual({ termino: 'Impermeable', variantes: ['poncho'] });
  });

  it('convertir en palabra clave de una pregunta frecuente o en una pregunta nueva', async () => {
    const [q, otra] = await sembrar();
    await dueno.post(`/v1/admin/asistente/sin-respuesta/${otra.id}/convertir`).send({ destino: 'pregunta', preguntaId: 'horario', palabra: 'xqzv wpt' }).expect(200);
    expect((await decir('xqzv wpt')).intencion).toBe('faq:horario');

    const nueva = { destino: 'pregunta-nueva', palabra: 'pilas', pregunta: { id: 'pilas', titulo: '¿Venden pilas?', respuesta: 'No vendemos pilas, solo baterías de moto.' } };
    await dueno.post(`/v1/admin/asistente/sin-respuesta/${q.id}/convertir`).send(nueva).expect(200);
    const r = await decir('venden pilas de moto');
    expect(r.intencion).toBe('faq:pilas');
    expect(r.bloques[0]).toMatchObject({ tipo: 'texto', texto: expect.stringContaining('No vendemos pilas') });

    // Mismo identificador: 409; pregunta frecuente que no existe: 404; datos inválidos: 400
    await dueno.post(`/v1/admin/asistente/sin-respuesta/${q.id}/convertir`).send(nueva).expect(409);
    await dueno.post(`/v1/admin/asistente/sin-respuesta/${q.id}/convertir`).send({ destino: 'pregunta', preguntaId: 'no-existe', palabra: 'x' }).expect(404);
    await dueno.post(`/v1/admin/asistente/sin-respuesta/${q.id}/convertir`).send({ destino: 'otro', palabra: 'x' }).expect(400);
    await dueno.post(`/v1/admin/asistente/sin-respuesta/${q.id}/convertir`).send({ destino: 'sinonimo', termino: 'bateria', palabra: '' }).expect(400);
    await dueno.post('/v1/admin/asistente/sin-respuesta/000000000000000000000000/convertir').send({ destino: 'sinonimo', termino: 'bateria', palabra: 'x' }).expect(404);
  });

  it('el vendedor las ve y las marca, pero no las convierte (eso cambia la configuración)', async () => {
    const [q, otra] = await sembrar();
    expect((await sinRespuesta(vendedor)).preguntas.map((x) => x.texto)).toEqual(['venden pilas de moto', 'xqzv wpt']);
    await vendedor.patch(`/v1/admin/asistente/sin-respuesta/${otra.id}`).send({ estado: 'ignorada' }).expect(200);
    await vendedor.post(`/v1/admin/asistente/sin-respuesta/${q.id}/convertir`).send({ destino: 'sinonimo', termino: 'bateria', palabra: 'pilas' }).expect(403);
    expect((await sinRespuesta()).preguntas.map((x) => x.texto)).toEqual(['venden pilas de moto']);
    expect((await panel()).config.sinonimos.find((s) => s.termino === 'bateria')!.variantes).not.toContain('pilas');
  });
});

describe('probar', () => {
  it('responde con la configuración guardada aunque esté apagado, sin crear conversaciones ni preguntas sin respuesta', async () => {
    const r = await dueno.post('/v1/admin/asistente/probar').send({ texto: 'cuanto cuesta el envio' }).expect(200);
    expect(r.body.intencion).toBe('faq:despacho-costo');
    expect(r.body.sinRespuesta).toBe(false);
    const nada = await dueno.post('/v1/admin/asistente/probar').send({ texto: 'xqzv wpt' }).expect(200);
    expect(nada.body).toMatchObject({ intencion: 'sin-resultados', sinRespuesta: true });
    expect(await SolicitudModel.countDocuments({ tipo: 'chat' })).toBe(0);
    expect(await SinRespuestaModel.countDocuments()).toBe(0);
    await dueno.post('/v1/admin/asistente/probar').send({ texto: '' }).expect(400);
  });
});
