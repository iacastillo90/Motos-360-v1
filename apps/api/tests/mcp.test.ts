import { beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import { crearLogger } from '../src/lib/logger';
import { ORIGEN, admin, app } from './ayuda';

const rpc = (cuerpo: unknown, a = app()) => supertest(a).post('/mcp').set('Content-Type', 'application/json').send(cuerpo as object);
const llamar = async (name: string, args: Record<string, unknown> = {}) => {
  const r = await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }).expect(200);
  return r.body.result;
};

describe('servidor MCP', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });

  it('initialize responde con la versión pedida y sin cookies ni CORS restringido', async () => {
    const r = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'prueba', version: '1' } } })
      .set('Origin', 'https://cualquier-agente.example')
      .expect(200);
    expect(r.body.result.protocolVersion).toBe('2025-06-18');
    expect(r.body.result.serverInfo.name).toBe('motos360');
    expect(r.headers['access-control-allow-origin']).toBe('*');
    expect(r.headers['set-cookie']).toBeUndefined();
    expect(r.headers['x-robots-tag']).toBe('noindex');
  });

  it('una versión desconocida recibe la más nueva', async () => {
    const r = await rpc({ jsonrpc: '2.0', id: 'a', method: 'initialize', params: { protocolVersion: '1999-01-01' } }).expect(200);
    expect(r.body.result.protocolVersion).toBe('2025-11-25');
  });

  it('lista las cuatro herramientas, todas de solo lectura', async () => {
    const r = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }).expect(200);
    const tools = r.body.result.tools as { name: string; annotations: { readOnlyHint: boolean }; inputSchema: { properties: { familia?: { enum: string[] } } } }[];
    expect(tools.map((t) => t.name)).toEqual(['buscar_productos', 'ver_producto', 'listar_motos', 'datos_contacto']);
    expect(tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
    expect(tools[0].inputSchema.properties.familia?.enum).toEqual(['repuestos', 'lubricantes', 'accesorios']);
  });

  it('busca sin tildes y respeta el límite', async () => {
    const res = await llamar('buscar_productos', { texto: 'bateria', limite: 3 });
    expect(res.isError).toBe(false);
    expect(res.structuredContent.total).toBe(7);
    expect(res.structuredContent.productos).toHaveLength(3);
    expect(res.structuredContent.productos[0].url).toMatch(/^https:\/\/motos360\.cl\/producto\//);
    expect(JSON.parse(res.content[0].text)).toEqual(res.structuredContent);
  });

  it('ver_producto entrega la ficha y un enlace de WhatsApp; un id que no existe es un error de la herramienta', async () => {
    const ok = await llamar('ver_producto', { id: 'motor-baterias-02' });
    expect(ok.structuredContent.precioCLP).toBe(34000);
    expect(ok.structuredContent.cotizarPorWhatsApp).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);
    const mal = await llamar('ver_producto', { id: 'no-existe' });
    expect(mal.isError).toBe(true);
  });

  it('lo que el dueño cambia u oculta en el panel se ve al tiro', async () => {
    const c = await admin();
    await c.put('/v1/admin/items/producto/motor-baterias-02').send({ precio: 41990 }).expect(200);
    await c.put('/v1/admin/items/producto/motor-baterias-01').send({ oculto: true }).expect(200);
    expect((await llamar('ver_producto', { id: 'motor-baterias-02' })).structuredContent.precioCLP).toBe(41990);
    expect((await llamar('ver_producto', { id: 'motor-baterias-01' })).isError).toBe(true);
    expect((await llamar('buscar_productos', { texto: 'bateria' })).structuredContent.total).toBe(6);
    await ProductoModel.updateOne({ slug: 'motor-baterias-01' }, { $set: { oculto: false } });
  });

  it('motos y contacto', async () => {
    const motos = (await llamar('listar_motos')).structuredContent.motos;
    expect(motos.length).toBe(10);
    expect(motos[0]).toHaveProperty('cilindradaCC');
    const c = (await llamar('datos_contacto')).structuredContent;
    expect(c.email).toBe('ventas@motos360.cl');
    expect(c.whatsapp[0].enlace).toMatch(/^https:\/\/wa\.me\//);
  });

  it('errores JSON-RPC: método, herramienta, JSON roto, notificación y lote', async () => {
    expect((await rpc({ jsonrpc: '2.0', id: 3, method: 'resources/list' })).body.error.code).toBe(-32601);
    expect((await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'borrar_todo' } })).body.error.code).toBe(-32602);
    expect((await rpc({ hola: 1 })).body.error.code).toBe(-32600);
    const roto = await supertest(app()).post('/mcp').set('Content-Type', 'application/json').send('{"jsonrpc":').expect(400);
    expect(roto.body.error.code).toBe(-32700);
    await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' }).expect(202);
    const lote = await rpc([{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 2, method: 'ping' }]).expect(200);
    expect(lote.body.map((x: { id: number }) => x.id)).toEqual([1, 2]);
  });

  it('GET /mcp responde 405 y la ficha del servidor apunta al endpoint', async () => {
    await supertest(app()).get('/mcp').expect(405);
    const r = await supertest(app()).get('/.well-known/mcp/server-card.json').set('Host', 'api.motos360.cl').expect(200);
    expect(r.body.endpoint).toMatch(/\/\/api\.motos360\.cl\/mcp$/);
    expect(r.body.tools).toContain('buscar_productos');
    expect(r.headers['access-control-allow-origin']).toBe('*');
  });

  it('el resto de la API no queda abierta a cualquier origen', async () => {
    const r = await supertest(app()).get('/v1/catalogo').set('Origin', 'https://otro-sitio.example').expect(200);
    expect(r.headers['access-control-allow-origin']).toBeUndefined();
    const robots = await supertest(app()).get('/robots.txt').expect(200);
    expect(robots.text).toContain('Disallow: /');
  });
});

