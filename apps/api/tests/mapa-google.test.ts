/**
 * Mapa incrustado solo de Google Maps (hallazgo I4, decisión del dueño del 20-dic-2026):
 * la regla en packages/shared, el PUT del panel y la lectura pública con un valor viejo en la base.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { esEmbedGoogleMaps, sitioSchema, type Sitio } from '@motos360/shared';
import { invalidarCatalogo } from '../src/modules/catalogo/cache-publica';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial, SITIO_SEMILLA } from '../src/seed/seed';
import { admin, cliente } from './ayuda';

describe('esEmbedGoogleMaps', () => {
  it('acepta los embeds de Google Maps', () => {
    for (const u of [
      'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3329.4',
      'https://www.google.com/maps/embed/v1/place?key=ABC&q=Lira+683',
      'https://www.google.com/maps?q=Lira+683,+Santiago,+Chile&output=embed',
      SITIO_SEMILLA.contacto.mapsEmbed,
    ])
      expect(esEmbedGoogleMaps(u), u).toBe(true);
  });

  it('rechaza otros dominios, http, rutas que no son embed y trucos con la URL', () => {
    for (const u of [
      'http://www.google.com/maps/embed?pb=1',
      'https://google.com/maps/embed?pb=1',
      'https://maps.google.com/maps?q=x&output=embed',
      'https://www.google.com.evil.cl/maps/embed?pb=1',
      'https://evil.cl/?https://www.google.com/maps/embed',
      'https://www.google.com@evil.cl/maps/embed?pb=1',
      'https://usuario:clave@www.google.com/maps/embed?pb=1',
      'https://www.google.com:8443/maps/embed?pb=1',
      'https://www.google.com/maps?q=Lira+683',
      'https://www.google.com/maps/embedx?pb=1',
      'https://www.google.com/search?q=maps',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      '',
      'no es una url',
    ])
      expect(esEmbedGoogleMaps(u), u).toBe(false);
  });

  it('sitioSchema acepta vacío (sin mapa) y rechaza lo que no es Google Maps', () => {
    const con = (mapsEmbed: string) => sitioSchema.safeParse({ ...SITIO_SEMILLA, contacto: { ...SITIO_SEMILLA.contacto, mapsEmbed } });
    expect(con('').success).toBe(true);
    expect(con('https://www.google.com/maps/embed?pb=1').success).toBe(true);
    const r = con('https://evil.cl/mapa');
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path.join('.')).toBe('contacto.mapsEmbed');
    expect(r.error?.issues[0].message).toMatch(/Insertar un mapa/);
  });
});

describe('API', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
  });

  it('el panel no puede guardar un mapa que no sea de Google Maps', async () => {
    const c = await admin();
    const actual = (await c.get('/v1/admin/sitio').expect(200)).body.contenido as Sitio;
    const malo = await c.put('/v1/admin/sitio').send({ ...actual, contacto: { ...actual.contacto, mapsEmbed: 'https://evil.cl/phishing' } }).expect(400);
    expect(Object.keys(malo.body.campos)).toContain('contacto.mapsEmbed');
    const ok = await c.put('/v1/admin/sitio').send({ ...actual, contacto: { ...actual.contacto, mapsEmbed: 'https://www.google.com/maps/embed?pb=!1m2' } }).expect(200);
    expect(ok.body.contenido.contacto.mapsEmbed).toBe('https://www.google.com/maps/embed?pb=!1m2');
  });

  it('un mapa viejo que no es de Google Maps no llega a la tienda', async () => {
    await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.contacto.mapsEmbed': 'https://evil.cl/iframe' } });
    invalidarCatalogo();
    const pub = (await cliente().get('/v1/sitio').expect(200)).body.contenido as Sitio;
    expect(pub.contacto.mapsEmbed).toBe('');
    // El resto del contenido sigue saliendo validado (no el crudo de la base)
    expect(pub.contacto.email).toBe(SITIO_SEMILLA.contacto.email);
  });
});
