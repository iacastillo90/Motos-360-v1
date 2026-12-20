/**
 * Tarea 4.3: roles y permisos del panel, ruta por ruta.
 * - Cada ruta de /v1/admin pide un permiso (se lee de las mismas rutas que monta la API).
 * - La tabla de abajo tiene una solicitud de ejemplo por ruta: si se agrega una ruta al panel y no
 *   a la tabla, la prueba falla (así nadie suma una ruta sin decidir qué permiso pide).
 * - El vendedor recibe 403 justo donde su rol no tiene el permiso, y el dueño pasa en todas.
 */
import supertest from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { PERMISOS_POR_ROL, tienePermiso, type Permiso } from '@motos360/shared';
import { crearApp, rutasDelPanel } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import type { MiddlewarePermiso } from '../src/modules/auth/auth.middleware';
import { crearPagos } from '../src/modules/pedidos/pedidos.routes';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ORIGEN, app, cliente, conRol } from './ayuda';

interface RutaDeclarada {
  metodo: string;
  ruta: string;
  permiso?: Permiso;
  condicionales: Permiso[];
}

/** Lo que se lee de un Router de Express 5: sus rutas y los middlewares de cada una. */
interface PilaExpress {
  stack: { route?: { path: string; methods: Record<string, boolean>; stack: { handle: { permiso?: MiddlewarePermiso['permiso']; condicional?: boolean } }[] } }[];
}

/** Lee las rutas que monta la API bajo /v1/admin, con el permiso que pide cada una. */
function rutasMontadas(): RutaDeclarada[] {
  const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN });
  const pagos = crearPagos(env, { activo: false, enviar: async () => {} }, crearLogger('silent', false));
  const lista: RutaDeclarada[] = [];
  for (const [prefijo, router] of rutasDelPanel(pagos)) {
    for (const capa of (router as unknown as PilaExpress).stack) {
      if (!capa.route) continue;
      const handlers = capa.route.stack.map((s) => s.handle);
      const fijo = handlers.find((h) => h.permiso && !h.condicional);
      const condicionales = handlers.filter((h) => h.permiso && h.condicional).map((h) => h.permiso!);
      for (const metodo of Object.keys(capa.route.methods)) {
        lista.push({ metodo: metodo.toUpperCase(), ruta: `/v1/admin${prefijo}${capa.route.path === '/' ? '' : capa.route.path}`, permiso: fijo?.permiso, condicionales });
      }
    }
  }
  return lista;
}

