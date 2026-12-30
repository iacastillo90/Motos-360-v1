/**
 * Asistente de la tienda (tareas 5.2 y 5.3): motor de respuestas sin IA, puntaje de intención de compra,
 * WhatsApp, consentimiento, solicitud "chat" y límites.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { asistenteConfigSchema, formatearPesos, type RespuestaAsistente, type Sitio } from '@motos360/shared';
import { crearApp } from '../../src/app';
import { leerEnv } from '../../src/config/env';
import { crearLogger } from '../../src/lib/logger';
import { SinRespuestaModel } from '../../src/modules/asistente/asistente.model';
import { guardarConfig, olvidarCache } from '../../src/modules/asistente/datos';
import { quitarDatosPersonales } from '../../src/modules/asistente/texto';
import { ProductoModel } from '../../src/modules/catalogo/producto.model';
import { crearInventarioExterno } from '../../src/modules/inventario-externo/inventario-externo';
import { crearProveedorFalso } from '../../src/modules/inventario-externo/proveedor-falso';
import { SitioModel } from '../../src/modules/sitio/sitio.model';
import { SolicitudModel } from '../../src/modules/solicitudes/solicitud.model';
import { cargarCatalogoInicial, SITIO_SEMILLA } from '../../src/seed/seed';
import { ORIGEN, admin, app, cliente } from '../ayuda';

type Cliente = ReturnType<typeof cliente>;
type Conversacion = { id: string; token: string };

const KAWASAKI = { marca: 'Kawasaki', modelos: [{ modelo: 'Ninja 400', anios: [2022, 2023, 2024] }] };

/** Cambia el contenido del sitio (como si el dueño lo editara en el panel). */
async function sitio(cambios: Record<string, unknown>) {
  await SitioModel.updateOne({ _id: 'principal' }, { $set: Object.fromEntries(Object.entries(cambios).map(([k, v]) => [`contenido.${k}`, v])) });
  olvidarCache();
}

async function config(c: Record<string, unknown>) {
  await guardarConfig(asistenteConfigSchema.parse(c));
}

async function decir(c: Cliente, texto: string, conv?: Conversacion, status = 200) {
  const r = await c.post('/v1/asistente/mensajes').send({ ...(conv ? { conversacion: conv } : {}), accion: { tipo: 'texto', texto } });
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body as RespuestaAsistente;
}

async function tocar(c: Cliente, id: string, conv?: Conversacion) {
  const r = await c.post('/v1/asistente/mensajes').send({ ...(conv ? { conversacion: conv } : {}), accion: { tipo: 'boton', id } });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body as RespuestaAsistente;
}

const evento = (c: Cliente, conv: Conversacion, ev: 'ver_ficha' | 'agregar_carro', productoId: string) =>
  c.post('/v1/asistente/eventos').send({ conversacion: conv, evento: ev, productoId });

const textos = (r: RespuestaAsistente) => r.bloques.filter((b) => b.tipo === 'texto').map((b) => b.texto).join(' ');
const productos = (r: RespuestaAsistente) => r.bloques.flatMap((b) => (b.tipo === 'productos' ? b.productos : []));
const whatsapp = (r: RespuestaAsistente) => r.bloques.find((b) => b.tipo === 'whatsapp')?.url;
const conv = (r: RespuestaAsistente): Conversacion => ({ id: r.conversacion.id, token: r.conversacion.token! });
const chat = (numero: string) => SolicitudModel.findOne({ numero }).lean();

let c: Cliente;

beforeAll(async () => {
  await cargarCatalogoInicial();
  c = cliente(app());
});

beforeEach(async () => {
  await SitioModel.updateOne({ _id: 'principal' }, { $set: { contenido: { ...SITIO_SEMILLA, asistente: { activo: true }, buscador: [...SITIO_SEMILLA.buscador, KAWASAKI] } } });
  await guardarConfig(asistenteConfigSchema.parse({}));
  olvidarCache();
});

