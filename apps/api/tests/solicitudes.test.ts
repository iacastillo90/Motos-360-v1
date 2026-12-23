import { beforeAll, describe, expect, it } from 'vitest';
import { cargarCatalogoInicial, MOTOS_SEMILLA } from '../src/seed/seed';
import { SolicitudModel } from '../src/modules/solicitudes/solicitud.model';
import { CambioModel } from '../src/modules/auditoria/cambio.model';
import { resumenPanel } from '../src/modules/resumen/resumen.service';
import { admin, app, cliente, conRol } from './ayuda';

const yymm = () => {
  const d = new Date();
  return `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}`;
};

describe('formularios del sitio', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });

  it('contacto: guarda la solicitud y entrega un número correlativo', async () => {
    const c = cliente();
    const datos = { nombre: 'Ana Pérez', email: 'Ana@Correo.cl', motivo: 'Compatibilidad', mensaje: '¿Sirve para mi CB190R 2023?' };
    const a = await c.post('/v1/solicitudes/contacto').send(datos).expect(201);
    const b = await c.post('/v1/solicitudes/contacto').send(datos).expect(201);
    expect(a.body.numero).toBe(`K-${yymm()}-0001`);
    expect(b.body.numero).toBe(`K-${yymm()}-0002`);
    const d = await SolicitudModel.findOne({ numero: a.body.numero });
    expect(d).toMatchObject({ tipo: 'contacto', estado: 'nueva', email: 'ana@correo.cl', titulo: 'Contacto · Compatibilidad' });
    expect(d!.datos.get('Mensaje')).toBe('¿Sirve para mi CB190R 2023?');
    expect(d!.ipHash).toHaveLength(32);
  });

  it('valida campo por campo', async () => {
    const r = await cliente().post('/v1/solicitudes/contacto').send({ nombre: '', email: 'malo', mensaje: 'x' }).expect(400);
    expect(Object.keys(r.body.campos).sort()).toEqual(['email', 'mensaje', 'nombre']);
    expect(r.body.campos.email).toBe('Escribe un correo válido');
  });

  it('mayorista: valida el RUT y guarda los datos de la empresa', async () => {
    const base = { razonSocial: 'Taller Los Andes SpA', tipoNegocio: 'Taller mecánico', contacto: 'Juan Soto', ciudad: 'Concepción', email: 'compras@taller.cl', telefono: '+56 9 1234 5678', intereses: ['Frenos', 'Lubricantes'], volumen: '50 a 100 unidades' };
    const mal = await cliente().post('/v1/solicitudes/mayorista').send({ ...base, rut: '761234567' }).expect(400);
    expect(mal.body.campos.rut).toMatch(/guion/);
    const r = await cliente().post('/v1/solicitudes/mayorista').send({ ...base, rut: '76.123.456-7' }).expect(201);
    expect(r.body.numero).toMatch(/^C-\d{4}-\d{4}$/);
    const d = await SolicitudModel.findOne({ numero: r.body.numero });
    expect(d!.datos.get('Intereses')).toBe('Frenos, Lubricantes');
    expect(d!.datos.has('Comentarios')).toBe(false);
  });

  it('reserva de moto: toma nombre y precio de la moto desde la base', async () => {
    const m = MOTOS_SEMILLA[0];
    const r = await cliente().post('/v1/solicitudes/reserva-moto').send({ motoId: m.id, nombre: 'Camila', email: 'camila@correo.cl', telefono: '+56987654321', fechaVisita: '2027-01-15' }).expect(201);
    const d = await SolicitudModel.findOne({ numero: r.body.numero });
    expect(d!.titulo).toBe(`${m.nombre} (${m.anio})`);
    expect(d!.datos.get('Fecha preferida')).toBe('15-01-2027');
    expect(d!.datos.get('Precio de lista')).toMatch(/^\$[\d.]+$/);
    await cliente().post('/v1/solicitudes/reserva-moto').send({ motoId: 'no-existe', nombre: 'X', email: 'x@x.cl', telefono: '+56987654321' }).expect(404);
  });

  it('newsletter: un correo se guarda una sola vez', async () => {
    await cliente().post('/v1/solicitudes/newsletter').send({ email: 'fan@correo.cl' }).expect(201);
    await cliente().post('/v1/solicitudes/newsletter').send({ email: 'FAN@correo.cl' }).expect(201);
    expect(await SolicitudModel.countDocuments({ tipo: 'newsletter', email: 'fan@correo.cl' })).toBe(1);
  });

  it('campo trampa lleno: responde bien pero no guarda nada', async () => {
    const antes = await SolicitudModel.countDocuments();
    await cliente().post('/v1/solicitudes/contacto').send({ nombre: 'Bot', email: 'bot@spam.cl', mensaje: 'compra ya compra ya', sitioWeb: 'http://spam' }).expect(201);
    expect(await SolicitudModel.countDocuments()).toBe(antes);
  });

  it('sin el encabezado de la tienda no se acepta', async () => {
    await cliente().post('/v1/solicitudes/contacto').set('X-Motos360', '').send({ nombre: 'A', email: 'a@a.cl', mensaje: 'hola hola' }).expect(403);
  });

  it('limita los envíos por IP', async () => {
    const a = app(1);
    let ultimo = 0;
    for (let i = 0; i < 21; i++) ultimo = (await cliente(a).post('/v1/solicitudes/newsletter').send({ email: `n${i}@x.cl` })).status;
    expect(ultimo).toBe(429);
  });

  it('el panel lista las solicitudes y cambia su estado', async () => {
    const c = await admin();
    const r = await c.get('/v1/admin/solicitudes?tipo=contacto').expect(200);
    expect(r.body.total).toBe(2);
    expect(r.body.nuevas).toBeGreaterThan(0);
    expect(r.body.solicitudes[0].numero).toBe(`K-${yymm()}-0002`);
    const id = r.body.solicitudes[0].id;
    const p = await c.patch(`/v1/admin/solicitudes/${id}`).send({ estado: 'cerrada', nota: 'Respondida por WhatsApp' }).expect(200);
    expect(p.body).toMatchObject({ estado: 'cerrada', nota: 'Respondida por WhatsApp' });
    await c.patch(`/v1/admin/solicitudes/${id}`).send({ estado: 'otra' }).expect(400);
    await cliente().get('/v1/admin/solicitudes').expect(401);
  });
});

