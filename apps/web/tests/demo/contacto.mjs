// Botones de cotizar, WhatsApp, llamar y correo: todos usan los números y datos que el dueño
// configura en el panel → Sitio (nada escrito en el código). Se cambian los datos del sitio por
// unos de prueba y se recorren las páginas públicas revisando cada enlace.
import { go, text, $$, click, close, w, esperar, recargar, mongoose } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

const sitio = mongoose.connection.collection('sitio');
const original = (await sitio.findOne({ _id: 'principal' })).contenido;
const PRUEBA = {
  nombre: 'Tienda de Prueba',
  whatsapps: [
    { numero: '56911112222', texto: '+56 9 1111 2222' },
    { numero: '56933334444', texto: '+56 9 3333 4444' },
  ],
  telefono: '+56255556666',
  telefonoTexto: '+56 2 5555 6666',
  email: 'prueba@ejemplo.cl',
};
await sitio.updateOne({ _id: 'principal' }, {
  $set: {
    'contenido.marca.nombre': PRUEBA.nombre,
    'contenido.contacto.whatsapps': PRUEBA.whatsapps,
    'contenido.contacto.telefono': PRUEBA.telefono,
    'contenido.contacto.telefonoTexto': PRUEBA.telefonoTexto,
    'contenido.contacto.email': PRUEBA.email,
    // La venta en línea sigue apagada: las fichas solo cotizan por WhatsApp
    'contenido.tienda.ventaEnLinea': false,
  },
});
await recargar();
await esperar(() => !document.querySelector('[aria-busy="true"]') && document.querySelector('main'), 10000);

// Números del contenido por defecto (seed): no deben aparecer en ningún enlace ni texto
const numerosViejos = [
  ...original.contacto.whatsapps.flatMap((x) => [x.numero, x.texto]),
  original.contacto.telefono, original.contacto.telefonoTexto, original.contacto.email,
];
const NUMEROS_WA = PRUEBA.whatsapps.map((x) => x.numero);
const TELEFONOS = [PRUEBA.telefono, ...NUMEROS_WA.map((n) => `+${n}`)];

const enlaces = (prefijo) => $$(`a[href^="${prefijo}"]`).map((a) => a.getAttribute('href'));
const numeroWa = (href) => new URL(href).pathname.slice(1);
const mensajeWa = (href) => new URL(href).searchParams.get('text') ?? '';

/** Revisa todos los enlaces de contacto de la página abierta. */
function revisarPagina(ruta) {
  const wa = enlaces('https://wa.me/');
  const tel = enlaces('tel:');
  const mail = enlaces('mailto:');
  check(`${ruta}: hay al menos un enlace de WhatsApp`, wa.length > 0);
  const waMal = wa.filter((h) => !NUMEROS_WA.includes(numeroWa(h)));
  check(`${ruta}: todos los WhatsApp usan un número del panel`, waMal.length === 0, waMal.join(' | '));
  const telMal = tel.filter((h) => !TELEFONOS.includes(h.slice(4)));
  check(`${ruta}: todos los "llamar" usan un teléfono del panel`, telMal.length === 0, telMal.join(' | '));
  const mailMal = mail.filter((h) => h !== `mailto:${PRUEBA.email}`);
  check(`${ruta}: todos los correos usan el del panel`, mailMal.length === 0, mailMal.join(' | '));
  const html = document.body.innerHTML;
  const viejos = numerosViejos.filter((n) => html.includes(n));
  check(`${ruta}: no quedan números del contenido por defecto`, viejos.length === 0, viejos.join(', '));
  const saludoMal = wa.map(mensajeWa).filter((m) => /^Hola/.test(m) && !m.startsWith(`Hola ${PRUEBA.nombre}`));
  check(`${ruta}: los mensajes saludan con el nombre del panel`, saludoMal.length === 0, saludoMal.join(' | '));
  return { wa, tel };
}

// 1. Inicio: barra superior, tarjetas de motos, mayoristas, "¿tienes el repuesto en mano?", pie y botón flotante
await go('/');
await esperar(() => $$('a[href^="https://wa.me/"]').length > 3);
const inicio = revisarPagina('inicio');
check('inicio: "Llamar al local" usa el teléfono del panel', inicio.tel.includes(`tel:${PRUEBA.telefono}`), inicio.tel.join(' | '));
check('inicio: el pie ofrece llamar a cada WhatsApp', NUMEROS_WA.every((n) => inicio.tel.includes(`tel:+${n}`)));
check('inicio: el botón flotante usa el primer WhatsApp', $$('a[aria-label="Escríbenos por WhatsApp"]').some((a) => numeroWa(a.href) === NUMEROS_WA[0]));
check('inicio: muestra los números del panel', text().includes(PRUEBA.whatsapps[0].texto) && text().includes(PRUEBA.telefonoTexto));
const tarjetaMoto = $$('article').find((a) => a.querySelector('a[href^="/motos/"]') && a.querySelector('a[href^="https://wa.me/"]'));
if (tarjetaMoto) {
  const nombre = tarjetaMoto.querySelector('h3').textContent.trim();
  check('inicio: la tarjeta de moto nombra la moto en el mensaje', mensajeWa(tarjetaMoto.querySelector('a[href^="https://wa.me/"]').href).includes(nombre), nombre);
} else check('inicio: hay tarjetas de motos con cotizar', false);

