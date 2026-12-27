// Google Analytics 4 (tarea 7.3, docs/ANALITICA.md): sin consentimiento o sin ID no se carga nada; con
// consentimiento, los eventos del embudo salen con montos y productos, y nunca con datos de la persona, el token
// del pedido ni el texto de un mensaje. jsdom no descarga scripts: se lee lo que la tienda le deja a gtag.
import { go, $$, click, close, esperar, recargar, server, sleep, w, text, setValor, enviar, mongoose, API_URL } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

const ID = 'G-PRUEBA1234';
const analytics = await server.ssrLoadModule('/src/lib/analytics.ts');
const { crearGa4, filtrarEnvio, idValido, limpiarUrl } = await server.ssrLoadModule('/src/lib/ga4.ts');

const script = () => $$('script[src*="googletagmanager"]');
const capa = () => (w.dataLayer ?? []).map((a) => [...a]);
const eventos = (nombre) => capa().filter((a) => a[0] === 'event' && (!nombre || a[1] === nombre)).map((a) => ({ nombre: a[1], datos: a[2] }));
const sets = () => capa().filter((a) => a[0] === 'set').map((a) => a[1]);
const aviso = () => document.querySelector('section[aria-label="Aviso de cookies"]');
const elegir = async (texto) => {
  await esperar(() => !!aviso());
  await click([...aviso().querySelectorAll('button')].find((b) => b.textContent.trim() === texto));
};
const reabrir = () => click($$('footer button').find((b) => b.textContent.trim() === 'Preferencias de cookies'));
const boton = (re) => $$('button').find((b) => re.test(b.textContent));

// ---------- ID y direcciones ----------
check('ID: acepta uno de GA4, con espacios o en minúsculas', idValido(' g-abc1234567 ') === 'G-ABC1234567');
check('ID: vacío, ausente o de otro tipo deja la analítica apagada', [undefined, '', 'UA-12345-1', 'GTM-ABC123', 'G-', 'G-ABC123"><x'].every((v) => idValido(v) === null));
check('dirección: el enlace privado de un pedido sale sin número ni token', limpiarUrl(`${location.origin}/pedido/M360-1?t=secreto&payment_id=9`) === `${location.origin}/pedido`);
check('dirección: se va la búsqueda y queda la campaña', limpiarUrl(`${location.origin}/repuestos?q=juan@correo.cl&utm_source=instagram`) === `${location.origin}/repuestos?utm_source=instagram`);
check('dirección: de otro sitio, solo el dominio', limpiarUrl('https://www.google.com/search?q=motos') === 'https://www.google.com/');

check('dirección: volver de Mercado Pago no cuenta como visita traída por ellos', limpiarUrl('https://www.mercadopago.cl/checkout/v1/redirect?pref_id=1') === '');

// ---------- Lo que Google agrega por su cuenta (Medición mejorada encendida por error) ----------
const G = 'https://region1.google-analytics.com/g/collect?v=2&tid=G-PRUEBA1234';
const PRIVADA = encodeURIComponent(`${location.origin}/pedido/M360-1?t=secreto`);
const WA = encodeURIComponent('https://wa.me/56912345678?text=Hola soy Rosa');
check('envío: un clic a WhatsApp que agrega Google no sale', filtrarEnvio(`${G}&en=click&ep.link_url=${WA}&_ee=1`) === null);
check('envío: una página vista que agrega Google no sale (ni privada ni repetida)', filtrarEnvio(`${G}&en=page_view&dl=${PRIVADA}`) === null);
const uno = filtrarEnvio(`${G}&dl=${PRIVADA}&dt=Pedido%20M360-1&en=page_view&ep.origen=tienda`);
check('envío: lo de la tienda sale, con la dirección y el título limpios', new URL(uno.url).searchParams.get('dl') === `${location.origin}/pedido` && new URL(uno.url).searchParams.get('dt') === 'Pedido' && !uno.url.includes('secreto'), uno.url);
const varios = filtrarEnvio(`${G}&dl=${PRIVADA}`, `en=view_item&ep.origen=tienda&epn.value=34000\r\nen=form_start&ep.form_destination=${PRIVADA}\r\nen=user_engagement&_et=5000`);
check('envío: en un grupo quedan los de la tienda y el tiempo en la página', varios.cuerpo === 'en=view_item&ep.origen=tienda&epn.value=34000\r\nen=user_engagement&_et=5000' && !(varios.url + varios.cuerpo).includes('secreto'), JSON.stringify(varios));
check('envío: un grupo sin nada de la tienda no sale', filtrarEnvio(G, 'en=scroll&epn.percent_scrolled=90') === null);