/** Una solicitud de ejemplo por cada ruta del panel. Los datos no hace falta que sean válidos: el permiso se revisa antes. */
const TABLA: { metodo: string; ruta: string; url: string; body?: object }[] = [
  { metodo: 'GET', ruta: '/v1/admin/sitio', url: '/v1/admin/sitio' },
  { metodo: 'PUT', ruta: '/v1/admin/sitio', url: '/v1/admin/sitio', body: {} },
  { metodo: 'GET', ruta: '/v1/admin/pedidos', url: '/v1/admin/pedidos' },
  { metodo: 'GET', ruta: '/v1/admin/pedidos/:numero', url: '/v1/admin/pedidos/P-0000-0000' },
  { metodo: 'PATCH', ruta: '/v1/admin/pedidos/:numero', url: '/v1/admin/pedidos/P-0000-0000', body: { nota: 'x' } },
  { metodo: 'GET', ruta: '/v1/admin/pedidos/:numero/mensaje', url: '/v1/admin/pedidos/P-0000-0000/mensaje' },
  { metodo: 'GET', ruta: '/v1/admin/pedidos/documentos-pendientes', url: '/v1/admin/pedidos/documentos-pendientes' },
  { metodo: 'POST', ruta: '/v1/admin/pedidos/:numero/documentos', url: '/v1/admin/pedidos/P-0000-0000/documentos', body: { tipo: 'boleta', folio: 1, fecha: '2026-12-20' } },
  { metodo: 'POST', ruta: '/v1/admin/pedidos/:numero/documentos/pdf', url: '/v1/admin/pedidos/P-0000-0000/documentos/pdf' },
  { metodo: 'POST', ruta: '/v1/admin/pedidos/:numero/devolucion', url: '/v1/admin/pedidos/P-0000-0000/devolucion', body: { monto: 1000, fecha: '2026-12-20' } },
  { metodo: 'GET', ruta: '/v1/admin/resumen', url: '/v1/admin/resumen' },
  { metodo: 'POST', ruta: '/v1/admin/pedidos/:numero/cotizacion', url: '/v1/admin/pedidos/P-0000-0000/cotizacion', body: { costo: 1000, forma: 'Starken' } },
  { metodo: 'GET', ruta: '/v1/admin/usuarios', url: '/v1/admin/usuarios' },
  { metodo: 'POST', ruta: '/v1/admin/usuarios', url: '/v1/admin/usuarios', body: {} },
  { metodo: 'PATCH', ruta: '/v1/admin/usuarios/:id', url: '/v1/admin/usuarios/000000000000000000000000', body: { nombre: 'x' } },
  { metodo: 'GET', ruta: '/v1/admin/auditoria', url: '/v1/admin/auditoria' },
  { metodo: 'GET', ruta: '/v1/admin/items', url: '/v1/admin/items' },
  { metodo: 'GET', ruta: '/v1/admin/items/:tipo/:slug', url: '/v1/admin/items/producto/no-existe' },
  { metodo: 'PUT', ruta: '/v1/admin/items/:tipo/:slug', url: '/v1/admin/items/producto/no-existe', body: { precio: 1 } },
  { metodo: 'POST', ruta: '/v1/admin/items/:tipo/:slug/restaurar', url: '/v1/admin/items/producto/no-existe/restaurar', body: {} },
  { metodo: 'PATCH', ruta: '/v1/admin/items/producto/:slug/ficha', url: '/v1/admin/items/producto/no-existe/ficha', body: { stock: 1 } },
  { metodo: 'PATCH', ruta: '/v1/admin/items/moto/:slug/ficha', url: '/v1/admin/items/moto/no-existe/ficha', body: {} },
  { metodo: 'POST', ruta: '/v1/admin/productos', url: '/v1/admin/productos', body: {} },
  { metodo: 'POST', ruta: '/v1/admin/motos', url: '/v1/admin/motos', body: {} },
  { metodo: 'DELETE', ruta: '/v1/admin/items/:tipo/:slug', url: '/v1/admin/items/producto/no-existe' },
  { metodo: 'GET', ruta: '/v1/admin/familias', url: '/v1/admin/familias' },
  { metodo: 'PUT', ruta: '/v1/admin/familias/:id', url: '/v1/admin/familias/motor', body: {} },
  { metodo: 'POST', ruta: '/v1/admin/fotos', url: '/v1/admin/fotos' },
  { metodo: 'GET', ruta: '/v1/admin/solicitudes', url: '/v1/admin/solicitudes' },
  { metodo: 'PATCH', ruta: '/v1/admin/solicitudes/:id', url: '/v1/admin/solicitudes/000000000000000000000000', body: { estado: 'cerrada' } },
  { metodo: 'GET', ruta: '/v1/admin/inventario/stock-bajo', url: '/v1/admin/inventario/stock-bajo' },
  { metodo: 'GET', ruta: '/v1/admin/inventario/:slug/movimientos', url: '/v1/admin/inventario/motor-baterias-02/movimientos' },
  { metodo: 'POST', ruta: '/v1/admin/inventario/:slug/movimientos', url: '/v1/admin/inventario/no-existe/movimientos', body: { tipo: 'entrada', cantidad: 1, motivo: 'Prueba de permisos' } },
  { metodo: 'GET', ruta: '/v1/admin/inventario-externo/estado', url: '/v1/admin/inventario-externo/estado' },
  { metodo: 'GET', ruta: '/v1/admin/inventario-externo/sincronizaciones', url: '/v1/admin/inventario-externo/sincronizaciones' },
  { metodo: 'GET', ruta: '/v1/admin/inventario-externo/sin-pareja', url: '/v1/admin/inventario-externo/sin-pareja' },
  { metodo: 'POST', ruta: '/v1/admin/inventario-externo/sincronizar', url: '/v1/admin/inventario-externo/sincronizar', body: {} },
];

const clave = (r: { metodo: string; ruta: string }) => `${r.metodo} ${r.ruta}`;
const montadas = rutasMontadas();
const permisoDe = (r: { metodo: string; ruta: string }) => montadas.find((m) => clave(m) === clave(r))?.permiso;

type Agente = Awaited<ReturnType<typeof conRol>>;
const pedir = (c: Agente, t: (typeof TABLA)[number]) => {
  const m = t.metodo.toLowerCase() as 'get' | 'put' | 'post' | 'patch' | 'delete';
  const req = c[m](t.url);
  return t.body ? req.send(t.body) : req;
};

let dueno: Agente;
let vendedor: Agente;

beforeAll(async () => {
  await cargarCatalogoInicial();
  const a = app();
  dueno = await conRol('dueno', a);
  vendedor = await conRol('vendedor', a);
});