describe('ficha del servidor MCP con API_PUBLIC_URL (B9)', () => {
  const conUrlPublica = () => {
    const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: 'https://motos360.cl', API_PUBLIC_URL: 'https://api.motos360.cl/' });
    return crearApp({ env, log: crearLogger('silent', false), factorLimites: 100, cachePublica: true });
  };

  it('usa API_PUBLIC_URL y no la cabecera Host, y solo entonces deja guardarla en cachés compartidas', async () => {
    const r = await supertest(conUrlPublica()).get('/.well-known/mcp/server-card.json').set('Host', 'atacante.example').expect(200);
    expect(r.body.endpoint).toBe('https://api.motos360.cl/mcp');
    expect(JSON.stringify(r.body)).not.toContain('atacante.example');
    expect(r.headers['cache-control']).toBe('public, max-age=3600');
  });

  it('sin API_PUBLIC_URL (desarrollo) usa el Host, pero la ficha no se guarda en cachés compartidas', async () => {
    const r = await supertest(app()).get('/.well-known/mcp/server-card.json').set('Host', 'localhost:4000').expect(200);
    expect(r.body.endpoint).toBe('http://localhost:4000/mcp');
    expect(r.headers['cache-control']).toBe('private, no-store');
  });

  it('las imágenes de las herramientas también salen con API_PUBLIC_URL', async () => {
    const p = await ProductoModel.findOneAndUpdate({}, { $set: { imagen: '/v1/fotos/aaaaaaaaaaaaaaaaaaaaaaaa.webp', imagenLg: '/v1/fotos/aaaaaaaaaaaaaaaaaaaaaaaa.webp' } }).lean();
    const r = await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'ver_producto', arguments: { id: p!.slug } } }, conUrlPublica()).set('Host', 'atacante.example').expect(200);
    expect(JSON.stringify(r.body)).not.toContain('atacante.example');
    expect(JSON.stringify(r.body)).toContain('https://api.motos360.cl/v1/fotos/');
  });
});
