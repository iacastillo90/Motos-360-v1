/** Tarea 4.4: la lista de clientes se arma con pedidos y solicitudes, y se descarga a Excel. */
import { beforeAll, describe, expect, it } from 'vitest';
import { tienePermiso, type Cliente, type PaginaClientes, type TipoSolicitud } from '@motos360/shared';
import { leerXlsx } from '../src/lib/xlsx';
import { CambioModel } from '../src/modules/auditoria/cambio.model';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { SolicitudModel } from '../src/modules/solicitudes/solicitud.model';
import { conRol } from './ayuda';

type Agente = Awaited<ReturnType<typeof conRol>>;
let dueno: Agente;
let n = 0;

const dia = (d: number) => new Date(`2026-12-${String(d).padStart(2, '0')}T15:00:00Z`);

const pedido = (en: number, cliente: object, extra: Record<string, unknown> = {}, pago: object = { estado: 'approved' }) =>
  PedidoModel.create({
    numero: `P-2612-${String(++n).padStart(4, '0')}`,
    token: 'token-privado',
    estado: 'pagado',
    lineas: [{ productoId: 'x', nombre: 'Casco secreto', precioUnitario: 10_000, cantidad: 1 }],
    subtotal: 10_000,
    total: 10_000,
    cliente: { rut: '12.345.678-5', ...cliente },
    despacho: { tipo: 'rm', direccion: 'Calle Privada 742', comuna: 'Ñuñoa' },
    pago: { metodo: 'mercadopago', ...pago },
    creadoEn: dia(en),
    ...extra,
  });

const solicitud = (en: number, tipo: TipoSolicitud, datos: object) =>
  SolicitudModel.create({ numero: `S-${++n}`, tipo, titulo: 'x', datos: { Mensaje: 'Mensaje privado' }, creadaEn: dia(en), ...datos });

const listar = async (q = '') => (await dueno.get(`/v1/admin/clientes${q}`).expect(200)).body as PaginaClientes;
const buscar = async (id: string) => (await listar()).clientes.find((c) => c.id === id) as Cliente;

beforeAll(async () => {
  dueno = await conRol('dueno');
  const ana = { nombre: 'Ana Pérez', email: 'ana@correo.cl', telefono: '+56 9 1111 2222' };
  await pedido(2, { ...ana, nombre: 'Ana' });
  await pedido(4, ana, { total: 30_000 }, { estado: 'approved', reversa: { situacion: 'reembolso-parcial', monto: 5_000, en: dia(5) } });
  await pedido(5, ana, { total: 99_000 }, { estado: 'approved', reversa: { situacion: 'reembolso-total', monto: 99_000, en: dia(6) } });
  await pedido(6, ana, { estado: 'cancelado', total: 77_000 });
  await solicitud(1, 'newsletter', { email: 'ana@correo.cl' });
  // Solo teléfono, el mismo de Ana escrito de otra forma
  await solicitud(8, 'reserva-moto', { nombre: 'Ana P.', telefono: '911112222' });
  await pedido(3, { nombre: 'Beto Soto', email: 'beto@correo.cl', telefono: '+56 9 3333 4444' }, { estado: 'pendiente-pago' }, { estado: 'pendiente' });
  await solicitud(7, 'reserva-moto', { nombre: 'Solo Teléfono', telefono: '+56 9 5555 6666' });
  await solicitud(7, 'chat', { chat: { tokenHash: 'x', expiraEn: new Date(Date.now() + 86_400_000) } });
  await solicitud(9, 'contacto', { nombre: 'Spam', email: 'spam@correo.cl', archivadaEn: dia(10) });
});

