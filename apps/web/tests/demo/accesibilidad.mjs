// Accesibilidad de la tienda (tarea 6.4, docs/AUDITORIA-ACCESIBILIDAD.md): lo que se puede revisar en jsdom.
// Estado ARIA del menú, foco de los diálogos, enlace "Saltar al contenido", foco al cambiar de página
// y errores del checkout, contacto, mayoristas y reserva enlazados a sus campos. Contraste, foco visible y Lighthouse se miden en un navegador real.
import { go, $$, click, close, sleep, w, esperar, setValor, enviar, recargar, mongoose } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const tecla = (key, el = document.activeElement ?? document.body, extra = {}) =>
  el.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra }));
const activo = () => document.activeElement;

// ---------- Menú de escritorio (X2) ----------
await go('/');
await esperar(() => $$('header nav button[aria-controls]').length > 0);
const familia = $$('header nav button[aria-controls]')[0];
const submenu = () => document.getElementById(familia.getAttribute('aria-controls'));
check('menú: el botón de familia tiene aria-expanded="false" y aria-controls', familia.getAttribute('aria-expanded') === 'false' && !!submenu());
check('menú: el submenú cerrado es invisible (sus enlaces no reciben el foco)', submenu().className.includes('invisible'));
await click(familia);
check('menú: al abrir, aria-expanded="true" y el submenú se ve', familia.getAttribute('aria-expanded') === 'true' && !/\binvisible\b/.test(submenu().className));
submenu().querySelector('a').focus();
tecla('Escape');
await sleep(50);
check('menú: Escape cierra el submenú y devuelve el foco a su botón', familia.getAttribute('aria-expanded') === 'false' && activo() === familia);

// ---------- Menú móvil (X3, X4) ----------
const hamburguesa = document.querySelector('button[aria-controls="menu-movil"]');
check('menú móvil: la hamburguesa no apaga el anillo de foco (sin focus:outline-none)', !hamburguesa.className.includes('outline-none'));
hamburguesa.focus();
await click(hamburguesa);
const dialogo = () => document.querySelector('[role="dialog"][aria-label="Menú principal"]');
check('menú móvil: se abre como diálogo y aria-expanded="true"', !!dialogo() && hamburguesa.getAttribute('aria-expanded') === 'true');
check('menú móvil: el foco entra al diálogo (botón "Cerrar menú")', dialogo()?.contains(activo()) && activo().getAttribute('aria-label') === 'Cerrar menú');
const enfocables = $$('[role="dialog"][aria-label="Menú principal"] a[href], [role="dialog"][aria-label="Menú principal"] button');
enfocables.at(-1).focus();
tecla('Tab');
check('menú móvil: Tab desde el último vuelve al primero (no sale al fondo)', activo() === enfocables[0]);
tecla('Tab', enfocables[0], { shiftKey: true });
check('menú móvil: Shift+Tab desde el primero va al último', activo() === enfocables.at(-1));
const subMovil = $$('[role="dialog"] button[aria-controls]')[0];
check('menú móvil: los submenús tienen aria-expanded', subMovil?.getAttribute('aria-expanded') === 'false');
await click(subMovil);
check('menú móvil: al abrir un submenú, aria-expanded="true"', subMovil.getAttribute('aria-expanded') === 'true');
tecla('Escape');
await sleep(100);
check('menú móvil: Escape cierra el menú', !dialogo());
check('menú móvil: el foco vuelve a la hamburguesa', activo() === hamburguesa);

// ---------- Estructura común (X7, X16, X9, X17, X19, X23) ----------
const saltar = document.querySelector('a[href="#contenido"]');
const primerEnfocable = document.querySelector('#root a[href], #root button, #root input, #root select');
check('layout: hay un enlace "Saltar al contenido" y es lo primero que recibe el foco', saltar?.textContent.trim() === 'Saltar al contenido' && primerEnfocable === saltar);
const main = document.getElementById('contenido');
check('layout: <main id="contenido"> recibe el foco (tabindex -1)', main?.tagName === 'MAIN' && main.getAttribute('tabindex') === '-1');
await click(saltar);
check('layout: "Saltar al contenido" lleva el foco al <main>', activo() === document.getElementById('contenido'));

