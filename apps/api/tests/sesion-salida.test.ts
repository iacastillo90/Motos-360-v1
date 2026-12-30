/**
 * Hallazgos B2 y B4 de docs/AUDITORIA-SEGURIDAD.md.
 * B2: cerrar sesión invalida el token en el servidor (una copia de la cookie ya no sirve).
 * B4: un correo inexistente o desactivado cuesta lo mismo (bcrypt con el mismo costo) y responde igual.
 */
import bcrypt from 'bcryptjs';
import supertest from 'supertest';
import { describe, expect, it } from 'vitest';
import { crearOActualizarAdmin, hashClave, hashFalso } from '../src/modules/auth/auth.service';
import { UsuarioModel } from '../src/modules/auth/usuario.model';
import { ADMIN, ORIGEN, admin, app, cliente } from './ayuda';

const cookieDe = (r: supertest.Response) => String(r.headers['set-cookie']).match(/m360_sesion=[^;]+/)![0];

describe('cerrar sesión (B2)', () => {
  it('la cookie copiada antes de salir deja de servir', async () => {
    const a = app();
    await crearOActualizarAdmin(ADMIN.email, ADMIN.clave);
    const c = cliente(a);
    const ingreso = await c.post('/v1/auth/login').send(ADMIN).expect(200);
    const copia = cookieDe(ingreso);
    const conCopia = () => supertest(a).get('/v1/admin/items').set('Origin', ORIGEN).set('X-Motos360', '1').set('Cookie', copia);
    await conCopia().expect(200);

    const antes = (await UsuarioModel.findOne({ email: ADMIN.email }).lean())!.versionSesion;
    const salida = await c.post('/v1/auth/logout').expect(200);
    expect(salida.body).toEqual({ autenticado: false });
    expect((await UsuarioModel.findOne({ email: ADMIN.email }).lean())!.versionSesion).toBe(antes + 1);

    await conCopia().expect(401);
    const s = await supertest(a).get('/v1/auth/sesion').set('Cookie', copia).expect(200);
    expect(s.body.autenticado).toBe(false);
  });

  it('salir sin sesión o con un token inválido responde igual y no cambia nada', async () => {
    const antes = (await UsuarioModel.findOne({ email: ADMIN.email }).lean())!.versionSesion;
    await cliente().post('/v1/auth/logout').expect(200);
    await cliente().post('/v1/auth/logout').set('Cookie', 'm360_sesion=basura').expect(200);
    expect((await UsuarioModel.findOne({ email: ADMIN.email }).lean())!.versionSesion).toBe(antes);
  });

  it('se puede volver a entrar después de salir', async () => {
    const c = await admin();
    await c.post('/v1/auth/logout').expect(200);
    await c.get('/v1/admin/items').expect(401);
    await c.post('/v1/auth/login').send(ADMIN).expect(200);
    await c.get('/v1/admin/items').expect(200);
  });
});

describe('enumeración de correos en el ingreso (B4)', () => {
  it('el hash falso tiene el mismo costo de bcrypt que las claves reales', async () => {
    expect(bcrypt.getRounds(await hashFalso())).toBe(bcrypt.getRounds(await hashClave('una-clave-cualquiera')));
  });

  it('correo inexistente, usuario desactivado y clave mala responden exactamente igual', async () => {
    await crearOActualizarAdmin('activo-b4@motos360.cl', 'clave-correcta-b4');
    await crearOActualizarAdmin('inactivo-b4@motos360.cl', 'clave-correcta-b4');
    await UsuarioModel.updateOne({ email: 'inactivo-b4@motos360.cl' }, { $set: { activo: false } });
    const c = cliente();
    const respuestas = await Promise.all(
      ['activo-b4@motos360.cl', 'inactivo-b4@motos360.cl', 'nadie-b4@motos360.cl'].map((email) =>
        c.post('/v1/auth/login').send({ email, clave: email === 'activo-b4@motos360.cl' ? 'clave-mala-b4' : 'clave-correcta-b4' }),
      ),
    );
    for (const r of respuestas) {
      expect(r.status).toBe(401);
      expect(r.body).toEqual(respuestas[0].body);
    }
  });
});
