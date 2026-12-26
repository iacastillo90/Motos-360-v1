/**
 * Correos transaccionales: plantillas (asunto, HTML y texto), escape de los datos del cliente, datos
 * de la tienda desde el contenido del sitio, qué correo sale en cada cambio de estado y la vista previa.
 * Nunca se envía nada de verdad: se usa un cartero falso que guarda los correos.
 */
import { randomBytes } from 'node:crypto';
import supertest from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from '../src/app';
import { leerEnv } from '../src/config/env';
import type { Cartero, Correo } from '../src/lib/correo';
import { crearLogger } from '../src/lib/logger';
import { crearAvisosPedido } from '../src/modules/correos/avisos-pedidos';
import { COLOR_MARCA, armarCorreo, esc } from '../src/modules/correos/diseno';
import { definirPlantilla } from '../src/modules/correos/plantilla';
import { pedidoAnulado, pedidoDespachado, type PedidoCorreo } from '../src/modules/correos/plantillas/pedidos';
import { PLANTILLAS, armar, armarEjemplo, type IdPlantilla } from '../src/modules/correos/registro';
import { datosTienda, type DatosTienda } from '../src/modules/correos/tienda';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { SitioModel } from '../src/modules/sitio/sitio.model';
import { cargarCatalogoInicial, SITIO_SEMILLA } from '../src/seed/seed';
import { admin, app, ORIGEN } from './ayuda';

const TIENDA: DatosTienda = datosTienda(SITIO_SEMILLA);
const correos: Correo[] = [];
const cartero: Cartero = { activo: true, enviar: async (c) => void correos.push(c) };
const esperar = (ms = 150) => new Promise((r) => setTimeout(r, ms));

const MALO = '<script>alert(1)</script> "x" & \'y\'';

function pedidoMalicioso(extra: Partial<PedidoCorreo> = {}): PedidoCorreo {
  const base = PLANTILLAS['pedido-recibido'].ejemplo().pedido;
  return {
    ...base,
    lineas: [{ ...base.lineas[0], nombre: '<img src=x onerror=alert(1)>' }],
    cliente: { ...base.cliente, nombre: MALO, telefono: '<b>tel</b>', rut: '<i>rut</i>' },
    despacho: { tipo: 'rm', direccion: '<a href="javascript:alert(1)">calle</a>', comuna: '<svg onload=alert(1)>', notas: '</td></tr><script>x()</script>' },
    seguimiento: { empresa: '<u>Starken</u>', codigo: '"><script>', url: 'javascript:alert(1)' },
    nota: '<marquee>ojo</marquee>',
    ...extra,
  };
}