document.querySelector('a[href="/contacto"]').focus();
await click(document.querySelector('header nav a[href="/contacto"]'));
await esperar(() => location.pathname === '/contacto' && activo()?.id === 'contenido');
check('navegación: al cambiar de página el foco pasa al <main> nuevo', activo()?.id === 'contenido' && activo().isConnected, activo()?.tagName);
await esperar(() => /Contacto/.test(document.querySelector('[aria-live="polite"].sr-only')?.textContent ?? ''), 1000);
check('navegación: se anuncia el título de la página nueva', /Contacto/.test(document.querySelector('p.sr-only[aria-live="polite"]')?.textContent ?? ''));

const email = document.getElementById('newsletter-email');
check('pie: el correo del newsletter tiene etiqueta (<label for>)', !!email && document.querySelector('label[for="newsletter-email"]')?.textContent.includes('Ofertas'));
check('pie: los títulos del pie son h2 (no h4)', !document.querySelector('footer h4') && $$('footer h2').length >= 3);

const flotante = $$('a[href^="https://wa.me/"]').find((a) => a.getAttribute('aria-label') === 'Escríbenos por WhatsApp');
flotante.focus();
await click(flotante);
const wa = () => document.querySelector('[role="dialog"][aria-labelledby="wa-selector-titulo"]');
check('WhatsApp: se abre la ventana y el foco va al primer número', !!wa() && activo()?.matches('a[data-wa-directo]') && wa().contains(activo()));
const enWa = $$('[aria-labelledby="wa-selector-titulo"] a[href], [aria-labelledby="wa-selector-titulo"] button');
enWa.at(-1).focus();
tecla('Tab');
check('WhatsApp: Tab no sale de la ventana', wa().contains(activo()) && activo() === enWa[0]);
tecla('Escape');
await esperar(() => !wa(), 1000);
check('WhatsApp: Escape cierra y el foco vuelve al enlace de origen', !wa() && activo() === flotante);

// ---------- Carro y checkout (X5, X6, X11, X20, X24) ----------
await mongoose.connection.collection('sitio').updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
await recargar();
await go('/repuestos/frenos');
await esperar(() => $$('button').filter((b) => /^Agregar al carro: /.test(b.getAttribute('aria-label') ?? '')).length >= 2);
for (const b of $$('button').filter((b) => /^Agregar al carro: /.test(b.getAttribute('aria-label') ?? '')).slice(0, 2)) await click(b);
await go('/carro');
await esperar(() => $$('main li').length === 2);
check('carro: la foto que repite el enlace queda fuera del foco (tabindex -1, aria-hidden)', $$('main li a[aria-hidden="true"][tabindex="-1"]').length === 2);
check('carro: la cantidad es texto con etiqueta sr-only (sin aria-label en un span)', !document.querySelector('main span[aria-label="Cantidad"]') && /Cantidad: \d/.test(document.querySelector('main li').textContent));
const vivo = document.querySelector('main [aria-live="polite"]');
await click($$('main button').find((b) => /^Una unidad más de /.test(b.getAttribute('aria-label') ?? '')));
check('carro: sumar una unidad se anuncia en una región aria-live', /: 2 unidades\. Subtotal \$/.test(vivo?.textContent ?? ''), vivo?.textContent);
const quitar = $$('main button').find((b) => /^Quitar /.test(b.getAttribute('aria-label') ?? ''));
quitar.focus();
await click(quitar);
await sleep(50);
check('carro: al quitar una línea el foco pasa a la siguiente (no se pierde)', $$('main li').length === 1 && activo()?.matches('main li a[data-nombre]'), activo()?.outerHTML.slice(0, 80));
check('carro: quitar se anuncia', /quitado del carro/.test(vivo.textContent));