describe('todas las rutas del panel piden un permiso', () => {
  it('cada ruta montada bajo /v1/admin exige un permiso de la lista', () => {
    expect(montadas.length).toBeGreaterThan(20);
    const sinPermiso = montadas.filter((m) => !m.permiso).map(clave);
    expect(sinPermiso).toEqual([]);
  });

  it('la tabla de la prueba tiene exactamente las rutas que monta la API', () => {
    expect(TABLA.map(clave).sort()).toEqual(montadas.map(clave).sort());
  });

  it('anular un pedido pide pedidos.anular, aparte de pedidos.gestionar', () => {
    const patch = montadas.find((m) => clave(m) === 'PATCH /v1/admin/pedidos/:numero')!;
    expect(patch.permiso).toBe('pedidos.gestionar');
    expect(patch.condicionales).toEqual(['pedidos.anular']);
  });
});

describe('la lista de permisos por rol', () => {
  it('el vendedor no edita precios ni el sitio, no anula, no gestiona usuarios ni ve el registro', () => {
    for (const p of ['catalogo.editar', 'sitio.editar', 'pedidos.anular', 'usuarios.gestionar', 'auditoria.ver', 'inventario.movimientos', 'inventario.sincronizar'] as Permiso[]) {
      expect(tienePermiso('vendedor', p), p).toBe(false);
    }
  });

  it('el vendedor ve pedidos y los gestiona, y atiende solicitudes', () => {
    expect([...PERMISOS_POR_ROL.vendedor].sort()).toEqual(['catalogo.ver', 'pedidos.cotizar', 'pedidos.gestionar', 'pedidos.ver', 'solicitudes.gestionar']);
  });

  it('el dueño tiene todos los permisos, incluido inventario.movimientos', () => {
    expect(tienePermiso('dueno', 'inventario.movimientos')).toBe(true);
    for (const m of montadas) expect(tienePermiso('dueno', m.permiso!), clave(m)).toBe(true);
  });
});

describe('ruta por ruta', () => {
  for (const t of TABLA) {
    it(`${t.metodo} ${t.ruta}`, async () => {
      const permiso = permisoDe(t);
      expect(permiso, 'la ruta no está montada o no pide permiso').toBeDefined();

      const v = await pedir(vendedor, t);
      if (tienePermiso('vendedor', permiso!)) expect(v.status, `vendedor: ${JSON.stringify(v.body)}`).not.toBe(403);
      else {
        expect(v.status, `vendedor: ${JSON.stringify(v.body)}`).toBe(403);
        expect(v.body.error).toMatch(/no tiene permiso/);
      }
      expect(v.status).not.toBe(401);

      const d = await pedir(dueno, t);
      expect([401, 403], `dueño: ${d.status} ${JSON.stringify(d.body)}`).not.toContain(d.status);
    });
  }

  it('sin sesión, todas responden 401', async () => {
    const anonimo = cliente();
    for (const t of TABLA) expect((await pedir(anonimo, t)).status, clave(t)).toBe(401);
  });
});

describe('pedidos: el vendedor prepara, despacha y entrega; solo el dueño anula', () => {
  const pedidoPagado = async () => {
    const a = crearAppPagoSimulado();
    const r = await supertest(a)
      .post('/v1/pedidos')
      .set('Origin', ORIGEN)
      .set('X-Motos360', '1')
      .send({
        items: [{ productoId: 'motor-baterias-02', cantidad: 1 }],
        cliente: { nombre: 'María González', email: 'maria@correo.cl', telefono: '+56 9 1234 5678', rut: '12.345.678-5' },
        despacho: { tipo: 'rm', direccion: 'Av. Siempre Viva 742', comuna: 'Ñuñoa' },
        aceptaTerminos: true,
      });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    await PedidoModel.updateOne({ numero: r.body.numero }, { $set: { estado: 'pagado' } });
    return r.body.numero as string;
  };

  beforeAll(async () => {
    await ProductoModel.updateOne({ slug: 'motor-baterias-02' }, { $set: { stock: 50 } });
    await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
  });

  it('el vendedor lleva un pedido de pagado a entregado', async () => {
    const numero = await pedidoPagado();
    await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'preparando' }).expect(200);
    await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'despachado', seguimiento: { empresa: 'Starken', codigo: 'ABC123' } }).expect(200);
    const r = await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'entregado', nota: 'Recibió el conserje' }).expect(200);
    expect(r.body.estado).toBe('entregado');
    expect(r.body.historial.at(-1).por).toBe('vendedor@motos360.cl');
  });

  it('el vendedor no puede anular: 403 y el pedido y el stock quedan igual', async () => {
    const numero = await pedidoPagado();
    const antes = (await ProductoModel.findOne({ slug: 'motor-baterias-02' }).lean())!.stock;
    const r = await vendedor.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'cancelado' }).expect(403);
    expect(r.body.error).toMatch(/no tiene permiso/);
    expect((await PedidoModel.findOne({ numero }).lean())!.estado).toBe('pagado');
    expect((await ProductoModel.findOne({ slug: 'motor-baterias-02' }).lean())!.stock).toBe(antes);

    await dueno.patch(`/v1/admin/pedidos/${numero}`).send({ estado: 'cancelado' }).expect(200);
    expect((await PedidoModel.findOne({ numero }).lean())!.estado).toBe('cancelado');
    expect((await ProductoModel.findOne({ slug: 'motor-baterias-02' }).lean())!.stock).toBe(antes + 1);
  });
});

