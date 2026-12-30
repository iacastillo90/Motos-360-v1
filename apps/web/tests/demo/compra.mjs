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

// 4. Checkout: retiro por defecto; el despacho se cotiza antes de cobrar (3.4)
await esperar(() => !!document.querySelector('input[name="nombre"]'));
check('checkout: parte con retiro en el local, sin costo', text().includes('Retiro sin costo') && text().includes('$68.000') && text().includes('Pagar con Mercado Pago'));
const form = document.querySelector('input[name="nombre"]').closest('form');
setValor(form.querySelector('input[name="nombre"]'), 'Pedro Pérez');
setValor(form.querySelector('input[name="email"]'), 'pedro@correo.cl');
setValor(form.querySelector('input[name="telefono"]'), '+56 9 8765 4321');
setValor(form.querySelector('input[name="rut"]'), '11.111.111-2');
await click(form.querySelector('input[value="despacho"]').closest('label'));
await sleep(100);
check('checkout: el despacho dice que se cotiza antes de cobrar', text().includes('Por cotizar') && text().includes('El despacho se cotiza') && text().includes('Pedir cotización del despacho'));
check('checkout: el envío por pagar en destino no aparece si la tienda no lo ofrece', !form.querySelector('input[name="porPagarEnDestino"]'));
setValor(form.querySelector('input[name="direccion"]'), 'Los Aromos 123');
setValor(form.querySelector('input[name="comuna"]'), 'Temuco');
setValor(form.querySelector('select[name="region"]'), 'La Araucanía');
form.querySelector('input[name="terminos"]').checked = true;
await enviar(form);
await esperar(() => text().includes('El RUT no es válido'));
check('checkout: un RUT mal escrito muestra el error de la API', text().includes('El RUT no es válido'));
setValor(form.querySelector('input[name="rut"]'), '12.345.678-5');
// "Necesito factura" (3.5A): el RUT de la empresa se valida con su dígito verificador antes de enviar
await click(form.querySelector('input[name="pideFactura"]').closest('label'));
await sleep(100);
check('checkout: "Necesito factura" pide RUT, razón social, giro y dirección', ['fac-rut', 'fac-razon', 'fac-giro', 'fac-direccion', 'fac-comuna', 'fac-region'].every((n) => form.querySelector(`[name="${n}"]`)));
setValor(form.querySelector('input[name="fac-rut"]'), '76.354.771-1');
setValor(form.querySelector('input[name="fac-razon"]'), 'Repuestos del Sur SpA');
setValor(form.querySelector('input[name="fac-giro"]'), 'Venta de repuestos');
setValor(form.querySelector('input[name="fac-direccion"]'), 'Av. Matta 1234');
setValor(form.querySelector('input[name="fac-comuna"]'), 'Santiago');
setValor(form.querySelector('select[name="fac-region"]'), 'Metropolitana de Santiago');
await enviar(form);
await esperar(() => text().includes('revisa el dígito verificador'));
const facRut = form.querySelector('input[name="fac-rut"]');
check('checkout: un RUT de factura inválido se avisa en el campo (accesible) sin crear el pedido', facRut.getAttribute('aria-invalid') === 'true' && document.getElementById(facRut.getAttribute('aria-describedby'))?.textContent.includes('dígito verificador') && document.activeElement === facRut);
check('checkout: el RUT inválido no crea pedido', !(await mongoose.connection.collection('pedidos').findOne({ 'cliente.email': 'pedro@correo.cl' })));
setValor(facRut, '76.354.771-K');
await enviar(form);
await esperar(async () => false, 800);
const pedido = await mongoose.connection.collection('pedidos').findOne({ 'cliente.email': 'pedro@correo.cl' });
check('checkout: guarda los datos de factura con el RUT normalizado', pedido?.factura?.rut === '76354771-K' && pedido.factura.razonSocial === 'Repuestos del Sur SpA', JSON.stringify(pedido?.factura));
check('checkout: crea el pedido por cotizar con los datos y el despacho', pedido?.total === 68000 && pedido.despacho.region === 'La Araucanía' && pedido.despacho.tipo === 'despacho' && pedido.estado === 'por-cotizar' && !pedido.pago.urlPago, JSON.stringify([pedido?.total, pedido?.estado]));
check('checkout: guarda el stock mientras se cotiza', (await stock('motor-baterias-02')) === 3, String(await stock('motor-baterias-02')));
check('checkout: el carro queda vacío', !$$('a[href="/carro"]').some((a) => /Carro: \d/.test(a.getAttribute('aria-label'))));
await esperar(() => text().includes('Estamos cotizando el despacho'));
check('checkout: sin cobro, lleva a la página del pedido que explica la cotización', navegaciones.length === 0 && path().startsWith(`/pedido/${pedido.numero}`) && text().includes('Estamos cotizando el despacho'), path());