describe('lista de clientes', () => {
  it('junta los pedidos y solicitudes de una persona por correo o teléfono, con los últimos datos', async () => {
    expect(await buscar('ana@correo.cl')).toEqual({
      id: 'ana@correo.cl',
      nombre: 'Ana P.',
      email: 'ana@correo.cl',
      telefono: '911112222',
      origenes: ['compra', 'reserva-moto', 'newsletter'],
      // 10.000 + (30.000 - 5.000): ni el devuelto ni el anulado cuentan
      compras: 2,
      totalComprado: 35_000,
      ultimoContacto: dia(8).toISOString(),
    });
  });

  it('un pedido sin pagar no es una compra, y quien solo dejó teléfono queda aparte', async () => {
    expect(await buscar('beto@correo.cl')).toMatchObject({ origenes: ['pedido'], compras: 0, totalComprado: 0 });
    expect(await buscar('955556666')).toMatchObject({ nombre: 'Solo Teléfono', email: '' });
  });

  it('lo más reciente primero, sin archivadas ni chats sin datos de contacto', async () => {
    const r = await listar();
    expect(r).toMatchObject({ total: 3, pagina: 1, paginas: 1 });
    expect(r.clientes.map((c) => c.id)).toEqual(['ana@correo.cl', '955556666', 'beto@correo.cl']);
  });

  it('busca sin tildes por nombre, por correo y por teléfono, y filtra por origen', async () => {
    const ids = async (q: string) => (await listar(q)).clientes.map((c) => c.id);
    expect(await ids(`?q=${encodeURIComponent('telefono')}`)).toEqual(['955556666']);
    expect(await ids('?q=BETO@correo')).toEqual(['beto@correo.cl']);
    expect(await ids(`?q=${encodeURIComponent('3333 4444')}`)).toEqual(['beto@correo.cl']);
    expect(await ids('?origen=compra')).toEqual(['ana@correo.cl']);
    expect(await ids('?q=nadie')).toEqual([]);
    await dueno.get('/v1/admin/clientes?origen=otro').expect(400);
  });
});

describe('descarga a Excel', () => {
  const bajar = (q = '') =>
    dueno.get(`/v1/admin/clientes/exportar${q}`).buffer(true).parse((res, cb) => {
      const partes: Buffer[] = [];
      res.on('data', (d: Buffer) => partes.push(d));
      res.on('end', () => cb(null, Buffer.concat(partes)));
    }).expect(200);

  it('trae solo datos de contacto y totales, y respeta el filtro', async () => {
    const r = await bajar();
    expect(r.headers['content-disposition']).toMatch(/motos360-clientes-\d{4}-\d{2}-\d{2}\.xlsx/);
    const [hoja] = leerXlsx(r.body as Buffer, 100);
    expect(hoja.filas[0].celdas).toEqual(['Nombre', 'Correo', 'Teléfono', 'Compras', 'Total comprado', 'Último contacto', 'Origen', 'Pidió recibir ofertas']);
    expect(hoja.filas[1].celdas).toEqual(['Ana P.', 'ana@correo.cl', '911112222', 2, 35_000, '2026-12-08', 'Compró, Reserva de moto, Newsletter', 'Sí']);
    expect(hoja.filas).toHaveLength(4);
    expect(JSON.stringify(hoja)).not.toMatch(/secreto|Privad|privado|12\.345|P-2612/);
    expect(leerXlsx((await bajar('?origen=compra')).body as Buffer, 100)[0].filas).toHaveLength(2);
  });

  it('queda en el registro quién descargó y cuántos, sin los datos', async () => {
    const c = (await CambioModel.findOne({ accion: 'clientes.exportados' }).sort({ _id: 1 }).lean())!;
    expect(c).toMatchObject({ quien: 'dueno@motos360.cl', entidad: 'cliente', detalle: { clientes: 3 } });
  });
});

it('el vendedor no ve ni descarga la lista', async () => {
  expect(tienePermiso('vendedor', 'clientes.ver')).toBe(false);
  const v = await conRol('vendedor');
  await v.get('/v1/admin/clientes').expect(403);
  await v.get('/v1/admin/clientes/exportar').expect(403);
});