// ---------- Sin ID ----------
await mongoose.connection.collection('productos').updateOne({ slug: 'motor-baterias-02' }, { $set: { stock: 5 } });
await mongoose.connection.collection('sitio').updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true, 'contenido.asistente.activo': true } });
await recargar();
await go('/');
await elegir('Aceptar');
await go('/motos');
check('sin ID: aunque se acepte, no se carga Google ni se manda nada', !script().length && !w.dataLayer);

// ---------- Con ID, sin aceptar ----------
await reabrir();
await elegir('Rechazar');
analytics.usarHerramienta(crearGa4(ID));
await go('/producto/motor-baterias-02');
await esperar(() => !!document.querySelector('#cantidad'));
await click(boton(/^Agregar al carro$/));
check('rechazado: no se carga Google ni se manda nada', !script().length && !w.dataLayer);
check('rechazado: no quedan cookies ni compras anotadas', document.cookie === '' && !localStorage.getItem('motos360:compras-medidas'));

// ---------- Aceptar estando en una ficha ----------
await reabrir();
await elegir('Aceptar');
check('aceptar: carga una vez el script de Google con el ID', script().length === 1 && script()[0].src === `https://www.googletagmanager.com/gtag/js?id=${ID}`, script().map((s) => s.src).join());
check('aceptar: la publicidad queda denegada antes de configurar', capa()[0]?.[0] === 'consent' && ['ad_storage', 'ad_user_data', 'ad_personalization'].every((k) => capa()[0][2][k] === 'denied'));
const config = capa().find((a) => a[0] === 'config');
check('aceptar: sin señales de Google ni páginas vistas automáticas', config?.[1] === ID && config[2].send_page_view === false && config[2].allow_google_signals === false && config[2].allow_ad_personalization_signals === false);
check('aceptar: cuenta la página abierta y su producto', eventos('page_view').length === 1 && eventos('view_item').length === 1 && sets().at(-1).page_location.endsWith('/producto/motor-baterias-02'));
check('aceptar: lo que se hizo antes de aceptar no se manda', eventos('add_to_cart').length === 0);
const visto = eventos('view_item')[0]?.datos;
check('ver producto: código, monto en pesos y moneda', visto?.currency === 'CLP' && visto.value === 34000 && visto.items[0].item_id === 'motor-baterias-02' && visto.items[0].price === 34000, JSON.stringify(visto));

// ---------- Embudo ----------
setValor(document.querySelector('#cantidad'), '2');
await click(boton(/^Agregar al carro$/));
check('agregar al carro: cantidad y monto de lo que entró', eventos('add_to_cart').length === 1 && eventos('add_to_cart')[0].datos.value === 68000 && eventos('add_to_cart')[0].datos.items[0].quantity === 2, JSON.stringify(eventos('add_to_cart')));
await click($$('a[href^="https://wa.me/"]').find((a) => /Cotizar por WhatsApp/.test(a.textContent)));
check('WhatsApp: abrir la ventana todavía no cuenta', eventos('cotizar_whatsapp').length === 0);
await click(document.querySelector('[role="dialog"] a[data-wa-directo]'));
check('WhatsApp: elegir el número cuenta una vez, sin el mensaje', eventos('cotizar_whatsapp').length === 1 && JSON.stringify(eventos('cotizar_whatsapp')[0].datos) === '{"origen":"tienda"}');
await click(document.querySelector('button[aria-label^="Abrir asistente"]'));
check('chat: abrirlo cuenta una vez', eventos('abrir_chat').length === 1);
await go('/motos');
await esperar(() => $$('a[href^="/motos/"]').length > 0);
const vistas = eventos('page_view').length;
await go($$('a[href^="/motos/"]')[0].getAttribute('href'));
await sleep(200);
check('moto: cuenta la página y la ficha, con la anterior como origen', eventos('page_view').length === vistas + 1 && eventos('view_item').at(-1).datos.items[0].item_category === 'motos' && sets().at(-1).page_referrer.endsWith('/motos'));