await go('/checkout');
await esperar(() => !!document.querySelector('main form input[name="nombre"]'));
const form = document.querySelector('main form');
check('checkout: los enlaces a términos avisan que abren otra pestaña', $$('main form a[target="_blank"]').every((a) => a.textContent.includes('(abre en otra pestaña)')));
check('checkout: las opciones de entrega muestran el foco del radio (has-[:focus-visible])', $$('main fieldset label').some((l) => l.className.includes('has-[:focus-visible]:outline')));
form.noValidate = true;
setValor(form.querySelector('[name="nombre"]'), '');
setValor(form.querySelector('[name="email"]'), 'no-es-correo');
setValor(form.querySelector('[name="telefono"]'), '+56 9 1234 5678');
const pagar = form.querySelector('button[type="submit"]');
pagar.focus();
await enviar(form);
await esperar(() => !!form.querySelector('[aria-invalid="true"]'), 5000);
const invalidos = $$('main form [aria-invalid="true"]');
check('checkout con error: los campos con error tienen aria-invalid', invalidos.length >= 1, String(invalidos.length));
check('checkout con error: aria-describedby apunta al mensaje de cada campo', invalidos.length > 0 && invalidos.every((el) => {
  const m = document.getElementById(el.getAttribute('aria-describedby'));
  return !!m && m.textContent.trim().length > 0 && !el.closest('label').contains(m);
}));
check('checkout con error: el foco va al primer campo con error', activo() === invalidos[0], activo()?.outerHTML.slice(0, 80));
check('checkout: el botón de pagar usa aria-disabled en vez de disabled', !pagar.hasAttribute('disabled') && pagar.hasAttribute('aria-disabled'));

// ---------- Inicio y catálogo (X8, X12, X13, X17, X18, X19, X25) ----------
await go('/');
await esperar(() => !!document.querySelector('form#buscador'));
check('buscador por moto: los select toman el nombre de su texto visible (sin aria-label)', $$('form#buscador select').every((sel) => !sel.hasAttribute('aria-label') && sel.closest('label')?.textContent.trim().length > 0));
check('testimonios: las estrellas son role="img" con su texto', $$('[aria-label="5 de 5 estrellas"]').every((el) => el.getAttribute('role') === 'img'));
const pausaMarcas = $$('button[aria-label="Pausar carrusel de marcas"]')[0];
check('marcas: hay un botón para pausar el carrusel (aria-pressed)', pausaMarcas?.getAttribute('aria-pressed') === 'false');
await click(pausaMarcas);
check('marcas: al pulsarlo el carrusel queda detenido', pausaMarcas.getAttribute('aria-pressed') === 'true' && !!pausaMarcas.closest('div').parentElement.querySelector('.animate-marcas[data-pausado]'));
check('botón flotante de WhatsApp: icono negro sobre verde', document.querySelector('a[aria-label="Escríbenos por WhatsApp"]')?.className.includes('text-black'));

await go('/repuestos');
await esperar(() => $$('article').length > 0);
const filtros = $$('main button').find((b) => /Filtros y orden/.test(b.textContent));
check('catálogo: "Filtros y orden" tiene aria-expanded y aria-controls', filtros?.getAttribute('aria-expanded') === 'false' && filtros.getAttribute('aria-controls') === 'filtros-catalogo');
const h2Productos = document.querySelector('main h2.sr-only');
check('catálogo: hay un h2 antes de las tarjetas (h3)', !!h2Productos && Boolean(h2Productos.compareDocumentPosition(document.querySelector('article h3')) === w.Node.DOCUMENT_POSITION_FOLLOWING));
filtros.focus();
await click(filtros);
const panelFiltros = document.getElementById('filtros-catalogo');
check('filtros en celular: se abren como diálogo y aria-expanded="true"', panelFiltros.getAttribute('role') === 'dialog' && filtros.getAttribute('aria-expanded') === 'true');
check('filtros en celular: el foco va al buscador', activo()?.id === 'catalogo-buscar');
tecla('Escape');
await sleep(100);
check('filtros en celular: Escape cierra y el foco vuelve a "Filtros y orden"', filtros.getAttribute('aria-expanded') === 'false' && !panelFiltros.hasAttribute('role') && activo() === filtros);

// ---------- Formularios y motos (X6, X10, X12, X14, X21) ----------
// Errores del servidor enlazados a su campo: aria-invalid, aria-describedby a un mensaje con texto y fuera del <label>
const erroresEnlazados = (raiz) => {
  const invalidos = [...raiz.querySelectorAll('[aria-invalid="true"]')];
  return invalidos.length > 0 && invalidos.every((el) => {
    const m = document.getElementById(el.getAttribute('aria-describedby'));
    return !!m && m.textContent.trim().length > 0 && !el.closest('label')?.contains(m);
  });
};

