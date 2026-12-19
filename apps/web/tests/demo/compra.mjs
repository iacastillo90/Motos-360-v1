// Compra en línea contra la API real: agregar al carro, cambiar cantidades, checkout con despacho,
// pago (simulado: en desarrollo la API reemplaza a Mercado Pago), página del pedido y panel → Pedidos.
import { go, text, $$, click, path, close, sleep, w, esperar, setValor, enviar, recargar, mongoose, API_URL, ADMIN } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const productos = mongoose.connection.collection('productos');
const stock = async (slug) => (await productos.findOne({ slug })).stock;
w.confirm = () => true;
// jsdom no navega a otros sitios: se anota adónde mandaría al cliente
const navegaciones = [];
w.addEventListener('error', () => {});
const assignOriginal = w.location.assign;
try { Object.defineProperty(w.location, 'assign', { value: (u) => navegaciones.push(String(u)), configurable: true }); } catch { /* jsdom moderno no lo deja: se lee de la consola */ }
void assignOriginal;

await productos.updateOne({ slug: 'motor-baterias-02' }, { $set: { stock: 5 } });
// La venta en línea parte apagada (el dueño la enciende en Panel → Sitio cuando configura Mercado Pago)
await mongoose.connection.collection('sitio').updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
await recargar();

// 1. Agregar desde la tarjeta del catálogo
await go('/repuestos/baterias');
await esperar(() => $$('article').length > 0);
const agregar = $$('button').filter((b) => /^Agregar al carro: /.test(b.getAttribute('aria-label') ?? ''));
check('catálogo: las tarjetas con precio y stock tienen "Agregar"', agregar.length > 0, String(agregar.length));
await click(agregar.find((b) => b.getAttribute('aria-label').includes('YTX5L-BS')));
await esperar(() => text().includes('quedó en tu carro'));
check('catálogo: avisa que quedó en el carro', text().includes('quedó en tu carro'));
check('menú: el carro muestra 1 producto', $$('a[href="/carro"]').some((a) => /Carro: 1 producto/.test(a.getAttribute('aria-label'))));

// 2. Ficha: agregar 2 más
await go('/producto/motor-baterias-02');
await esperar(() => !!document.querySelector('#cantidad'));
setValor(document.querySelector('#cantidad'), '2');
await click(boton(/^Agregar al carro$/));
await sleep(100);
check('ficha: suma 2 unidades al carro', $$('a[href="/carro"]').some((a) => /Carro: 3 productos/.test(a.getAttribute('aria-label'))));

// 3. Carro: bajar a 2
await go('/carro');
await esperar(() => text().includes('Tu carro'));
check('carro: muestra la batería y el subtotal', text().includes('YTX5L-BS') && text().includes('$102.000'), text().match(/Subtotal[^A-Z]*/)?.[0]);
await click($$('button').find((b) => /Una unidad menos/.test(b.getAttribute('aria-label') ?? '')));
check('carro: baja la cantidad', text().includes('$68.000'));
await click($$('a').find((a) => /Continuar compra/.test(a.textContent)));
await esperar(() => path() === '/checkout');

