/** Entregar y borrar los datos de una persona, y el plazo de conservación de las solicitudes. */
import { beforeEach, describe, expect, it } from 'vitest';
import { NOMBRE_ANONIMO, tienePermiso, type DatosPersona, type TipoSolicitud } from '@motos360/shared';
import { leerEnv } from '../src/config/env';
import { leerXlsx } from '../src/lib/xlsx';
import { CambioModel } from '../src/modules/auditoria/cambio.model';
import { crearAvisosPedido } from '../src/modules/correos/avisos-pedidos';
import { EMAIL_ANONIMO, PedidoModel } from '../src/modules/pedidos/pedido.model';
import { borrarSolicitudesAntiguas, programarRetencion } from '../src/modules/solicitudes/retencion.service';
import { SolicitudModel } from '../src/modules/solicitudes/solicitud.model';
import { TestimonioModel } from '../src/modules/testimonios/testimonio.model';
import { conRol } from './ayuda';

type Agente = Awaited<ReturnType<typeof conRol>>;
let dueno: Agente;
let n = 0;

const ANA = { nombre: 'Ana Pérez', email: 'ana@correo.cl', telefono: '+56 9 1111 2222', rut: '12.345.678-5' };
const DIA = 86_400_000;
const hace = (dias: number) => new Date(Date.now() - dias * DIA);

/** `timestamps: false` deja fijar la fecha del último cambio. */
async function pedido(extra: Record<string, unknown> = {}, { cliente = ANA as object, dias = 30, pago = {} as object } = {}) {
  const [d] = await PedidoModel.create(
    [{
      numero: `P-2612-${String(++n).padStart(4, '0')}`, token: 'token-privado', estado: 'cancelado',
      lineas: [{ productoId: 'x', nombre: 'Casco', precioUnitario: 10_000, cantidad: 2 }], subtotal: 20_000, total: 20_000,
      cliente, despacho: { tipo: 'rm', direccion: 'Calle Privada 742', comuna: 'Ñuñoa', region: 'Metropolitana de Santiago', notas: 'Tocar el timbre' },
      factura: { rut: '76.000.000-0', razonSocial: 'Ana SpA', giro: 'Ventas', direccion: 'Calle Privada 742', comuna: 'Ñuñoa', region: 'Metropolitana de Santiago' },
      pago: { metodo: 'mercadopago', estado: 'pendiente', preferenciaId: 'pref', urlPago: 'https://mp/pagar', ...pago },
      historial: [{ estado: 'cancelado', en: hace(dias), por: 'sistema', nota: 'Llamó Ana' }],
      nota: 'Ana llamó', ipHash: 'abc', creadoEn: hace(dias), actualizadoEn: hace(dias), ...extra,
    }],
    { timestamps: false },
  );
  return d;
}
const solicitud = (tipo: TipoSolicitud, datos: object) => SolicitudModel.create({ numero: `S-${++n}`, tipo, titulo: 'x', ...datos });
const testimonio = (nombre: string) => TestimonioModel.create({ nombre, estrellas: 5, texto: 'Muy buena atención en el local', consentimiento: { en: new Date(), texto: 'Acepto' } });

const buscar = async (id: string) => (await dueno.post('/v1/admin/clientes/datos').send({ id }).expect(200)).body as DatosPersona;
const seguros = (d: DatosPersona) => d.registros.filter((r) => r.seguro).map((r) => r.clave);
const borrar = (id: string, claves: string[]) => dueno.post('/v1/admin/clientes/datos/borrar').send({ id, claves });

beforeEach(async () => {
  await Promise.all([PedidoModel, SolicitudModel, TestimonioModel, CambioModel].map((m) => (m as typeof PedidoModel).deleteMany({})));
  dueno = await conRol('dueno');
});

