/**
 * Hallazgo B5 de docs/AUDITORIA-SEGURIDAD.md: /admin/pedidos y /admin/sitio salían sin
 * `Cache-Control: no-store`. Ahora app.ts lo pone para todo /v1/admin (y /v1/documentos).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { cargarCatalogoInicial } from '../src/seed/seed';
import { admin, cliente } from './ayuda';

describe('el panel no se guarda en cachés (B5)', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });

  it.each(['/v1/admin/pedidos', '/v1/admin/sitio', '/v1/admin/items', '/v1/admin/usuarios', '/v1/admin/resumen', '/v1/admin/auditoria', '/v1/admin/asistente'])(
    '%s responde con no-store',
    async (ruta) => {
      const c = await admin();
      const r = await c.get(ruta);
      expect(r.status).toBe(200);
      expect(r.headers['cache-control']).toBe('no-store');
    },
  );

  it('también los rechazos sin sesión y las rutas que no existen bajo /v1/admin', async () => {
    const sinSesion = await cliente().get('/v1/admin/pedidos').expect(401);
    expect(sinSesion.headers['cache-control']).toBe('no-store');
    const noExiste = await (await admin()).get('/v1/admin/no-existe').expect(404);
    expect(noExiste.headers['cache-control']).toBe('no-store');
    const doc = await cliente().get('/v1/documentos/x.pdf').expect(401);
    expect(doc.headers['cache-control']).toBe('no-store');
  });
});
