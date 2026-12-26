/**
 * Tareas 4.3 y 5.5: roles y permisos del panel, ruta por ruta.
 * - Cada ruta de /v1/admin pide un permiso (se lee de las mismas rutas que monta la API).
 * - La tabla de abajo tiene una solicitud de ejemplo por ruta: si se agrega una ruta al panel y no
 *   a la tabla, la prueba falla (así nadie suma una ruta sin decidir qué permiso pide).
 * - Cada fila dice qué responde a quien tiene el permiso: el dueño recibe eso, el vendedor eso o 403
 *   según PERMISOS_POR_ROL, y sin sesión todas responden 401.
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

/**
 * Una solicitud de ejemplo por cada ruta del panel, con lo que responde a quien tiene el permiso (`ok`).
 * Las lecturas responden 200. Las escrituras van con datos inválidos o de algo que no existe
 * (400, 404 o 409) para que la tabla no cambie nada al correrla con cada rol: el permiso se revisa
 * antes que los datos, así que igual prueba la puerta. Lo que pasa con datos válidos lo cubre la
 * prueba de cada módulo (pedidos, inventario, asistente...).
 * Esperado: dueño = ok; vendedor = ok si PERMISOS_POR_ROL.vendedor tiene el permiso, si no 403;
 * sin sesión = 401.
 */