// 5. Panel → Pedidos: cotizar el despacho
const { token, numero } = await mongoose.connection.collection('pedidos').findOne({ _id: pedido._id }, { projection: { token: 1, numero: 1 } });
await go('/admin/productos');
await esperar(() => !!document.querySelector('#clave'));
setValor(document.querySelector('#email'), ADMIN.email);
setValor(document.querySelector('#clave'), ADMIN.clave);
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Editar productos'));
await go('/admin/pedidos');
await esperar(() => text().includes(numero));
check('panel: el filtro "Por cotizar" cuenta el pedido', /Por cotizar \(1\)/.test(text()), text().match(/Por cotizar[^A-Z]*/)?.[0]);
await click($$('a').find((a) => a.getAttribute('href') === `/admin/pedidos/${numero}`));
await esperar(() => !!document.querySelector('#cot-costo'));
check('panel: el detalle trae teléfono, RUT y dirección', text().includes('+56 9 8765 4321') && text().includes('12.345.678-5') && text().includes('Los Aromos 123'));
check('panel: un pedido por cotizar muestra el formulario de cotización', text().includes('Cotizar el despacho') && text().includes('Por cotizar'));
await enviar(document.querySelector('#cot-costo').closest('form'));
await esperar(() => text().includes('Revisa los datos de la cotización'));
check('panel: la cotización sin forma de envío avisa el error', text().includes('Escribe la forma de envío'));
setValor(document.querySelector('#cot-costo'), '4990');
setValor(document.querySelector('#cot-forma'), 'Starken a domicilio');
setValor(document.querySelector('#cot-nota'), 'Llega en 2 a 3 días hábiles.');
await sleep(50);
check('panel: muestra el total para el cliente antes de guardar', text().includes('$72.990'));
await enviar(document.querySelector('#cot-costo').closest('form'));
await esperar(() => text().includes('Cotización guardada'));
const cotizado = await mongoose.connection.collection('pedidos').findOne({ numero });
check('panel: la cotización deja el pedido esperando el pago con el total', cotizado.estado === 'pendiente-pago' && cotizado.total === 72990 && cotizado.cotizacion?.forma === 'Starken a domicilio' && !!cotizado.pago.urlPago, JSON.stringify([cotizado.estado, cotizado.total]));
await esperar(() => !!document.querySelector('#texto-correo'));
const enlaceCampo = $$('input').find((i) => i.getAttribute('aria-label') === 'Enlace privado del pedido');
check('panel: muestra el enlace de pago para copiarlo', enlaceCampo?.value.endsWith(`/pedido/${numero}?t=${token}`), enlaceCampo?.value);
check('panel: muestra el texto del correo de la cotización para copiarlo', document.querySelector('#texto-correo').value.includes('$72.990') && text().includes('Tu cotización de despacho está lista'));
check('panel: ofrece mandarlo por WhatsApp', $$('a').some((a) => /Mandar por WhatsApp/.test(a.textContent) && /wa\.me|whatsapp/.test(a.href)));

