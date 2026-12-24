// Buscadores de la tienda y del panel (sin tildes, por palabras y por SKU), lista del panel por tandas,
// descripción vacía en el editor y listas con filtros que descartan las respuestas que llegan tarde.
import { go, text, $$, click, close, sleep, w, esperar, setValor, enviar, recargar, mongoose, server, ADMIN } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const productos = mongoose.connection.collection('productos');
const { filtroTexto } = await server.ssrLoadModule('/src/data/buscar.ts');
w.confirm = () => true;

// 1. El filtro
check('filtro: sin tildes ni mayúsculas', filtroTexto('bateria')('Batería YTX5L') && filtroTexto('BATERÍA')('bateria'));
check('filtro: todas las palabras, en cualquier orden', filtroTexto('ytx5l bateria')('Batería Quick Starter YTX5L-BS') && !filtroTexto('bateria casco')('Batería YTX5L'));
check('filtro: plurales', filtroTexto('baterias')('Batería') && filtroTexto('motores')('Motor de partida'));
check('filtro: vacío acepta todo y un campo sin dato no molesta', filtroTexto('  ')('x') && filtroTexto('casco')(undefined, 'Casco'));

// 2. Tienda
const SLUG = 'motor-baterias-02';
await productos.updateOne({ slug: SLUG }, { $set: { sku: 'BAT-0042' } });
await recargar();
await go('/repuestos');
await esperar(() => $$('article').length > 0);
const buscador = () => document.querySelector('#filtros-catalogo input[placeholder^="Nombre"]');
setValor(buscador(), 'bateria');
await sleep(150);
check('tienda: "bateria" sin tilde encuentra las baterías', $$('article h3').some((h) => /batería/i.test(h.textContent)), String($$('article').length));
setValor(buscador(), 'bat-0042');
await sleep(150);
check('tienda: encuentra por SKU', $$('article').length === 1 && !!document.querySelector(`article a[href="/producto/${SLUG}"]`), String($$('article').length));

// 3. Panel: tandas, SKU y descripción vacía
await go('/admin/productos');
await esperar(() => !!document.querySelector('#clave'));
setValor(document.querySelector('#email'), ADMIN.email);
setValor(document.querySelector('#clave'), ADMIN.clave);
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Editar productos'));
const filas = () => $$('a[href^="/admin/editar/"]').length;
const total = Number(text().match(/(\d+) resultados/)?.[1]);
check('panel: dibuja 100 filas y ofrece ver más', filas() === 100 && !!boton(/Ver más/), String(filas()));
await click(boton(/Ver más/));
check('panel: "Ver más" agrega las que faltan', filas() === total && !boton(/Ver más/), `${filas()} de ${total}`);
const buscadorPanel = () => document.querySelector('input[type="search"]');
setValor(buscadorPanel(), 'BAT-0042');
await sleep(150);
check('panel: encuentra por SKU', filas() === 1 && /1 resultado(?!s)/.test(text()), String(filas()));
setValor(buscadorPanel(), 'ytx5l bateria');
await sleep(150);
check('panel: palabras en otro orden y sin tilde', $$(`a[href="/admin/editar/producto/${SLUG}"]`).length === 1, String(filas()));

const { descripcion } = await productos.findOne({ slug: SLUG });
await go(`/admin/editar/producto/${SLUG}`);
await esperar(() => !!document.querySelector('#descripcion')?.value);
setValor(document.querySelector('#descripcion'), '');
await sleep(50);
await enviar(document.querySelector('#descripcion').closest('form'));
check('editor: la descripción vacía avisa el error y no dice "Guardado"', text().includes('La descripción no puede quedar vacía') && !text().includes('Guardado.') && document.activeElement?.id === 'descripcion');
check('editor: la descripción sigue igual en la base', !!descripcion && (await productos.findOne({ slug: SLUG })).descripcion === descripcion);

// 4. Si la respuesta de un filtro llega después de elegir otro, se descarta
const ahora = new Date();
await mongoose.connection.collection('testimonios').insertMany(['aprobado', 'rechazado'].map((estado) => ({
  nombre: `Cliente ${estado}`, texto: 'Muy buena atención en el local.', estrellas: 5, estado, alertas: [], creadoEn: ahora, actualizadoEn: ahora,
})));
const fetchReal = globalThis.fetch;
let tardias = 0;
/** Elige el filtro lento y enseguida el rápido, y espera a que la respuesta lenta haya llegado. */
async function cambiarRapido(esLenta, elegirLento, elegirRapido) {
  tardias = 0;
  globalThis.fetch = async (url, init) => {
    const r = await fetchReal(url, init);
    if (esLenta.test(String(url))) { await sleep(600); tardias++; }
    return r;
  };
  await elegirLento();
  await elegirRapido();
  await esperar(() => tardias > 0);
  await sleep(200);
  globalThis.fetch = fetchReal;
}
const filtro = (re) => $$('[role="group"] button').find((b) => re.test(b.textContent));

await go('/admin/testimonios');
await esperar(() => !!filtro(/\(1\)/));
const [porAprobado, porRechazado] = ['aprobado', 'rechazado'].map((e) => () => click($$('[role="group"] button')[{ aprobado: 1, rechazado: 2 }[e]]));
await cambiarRapido(/testimonios\?.*aprobado/, porAprobado, porRechazado);
check('testimonios: queda la lista del último filtro', tardias > 0 && text().includes('Cliente rechazado') && !text().includes('Cliente aprobado'), `${tardias} tardías`);

const pedido = (numero, estado) => ({
  numero, estado, token: numero.padEnd(32, 'x'), cliente: { nombre: `Compra ${estado}`, email: 'a@b.cl', telefono: '+56911111111' }, despacho: { tipo: 'retiro' },
  lineas: [{ productoId: SLUG, nombre: 'Batería', precio: 1000, cantidad: 1, subtotal: 1000 }], subtotal: 1000, costoDespacho: 0, total: 1000, pago: {}, creadoEn: ahora, actualizadoEn: ahora,
});
await mongoose.connection.collection('pedidos').insertMany([pedido('M360-T1', 'entregado'), pedido('M360-T2', 'cancelado')]);
await go('/admin/pedidos');
await esperar(() => text().includes('M360-T1'));
check('pedidos: una unidad se dice en singular', text().includes('1 unidad ·'));
await cambiarRapido(/pedidos\?.*estado=entregado/, () => click(filtro(/^Entregados/)), () => click(filtro(/^Anulados/)));
check('pedidos: queda la lista del último filtro', tardias > 0 && text().includes('M360-T2') && !text().includes('M360-T1'), `${tardias} tardías`);

const solicitud = (numero, tipo) => ({ numero, tipo, estado: 'nueva', nombre: `Persona ${tipo}`, email: 'a@b.cl', telefono: '+56911111111', titulo: 'Prueba', datos: {}, creadaEn: ahora, actualizadaEn: ahora });
await mongoose.connection.collection('solicitudes').insertMany([solicitud('S-T1', 'contacto'), solicitud('S-T2', 'reserva-moto')]);
await go('/admin/solicitudes');
await esperar(() => text().includes('S-T1'));
await cambiarRapido(/solicitudes\?.*tipo=contacto/, () => click(filtro(/^Contacto|^Consultas?/)), () => click(filtro(/^Reserva/)));
check('solicitudes: queda la lista del último filtro', tardias > 0 && text().includes('S-T2') && !text().includes('S-T1'), `${tardias} tardías`);
check('solicitudes: una se dice en singular', /1 solicitud(?!es)/.test(text()));

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
