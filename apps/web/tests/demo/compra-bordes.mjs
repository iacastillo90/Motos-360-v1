// Bordes de la compra: tope por producto al agregar, la espera mientras abre Mercado Pago, la vuelta sin haber
// pagado, y la portada y la ficha cuando no hay ofertas, motos ni productos relacionados.
import { go, text, $$, click, path, close, sleep, esperar, setValor, enviar, recargar, mongoose } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const col = (n) => mongoose.connection.collection(n);
const SLUG = 'motor-baterias-02';

await col('productos').updateOne({ slug: SLUG }, { $set: { stock: 3 } });
await col('sitio').updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
await recargar();

// 1. La ficha avisa lo que de verdad quedó en el carro
await go(`/producto/${SLUG}`);
await esperar(() => !!document.querySelector('#cantidad'));
setValor(document.querySelector('#cantidad'), '2');
await click(boton(/^Agregar al carro$/));
check('ficha: avisa las 2 unidades', /2 × .* quedaron en tu carro/.test(text()));
await click(boton(/^Agregar al carro$/));
check('ficha: si solo cabe 1 más, lo dice', text().includes('Agregamos 1 de 2'), text().match(/Agregamos[^.]*/)?.[0]);
await click(boton(/^Agregar al carro$/));
check('ficha: si no cabe ninguna, no dice que se agregó', text().includes('No se agregó') && text().includes('Ya tienes 3'));
const relacionado = $$('article h3 a')[0];
await click(relacionado);
await esperar(() => path() !== `/producto/${SLUG}`);
check('ficha: al pasar a un relacionado la cantidad vuelve a 1', document.querySelector('#cantidad')?.value === '1', document.querySelector('#cantidad')?.value);

// 2. Mientras abre Mercado Pago no dice "carro vacío" (jsdom no navega: la página queda como en una conexión lenta)
await go('/checkout');
await esperar(() => !!document.querySelector('input[name="nombre"]'));
const form = document.querySelector('input[name="nombre"]').closest('form');
setValor(form.querySelector('input[name="nombre"]'), 'Ana Soto');
setValor(form.querySelector('input[name="email"]'), 'ana@correo.cl');
setValor(form.querySelector('input[name="telefono"]'), '+56 9 8765 4321');
form.querySelector('input[name="terminos"]').checked = true;
await enviar(form);
await esperar(() => text().includes('Te estamos llevando a Mercado Pago'));
const pedido = await col('pedidos').findOne({ 'cliente.email': 'ana@correo.cl' });
check('checkout: explica que va a Mercado Pago, con el enlace por si no abre', text().includes('Te estamos llevando a Mercado Pago') && !text().includes('Tu carro está vacío') && $$('a').some((a) => a.getAttribute('href') === pedido?.pago?.urlPago) && document.activeElement?.tagName === 'H1');

// 3. Vuelta de Mercado Pago sin haber pagado: manda payment_id=null (el texto)
const base = `/pedido/${pedido.numero}?t=${pedido.token}`;
await go(`${base}&collection_id=null&collection_status=null&payment_id=null&status=null`);
await esperar(() => text().includes('Pagar con Mercado Pago'));
check('pedido: volver sin pagar muestra el pedido y permite pagar', text().includes(pedido.numero) && text().includes('El pago no se completó') && text().includes('Pagar con Mercado Pago') && !text().includes('No encontramos'));
check('pedido: el plazo dice el día y la hora', /Guardamos tus productos hasta el \d+ de [a-z]+ a las \d\d:\d\d\.(?!\.)/.test(text()), text().match(/Guardamos[^.]*/)?.[0]);
await go(`${base}&payment_id=999999999&status=pending`);
await esperar(() => text().includes('Pagar con Mercado Pago'));
await sleep(200);
check('pedido: si el pago no se puede confirmar, igual muestra el pedido', text().includes(pedido.numero) && !text().includes('No encontramos'));

// 4. Portada sin ofertas ni motos, y ficha sin relacionados
await go('/');
await esperar(() => text().includes('Ofertas de la'));
check('portada: con ofertas muestra la sección', text().includes('Ofertas de la') && text().includes('Motos para cada'));
// Solo queda un producto a la vista, sin oferta, y ninguna moto
await col('productos').updateMany({ slug: { $ne: SLUG } }, { $set: { oculto: true } });
await col('productos').updateOne({ slug: SLUG }, { $unset: { precioOferta: 1 } });
await col('motos').updateMany({}, { $set: { oculto: true } });
await recargar();
await go('/nosotros');
await go('/');
await esperar(() => text().includes('0 modelos'));
check('portada: sin ofertas ni motos no quedan títulos vacíos', text().includes('0 modelos') && !text().includes('Ofertas de la') && !text().includes('Terminan en') && !text().includes('Motos para cada'));
check('portada: un solo producto se dice en singular', /1 producto(?!s)/.test(text()));
await go(`/producto/${SLUG}`);
await esperar(() => !!document.querySelector('h1'));
check('ficha: sin relacionados no muestra la sección', text().includes('YTX5L') && !text().includes('También te puede'));

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