await go('/checkout');
await esperar(() => !!document.querySelector('input[name="nombre"]'));
check('iniciar pago: una vez, con todo el carro', eventos('begin_checkout').length === 1 && eventos('begin_checkout')[0].datos.value === 102000, JSON.stringify(eventos('begin_checkout')));
const form = document.querySelector('input[name="nombre"]').closest('form');
const PERSONA = { nombre: 'Rosa Analítica', email: 'rosa@correo.cl', telefono: '+56 9 8765 4321', rut: '12.345.678-5' };
for (const [k, v] of Object.entries(PERSONA)) setValor(form.querySelector(`input[name="${k}"]`), v);
form.querySelector('input[name="terminos"]').checked = true;
await enviar(form);
const pedidos = mongoose.connection.collection('pedidos');
let pedido;
for (let i = 0; i < 50 && !pedido; i++) { pedido = await pedidos.findOne({ 'cliente.email': PERSONA.email }, { projection: { numero: 1, token: 1, total: 1 } }); await sleep(50); }
check('pedido creado: todavía no es una compra', !!pedido && eventos('purchase').length === 0);

const { numero, token } = pedido;
await go(`/pedido/${numero}?t=${token}`);
await esperar(() => text().includes('Falta el pago'));
const r = await fetch(`${API_URL}/v1/pagos/simulado/${numero}`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ vuelta: `${location.origin}/pedido/${numero}?t=${token}`, resultado: 'approved' }) });
const vuelta = new URL(r.headers.get('location'));
await go('/');
await go(vuelta.pathname + vuelta.search);
await esperar(() => eventos('purchase').length > 0);
const compra = eventos('purchase')[0]?.datos;
check('compra: una vez, con número, monto, moneda y productos', eventos('purchase').length === 1 && compra.transaction_id === numero && compra.value === 102000 && compra.shipping === 0 && compra.currency === 'CLP' && compra.items[0].quantity === 3, JSON.stringify(compra));
await go('/');
await go(vuelta.pathname + vuelta.search);
await sleep(500);
check('compra: volver a abrir el pedido no la cuenta de nuevo', eventos('purchase').length === 1);
check('pedido: la página se informa sin número ni token, tampoco en el título', sets().at(-1).page_location === `${location.origin}/pedido` && sets().at(-1).page_title === 'Pedido', JSON.stringify(sets().at(-1)));

const todo = JSON.stringify(capa());
const privados = [...Object.values(PERSONA), token, 'payment_id', 'wa.me'];
check('nada de lo enviado lleva datos de la persona, el token ni mensajes', !privados.some((p) => todo.includes(p)), privados.filter((p) => todo.includes(p)).join());

// ---------- Cambiar de opinión ----------
document.cookie = '_ga=GA1.1.1; path=/';
document.cookie = '_ga_PRUEBA1234=GS1; path=/';
document.cookie = 'otra=1; path=/';
await reabrir();
await elegir('Rechazar');
check('rechazar después: apaga Google y borra solo sus cookies', w[`ga-disable-${ID}`] === true && document.cookie === 'otra=1', document.cookie);
const antes = capa().length;
await go('/contacto');
check('rechazar después: no se manda nada más', capa().length === antes);
await reabrir();
await elegir('Aceptar');
check('volver a aceptar: sigue midiendo sin cargar el script dos veces', script().length === 1 && w[`ga-disable-${ID}`] === false && capa().length > antes);

analytics.usarHerramienta(null);
await close();
console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