describe('buscar', () => {
  it('junta pedidos, solicitudes archivadas, suscripción y chats; lo que solo coincide por teléfono o nombre queda por confirmar', async () => {
    const p = await pedido();
    const s = await solicitud('contacto', { nombre: 'Ana', email: ANA.email, archivadaEn: new Date() });
    const news = await solicitud('newsletter', { email: ANA.email });
    const chat = await solicitud('chat', { nombre: 'Ana', telefono: '911112222', chat: { tokenHash: 'x', expiraEn: hace(-1) } });
    const otro = await solicitud('contacto', { nombre: 'Hermano', email: 'otro@correo.cl', telefono: '911112222' });
    const t = await testimonio('Ana P.');
    await testimonio('Anabel');
    await testimonio('Ana Rojas');
    await solicitud('contacto', { nombre: 'Beto', email: 'beto@correo.cl', telefono: '+56 9 3333 4444' });

    const d = await buscar(' ANA@correo.cl ');
    expect(d.id).toBe(ANA.email);
    expect(seguros(d).sort()).toEqual([`pedido:${p._id}`, `solicitud:${s._id}`, `solicitud:${news._id}`].sort());
    expect(d.registros.filter((r) => !r.seguro).map((r) => [r.clave, r.coincide]).sort()).toEqual(
      [[`solicitud:${chat._id}`, 'telefono'], [`solicitud:${otro._id}`, 'telefono'], [`testimonio:${t._id}`, 'nombre']].sort(),
    );
  });

  it('por teléfono, lo que tiene un correo queda por confirmar', async () => {
    const s = await solicitud('reserva-moto', { nombre: 'Ana', telefono: '911112222' });
    await solicitud('contacto', { nombre: 'Hermano', email: 'otro@correo.cl', telefono: '+56911112222' });
    const d = await buscar('+56 9 1111 2222');
    expect(d.id).toBe('911112222');
    expect(d.registros).toHaveLength(2);
    expect(seguros(d)).toEqual([`solicitud:${s._id}`]);
  });

  it('rechaza un correo o teléfono incompleto y responde vacío si no hay nada', async () => {
    for (const id of ['ana', '1234', 'ana@', '']) await dueno.post('/v1/admin/clientes/datos').send({ id }).expect(400);
    expect((await buscar('nadie@correo.cl')).registros).toEqual([]);
  });
});

it('entrega un Excel con los registros elegidos, sin claves internas', async () => {
  await pedido();
  await solicitud('contacto', { nombre: 'Ana', email: ANA.email, datos: { Mensaje: '=HOLA()' }, ipHash: 'hash-ip' });
  const d = await buscar(ANA.email);
  const r = await dueno.post('/v1/admin/clientes/datos/exportar').send({ id: ANA.email, claves: seguros(d) }).buffer(true).parse((res, cb) => {
    const partes: Buffer[] = [];
    res.on('data', (x: Buffer) => partes.push(x));
    res.on('end', () => cb(null, Buffer.concat(partes)));
  }).expect(200);
  const texto = JSON.stringify(leerXlsx(r.body as Buffer, 200));
  for (const x of ['Ana Pérez', '12.345.678-5', 'Calle Privada 742', 'Ana SpA', '2 x Casco', '=HOLA()', 'Ana llamó', 'Llamó Ana']) expect(texto).toContain(x);
  expect(texto).not.toMatch(/token-privado|hash-ip|undefined/);
  const c = await CambioModel.findOne({ accion: 'cliente.datos-entregados' }).lean();
  expect(c?.detalle).toEqual({ registros: 2 });
});

describe('borrar', () => {
  it('borra lo suyo, anonimiza el pedido sin pagar y no toca lo que no se eligió', async () => {
    const p = await pedido();
    const s = await solicitud('contacto', { nombre: 'Ana', email: ANA.email });
    const t = await testimonio('Ana P.');
    const ajeno = await solicitud('contacto', { nombre: 'Hermano', email: 'otro@correo.cl', telefono: '911112222' });
    const d = await buscar(ANA.email);
    expect((await borrar(ANA.email, [...seguros(d), `testimonio:${t._id}`]).expect(200)).body).toEqual({ borrados: 2, anonimizados: 1, conservados: 0 });

    expect(await SolicitudModel.findById(s._id)).toBeNull();
    expect(await TestimonioModel.findById(t._id)).toBeNull();
    expect(await SolicitudModel.findById(ajeno._id)).not.toBeNull();
    const q = (await PedidoModel.findById(p._id).select('+token').lean())!;
    expect(q).toMatchObject({ numero: p.numero, total: 20_000, cliente: { nombre: NOMBRE_ANONIMO, email: EMAIL_ANONIMO }, despacho: { region: 'Metropolitana de Santiago' } });
    expect(JSON.stringify(q)).not.toMatch(/Ana|ana@|1111|12\.345|76\.000|Privada|timbre|token-privado|mp\/pagar|pref|abc/);

    // Ya no aparece como cliente ni al buscarla, y el panel no ofrece escribirle
    expect((await buscar(ANA.email)).registros).toEqual([]);
    expect(JSON.stringify((await dueno.get('/v1/admin/clientes').expect(200)).body)).not.toMatch(/ana@|eliminados/);
    expect((await dueno.get(`/v1/admin/pedidos/${p.numero}`).expect(200)).body.cliente).toEqual({ nombre: NOMBRE_ANONIMO, email: '', telefono: '' });

    // El registro dice qué, no de quién
    const c = (await CambioModel.findOne({ accion: 'cliente.datos-borrados' }).lean())!;
    expect(c.detalle).toEqual({ borrados: `${s.numero}, testimonio ${t._id}`, anonimizados: p.numero });
    expect(JSON.stringify(c)).not.toMatch(/ana@|Ana|1111/);
  });

  it.each([
    ['pagado', { estado: 'entregado' }, { pago: { estado: 'approved', pagadoEn: new Date() } }],
    ['pagado y devuelto', {}, { pago: { estado: 'approved', pagadoEn: new Date(), reversa: { situacion: 'reembolso-total', monto: 1, en: new Date() } } }],
    ['con documento', { documentos: [{ tipo: 'boleta', folio: 1, fecha: '2026-12-01', registradoPor: 'x', registradoEn: new Date() }] }, {}],
    ['en curso', { estado: 'por-cotizar' }, {}],
    ['recién anulado', {}, { dias: 2 }],
  ])('conserva intacto un pedido %s', async (_caso, extra, opciones) => {
    const p = await pedido(extra, opciones);
    const antes = await PedidoModel.findById(p._id).select('+token').lean();
    const d = await buscar(ANA.email);
    expect(d.registros[0]).toMatchObject({ alBorrar: 'conserva', motivo: expect.any(String) });
    expect((await borrar(ANA.email, seguros(d)).expect(200)).body).toEqual({ borrados: 0, anonimizados: 0, conservados: 1 });
    expect(await PedidoModel.findById(p._id).select('+token').lean()).toEqual(antes);
  });

  it('rechaza un registro que no es de esa persona, sin borrar nada', async () => {
    const s = await solicitud('contacto', { nombre: 'Ana', email: ANA.email });
    const ajeno = await solicitud('contacto', { nombre: 'Beto', email: 'beto@correo.cl' });
    await borrar(ANA.email, [`solicitud:${s._id}`, `solicitud:${ajeno._id}`]).expect(409);
    await borrar(ANA.email, []).expect(400);
    await borrar(ANA.email, ['pedido:x']).expect(400);
    expect(await SolicitudModel.countDocuments()).toBe(2);
  });

  it('un pago muy atrasado sobre un pedido anonimizado no manda correos al cliente', async () => {
    const p = await pedido();
    await borrar(ANA.email, seguros(await buscar(ANA.email))).expect(200);
    const enviados: string[][] = [];
    const avisos = crearAvisosPedido({ cartero: { activo: true, enviar: async (c) => void enviados.push(c.para as string[]) }, tienda: () => 'https://motos360.cl', avisarA: ['tienda@motos360.cl'] });
    const { cargarCatalogoInicial } = await import('../src/seed/seed');
    await cargarCatalogoInicial();
    avisos.pagado((await PedidoModel.findById(p._id))!);
    await expect.poll(() => enviados).toEqual([['tienda@motos360.cl']]);
  });
});