await go('/contacto');
await esperar(() => !!document.getElementById('contacto-nombre'));
const formC = document.getElementById('contacto-nombre').closest('form');
check('contacto: "Racing Spirit" ya no usa text-marca/60 (contraste) y es decorativo', !!$$('span').find((e) => e.textContent === 'Racing Spirit' && !e.className.includes('text-marca/60') && e.closest('[aria-hidden="true"]')));
check('contacto: los campos usan el borde común (borde-campo)', $$('#contacto-nombre, #contacto-email, #contacto-motivo, #contacto-mensaje').every((el) => el.className.includes('borde-campo')));
formC.noValidate = true;
setValor(document.getElementById('contacto-email'), 'no-es-correo');
const enviarC = formC.querySelector('button[type="submit"]');
enviarC.focus();
await enviar(formC);
await esperar(() => !!formC.querySelector('[aria-invalid="true"]'), 5000);
check('contacto con error: aria-invalid y aria-describedby al mensaje de cada campo', erroresEnlazados(formC));
check('contacto con error: el foco va al primer campo con error', activo() === formC.querySelector('[aria-invalid="true"]'), activo()?.outerHTML.slice(0, 80));
check('contacto: el botón de enviar usa aria-disabled en vez de disabled', !enviarC.hasAttribute('disabled') && enviarC.hasAttribute('aria-disabled'));
setValor(document.getElementById('contacto-nombre'), 'Ana Pérez');
setValor(document.getElementById('contacto-email'), 'ana@correo.cl');
setValor(document.getElementById('contacto-motivo'), 'ventas');
setValor(document.getElementById('contacto-mensaje'), 'Necesito una cotización');
enviarC.focus();
await enviar(formC);
await esperar(() => !!document.getElementById('contacto-enviado'), 5000);
check('contacto enviado: el foco pasa al título del aviso (no se pierde en <body>)', activo()?.id === 'contacto-enviado', activo()?.outerHTML.slice(0, 80));
await click($$('main button').find((b) => b.textContent.trim() === 'Escribir otro mensaje'));
check('contacto: "Escribir otro mensaje" lleva el foco al primer campo', activo()?.id === 'contacto-nombre', activo()?.outerHTML.slice(0, 80));

await go('/mayoristas');
await esperar(() => !!document.getElementById('mayorista-razon'));
const formM = document.getElementById('mayorista-razon').closest('form');
const intereses = $$('main fieldset button');
check('mayoristas: los intereses informan su estado (aria-pressed="false")', intereses.length > 0 && intereses.every((b) => b.getAttribute('aria-pressed') === 'false'));
await click(intereses[0]);
check('mayoristas: al elegir un interés, aria-pressed="true"', intereses[0].getAttribute('aria-pressed') === 'true');
formM.noValidate = true;
const enviarM = formM.querySelector('button[type="submit"]');
enviarM.focus();
await enviar(formM);
await esperar(() => !!formM.querySelector('[aria-invalid="true"]'), 5000);
check('mayoristas con error: aria-invalid y aria-describedby al mensaje de cada campo', erroresEnlazados(formM));
check('mayoristas con error: el foco va al primer campo con error', activo() === document.getElementById('mayorista-razon'), activo()?.outerHTML.slice(0, 80));
check('mayoristas: los mensajes de error miden text-xs (no 11 px)', $$('[id^="mayorista-error-"]').length > 0 && $$('[id^="mayorista-error-"]').every((e) => e.className.includes('text-xs')));
check('mayoristas: el botón de enviar usa aria-disabled en vez de disabled', !enviarM.hasAttribute('disabled') && enviarM.hasAttribute('aria-disabled'));
for (const [n, v] of [['razon', 'Taller Los Andes SpA'], ['rut', '76.123.456-7'], ['tipo', 'Taller mecánico'], ['contacto', 'Ana Pérez'], ['ciudad', 'Concepción'], ['email', 'compras@taller.cl'], ['telefono', '+56 9 1234 5678']]) setValor(formM.querySelector(`[name="${n}"]`), v);
enviarM.focus();
await enviar(formM);
await esperar(() => !!document.getElementById('mayorista-enviada'), 5000);
check('mayoristas enviado: el foco pasa al título del aviso', activo()?.id === 'mayorista-enviada', activo()?.outerHTML.slice(0, 80));
await click($$('main button').find((b) => b.textContent.trim() === 'Enviar otra solicitud'));
check('mayoristas: "Enviar otra solicitud" lleva el foco al primer campo', activo()?.id === 'mayorista-razon', activo()?.outerHTML.slice(0, 80));