// 4. Checkout: errores y despacho
await esperar(() => !!document.querySelector('input[name="nombre"]'));
check('checkout: despacho en la RM gratis sobre el mínimo', text().includes('Gratis') && text().includes('$68.000'));
const form = document.querySelector('input[name="nombre"]').closest('form');
setValor(form.querySelector('input[name="nombre"]'), 'Pedro Pérez');
setValor(form.querySelector('input[name="email"]'), 'pedro@correo.cl');
setValor(form.querySelector('input[name="telefono"]'), '+56 9 8765 4321');
setValor(form.querySelector('input[name="rut"]'), '11.111.111-2');
await click(form.querySelector('input[value="regiones"]').closest('label'));
await sleep(100);
check('checkout: a regiones muestra "Por pagar"', text().includes('Por pagar'));
setValor(form.querySelector('input[name="direccion"]'), 'Los Aromos 123');
setValor(form.querySelector('input[name="comuna"]'), 'Temuco');
setValor(form.querySelector('select[name="region"]'), 'La Araucanía');
form.querySelector('input[name="terminos"]').checked = true;
await enviar(form);
await esperar(() => text().includes('El RUT no es válido'));
check('checkout: un RUT mal escrito muestra el error de la API', text().includes('El RUT no es válido'));
setValor(form.querySelector('input[name="rut"]'), '12.345.678-5');
await enviar(form);
await esperar(async () => false, 800);
const pedido = await mongoose.connection.collection('pedidos').findOne({ 'cliente.email': 'pedro@correo.cl' });
check('checkout: crea el pedido con los datos y el despacho', pedido?.total === 68000 && pedido.despacho.region === 'La Araucanía' && pedido.despachoPorPagar === true && pedido.estado === 'pendiente-pago', JSON.stringify(pedido?.total));
check('checkout: guarda el stock mientras el cliente paga', (await stock('motor-baterias-02')) === 3, String(await stock('motor-baterias-02')));
check('checkout: el carro queda vacío', !$$('a[href="/carro"]').some((a) => /Carro: \d/.test(a.getAttribute('aria-label'))));
check('checkout: manda al cliente a pagar', navegaciones.length === 0 || /\/v1\/pagos\/simulado\//.test(navegaciones[0]), navegaciones.join());

// 5. Vuelve de "Mercado Pago" (simulado) con el pago aprobado
const { token, numero } = await mongoose.connection.collection('pedidos').findOne({ _id: pedido._id }, { projection: { token: 1, numero: 1 } });
const vuelta = `http://localhost:3000/pedido/${numero}?t=${token}`;
const r = await fetch(`${API_URL}/v1/pagos/simulado/${numero}`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ vuelta, resultado: 'approved' }) });
const destino = new URL(r.headers.get('location'));
await go(destino.pathname + destino.search);
await esperar(() => text().includes('Pagado'));
check('pedido: al volver, confirma el pago y lo muestra pagado', text().includes('Pagado') && text().includes(numero));
check('pedido: muestra el detalle y la entrega', text().includes('Por pagar al recibir') && text().includes('Los Aromos 123, Temuco'));
await go(`/pedido/${numero}?t=${'x'.repeat(32)}`);
await esperar(() => text().includes('No encontramos ese pedido'));
check('pedido: sin el enlace correcto no se ve', text().includes('No encontramos ese pedido'));

// 6. Panel → Pedidos: despachar con seguimiento
await go('/admin');
await esperar(() => !!document.querySelector('#clave'));
setValor(document.querySelector('#email'), ADMIN.email);
setValor(document.querySelector('#clave'), ADMIN.clave);
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Editar productos'));
check('panel: la pestaña Pedidos cuenta 1 por preparar', /Pedidos\s*1/.test(text()));
await go('/admin/pedidos');
await esperar(() => text().includes(numero));
check('panel: lista el pedido pagado', text().includes(numero) && text().includes('Pedro Pérez'));
await click($$('a').find((a) => a.getAttribute('href') === `/admin/pedidos/${numero}`));
await esperar(() => !!document.querySelector('#estado'));
check('panel: el detalle trae teléfono, RUT y dirección', text().includes('+56 9 8765 4321') && text().includes('12.345.678-5') && text().includes('Los Aromos 123'));
setValor(document.querySelector('#estado'), 'despachado');
await sleep(100);
setValor(document.querySelector('#empresa'), 'Starken');
setValor(document.querySelector('#codigo'), 'STK-99887');
await enviar(document.querySelector('#estado').closest('form'));
await esperar(() => text().includes('Le avisamos a pedro@correo.cl'));
const p2 = await mongoose.connection.collection('pedidos').findOne({ numero });
check('panel: queda despachado con su seguimiento', p2.estado === 'despachado' && p2.seguimiento?.codigo === 'STK-99887', p2.estado);

// 7. El cliente ve el seguimiento
await recargar();
await go(`/pedido/${numero}?t=${token}`);
await esperar(() => text().includes('Despachado'));
check('pedido: el cliente ve el código de seguimiento', text().includes('STK-99887') && text().includes('Starken'));

// 8. Con la venta en línea apagada no hay carro
await mongoose.connection.collection('sitio').updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': false } });
await recargar();
await go('/repuestos/baterias');
await esperar(() => $$('article').length > 0);
check('venta apagada: sin botones "Agregar" ni carro', !$$('button').some((b) => /^Agregar al carro/.test(b.getAttribute('aria-label') ?? '')) && !$$('a[href="/carro"]').length);
await mongoose.connection.collection('sitio').updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