describe('interruptor y validación', () => {
  it('apagado en el sitio, no atiende (y el contenido guardado sin la sección queda apagado)', async () => {
    await sitio({ asistente: { activo: false } });
    expect((await decir(c, 'hola', undefined, 503)) as unknown as { error: string }).toHaveProperty('error');
    await SitioModel.updateOne({ _id: 'principal' }, { $unset: { 'contenido.asistente': 1 } });
    olvidarCache();
    await decir(c, 'hola', undefined, 503);
    // GET /v1/sitio sigue entregando lo mismo que antes cuando no hay sección
    expect((await c.get('/v1/sitio').expect(200)).body.contenido.asistente).toBeUndefined();
  });

  it('exige el encabezado de la tienda, rechaza textos largos y botones raros', async () => {
    await supertest(app()).post('/v1/asistente/mensajes').set('Origin', ORIGEN).send({ accion: { tipo: 'texto', texto: 'hola' } }).expect(403);
    await supertest(app()).post('/v1/asistente/mensajes').set('Origin', 'https://otro.example').set('X-Motos360', '1').send({ accion: { tipo: 'texto', texto: 'hola' } }).expect(403);
    await decir(c, 'x'.repeat(301), undefined, 400);
    const r = await c.post('/v1/asistente/mensajes').send({ accion: { tipo: 'boton', id: '<script>' } });
    expect(r.status).toBe(400);
  });

  it('otra conversación o un token equivocado no sirven', async () => {
    const r = await decir(c, 'hola');
    expect(r.conversacion.id).toMatch(/^A-\d{4}-\d{4}$/);
    expect(r.conversacion.token).toMatch(/^[a-f0-9]{48}$/);
    await c.post('/v1/asistente/mensajes').send({ conversacion: { id: r.conversacion.id, token: 'a'.repeat(48) }, accion: { tipo: 'texto', texto: 'hola' } }).expect(404);
    // Los mensajes siguientes no devuelven el token
    expect((await decir(c, 'menu', conv(r))).conversacion.token).toBeUndefined();
  });
});