const TABLA: { metodo: string; ruta: string; url: string; body?: object; ok: number }[] = [
  { metodo: 'GET', ruta: '/v1/admin/sitio', url: '/v1/admin/sitio', ok: 200 },
  { metodo: 'PUT', ruta: '/v1/admin/sitio', url: '/v1/admin/sitio', body: {}, ok: 400 },
  { metodo: 'GET', ruta: '/v1/admin/pedidos', url: '/v1/admin/pedidos', ok: 200 },
  { metodo: 'GET', ruta: '/v1/admin/pedidos/:numero', url: '/v1/admin/pedidos/P-0000-0000', ok: 404 },
  { metodo: 'PATCH', ruta: '/v1/admin/pedidos/:numero', url: '/v1/admin/pedidos/P-0000-0000', body: { nota: 'x' }, ok: 404 },
  { metodo: 'GET', ruta: '/v1/admin/pedidos/:numero/mensaje', url: '/v1/admin/pedidos/P-0000-0000/mensaje', ok: 404 },
  { metodo: 'GET', ruta: '/v1/admin/pedidos/documentos-pendientes', url: '/v1/admin/pedidos/documentos-pendientes', ok: 200 },
  { metodo: 'POST', ruta: '/v1/admin/pedidos/:numero/documentos', url: '/v1/admin/pedidos/P-0000-0000/documentos', body: { tipo: 'boleta', folio: 1, fecha: '2026-12-20' }, ok: 404 },
  { metodo: 'POST', ruta: '/v1/admin/pedidos/:numero/documentos/pdf', url: '/v1/admin/pedidos/P-0000-0000/documentos/pdf', ok: 400 },
  { metodo: 'POST', ruta: '/v1/admin/pedidos/:numero/devolucion', url: '/v1/admin/pedidos/P-0000-0000/devolucion', body: { monto: 1000, fecha: '2026-12-20' }, ok: 404 },
  { metodo: 'GET', ruta: '/v1/admin/resumen', url: '/v1/admin/resumen', ok: 200 },
  { metodo: 'GET', ruta: '/v1/admin/estadisticas/:seccion', url: '/v1/admin/estadisticas/visitas', ok: 200 },
  { metodo: 'GET', ruta: '/v1/admin/estadisticas/:seccion/exportar', url: '/v1/admin/estadisticas/ventas/exportar?por=mes', ok: 200 },
  { metodo: 'POST', ruta: '/v1/admin/pedidos/:numero/cotizacion', url: '/v1/admin/pedidos/P-0000-0000/cotizacion', body: { costo: 1000, forma: 'Starken' }, ok: 404 },
  { metodo: 'GET', ruta: '/v1/admin/usuarios', url: '/v1/admin/usuarios', ok: 200 },
  { metodo: 'POST', ruta: '/v1/admin/usuarios', url: '/v1/admin/usuarios', body: {}, ok: 400 },
  { metodo: 'PATCH', ruta: '/v1/admin/usuarios/:id', url: '/v1/admin/usuarios/000000000000000000000000', body: { nombre: 'x' }, ok: 404 },
  { metodo: 'GET', ruta: '/v1/admin/auditoria', url: '/v1/admin/auditoria', ok: 200 },
  { metodo: 'GET', ruta: '/v1/admin/items', url: '/v1/admin/items', ok: 200 },
  { metodo: 'GET', ruta: '/v1/admin/items/:tipo/:slug', url: '/v1/admin/items/producto/motor-baterias-02', ok: 200 },
  { metodo: 'PUT', ruta: '/v1/admin/items/:tipo/:slug', url: '/v1/admin/items/producto/no-existe', body: { precio: 1 }, ok: 404 },
  { metodo: 'POST', ruta: '/v1/admin/items/:tipo/:slug/restaurar', url: '/v1/admin/items/producto/no-existe/restaurar', body: {}, ok: 404 },
  { metodo: 'PATCH', ruta: '/v1/admin/items/producto/:slug/ficha', url: '/v1/admin/items/producto/no-existe/ficha', body: { stock: 1 }, ok: 404 },
  { metodo: 'PATCH', ruta: '/v1/admin/items/moto/:slug/ficha', url: '/v1/admin/items/moto/no-existe/ficha', body: {}, ok: 404 },
  { metodo: 'POST', ruta: '/v1/admin/productos', url: '/v1/admin/productos', body: {}, ok: 400 },
  { metodo: 'POST', ruta: '/v1/admin/motos', url: '/v1/admin/motos', body: {}, ok: 400 },
  { metodo: 'DELETE', ruta: '/v1/admin/items/:tipo/:slug', url: '/v1/admin/items/producto/no-existe', ok: 404 },
  { metodo: 'GET', ruta: '/v1/admin/catalogo/exportar', url: '/v1/admin/catalogo/exportar', ok: 200 },
  { metodo: 'POST', ruta: '/v1/admin/catalogo/importar/revisar', url: '/v1/admin/catalogo/importar/revisar', ok: 400 },
  { metodo: 'POST', ruta: '/v1/admin/catalogo/importar/aplicar', url: '/v1/admin/catalogo/importar/aplicar', ok: 400 },
  { metodo: 'GET', ruta: '/v1/admin/catalogo/compatibilidad/sugerencias', url: '/v1/admin/catalogo/compatibilidad/sugerencias', ok: 200 },
  { metodo: 'POST', ruta: '/v1/admin/catalogo/compatibilidad', url: '/v1/admin/catalogo/compatibilidad', body: {}, ok: 400 },
  { metodo: 'GET', ruta: '/v1/admin/familias', url: '/v1/admin/familias', ok: 200 },
  { metodo: 'PUT', ruta: '/v1/admin/familias/:id', url: '/v1/admin/familias/motor', body: {}, ok: 400 },
  { metodo: 'POST', ruta: '/v1/admin/familias', url: '/v1/admin/familias', body: {}, ok: 400 },
  { metodo: 'DELETE', ruta: '/v1/admin/familias/:id', url: '/v1/admin/familias/no-existe', ok: 404 },
  { metodo: 'POST', ruta: '/v1/admin/fotos', url: '/v1/admin/fotos', ok: 400 },
  { metodo: 'GET', ruta: '/v1/admin/fotos/sin-uso', url: '/v1/admin/fotos/sin-uso', ok: 200 },
  { metodo: 'POST', ruta: '/v1/admin/fotos/sin-uso/borrar', url: '/v1/admin/fotos/sin-uso/borrar', body: { ids: [] }, ok: 400 },
  { metodo: 'GET', ruta: '/v1/admin/solicitudes', url: '/v1/admin/solicitudes', ok: 200 },
  { metodo: 'PATCH', ruta: '/v1/admin/solicitudes/:id', url: '/v1/admin/solicitudes/000000000000000000000000', body: { estado: 'cerrada' }, ok: 404 },
  { metodo: 'PUT', ruta: '/v1/admin/solicitudes/:id/archivo', url: '/v1/admin/solicitudes/000000000000000000000000/archivo', body: { archivada: true }, ok: 404 },
  { metodo: 'DELETE', ruta: '/v1/admin/solicitudes/:id', url: '/v1/admin/solicitudes/000000000000000000000000', ok: 404 },
  { metodo: 'GET', ruta: '/v1/admin/inventario/stock-bajo', url: '/v1/admin/inventario/stock-bajo', ok: 200 },
  { metodo: 'GET', ruta: '/v1/admin/inventario/:slug/movimientos', url: '/v1/admin/inventario/motor-baterias-02/movimientos', ok: 200 },
  { metodo: 'POST', ruta: '/v1/admin/inventario/:slug/movimientos', url: '/v1/admin/inventario/no-existe/movimientos', body: { tipo: 'entrada', cantidad: 1, motivo: 'Prueba de permisos' }, ok: 404 },
  { metodo: 'GET', ruta: '/v1/admin/inventario-externo/estado', url: '/v1/admin/inventario-externo/estado', ok: 200 },
  { metodo: 'GET', ruta: '/v1/admin/inventario-externo/sincronizaciones', url: '/v1/admin/inventario-externo/sincronizaciones', ok: 200 },
  { metodo: 'GET', ruta: '/v1/admin/inventario-externo/sin-pareja', url: '/v1/admin/inventario-externo/sin-pareja', ok: 200 },
  { metodo: 'POST', ruta: '/v1/admin/inventario-externo/sincronizar', url: '/v1/admin/inventario-externo/sincronizar', body: {}, ok: 409 },
  { metodo: 'GET', ruta: '/v1/admin/asistente', url: '/v1/admin/asistente', ok: 200 },
  { metodo: 'PUT', ruta: '/v1/admin/asistente', url: '/v1/admin/asistente', body: {}, ok: 400 },
  { metodo: 'GET', ruta: '/v1/admin/asistente/sin-respuesta', url: '/v1/admin/asistente/sin-respuesta', ok: 200 },
  { metodo: 'PATCH', ruta: '/v1/admin/asistente/sin-respuesta/:id', url: '/v1/admin/asistente/sin-respuesta/000000000000000000000000', body: { estado: 'resuelta' }, ok: 404 },
  { metodo: 'POST', ruta: '/v1/admin/asistente/sin-respuesta/:id/convertir', url: '/v1/admin/asistente/sin-respuesta/000000000000000000000000/convertir', body: { destino: 'sinonimo', termino: 'bateria', palabra: 'pila' }, ok: 404 },
  { metodo: 'POST', ruta: '/v1/admin/asistente/probar', url: '/v1/admin/asistente/probar', body: { texto: 'hola' }, ok: 200 },
  { metodo: 'DELETE', ruta: '/v1/admin/asistente/conversaciones/:numero', url: '/v1/admin/asistente/conversaciones/A-0000-0000', ok: 404 },
  { metodo: 'GET', ruta: '/v1/admin/asistente/ia', url: '/v1/admin/asistente/ia', ok: 200 },
  { metodo: 'PUT', ruta: '/v1/admin/asistente/ia', url: '/v1/admin/asistente/ia', body: {}, ok: 400 },
  { metodo: 'PUT', ruta: '/v1/admin/asistente/ia/token', url: '/v1/admin/asistente/ia/token', body: {}, ok: 400 },
  { metodo: 'DELETE', ruta: '/v1/admin/asistente/ia/token/:proveedor', url: '/v1/admin/asistente/ia/token/claude', ok: 200 },
  { metodo: 'POST', ruta: '/v1/admin/asistente/ia/probar', url: '/v1/admin/asistente/ia/probar', ok: 200 },
  { metodo: 'GET', ruta: '/v1/admin/clientes', url: '/v1/admin/clientes', ok: 200 },
  { metodo: 'GET', ruta: '/v1/admin/clientes/exportar', url: '/v1/admin/clientes/exportar', ok: 200 },
  { metodo: 'POST', ruta: '/v1/admin/clientes/datos', url: '/v1/admin/clientes/datos', body: {}, ok: 400 },
  { metodo: 'POST', ruta: '/v1/admin/clientes/datos/exportar', url: '/v1/admin/clientes/datos/exportar', body: {}, ok: 400 },
  { metodo: 'POST', ruta: '/v1/admin/clientes/datos/borrar', url: '/v1/admin/clientes/datos/borrar', body: {}, ok: 400 },
  { metodo: 'GET', ruta: '/v1/admin/testimonios', url: '/v1/admin/testimonios', ok: 200 },
  { metodo: 'PATCH', ruta: '/v1/admin/testimonios/:id', url: '/v1/admin/testimonios/000000000000000000000000', body: { estado: 'aprobado' }, ok: 404 },
  { metodo: 'DELETE', ruta: '/v1/admin/testimonios/:id', url: '/v1/admin/testimonios/000000000000000000000000', ok: 404 },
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
  it('el vendedor no edita precios ni el sitio, no anula, no gestiona usuarios, no ve el registro ni configura el asistente', () => {
    for (const p of ['catalogo.editar', 'sitio.editar', 'pedidos.anular', 'usuarios.gestionar', 'auditoria.ver', 'inventario.movimientos', 'inventario.sincronizar', 'asistente.configurar'] as Permiso[]) {
      expect(tienePermiso('vendedor', p), p).toBe(false);
    }
  });

  it('el vendedor ve pedidos y los gestiona, y atiende solicitudes', () => {
    expect([...PERMISOS_POR_ROL.vendedor].sort()).toEqual(['catalogo.ver', 'estadisticas.ver', 'pedidos.cotizar', 'pedidos.gestionar', 'pedidos.ver', 'solicitudes.gestionar']);
  });

  it('el dueño tiene todos los permisos, incluido inventario.movimientos', () => {
    expect(tienePermiso('dueno', 'inventario.movimientos')).toBe(true);
    for (const m of montadas) expect(tienePermiso('dueno', m.permiso!), clave(m)).toBe(true);
  });
});