describe('archivar y borrar (4.8)', () => {
  const enviar = async (nombre: string) => {
    const r = await cliente().post('/v1/solicitudes/contacto').send({ nombre, email: 'persona@correo.cl', mensaje: 'Un mensaje con datos' }).expect(201);
    return (await SolicitudModel.findOne({ numero: r.body.numero }))!;
  };
  const sinResponder = async () => (await resumenPanel({ verMontos: false, verCatalogo: false, verSolicitudes: true })).solicitudesSinResponder!;
  type Lista = { total: number; nuevas: number; solicitudes: { id: string; archivadaEn?: string }[] };

  it('archivada: sale de la lista y de los conteos, aparece en Archivadas y se puede devolver', async () => {
    const c = await conRol('vendedor');
    const lista = async (q = '') => (await c.get(`/v1/admin/solicitudes${q}`).expect(200)).body as Lista;
    const d = await enviar('Para archivar');
    const id = String(d._id);
    const antes = await lista();
    const pendientes = await sinResponder();
    expect(antes.solicitudes.map((s) => s.id)).toContain(id);

    const r = await c.put(`/v1/admin/solicitudes/${id}/archivo`).send({ archivada: true }).expect(200);
    expect(r.body.archivadaEn).toBeTruthy();
    const despues = await lista();
    expect(despues.solicitudes.map((s) => s.id)).not.toContain(id);
    expect(despues.total).toBe(antes.total - 1);
    expect(despues.nuevas).toBe(antes.nuevas - 1);
    expect(await sinResponder()).toBe(pendientes - 1);
    expect((await lista('?archivadas=1')).solicitudes.map((s) => s.id)).toEqual([id]);

    await c.put(`/v1/admin/solicitudes/${id}/archivo`).send({ archivada: false }).expect(200);
    expect((await lista()).total).toBe(antes.total);
    expect((await lista('?archivadas=1')).total).toBe(0);
    const acciones = (await CambioModel.find({ entidad: 'solicitud', entidadId: d.numero }).sort({ en: 1 })).map((x) => x.accion);
    expect(acciones).toEqual(['solicitud.archivada', 'solicitud.desarchivada']);
    await c.put(`/v1/admin/solicitudes/${id}/archivo`).send({}).expect(400);
  });

  it('borrada: no queda en la base, y el registro dice quién y cuándo sin los datos de la persona', async () => {
    const d = await enviar('Rosa Secreta');
    const c = await admin();
    await c.delete(`/v1/admin/solicitudes/${d._id}`).expect(200);
    expect(await SolicitudModel.exists({ _id: d._id })).toBeNull();
    const cambio = (await CambioModel.findOne({ accion: 'solicitud.borrada', entidadId: d.numero }).lean())!;
    expect(cambio).toMatchObject({ quien: 'dueno@motos360.cl', entidad: 'solicitud', detalle: { tipo: 'contacto' } });
    expect(cambio.en).toBeInstanceOf(Date);
    expect(JSON.stringify(cambio)).not.toMatch(/Rosa|persona@correo|mensaje/i);
    await c.delete(`/v1/admin/solicitudes/${d._id}`).expect(404);
  });

  it('el vendedor archiva, pero no borra', async () => {
    const d = await enviar('No borrar');
    const v = await conRol('vendedor');
    await v.delete(`/v1/admin/solicitudes/${d._id}`).expect(403);
    expect(await SolicitudModel.exists({ _id: d._id })).not.toBeNull();
  });

  it('un chat no se borra por esta ruta: tiene la suya, con su permiso', async () => {
    const chat = await SolicitudModel.create({ numero: 'A-0000-0099', tipo: 'chat', titulo: 'Chat', chat: { tokenHash: 'x', expiraEn: new Date(Date.now() + 86_400_000) } });
    await (await admin()).delete(`/v1/admin/solicitudes/${chat._id}`).expect(404);
    expect(await SolicitudModel.exists({ _id: chat._id })).not.toBeNull();
  });

  it('si alguien archivado se suscribe de nuevo al newsletter, vuelve a la lista', async () => {
    const email = 'vuelve@correo.cl';
    await cliente().post('/v1/solicitudes/newsletter').send({ email }).expect(201);
    await SolicitudModel.updateOne({ email }, { $set: { archivadaEn: new Date() } });
    await cliente().post('/v1/solicitudes/newsletter').send({ email }).expect(201);
    const docs = await SolicitudModel.find({ email });
    expect(docs).toHaveLength(1);
    expect(docs[0].archivadaEn).toBeUndefined();
  });
});