describe('motor de respuestas: tipeo, sinónimos y moto', () => {
  it('"pastiyas de freno" encuentra pastillas de freno y avisa la corrección', async () => {
    const r = await decir(c, 'pastiyas de freno');
    expect(r.intencion).toBe('productos');
    expect(textos(r)).toContain('Busqué "pastillas freno"');
    const ps = productos(r);
    expect(ps.length).toBe(4);
    expect(ps.every((p) => /pastillas de freno/i.test(p.nombre))).toBe(true);
    expect(r.bloques.find((b) => b.tipo === 'productos')).toMatchObject({ total: 13, verTodos: { url: 'https://motos360.cl/repuestos/frenos' } });
    // Botón para buscar lo que escribió tal cual
    expect(r.botones.some((b) => b.id === 'literal:pastiyas de freno')).toBe(true);
    expect((await tocar(c, 'literal:pastiyas de freno')).intencion).toBe('sin-resultados');
  });

  it('"kawazaki" reconoce la marca del buscador por moto, y el modelo aunque falte el número', async () => {
    const r = await decir(c, 'kawazaki');
    expect(r.intencion).toBe('moto');
    expect(textos(r)).toContain('Kawasaki');
    expect(r.botones.some((b) => b.id.startsWith('pieza:'))).toBe(true);
    const r2 = await decir(c, 'pastiyas para mi kawazaki ninja 2023');
    expect(r2.intencion).toBe('productos');
    // La compatibilidad está vacía en el catálogo de prueba: lo dice y muestra todo
    expect(textos(r2)).toContain('Todavía no tenemos cargada la compatibilidad para Kawasaki Ninja 400 2023');
    expect(productos(r2).length).toBeGreaterThan(0);
  });

  it('con compatibilidad cargada muestra solo las compatibles', async () => {
    await ProductoModel.updateOne({ slug: 'repuestos-frenos-04' }, { $set: { compatibilidad: [{ marca: 'Honda', modelo: 'CB190R', anioDesde: 2020 }] } });
    olvidarCache();
    const r = await decir(c, 'tienen balatas pa la cb190 2022');
    expect(productos(r).map((p) => p.id)).toEqual(['repuestos-frenos-04']);
    expect(productos(r)[0].compatible).toBe(true);
    expect(textos(r)).toContain('Para tu Honda CB190R 2022');
    await ProductoModel.updateOne({ slug: 'repuestos-frenos-04' }, { $set: { compatibilidad: [] } });
  });

  it('reconoce una moto que solo está en los repuestos confirmados, y no dice que sirve si falta el año', async () => {
    await ProductoModel.updateOne({ slug: 'repuestos-frenos-04' }, { $set: { compatibilidad: [{ marca: 'Honda', modelo: 'CG125', anioDesde: 1990, anioHasta: 2005 }] } });
    olvidarCache();
    const sinAnio = await decir(c, 'pastillas de freno para honda cg125');
    expect(productos(sinAnio).map((p) => [p.id, p.compatible])).toEqual([['repuestos-frenos-04', false]]);
    const conAnio = await decir(cliente(), 'pastillas de freno para honda cg125 2000');
    expect(productos(conAnio).map((p) => [p.id, p.compatible])).toEqual([['repuestos-frenos-04', true]]);
    await ProductoModel.updateOne({ slug: 'repuestos-frenos-04' }, { $set: { compatibilidad: [] } });
    olvidarCache();
  });

  it('sinónimos iniciales y configurables', async () => {
    expect(productos(await decir(c, 'balatas'))[0].nombre).toMatch(/Pastillas de freno/);
    expect(productos(await decir(c, 'llanta 90/90-18')).map((p) => p.id)).toEqual(['repuestos-neumaticos-01']);
    expect((await decir(c, 'protector de cabeza')).intencion).toBe('sin-resultados');
    await config({ sinonimos: [{ termino: 'casco', variantes: ['protector de cabeza'] }] });
    const r = await decir(c, 'protector de cabeza abatible');
    expect(productos(r).length).toBe(4);
    expect(productos(r).every((p) => /Casco abatible/.test(p.nombre))).toBe(true);
  });

  it('no corrige palabras cortas, comunes ni con números', async () => {
    const r = await decir(c, 'caso');
    expect(r.intencion).toBe('no-entendido');
    expect(textos(r)).not.toContain('casco');
    expect(productos(await decir(c, 'aceite 10w40')).every((p) => /10W-40/.test(p.nombre))).toBe(true);
    // "yamaha" existe tal cual: no se confunde con "llamar" (pedir un vendedor)
    expect((await decir(c, 'baterya para yamaha fz 150')).intencion).toBe('productos');
  });

  it('motos 0 km con precio y enlace', async () => {
    const r = await decir(c, 'cuanto vale la moto 250');
    const motos = r.bloques.find((b) => b.tipo === 'motos');
    expect(motos?.tipo === 'motos' && motos.motos.map((m) => m.id).sort()).toEqual(['motorrad-r250-azul', 'motorrad-ttx250', 'motorrad-zx250r']);
    expect(motos?.tipo === 'motos' && motos.motos[0].url).toMatch(/^https:\/\/motos360\.cl\/motos\//);
  });

  it('fuera de alcance deriva; lo que no entiende queda en "sin respuesta" sin datos personales', async () => {
    expect((await decir(c, 'mi moto hace un ruido raro al frenar')).intencion).toBe('fuera:diagnostico');
    await SinRespuestaModel.deleteMany({});
    const r = await decir(c, 'quien gano el partido ayer, mi rut es 12.345.678-5');
    expect(r.intencion).toBe('sin-resultados');
    await decir(c, 'Quién ganó el partido ayer?? mi rut es 12345678-5', conv(r));
    const sr = await SinRespuestaModel.find().lean();
    expect(sr).toHaveLength(1);
    expect(sr[0]).toMatchObject({ texto: 'quien gano el partido ayer mi rut es', veces: 2, ultimaConversacion: r.conversacion.id, estado: 'pendiente' });
    // Dos "no entendí" seguidos: ofrece al vendedor
    expect(whatsapp(await decir(c, 'asdfgh qwerty', conv(r)))).toBeDefined();
  });
});

describe('confusiones que se vieron al revisar la tienda antes de staging', () => {
  const muestraMotos = (r: RespuestaAsistente) => r.bloques.some((b) => b.tipo === 'motos');

  it('"batería para scooter" busca baterías, y "motos scooter" sigue mostrando motos', async () => {
    const r = await decir(c, 'tienen bateria para scooter?');
    expect(productos(r)[0]?.nombre).toMatch(/batería/i);
    expect(muestraMotos(r)).toBe(false);
    expect((await decir(c, 'tienen motos scooter?')).intencion).toBe('motos');
  });

  it('"casco talla L" busca cascos: "talla" no es "falla"', async () => {
    expect(productos(await decir(c, 'quiero un casco talla L'))[0]?.nombre).toMatch(/casco/i);
    expect((await decir(c, 'mi moto falla')).intencion).toBe('fuera:diagnostico');
  });

  it('"dónde está mi pedido" responde por el pedido, y "dónde están" por la dirección', async () => {
    expect((await decir(c, 'donde esta mi pedido')).intencion).toBe('fuera:pedido');
    expect((await decir(c, 'cuando llega mi compra')).intencion).toBe('fuera:pedido');
    expect((await decir(c, 'donde estan?')).intencion).toBe('faq:ubicacion');
  });
});

describe('preguntas frecuentes desde el contenido del sitio', () => {
  it('horario, despacho, pagos y cambios salen del sitio y cambian cuando el dueño lo edita', async () => {
    const h = await decir(c, 'asta q ora atienden el sabado');
    expect(h.intencion).toBe('faq:horario');
    expect(textos(h)).toContain(SITIO_SEMILLA.contacto.horarioSabado);
    expect(h.bloques).toContainEqual({ tipo: 'enlace', texto: 'Abrir en Maps', url: SITIO_SEMILLA.contacto.mapsLink });

    const d = await decir(c, 'cuanto sale el envio a concepcion');
    expect(d.intencion).toBe('faq:despacho-costo');
    // Desde la 3.4 el despacho se cotiza antes de pagar: no hay tarifa fija ni "gratis sobre"
    expect(textos(d)).toContain('Te lo cotizamos por WhatsApp');
    expect(textos(d)).toContain(`retiras gratis en el local: ${SITIO_SEMILLA.contacto.direccion}`);
    expect(textos(d)).not.toContain(formatearPesos(SITIO_SEMILLA.tienda.costoRM));
    expect(textos(d)).not.toMatch(/gratis sobre/);

    expect(textos(await decir(c, 'aceptan tarjeta de credito?'))).toContain(SITIO_SEMILLA.mediosPago.join(', '));
    expect(textos(await decir(c, 'hacen devoluciones?'))).toContain(SITIO_SEMILLA.legales.cambios[0].parrafos[0]);
    expect(textos(await decir(c, 'donde estan'))).toContain(SITIO_SEMILLA.contacto.direccion);

    const dueno = await admin();
    const actual = (await dueno.get('/v1/admin/sitio').expect(200)).body.contenido as Sitio;
    await dueno
      .put('/v1/admin/sitio')
      .send({ ...actual, contacto: { ...actual.contacto, horarioSabado: 'Sábados 09:00 a 13:00' }, tienda: { ...actual.tienda, ventaEnLinea: true, retiroEnLocal: false } })
      .expect(200);
    expect(textos(await decir(c, 'horario del sabado'))).toContain('Sábados 09:00 a 13:00');
    const d2 = textos(await decir(c, 'cuanto cuesta el despacho'));
    expect(d2).toContain('te cotizamos el envío y pagas recién cuando lo apruebas');
    expect(d2).not.toContain('retiras gratis');
  });

  it('la pregunta frecuente con un producto responde las dos cosas', async () => {
    const r = await decir(c, 'cuanto sale el envio de un casco');
    expect(r.intencion).toBe('faq:despacho-costo');
    expect(productos(r).every((p) => /Casco/.test(p.nombre))).toBe(true);
  });

  it('lo que el sitio no tiene (factura) deriva al vendedor en vez de inventar', async () => {
    const r = await decir(c, 'dan factura?');
    expect(r.intencion).toBe('faq:factura');
    expect(whatsapp(r)).toMatch(/^https:\/\/wa\.me\//);
  });
});

describe('tarjetas: precio y stock reales, y venta en línea', () => {
  it('precio, oferta y stock publicado (con el margen de la 2.5), igual que la ficha', async () => {
    await ProductoModel.updateOne({ slug: 'motor-bujias-03' }, { $set: { precio: 5990, precioOferta: 4990, stock: 5, sku: 'BUJ-C7' } });
    const conMargen = crearApp({
      env: leerEnv({ NODE_ENV: 'test', MONGODB_URI: 'mongodb://x', JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, TIENDA_URL: 'https://motos360.cl' }),
      log: crearLogger('silent', false),
      factorLimites: 100,
      inventarioExterno: crearInventarioExterno({ proveedor: crearProveedorFalso(), margen: 2 }),
    });
    olvidarCache();
    const t = cliente(conMargen);
    const r = await decir(t, 'bujia c7hsa');
    const p = productos(r).find((x) => x.id === 'motor-bujias-03')!;
    const ficha = (await t.get('/v1/productos/motor-bujias-03').expect(200)).body;
    expect(p).toMatchObject({ precio: 4990, precioNormal: 5990, stock: 3, estadoStock: 'ultimas', url: 'https://motos360.cl/producto/motor-bujias-03' });
    expect(p.stock).toBe(ficha.stock);
    await ProductoModel.updateOne({ slug: 'motor-bujias-03' }, { $set: { stock: 2 }, $unset: { sku: 1, precioOferta: 1 } });
    // Vuelve la app sin margen para el resto de las pruebas
    c = cliente(app());
    olvidarCache();
    expect(productos(await decir(c, 'bujia c7hsa')).find((x) => x.id === 'motor-bujias-03')).toMatchObject({ precio: 5990, precioNormal: null, stock: 2 });
  });

  it('con la venta en línea apagada ofrece cotizar por WhatsApp; encendida, comprar', async () => {
    await sitio({ 'tienda.ventaEnLinea': false });
    const off = await decir(c, 'casco abatible');
    expect(productos(off).every((p) => p.accion === 'cotizar' && /^https:\/\/wa\.me\/56987654987\?text=/.test(p.cotizarUrl!))).toBe(true);
    expect(decodeURIComponent(productos(off)[0].cotizarUrl!)).toContain('quiero cotizar "Casco abatible');
    expect(textos(await decir(c, 'se puede comprar en linea?'))).toContain('no vendemos en línea');

    await sitio({ 'tienda.ventaEnLinea': true });
    const on = await decir(c, 'casco abatible');
    expect(productos(on).every((p) => p.accion === 'comprar' && !p.cotizarUrl)).toBe(true);
    expect(textos(await decir(c, 'se puede comprar en linea?'))).toContain('agregas los productos al carro');
  });
});

describe('puntaje de intención de compra', () => {
  it('suma por acción con topes, pasa el umbral, ofrece WhatsApp una sola vez y guarda el chat', async () => {
    const r1 = await decir(c, 'tienen pastillas de freno?'); // stock +10
    const cv = conv(r1);
    expect(r1.oferta).toBeUndefined();
    expect((await evento(c, cv, 'ver_ficha', 'repuestos-frenos-01').expect(200)).body).toEqual({}); // +10
    await evento(c, cv, 'ver_ficha', 'repuestos-frenos-01').expect(200); // misma ficha: no suma
    await evento(c, cv, 'ver_ficha', 'repuestos-frenos-02').expect(200); // +10
    await evento(c, cv, 'ver_ficha', 'repuestos-frenos-03').expect(200); // tope de 2 fichas
    await evento(c, cv, 'ver_ficha', 'no-existe').expect(200); // se ignora
    let d = await chat(cv.id);
    expect(d?.chat).toMatchObject({ puntaje: 30, etiqueta: 'consulta' });

    const r2 = await decir(c, 'cuanto sale el envio', cv); // despacho +10 = 40
    expect(r2.oferta?.botones.map((b) => b.id)).toEqual(['whatsapp_si', 'whatsapp_no']);
    d = await chat(cv.id);
    expect(d?.chat).toMatchObject({ puntaje: 40, etiqueta: 'lista-para-comprar' });
    expect((await decir(c, 'y en cuanto llega', cv)).oferta).toBeUndefined();

    // La solicitud "chat" que ve el panel
    expect(d).toMatchObject({ tipo: 'chat', estado: 'nueva', titulo: 'Chat · pastillas freno' });
    expect(d!.datos).toMatchObject({ Puntaje: '40', Etiqueta: 'Lista para comprar', Busca: 'pastillas freno' });
    expect(d!.chat!.tokenHash).not.toBe(cv.token);
    expect(d!.chat!.mensajes[0]).toMatchObject({ de: 'cliente', texto: 'tienen pastillas de freno?' });
    expect(d!.chat!.expiraEn.getTime()).toBeGreaterThan(Date.now() + 89 * 86_400_000);
    const panel = (await (await admin()).get('/v1/admin/solicitudes?tipo=chat&etiqueta=lista-para-comprar').expect(200)).body;
    const s = panel.solicitudes.find((x: { numero: string }) => x.numero === cv.id);
    expect(s.chat).toMatchObject({ puntaje: 40, etiqueta: 'lista-para-comprar' });
  });

  it('pesos y umbral se cambian en la configuración; agregar al carro y pedir cotización suman', async () => {
    await config({ umbral: 25, pesos: { agregar_carro: 20 } });
    const r = await decir(c, 'casco abatible');
    const cv = conv(r);
    const e = await evento(c, cv, 'agregar_carro', 'accesorios-cascos-03').expect(200);
    expect(e.body).toEqual({});
    expect((await chat(cv.id))?.chat?.puntaje).toBe(20);
    const r2 = await decir(c, 'cuanto me sale si llevo 10 cascos', cv); // cotización +25
    expect(r2.oferta).toBeDefined();
    expect((await chat(cv.id))?.chat).toMatchObject({ puntaje: 45, etiqueta: 'lista-para-comprar' });
  });

  it('los chats "consulta" no cuentan como solicitudes nuevas en el panel', async () => {
    const dueno = await admin();
    const antes = (await dueno.get('/v1/admin/solicitudes').expect(200)).body.nuevas;
    await decir(c, 'hola');
    expect((await dueno.get('/v1/admin/solicitudes').expect(200)).body.nuevas).toBe(antes);
  });
});

describe('WhatsApp y consentimiento', () => {
  it('arma el mensaje con lo que busca, su moto y lo que vio, al número de derivación del panel', async () => {
    await sitio({ 'asistente.whatsappDerivacion': '56966028916', 'asistente.horarioHumano': 'de lunes a viernes desde las 09:30' });
    const r = await decir(c, 'pastillas de freno para mi honda cb190r 2022, escribanme a ana@correo.cl o al +56 9 1234 5678');
    const cv = conv(r);
    await evento(c, cv, 'ver_ficha', 'repuestos-frenos-02');
    const v = await tocar(c, 'vendedor', cv);
    expect(v.intencion).toBe('vendedor');
    expect(textos(v)).toContain('Te respondemos de lunes a viernes desde las 09:30');
    const url = whatsapp(v)!;
    expect(url).toMatch(/^https:\/\/wa\.me\/56966028916\?text=/);
    const msg = decodeURIComponent(url.split('?text=')[1]);
    expect(msg).toContain(`consulta ${cv.id}`);
    expect(msg).toContain('Busco: pastillas freno.');
    expect(msg).toContain('Mi moto: Honda CB190R 2022.');
    expect(msg).toContain('Pastillas de freno CBF trapezoidales');
    expect(msg).not.toMatch(/1234|ana@|Me llamo/);
    expect(msg.length).toBeLessThanOrEqual(500);
    // El formulario de contacto pide consentimiento con enlace a la privacidad
    expect(v.bloques.find((b) => b.tipo === 'contacto')).toMatchObject({ privacidad: 'https://motos360.cl/privacidad' });
    // Lo que escribió quedó guardado sin sus datos
    const d = await chat(cv.id);
    expect(d!.chat!.mensajes[0].texto).toBe('pastillas de freno para mi honda cb190r 2022, escribanme a [correo] o al [telefono]');
  });

  it('si el cliente vuelve a escribir en una conversación archivada, vuelve a la lista del panel (4.8)', async () => {
    const cv = conv(await decir(c, 'casco abatible'));
    await SolicitudModel.updateOne({ numero: cv.id }, { $set: { archivadaEn: new Date() } });
    await decir(c, 'horario', cv);
    expect((await chat(cv.id))!.archivadaEn).toBeUndefined();
  });

  it('sin consentimiento no guarda nombre ni teléfono; con consentimiento sí, suma y entrega el enlace', async () => {
    const r = await decir(c, 'casco abatible');
    const cv = conv(r);
    const datos = { conversacion: cv, nombre: 'Carla', telefono: '+56 9 1234 5678' };
    const sin = await c.post('/v1/asistente/contacto').send(datos).expect(400);
    expect(sin.body.campos).toHaveProperty('consentimiento');
    await c.post('/v1/asistente/contacto').send({ ...datos, consentimiento: false }).expect(400);
    let d = await chat(cv.id);
    expect(d?.telefono).toBeUndefined();
    expect(d?.nombre).toBe('');
    // Campo trampa: responde como si nada, sin guardar
    await c.post('/v1/asistente/contacto').send({ ...datos, consentimiento: true, sitioWeb: 'http://spam' }).expect(201);
    expect((await chat(cv.id))?.telefono).toBeUndefined();
    // Token equivocado
    await c.post('/v1/asistente/contacto').send({ ...datos, conversacion: { ...cv, token: 'b'.repeat(48) }, consentimiento: true }).expect(404);

    const ok = await c.post('/v1/asistente/contacto').send({ ...datos, consentimiento: true }).expect(201);
    expect(decodeURIComponent(ok.body.enlaceWhatsapp)).toContain('Me llamo Carla.');
    expect(decodeURIComponent(ok.body.enlaceWhatsapp)).not.toContain('1234');
    expect(ok.body.texto).toBe('Listo, Carla. Abre WhatsApp para enviar el mensaje.');
    d = await chat(cv.id);
    expect(d).toMatchObject({ nombre: 'Carla', telefono: '+56 9 1234 5678' });
    expect(d!.chat!.consentimiento).toMatchObject({ version: '2026-12-20' });
    expect(d!.chat).toMatchObject({ puntaje: 40, etiqueta: 'lista-para-comprar' });
    // Con datos de contacto se guarda 12 meses
    expect(d!.chat!.expiraEn.getTime()).toBeGreaterThan(Date.now() + 360 * 86_400_000);
  });

  it('quita RUT, correo, teléfono y tarjeta del texto', () => {
    expect(quitarDatosPersonales('rut 12.345.678-5, 9876543-k, ana.p@mail.cl, +56 9 8765 4321, 4111 1111 1111 1111, aceite 10w-40 y 90/90-18')).toBe(
      'rut [rut], [rut], [correo], [telefono], [tarjeta], aceite 10w-40 y 90/90-18',
    );
    for (const t of ['+56912345678', '56912345678', '+569 1234 5678', '(+56) 9 1234 5678', '9.1234.5678', '+56 9 12 34 56 78', '56 32 234 5678']) expect(quitarDatosPersonales(`llámame al ${t}.`), t).toBe('llámame al [telefono].');
    for (const t of ['96.543.210-9', '12.345.678 - 5', '12 345 678-5', '12345678-K']) expect(quitarDatosPersonales(`soy ${t}`), t).toBe('soy [rut]');
    expect(quitarDatosPersonales('mi rut es 123456785')).toBe('mi rut es [rut]');
    expect(quitarDatosPersonales('4111.1111.1111.1111 o ana arroba mail.cl')).toBe('[tarjeta] o [correo]');
    const limpio = 'ruta 68 100 200, aceite 10w40 para una 150 del 2022, sku 12345678, neumático 100/90-17, $1.250.000';
    expect(quitarDatosPersonales(limpio)).toBe(limpio);
  });
});

describe('límites', () => {
  it('conversaciones nuevas por IP: 10 por hora', async () => {
    const t = cliente(app(1));
    for (let i = 0; i < 10; i++) await decir(t, 'hola');
    const r = await t.post('/v1/asistente/mensajes').send({ accion: { tipo: 'texto', texto: 'hola' } }).expect(429);
    expect(r.body.error).toMatch(/WhatsApp/);
  });

  it('mensajes por IP: 30 cada 10 minutos', async () => {
    const t = cliente(app(1));
    const cv = conv(await decir(t, 'hola'));
    for (let i = 0; i < 29; i++) await decir(t, 'menu', cv);
    await t.post('/v1/asistente/mensajes').send({ conversacion: cv, accion: { tipo: 'texto', texto: 'menu' } }).expect(429);
  });

  it('mensajes por conversación: pasado el tope sugiere WhatsApp', async () => {
    await config({ maxMensajes: 10 });
    const cv = conv(await decir(c, 'hola'));
    for (let i = 0; i < 9; i++) await decir(c, 'menu', cv);
    const r = await decir(c, 'pastillas', cv);
    expect(r.intencion).toBe('limite');
    expect(whatsapp(r)).toBeDefined();
    expect((await chat(cv.id))?.chat?.totalMensajes).toBe(10);
  });
});