it('el vendedor no ve, descarga ni borra los datos de una persona', async () => {
  expect(tienePermiso('vendedor', 'clientes.datos')).toBe(false);
  const v = await conRol('vendedor');
  for (const r of ['', '/exportar', '/borrar']) await v.post(`/v1/admin/clientes/datos${r}`).send({ id: ANA.email, claves: ['pedido:000000000000000000000000'] }).expect(403);
});

describe('plazo de conservación de las solicitudes', () => {
  const antigua = (tipo: TipoSolicitud, dias: number, extra: object = {}) =>
    SolicitudModel.create([{ numero: `S-${++n}`, tipo, titulo: 'x', email: `p${n}@correo.cl`, creadaEn: hace(dias), actualizadaEn: hace(dias), ...extra }], { timestamps: false });

  it('son 12 meses por defecto, se apaga con 0 y no acepta un plazo menor a 6 meses', () => {
    const base = { NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40) };
    expect(leerEnv(base).SOLICITUDES_CONSERVAR_MESES).toBe(12);
    expect(leerEnv({ ...base, SOLICITUDES_CONSERVAR_MESES: '0' }).SOLICITUDES_CONSERVAR_MESES).toBe(0);
    for (const v of ['1', '-1', '7.5']) expect(() => leerEnv({ ...base, SOLICITUDES_CONSERVAR_MESES: v })).toThrow(/SOLICITUDES_CONSERVAR_MESES/);
    expect(() => programarRetencion({} as never, 0)()).not.toThrow();
  });

  it('con 0 no borra nada; con un plazo borra solo los formularios sin cambios desde antes', async () => {
    await antigua('contacto', 400);
    await antigua('reserva-moto', 400, { archivadaEn: hace(399) });
    await antigua('mayorista', 300);
    await antigua('newsletter', 900);
    await antigua('chat', 900, { chat: { tokenHash: 'x', expiraEn: hace(-10) } });
    // Vieja, pero alguien la movió hace poco
    await antigua('contacto', 400, { actualizadaEn: hace(3) });
    expect(await borrarSolicitudesAntiguas(0)).toBe(0);
    expect(await SolicitudModel.countDocuments()).toBe(6);
    expect(await borrarSolicitudesAntiguas(12)).toBe(2);
    expect((await SolicitudModel.find().lean()).map((s) => s.tipo).sort()).toEqual(['chat', 'contacto', 'mayorista', 'newsletter']);
    expect(await CambioModel.findOne({ accion: 'solicitud.vencida' }).lean()).toMatchObject({ quien: 'sistema', entidadId: '2 solicitudes', detalle: { meses: 12 } });
  });
});