// 2. Catálogo: cada tarjeta cotiza nombrando su producto
await go('/repuestos/baterias');
await esperar(() => $$('article').length > 0);
revisarPagina('catálogo');
const cotizar = $$('a[aria-label^="Cotizar por WhatsApp: "]');
check('catálogo: las tarjetas tienen "Cotizar"', cotizar.length > 0);
check('catálogo: cada "Cotizar" nombra su producto', cotizar.length > 0 && cotizar.every((a) => mensajeWa(a.href).includes(`"${a.getAttribute('aria-label').replace('Cotizar por WhatsApp: ', '')}"`)));
check('catálogo: sin venta en línea no hay "Agregar"', !$$('button').some((b) => /^Agregar al carro/.test(b.getAttribute('aria-label') ?? '')));

// 3. Ficha de producto: cotizar y "¿le sirve a mi moto?" nombran el producto y su SKU
const producto = await mongoose.connection.collection('productos').findOne({ slug: 'motor-baterias-01' });
await go('/producto/motor-baterias-01');
await esperar(() => text().includes('Cotizar por WhatsApp'));
const ficha = revisarPagina('ficha de producto');
const mensajesFicha = ficha.wa.map(mensajeWa).filter((m) => m.includes(producto.nombre));
check('ficha: "Cotizar" y "¿Le sirve?" nombran el producto', mensajesFicha.length >= 2, ficha.wa.map(mensajeWa).join(' | '));
check('ficha: el mensaje de cotizar trae el SKU', mensajesFicha.some((m) => /quiero cotizar/.test(m) && m.includes(producto.sku ?? producto.slug.toUpperCase())), mensajesFicha.join(' | '));
check('ficha: sin venta en línea no se puede agregar al carro', !text().includes('Agregar al carro'));

// El selector deja elegir entre los WhatsApp del panel y conserva el mensaje del producto
await click($$('a[href^="https://wa.me/"]').find((a) => /Cotizar por WhatsApp/.test(a.textContent)));
const dialogo = document.querySelector('[role="dialog"]');
check('selector: se abre al tocar "Cotizar"', !!dialogo);
const opciones = dialogo ? [...dialogo.querySelectorAll('a[href^="https://wa.me/"]')] : [];
check('selector: ofrece cada WhatsApp del panel', opciones.length === 2 && opciones.map((a) => numeroWa(a.href)).join() === NUMEROS_WA.join(), opciones.map((a) => a.href).join(' | '));
check('selector: cada número lleva el mensaje del producto', opciones.length > 0 && opciones.every((a) => mensajeWa(a.href).includes(producto.nombre)));
check('selector: muestra el texto de cada número', PRUEBA.whatsapps.every((x) => dialogo?.textContent.includes(x.texto)));
document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));

// 4. Motos: listado y ficha
await go('/motos');
await esperar(() => $$('article').length > 0);
revisarPagina('motos');
await go('/motos/motorrad-zx250r');
await esperar(() => text().includes('Cotizar por WhatsApp'));
const moto = await mongoose.connection.collection('motos').findOne({ slug: 'motorrad-zx250r' });
const fichaMoto = revisarPagina('ficha de moto');
check('ficha de moto: el mensaje nombra la moto', fichaMoto.wa.map(mensajeWa).some((m) => m.includes(moto?.nombre ?? '¿?')), fichaMoto.wa.map(mensajeWa).join(' | '));

// 5. Mayoristas, contacto y carro (venta apagada)
await go('/mayoristas');
revisarPagina('mayoristas');
await go('/contacto');
const contacto = revisarPagina('contacto');
check('contacto: botón para llamar al teléfono del panel', contacto.tel.includes(`tel:${PRUEBA.telefono}`) && text().includes(`Llamar al ${PRUEBA.telefonoTexto}`));
check('contacto: la tarjeta de WhatsApp lista los números del panel', PRUEBA.whatsapps.every((x) => text().includes(x.texto)));
check('contacto: el correo es el del panel', enlaces('mailto:').includes(`mailto:${PRUEBA.email}`));
// El mapa de Google se carga solo al pulsar "Ver mapa" (decisión del dueño): luego sale del panel
await click($$('button').find((b) => b.textContent.startsWith('Ver mapa')));
check('contacto: el mapa sale del panel', document.querySelector('iframe[title^="Ubicación"]')?.getAttribute('src') === original.contacto.mapsEmbed);
await go('/carro');
revisarPagina('carro sin venta en línea');

// Deja el contenido como estaba
await sitio.updateOne({ _id: 'principal' }, { $set: { contenido: original } });

console.log(`${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