describe('plantillas de correo', () => {
  it('cada plantilla del registro tiene asunto, HTML con la marca y texto plano', () => {
    const ids = Object.keys(PLANTILLAS) as IdPlantilla[];
    expect(ids).toEqual(expect.arrayContaining(['pedido-recibido', 'pedido-pagado', 'pedido-pagado-tienda', 'pedido-despachado', 'pedido-entregado', 'pedido-anulado']));
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      const c = armarEjemplo(id, TIENDA);
      expect(c.asunto.length, id).toBeGreaterThan(5);
      expect(c.asunto, id).not.toMatch(/[\r\n]/);
      expect(c.html, id).toMatch(/^<!doctype html>/);
      expect(c.html, id).toContain(COLOR_MARCA);
      expect(c.html, id).toContain(esc(c.asunto));
      expect(c.texto.length, id).toBeGreaterThan(30);
      expect(c.texto, id).not.toMatch(/<[a-z][^>]*>/i);
      expect(PLANTILLAS[id].descripcion.length, id).toBeGreaterThan(5);
    }
  });

  it('los correos al cliente llevan el enlace privado del pedido en HTML y en texto', () => {
    for (const [id, p] of Object.entries(PLANTILLAS)) {
      if (p.para !== 'cliente') continue;
      const datos = p.ejemplo() as { enlace: string };
      const c = armarEjemplo(id as IdPlantilla, TIENDA);
      expect(c.texto, id).toContain(datos.enlace);
      expect(c.html, id).toContain(`href="${esc(datos.enlace)}"`);
    }
  });

  it('usa los datos de contacto del sitio (nombre, teléfono, WhatsApp, correo y dirección)', () => {
    const otra: DatosTienda = datosTienda({
      ...SITIO_SEMILLA,
      marca: { ...SITIO_SEMILLA.marca, nombre: 'Tienda Prueba', nombreCompleto: 'Tienda Prueba SpA' },
      contacto: { ...SITIO_SEMILLA.contacto, email: 'hola@tienda-prueba.cl', telefonoTexto: '+56 2 9999 0000', direccion: 'Calle Falsa 123', whatsapps: [{ numero: '56911112222', texto: '+56 9 1111 2222' }] },
    });
    const c = armarEjemplo('pedido-pagado', otra);
    for (const parte of [c.html, c.texto]) {
      expect(parte).toContain('Tienda Prueba SpA');
      expect(parte).toContain('hola@tienda-prueba.cl');
      expect(parte).toContain('+56 2 9999 0000');
      expect(parte).toContain('Calle Falsa 123');
      expect(parte).toContain('wa.me/56911112222');
    }
    expect(c.html).not.toContain(TIENDA.email!);
  });

  it('escapa todo dato del cliente en el HTML y no deja pasar enlaces javascript:', () => {
    const p = pedidoMalicioso();
    const salida = [
      armar('pedido-recibido', { pedido: p, enlace: 'https://motos360.cl/pedido/x?t=y' }, TIENDA),
      armar('pedido-pagado-tienda', { pedido: { ...p, despacho: { ...p.despacho, notas: '</td><script>x()</script>' } }, enlacePanel: 'https://motos360.cl/admin/pedidos/x' }, TIENDA),
      armar('pedido-despachado', { pedido: p, enlace: 'https://motos360.cl/pedido/x?t=y' }, TIENDA),
      armar('pedido-anulado', { pedido: p, enlace: 'https://motos360.cl/pedido/x?t=y', motivo: '<script>motivo</script>' }, TIENDA),
      // Un enlace que no es http(s) no se vuelve botón
      armar('pedido-entregado', { pedido: p, enlace: 'javascript:alert(1)' }, TIENDA),
    ];
    for (const c of salida) {
      // Las etiquetas del cliente quedan como texto, y ningún enlace apunta a javascript:
      expect(c.html).not.toMatch(/<script|<img|<svg|<marquee|<u>|<b>tel|<i>rut|<a href="javascript/i);
      expect(c.html).not.toMatch(/href="\s*javascript:/i);
    }
    // El nombre con etiquetas no sale en el saludo al cliente (hallazgo M5); en el aviso a la tienda va escapado
    expect(salida[0].texto).toContain('Hola,');
    expect(salida[1].html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(salida[1].html).toContain('&lt;b&gt;tel&lt;/b&gt;');
    expect(salida[1].html).toContain('&lt;marquee&gt;');
    // En texto plano los datos van tal cual (no es HTML)
    expect(salida[1].texto).toContain('<b>tel</b>');
  });

  it('despachado: empresa, código y enlace de seguimiento; retiro: listo para retirar', () => {
    const base = pedidoDespachado.ejemplo();
    const c = pedidoDespachado.armar(base, TIENDA);
    expect(c.asunto).toContain('va en camino');
    for (const parte of [c.html, c.texto]) {
      expect(parte).toContain('Starken');
      expect(parte).toContain('123456789');
      expect(parte).toContain('https://www.starken.cl/seguimiento');
    }
    expect(c.html).toContain('Seguir mi envío');

    const sinUrl = pedidoDespachado.armar({ ...base, pedido: { ...base.pedido, seguimiento: { empresa: 'Chilexpress', codigo: 'CX1' } } }, TIENDA);
    expect(sinUrl.texto).toContain('CX1');
    expect(sinUrl.html).not.toContain('Seguir mi envío');

    const retiro = pedidoDespachado.armar({ ...base, pedido: { ...base.pedido, despacho: { tipo: 'retiro' }, seguimiento: undefined } }, TIENDA);
    expect(retiro.asunto).toContain('listo para retirar');
    expect(retiro.texto).toContain(TIENDA.direccion!);
  });

  it('anulado: dice en palabras simples si venció el plazo para pagar, o muestra el motivo', () => {
    const vencido = pedidoAnulado.armar(pedidoAnulado.ejemplo(), TIENDA);
    expect(vencido.asunto).toContain('por falta de pago');
    expect(vencido.texto).toContain('se acabó el plazo para pagarlo');
    expect(vencido.texto).not.toContain('Venció sin pago');

    const base = pedidoAnulado.ejemplo().pedido;
    const conMotivo = pedidoAnulado.armar(
      { pedido: { ...base, pago: { estado: 'approved' }, historial: [{ estado: 'cancelado', en: new Date(), por: 'panel', nota: 'Sin stock del proveedor' }] }, enlace: 'https://motos360.cl/pedido/x?t=y' },
      TIENDA,
    );
    expect(conMotivo.asunto).not.toContain('falta de pago');
    expect(conMotivo.texto).toContain('Motivo: Sin stock del proveedor');
    expect(conMotivo.texto).toContain('devolverte el dinero');
  });

  it('se puede agregar un correo nuevo con el mismo diseño sin tocar los demás (ejemplo de la 3.4)', () => {
    // Así se vería "Tu cotización de despacho está lista": se define y se suma al registro con un id nuevo
    const cotizacionLista = definirPlantilla<{ pedido: PedidoCorreo; enlace: string; costoEnvio: number }>({
      descripcion: 'Al cliente, cuando la tienda cotiza el despacho.',
      para: 'cliente',
      ejemplo: () => ({ ...PLANTILLAS['pedido-recibido'].ejemplo(), costoEnvio: 4990 }),
      armar: ({ pedido, enlace, costoEnvio }, t) =>
        armarCorreo(t, `Tu cotización de despacho está lista: pedido ${pedido.numero}`, {
          titulo: 'Tu cotización de despacho está lista',
          saludo: `Hola ${pedido.cliente.nombre},`,
          bloques: [
            { tipo: 'tabla', filas: [{ etiqueta: 'Despacho', valor: `$${costoEnvio}` }] },
            { tipo: 'boton', texto: 'Pagar mi pedido', url: enlace },
          ],
        }),
    });
    const c = cotizacionLista.armar({ ...cotizacionLista.ejemplo(), pedido: pedidoMalicioso() }, TIENDA);
    expect(c.asunto).toContain('cotización');
    expect(c.html).toContain(COLOR_MARCA);
    expect(c.html).toContain('Pagar mi pedido');
    expect(c.html).not.toContain('<script>');
    expect(c.texto).toContain('Pagar mi pedido: https://motos360.cl/pedido/');
  });
});

/* ---------- Avisos de pedidos (con la base) ---------- */

const SLUG = 'motor-baterias-02';
let n = 0;
async function crearPedidoEn(estado: PedidoCorreo['estado'], extra: Record<string, unknown> = {}) {
  n += 1;
  const token = randomBytes(24).toString('base64url');
  const d = await PedidoModel.create({
    numero: `P-2612-${String(9000 + n)}`,
    token,
    estado,
    lineas: [{ productoId: SLUG, nombre: 'Batería', imagen: '', precioUnitario: 34000, cantidad: 1 }],
    subtotal: 34000,
    costoDespacho: 3990,
    total: 37990,
    cliente: { nombre: 'María González', email: 'maria@correo.cl', telefono: '+56 9 1234 5678' },
    despacho: { tipo: 'rm', direccion: 'Av. Siempre Viva 742', comuna: 'Ñuñoa' },
    pago: { metodo: 'mercadopago', estado: estado === 'pendiente-pago' ? 'pendiente' : 'approved', idPago: '555' },
    historial: [{ estado, en: new Date(), por: 'cliente' }],
    // El stock de un pedido creado aquí no salió del catálogo: que anularlo no lo devuelva
    stockDevuelto: true,
    ...extra,
  });
  return { d, token, enlace: `https://motos360.cl/pedido/${d.numero}?t=${token}` };
}

describe('avisos de pedidos', () => {
  beforeAll(async () => {
    await cargarCatalogoInicial();
    await SitioModel.updateOne({ _id: 'principal' }, { $set: { 'contenido.contacto.email': 'ventas@tienda-de-prueba.cl', 'contenido.contacto.telefonoTexto': '+56 2 1111 2222' } });
  });
  beforeEach(async () => {
    await esperar();
    correos.length = 0;
  });

  const avisos = () => crearAvisosPedido({ cartero, tienda: () => 'https://motos360.cl/', avisarA: ['dueno@motos360.cl'] });

  it('creado y pagado: al cliente con el enlace privado (aunque el pedido venga sin token) y a la tienda', async () => {
    const { d, enlace } = await crearPedidoEn('pagado');
    // Como llega después de aplicar un pago: sin el token (select: false)
    const sinToken = (await PedidoModel.findById(d._id))!;
    expect(sinToken.token).toBeUndefined();
    avisos().pagado(sinToken);
    await esperar();
    const cliente = correos.find((c) => c.para[0] === 'maria@correo.cl')!;
    const tienda = correos.find((c) => c.para[0] === 'dueno@motos360.cl')!;
    expect(cliente.asunto).toBe(`Pago recibido: pedido ${d.numero}`);
    expect(cliente.texto).toContain(enlace);
    expect(cliente.html).toContain(esc(enlace));
    // Los datos de contacto salen del contenido del sitio en la base
    expect(cliente.html).toContain('ventas@tienda-de-prueba.cl');
    expect(cliente.texto).toContain('+56 2 1111 2222');
    expect(cliente.responderA).toBe('ventas@tienda-de-prueba.cl');
    expect(tienda.asunto).toMatch(new RegExp(`^Pedido pagado ${d.numero}`));
    expect(tienda.texto).toContain(`https://motos360.cl/admin/pedidos/${d.numero}`);
    expect(tienda.responderA).toBe('maria@correo.cl');

    correos.length = 0;
    avisos().creado(d);
    await esperar();
    expect(correos).toHaveLength(1);
    expect(correos[0].asunto).toContain('falta el pago');
    expect(correos[0].html).toBeTruthy();
  });

  it('cada cambio de estado desde el panel dispara el correo que corresponde', async () => {
    const a = app(100, cartero);
    const c = await admin(a);
    const casos: [PedidoCorreo['estado'], Record<string, unknown>, RegExp][] = [
      ['preparando', {}, /en preparación$/],
      ['despachado', { seguimiento: { empresa: 'Starken', codigo: 'ABC123', url: 'https://www.starken.cl/seguimiento?codigo=ABC123' } }, /va en camino$/],
      ['entregado', {}, /entregado$/],
      // Pagado y con boleta: se anula con su nota de crédito (3.5A)
      ['cancelado', { notaCredito: { tipo: 'nota-credito', folio: 9, fecha: '2026-12-20', referencia: { tipo: 'boleta', folio: 700 } } }, /anulado$/],
    ];
    for (const [estado, extra, asunto] of casos) {
      // Con su boleta registrada: sin ella no se despacha ni se entrega (3.5A)
      const { d, enlace } = await crearPedidoEn('pagado', { documentos: [{ tipo: 'boleta', folio: 700, fecha: '2026-12-20', registradoPor: 'dueno@motos360.cl', registradoEn: new Date() }] });
      await esperar();
      correos.length = 0;
      await c.patch(`/v1/admin/pedidos/${d.numero}`).send({ estado, ...extra }).expect(200);
      await esperar();
      expect(correos, estado).toHaveLength(1);
      expect(correos[0].para).toEqual(['maria@correo.cl']);
      expect(correos[0].asunto, estado).toMatch(asunto);
      expect(correos[0].texto, estado).toContain(enlace);
      expect(correos[0].html, estado).toBeTruthy();
      if (estado === 'despachado') {
        expect(correos[0].texto).toContain('ABC123');
        expect(correos[0].html).toContain('href="https://www.starken.cl/seguimiento?codigo=ABC123"');
      }
      if (estado === 'cancelado') expect(correos[0].texto).toContain('devolverte el dinero');
    }

    // Editar solo la nota no manda correo
    const { d } = await crearPedidoEn('pagado');
    await esperar();
    correos.length = 0;
    await c.patch(`/v1/admin/pedidos/${d.numero}`).send({ nota: 'interna' }).expect(200);
    await esperar();
    expect(correos).toHaveLength(0);
  });

  it('un pedido que vence sin pago genera el correo de anulado por vencimiento', async () => {
    const { d } = await crearPedidoEn('cancelado', {
      pago: { metodo: 'mercadopago', estado: 'pendiente' },
      historial: [
        { estado: 'pendiente-pago', en: new Date(), por: 'cliente' },
        { estado: 'cancelado', en: new Date(), por: 'sistema', nota: 'Venció sin pago' },
      ],
    });
    avisos().cambio(d);
    await esperar();
    expect(correos).toHaveLength(1);
    expect(correos[0].asunto).toContain('anulado por falta de pago');
    expect(correos[0].texto).toContain('se acabó el plazo para pagarlo');
    expect(correos[0].texto).not.toContain('devolverte el dinero');
  });

  it('sin cartero activo no arma ni manda nada', async () => {
    const enviados: Correo[] = [];
    const apagado: Cartero = { activo: false, enviar: async (c) => void enviados.push(c) };
    const { d } = await crearPedidoEn('pagado');
    const av = crearAvisosPedido({ cartero: apagado, tienda: () => 'https://motos360.cl', avisarA: ['dueno@motos360.cl'] });
    av.creado(d);
    av.pagado(d);
    av.cambio(d);
    await esperar();
    expect(enviados).toHaveLength(0);
  });
});

/* ---------- Vista previa ---------- */

describe('vista previa de correos', () => {
  const conEnv = (NODE_ENV: string) =>
    crearApp({
      env: leerEnv({ NODE_ENV, MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(64), IP_HASH_SECRET: 'q'.repeat(64), CORS_ORIGINS: ORIGEN, TIENDA_URL: 'https://motos360.cl' }),
      log: crearLogger('silent', false),
      cartero,
    });

  it('en desarrollo muestra la lista y cada correo en HTML y en texto', async () => {
    const a = supertest(conEnv('development'));
    const lista = await a.get('/v1/dev/correos').expect(200);
    for (const id of Object.keys(PLANTILLAS)) expect(lista.text).toContain(`/v1/dev/correos/${id}`);
    const html = await a.get('/v1/dev/correos/pedido-despachado').expect(200);
    expect(html.headers['content-type']).toMatch(/text\/html/);
    expect(html.text).toContain(COLOR_MARCA);
    const texto = await a.get('/v1/dev/correos/pedido-despachado?formato=texto').expect(200);
    expect(texto.headers['content-type']).toMatch(/text\/plain/);
    expect(texto.text).toMatch(/^Asunto: /);
    await a.get('/v1/dev/correos/no-existe').expect(404);
    await a.get('/v1/dev/correos/__proto__').expect(404);
  });

  it('en producción (y en pruebas) responde 404', async () => {
    for (const ambiente of ['production', 'test', '']) {
      const a = supertest(conEnv(ambiente));
      await a.get('/v1/dev/correos').expect(404);
      await a.get('/v1/dev/correos/pedido-recibido').expect(404);
    }
  });
});