// 6. El cliente ve el total y paga en "Mercado Pago" (simulado)
await go(`/pedido/${numero}?t=${token}`);
await esperar(() => text().includes('Pagar con Mercado Pago'));
check('pedido: el cliente ve el despacho cotizado y el botón para pagar', text().includes('Starken a domicilio') && text().includes('$4.990') && text().includes('$72.990'));
const vuelta = `http://localhost:3000/pedido/${numero}?t=${token}`;
const r = await fetch(`${API_URL}/v1/pagos/simulado/${numero}`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ vuelta, resultado: 'approved' }) });
const destino = new URL(r.headers.get('location'));
await go(destino.pathname + destino.search);
await esperar(() => text().includes('Pagado'));
check('pedido: al volver, confirma el pago y lo muestra pagado', text().includes('Pagado') && text().includes(numero));
check('pedido: muestra el detalle y la entrega', text().includes('Starken a domicilio') && text().includes('Los Aromos 123, Temuco'));
await go(`/pedido/${numero}?t=${'x'.repeat(32)}`);
await esperar(() => text().includes('No encontramos ese pedido'));
check('pedido: sin el enlace correcto no se ve', text().includes('No encontramos ese pedido'));

// 6b. Panel: despachar con seguimiento
await go('/admin/productos');
await esperar(() => text().includes('Editar productos'));
check('panel: la pestaña Pedidos cuenta 1 por preparar', /Pedidos\s*1/.test(text()));
await go(`/admin/pedidos/${numero}`);
await esperar(() => !!document.querySelector('#estado'));
check('panel: el pedido pagado muestra la factura pendiente y los datos de la empresa', text().includes('Documento pendiente: factura') && text().includes('76.354.771-K') && text().includes('Repuestos del Sur SpA'));
// Sin documento no sale: la API responde 409 con un mensaje claro
setValor(document.querySelector('#estado'), 'despachado');
await sleep(100);
setValor(document.querySelector('#empresa'), 'Starken');
setValor(document.querySelector('#codigo'), 'STK-99887');
await enviar(document.querySelector('#estado').closest('form'));
await esperar(() => text().includes('Falta la factura de este pedido'));
check('panel: no deja despachar sin la factura registrada', text().includes('Falta la factura de este pedido') && (await mongoose.connection.collection('pedidos').findOne({ numero })).estado === 'pagado');
// Registrar la factura emitida en el sistema del local
setValor(document.querySelector('#doc-folio'), '4321');
await enviar(document.querySelector('#doc-folio').closest('form'));
await esperar(() => text().includes('Factura 4321'));
check('panel: registra la factura con su folio y deja de estar pendiente', text().includes('Factura 4321') && !text().includes('Documento pendiente'));
await esperar(() => !!document.querySelector('#estado'));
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

// 8. Tope por línea según el stock (el mismo que acepta la API: topeUnidadesPorLinea)
await productos.updateOne({ slug: 'motor-baterias-03' }, { $set: { stock: 10 } });
await recargar();
await go('/producto/motor-baterias-03');
await esperar(() => !!document.querySelector('#cantidad'));
check('ficha: la cantidad llega hasta la mitad del stock (10 → 5)', document.querySelector('#cantidad').options.length === 5, String(document.querySelector('#cantidad').options.length));
check('ficha: avisa el máximo por pedido y que el despacho se cotiza', text().includes('Máximo 5 por pedido') && text().includes('Despacho: lo cotizamos'));
setValor(document.querySelector('#cantidad'), '5');
await click(boton(/^Agregar al carro$/));
await click(boton(/^Agregar al carro$/));
await go('/carro');
await esperar(() => text().includes('Tu carro'));
const mas = $$('button').find((b) => /Una unidad más/.test(b.getAttribute('aria-label') ?? ''));
check('carro: no pasa del tope por línea', /Cantidad: 5/.test(text()) && mas?.disabled === true && text().includes('Máximo 5 por pedido'), text().match(/Cantidad: \d+/)?.[0]);
check('carro: dice que el despacho se cotiza antes de cobrar', text().includes('Despacho: lo cotizamos'));
await click(boton(/^Vaciar carro$/));

// 9. Con la venta en línea apagada no hay carro
await mongoose.connection.collection('sitio').updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': false } });
await recargar();
await go('/repuestos/baterias');
await esperar(() => $$('article').length > 0);
check('venta apagada: sin botones "Agregar" ni carro', !$$('button').some((b) => /^Agregar al carro/.test(b.getAttribute('aria-label') ?? '')) && !$$('a[href="/carro"]').length);
await mongoose.connection.collection('sitio').updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