describe('inventario (tarea 4.2): el vendedor consulta, solo el dueño registra movimientos', () => {
  const ESPERADO: { metodo: 'GET' | 'POST'; url: string; body?: object; dueno: number; vendedor: number }[] = [
    { metodo: 'GET', url: '/v1/admin/inventario/stock-bajo', dueno: 200, vendedor: 200 },
    { metodo: 'GET', url: '/v1/admin/inventario/motor-baterias-05/movimientos', dueno: 200, vendedor: 200 },
    { metodo: 'POST', url: '/v1/admin/inventario/motor-baterias-05/movimientos', body: { tipo: 'entrada', cantidad: 2, motivo: 'Llegó del proveedor' }, dueno: 201, vendedor: 403 },
    { metodo: 'POST', url: '/v1/admin/inventario/motor-baterias-05/movimientos', body: { tipo: 'merma', cantidad: 1, motivo: 'Llegó rota' }, dueno: 201, vendedor: 403 },
    { metodo: 'POST', url: '/v1/admin/inventario/motor-baterias-05/movimientos', body: { tipo: 'ajuste', cantidad: -1, motivo: 'Conteo de fin de mes' }, dueno: 201, vendedor: 403 },
  ];
  for (const e of ESPERADO) {
    it(`${e.metodo} ${e.url} ${e.body ? (e.body as { tipo: string }).tipo : ''}: dueño ${e.dueno}, vendedor ${e.vendedor}`, async () => {
      const pedirCon = (c: Agente) => (e.metodo === 'GET' ? c.get(e.url) : c.post(e.url).send(e.body!));
      const antes = (await ProductoModel.findOne({ slug: 'motor-baterias-05' }).lean())!.stock;
      const v = await pedirCon(vendedor);
      expect(v.status, JSON.stringify(v.body)).toBe(e.vendedor);
      // El 403 del vendedor no mueve el stock
      expect((await ProductoModel.findOne({ slug: 'motor-baterias-05' }).lean())!.stock).toBe(antes);
      const d = await pedirCon(dueno);
      expect(d.status, JSON.stringify(d.body)).toBe(e.dueno);
    });
  }
});

describe('el rol se lee de la base en cada solicitud', () => {
  it('si el dueño pasa a alguien a vendedor, pierde los permisos sin volver a entrar', async () => {
    const a = app();
    const otro = await conRol('dueno', a, { email: 'socio@motos360.cl', clave: 'clave-del-socio-1' });
    await otro.get('/v1/admin/usuarios').expect(200);
    const lista = (await dueno.get('/v1/admin/usuarios').expect(200)).body as { id: string; email: string }[];
    const id = lista.find((u) => u.email === 'socio@motos360.cl')!.id;
    await dueno.patch(`/v1/admin/usuarios/${id}`).send({ rol: 'vendedor' }).expect(200);
    await otro.get('/v1/admin/usuarios').expect(403);
    await otro.get('/v1/admin/pedidos').expect(200);
    const s = await otro.get('/v1/auth/sesion').expect(200);
    expect(s.body.usuario).toMatchObject({ rol: 'vendedor', permisos: PERMISOS_POR_ROL.vendedor });
  });
});

/** Tienda con pago simulado, para crear pedidos de verdad. */
function crearAppPagoSimulado() {
  const env = leerEnv({ NODE_ENV: 'test', PAGO_SIMULADO: 'true', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: ORIGEN, API_PUBLIC_URL: 'http://localhost:4000' });
  return crearApp({ env, log: crearLogger('silent', false), factorLimites: 100 });
}