describe('ruta por ruta: dueño, vendedor y sin sesión', () => {
  for (const t of TABLA) {
    const permiso = permisoDe(t);
    const vendedorPuede = !!permiso && tienePermiso('vendedor', permiso);
    it(`${t.metodo} ${t.ruta} (${permiso}): dueño ${t.ok}, vendedor ${vendedorPuede ? t.ok : 403}, sin sesión 401`, async () => {
      expect(permiso, 'la ruta no está montada o no pide permiso').toBeDefined();

      const anonimo = await pedir(cliente(), t);
      expect(anonimo.status, `sin sesión: ${JSON.stringify(anonimo.body)}`).toBe(401);

      const v = await pedir(vendedor, t);
      expect(v.status, `vendedor: ${JSON.stringify(v.body)}`).toBe(vendedorPuede ? t.ok : 403);
      if (!vendedorPuede) expect(v.body.error).toMatch(/no tiene permiso/);

      const d = await pedir(dueno, t);
      expect(d.status, `dueño: ${JSON.stringify(d.body)}`).toBe(t.ok);
    });
  }

  it('la tabla prueba al menos una lectura con 200 por cada permiso de lectura', () => {
    const conDoscientos = new Set(TABLA.filter((t) => t.metodo === 'GET' && t.ok === 200).map((t) => permisoDe(t)));
    for (const p of ['catalogo.ver', 'sitio.editar', 'pedidos.ver', 'solicitudes.gestionar', 'usuarios.gestionar', 'auditoria.ver', 'inventario.sincronizar', 'asistente.configurar'] as Permiso[]) {
      expect(conDoscientos.has(p), p).toBe(true);
    }
  });

  it('fuera de /v1/admin: el PDF de un documento tributario pide sesión y pedidos.ver', async () => {
    const url = '/v1/documentos/P-0000-0000-boleta-1.pdf';
    expect((await cliente().get(url)).status).toBe(401);
    expect([401, 403]).not.toContain((await vendedor.get(url)).status);
    expect([401, 403]).not.toContain((await dueno.get(url)).status);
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
