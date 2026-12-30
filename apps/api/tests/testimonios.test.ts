/**
 * Tarea 4.10: testimonios de clientes con filtro y aprobación en el panel.
 * - El filtro automático marca groserías (también disfrazadas), gestos, enlaces, datos de contacto,
 *   gritos y relleno, sin marcar textos normales ni modismos chilenos que son elogios.
 * - El cliente deja su testimonio en POST /v1/testimonios: queda por revisar, nunca se publica solo.
 * - El panel lo aprueba, rechaza o borra; aprobar uno con alertas exige confirmarlo.
 * - La portada (GET /v1/sitio) muestra los de ejemplo mientras no haya aprobados, y solo los
 *   aprobados cuando hay; la caché se vacía al aprobar o sacar uno.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { revisarTestimonio } from '@motos360/shared';
import { cargarCatalogoInicial, SITIO_SEMILLA } from '../src/seed/seed';
import { TestimonioModel } from '../src/modules/testimonios/testimonio.model';
import { CambioModel } from '../src/modules/auditoria/cambio.model';
import { admin, app, cliente, conRol } from './ayuda';

const rev = (texto: string, extra: { nombre?: string; detalle?: string; producto?: string } = {}) => revisarTestimonio({ texto, ...extra });

describe('filtro automático de testimonios', () => {
  it('no marca textos normales, precios ni elogios chilenos', () => {
    expect(rev('Excelente atención, me ayudaron a encontrar el kit de arrastre para mi CB190R. Llegó en dos días.')).toEqual([]);
    expect(rev('La raja el servicio, compré pastillas de freno y quedaron perfectas. Pagué $25.990 y me salió 2 mil y pico más barato.')).toEqual([]);
    expect(rev('Muy buenos precios, el computador de la tienda estaba lento pero igual me atendieron rápido.')).toEqual([]);
    expect(rev('Compré por motos360.cl y retiré en el local de Maipú, todo bien.')).toEqual([]);
    expect(rev('¡Muy recomendable! Volvería a comprar sin dudarlo.')).toEqual([]);
  });

  it('marca groserías, también con tildes, números, letras repetidas o separadas', () => {
    expect(rev('Buena atención pero el vendedor es un weón')).toEqual(['groserias']);
    expect(rev('Son unos HUEVOOOONES, nunca me respondieron')).toContain('groserias');
    expect(rev('Todo bien, puta que se demoraron eso sí')).toContain('groserias');
    expect(rev('p3nd3j0s, no compren aquí, lo digo en serio')).toContain('groserias');
    expect(rev('c t m qué servicio más malo, nunca más')).toContain('groserias');
    expect(rev('h.u.e.v.o.n.e.s todos los que trabajan ahí')).toContain('groserias');
    expect(rev('conchetumareeee me cobraron de más por todo')).toContain('groserias');
    expect(rev('Saco de wea el que atiende los sábados')).toContain('groserias');
    expect(rev('Texto normal y largo sobre la compra', { nombre: 'Culiao' })).toContain('groserias');
  });

  it.each([
    'pu-ta', 'concha tu madre', 'concha de tu madre', 'ᵖᵘᵗᵃ', 'ma\u200bricon', '¡Coño!', 'una m*erda', 'me sentí estafado', 'vayan a cagar', 'son unas perras',
  ])('marca la grosería disfrazada: %s', (t) => expect(rev(t)).toContain('groserias'));

  it.each(['La pera de la suspensión llegó bien', 'Trae un cono de luz y una culata', 'Llevo un año comprando aquí', 'Aceite 10W-40 y neumático 100/90-17 para mi CB190R'])(
    'no confunde repuestos con insultos: %s',
    (t) => expect(rev(t)).toEqual([]),
  );

  it('marca gestos ofensivos, enlaces y datos de contacto', () => {
    expect(rev('Para ustedes ..|.. por la demora')).toContain('gestos');
    expect(rev('Mi rut es 12.345.678-5 por si acaso')).toContain('contacto');
    expect(rev('Así quedé con la atención 🖕🖕 nunca más compro')).toContain('gestos');
    expect(rev('Para ustedes 8===D que les vaya bien con la tienda')).toContain('gestos');
    expect(rev('Compren mejor en https://otra-tienda.cl que es más barato')).toContain('enlaces');
    expect(rev('Visiten repuestosbaratos.com para mejores precios siempre')).toContain('enlaces');
    expect(rev('Escríbanme a juan.perez@correo.cl si quieren saber más')).toContain('contacto');
    expect(rev('Llámenme al +56 9 1234 5678 y les cuento cómo me fue')).toContain('contacto');
  });

  it('marca gritos y relleno', () => {
    expect(rev('PÉSIMO SERVICIO NUNCA ME LLEGÓ EL PEDIDO QUE PAGUÉ')).toContain('mayusculas');
    expect(rev('Buenísimo!!!!!! lo recomiendo a todos mis amigos')).toContain('relleno');
    expect(rev('Me encantóoooooooo el casco que compré hace poco')).toContain('relleno');
    expect(rev('Muy bueno todo 😀😀😀😀😀😀😀 gracias por la atención')).toContain('relleno');
  });
});

describe('testimonios: tienda, panel y portada', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });

  const nuevo = { nombre: 'Rodrigo M.', detalle: 'Taller · Maipú', producto: 'Kit de arrastre', estrellas: 5, texto: 'Excelente atención, me encontraron el kit exacto para mi moto.', consentimiento: true };

  it('valida lo que manda el cliente y exige el permiso para publicar', async () => {
    const r = await cliente().post('/v1/testimonios').send({ nombre: '', texto: 'corto' }).expect(400);
    expect(Object.keys(r.body.campos).sort()).toEqual(['consentimiento', 'estrellas', 'nombre', 'texto']);
    await cliente().post('/v1/testimonios').send({ ...nuevo, estrellas: 6 }).expect(400);
    await cliente().post('/v1/testimonios').send({ ...nuevo, consentimiento: false }).expect(400);
    await cliente().post('/v1/testimonios').send({ ...nuevo, estado: 'aprobado' }).expect(400);
  });

  it('guarda el testimonio por revisar, con lo que marcó el filtro y sin la IP', async () => {
    await cliente().post('/v1/testimonios').send(nuevo).expect(201);
    await cliente().post('/v1/testimonios').send({ ...nuevo, nombre: 'Luis T.', estrellas: 3, texto: 'Buena atención pero el de la caja es un weón <b>de verdad</b>.' }).expect(201);
    const bueno = await TestimonioModel.findOne({ nombre: 'Rodrigo M.' }).lean();
    expect(bueno).toMatchObject({ estado: 'pendiente', alertas: [], producto: 'Kit de arrastre' });
    expect(bueno!.consentimiento.texto).toMatch(/publique/);
    expect(bueno!.ipHash).toHaveLength(32);
    const malo = await TestimonioModel.findOne({ nombre: 'Luis T.' }).lean();
    expect(malo).toMatchObject({ estado: 'pendiente', alertas: ['groserias'], texto: 'Buena atención pero el de la caja es un weón de verdad.' });
  });

  it('un bot que llena el campo trampa recibe 201 y no se guarda nada', async () => {
    const antes = await TestimonioModel.countDocuments();
    await cliente().post('/v1/testimonios').send({ ...nuevo, sitioWeb: 'http://spam' }).expect(201);
    expect(await TestimonioModel.countDocuments()).toBe(antes);
  });

  it('la portada muestra los de ejemplo mientras no haya aprobados', async () => {
    const r = await cliente().get('/v1/sitio').expect(200);
    expect(r.body.contenido.testimonios).toEqual(SITIO_SEMILLA.testimonios);
  });

  it('el vendedor no ve ni aprueba testimonios; el dueño sí', async () => {
    const v = await conRol('vendedor');
    await v.get('/v1/admin/testimonios').expect(403);
    const d = await admin();
    const r = await d.get('/v1/admin/testimonios?estado=pendiente').expect(200);
    expect(r.body.porEstado).toEqual({ pendiente: 2, aprobado: 0, rechazado: 0 });
    expect(r.body.testimonios.map((t: { nombre: string }) => t.nombre).sort()).toEqual(['Luis T.', 'Rodrigo M.']);
    await d.get('/v1/admin/testimonios?estado=otro').expect(400);
  });

  it('aprobar uno limpio lo pone en la portada en lugar de los de ejemplo (sin esperar la caché)', async () => {
    const tienda = app();
    await cliente(tienda).get('/v1/sitio').expect(200); // queda en la caché con los de ejemplo
    const d = await admin(tienda);
    const id = String((await TestimonioModel.findOne({ nombre: 'Rodrigo M.' }))!._id);
    const r = await d.patch(`/v1/admin/testimonios/${id}`).send({ estado: 'aprobado' }).expect(200);
    expect(r.body).toMatchObject({ estado: 'aprobado', revisadoPor: 'dueno@motos360.cl' });
    const s = await cliente(tienda).get('/v1/sitio').expect(200);
    expect(s.body.contenido.testimonios).toEqual([{ nombre: 'Rodrigo M.', detalle: 'Taller · Maipú', texto: nuevo.texto, producto: 'Kit de arrastre', estrellas: 5 }]);
    const c = await CambioModel.findOne({ accion: 'testimonio.aprobado' }).lean();
    expect(c).toMatchObject({ entidad: 'testimonio', entidadId: id, quien: 'dueno@motos360.cl' });
  });

  it('aprobar uno con alertas exige confirmarlo', async () => {
    const d = await admin();
    const id = String((await TestimonioModel.findOne({ nombre: 'Luis T.' }))!._id);
    const r = await d.patch(`/v1/admin/testimonios/${id}`).send({ estado: 'aprobado' }).expect(409);
    expect(r.body.error ?? r.body.mensaje).toMatch(/alertas/);
    await d.patch(`/v1/admin/testimonios/${id}`).send({ estado: 'rechazado' }).expect(200);
    const s = await cliente().get('/v1/sitio').expect(200);
    expect(s.body.contenido.testimonios.map((t: { nombre: string }) => t.nombre)).toEqual(['Rodrigo M.']);
    await d.patch(`/v1/admin/testimonios/${id}`).send({ estado: 'aprobado', confirmar: true }).expect(200);
    const s2 = await cliente().get('/v1/sitio').expect(200);
    expect(s2.body.contenido.testimonios).toHaveLength(2);
  });

  it('el panel del sitio sigue viendo y editando los de ejemplo, no los reales', async () => {
    const d = await admin();
    const r = await d.get('/v1/admin/sitio').expect(200);
    expect(r.body.contenido.testimonios).toEqual(SITIO_SEMILLA.testimonios);
  });

  it('rechazar o borrar los aprobados devuelve la portada a los de ejemplo', async () => {
    const d = await admin();
    const ids = (await TestimonioModel.find({ estado: 'aprobado' })).map((t) => String(t._id));
    await d.patch(`/v1/admin/testimonios/${ids[0]}`).send({ estado: 'pendiente' }).expect(200);
    await d.delete(`/v1/admin/testimonios/${ids[1]}`).expect(200);
    await d.delete(`/v1/admin/testimonios/${ids[1]}`).expect(404);
    await d.patch('/v1/admin/testimonios/no-es-id').send({ estado: 'aprobado' }).expect(400);
    const s = await cliente().get('/v1/sitio').expect(200);
    expect(s.body.contenido.testimonios).toEqual(SITIO_SEMILLA.testimonios);
    expect(await CambioModel.countDocuments({ accion: 'testimonio.borrado' })).toBe(1);
    // Tras borrar, el registro no guarda datos de la persona
    expect(JSON.stringify(await CambioModel.find({ entidad: 'testimonio' }).lean())).not.toContain('nombre');
  });
});
