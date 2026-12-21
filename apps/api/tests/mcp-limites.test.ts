/**
 * Hallazgo M10 (tarea 6.1): el MCP público no sirve para leer el catálogo completo muchas veces por
 * solicitud ni tiene rutas sin límite.
 * - Lote de hasta 5 mensajes (más: error JSON-RPC, no se atiende ninguno).
 * - El límite por IP vale para /mcp, la ficha y todo /.well-known/mcp.
 * - Las herramientas leen el catálogo y el sitio desde la caché pública: un lote no consulta MongoDB
 *   una vez por mensaje.
 */
import supertest from 'supertest';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { LOTE_MAXIMO } from '../src/modules/agentes/mcp.routes';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { app } from './ayuda';

const llamada = (id: number, texto = 'bateria') => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'buscar_productos', arguments: { texto } } });

describe('límites del MCP público', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it(`acepta lotes de hasta ${LOTE_MAXIMO} mensajes y rechaza los más grandes`, async () => {
    expect(LOTE_MAXIMO).toBe(5);
    const a = app();
    const ok = await supertest(a).post('/mcp').send(Array.from({ length: LOTE_MAXIMO }, (_, i) => llamada(i + 1))).expect(200);
    expect(ok.body).toHaveLength(LOTE_MAXIMO);
    const grande = await supertest(a).post('/mcp').send(Array.from({ length: LOTE_MAXIMO + 1 }, (_, i) => llamada(i + 1))).expect(400);
    expect(grande.body).toMatchObject({ jsonrpc: '2.0', id: null, error: { code: -32600 } });
    expect(grande.body.error.message).toMatch(/hasta 5/);
  });

  it('un lote de herramientas lee el catálogo de MongoDB una sola vez (caché pública)', async () => {
    const a = app();
    const find = vi.spyOn(ProductoModel, 'find');
    await supertest(a).post('/mcp').send(Array.from({ length: LOTE_MAXIMO }, (_, i) => llamada(i + 1, i % 2 ? 'casco' : 'bateria'))).expect(200);
    await supertest(a).post('/mcp').send(llamada(9, 'aceite')).expect(200);
    expect(find).toHaveBeenCalledTimes(1);
  });

  it('la ficha y /.well-known/mcp también tienen límite, compartido con /mcp', async () => {
    const a = app(1);
    // El límite es de 60 por minuto: mitad a la ficha y mitad a /mcp
    for (let i = 0; i < 30; i++) await supertest(a).get('/.well-known/mcp/server-card.json').expect(200);
    for (let i = 0; i < 30; i++) await supertest(a).post('/mcp').send({ jsonrpc: '2.0', id: i, method: 'ping' }).expect(200);
    await supertest(a).get('/.well-known/mcp/server-card.json').expect(429);
    await supertest(a).get('/.well-known/mcp/otra-cosa').expect(429);
    await supertest(a).post('/mcp').send({ jsonrpc: '2.0', id: 1, method: 'ping' }).expect(429);
  });

  it('las consultas previas de CORS (OPTIONS) no gastan el límite', async () => {
    const a = app(1);
    for (let i = 0; i < 70; i++) {
      await supertest(a).options('/mcp').set('Origin', 'https://agente.example').set('Access-Control-Request-Method', 'POST').expect(204);
    }
    await supertest(a).post('/mcp').send({ jsonrpc: '2.0', id: 1, method: 'ping' }).expect(200);
  });
});