await go('/motos');
await esperar(() => $$('main [aria-label="Tipo de moto"] button').length > 1);
const tipos = $$('main [aria-label="Tipo de moto"] button');
check('motos: los tipos informan su estado (aria-pressed)', tipos[0].getAttribute('aria-pressed') === 'true' && tipos.slice(1).every((b) => b.getAttribute('aria-pressed') === 'false'));
await click(tipos[1]);
check('motos: al elegir un tipo cambia aria-pressed', tipos[0].getAttribute('aria-pressed') === 'false' && tipos[1].getAttribute('aria-pressed') === 'true');

// Las motos de la semilla traen una sola foto: se le cargan tres a una para probar la galería
await mongoose.connection.collection('motos').updateOne({ slug: 'motorrad-r150-azul' }, { $set: { imagenes: ['/img/motos/moto-08-1200.webp', '/img/motos/moto-09-1200.webp', '/img/motos/moto-10-1200.webp'] } });
await recargar();
await go('/motos/motorrad-r150-azul');
await esperar(() => !!document.getElementById('boton-reservar'));
check('ficha moto: la galería tiene miniaturas', $$('main [aria-label="Fotos de la moto"] button').length === 3);
const miniaturas = $$('main [aria-label="Fotos de la moto"] button');
check('ficha moto: las miniaturas son botones con aria-pressed (sin role=tab)', !document.querySelector('main [role="tablist"], main [role="tab"]') && (miniaturas.length === 0 || miniaturas[0].getAttribute('aria-pressed') === 'true'));
if (miniaturas.length > 1) {
  await click(miniaturas[1]);
  check('ficha moto: la foto grande dice cuál es ("foto 2 de N")', !!document.querySelector(`main img[alt$="foto 2 de ${miniaturas.length}"]`) && miniaturas[1].getAttribute('aria-pressed') === 'true');
}
const reservar = document.getElementById('boton-reservar');
reservar.focus();
await click(reservar);
await esperar(() => activo()?.id === 'rm-nombre', 1000);
check('reserva: al abrir, el foco va al primer campo', activo()?.id === 'rm-nombre', activo()?.outerHTML.slice(0, 80));
let formR = document.querySelector('#reserva form');
formR.noValidate = true;
const enviarR = formR.querySelector('button[type="submit"]');
enviarR.focus();
await enviar(formR);
await esperar(() => !!formR.querySelector('[aria-invalid="true"]'), 5000);
check('reserva con error: aria-invalid y aria-describedby al mensaje de cada campo', erroresEnlazados(formR));
check('reserva con error: el foco va al primer campo con error', activo()?.id === 'rm-nombre', activo()?.outerHTML.slice(0, 80));
check('reserva: el botón de enviar usa aria-disabled y su hover no aclara el rojo', !enviarR.hasAttribute('disabled') && enviarR.hasAttribute('aria-disabled') && !enviarR.className.includes('hover:bg-marca-claro'));
await click(document.querySelector('button[aria-label="Cerrar reserva"]'));
check('reserva: al cerrar, el foco vuelve a "Reservar"', !document.getElementById('reserva') && activo() === document.getElementById('boton-reservar'), activo()?.outerHTML.slice(0, 80));
await click(document.getElementById('boton-reservar'));
formR = document.querySelector('#reserva form');
formR.noValidate = true;
setValor(document.getElementById('rm-nombre'), 'Ana Pérez');
setValor(document.getElementById('rm-tel'), '+56 9 1234 5678');
formR.querySelector('button[type="submit"]').focus();
await enviar(formR);
await esperar(() => /Reserva enviada/.test(document.getElementById('reserva-titulo')?.textContent ?? ''), 5000);
check('reserva enviada: el foco pasa al título de la confirmación', activo()?.id === 'reserva-titulo', activo()?.outerHTML.slice(0, 80));

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
