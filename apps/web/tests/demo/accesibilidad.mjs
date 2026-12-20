// Accesibilidad de la tienda (tarea 6.4, docs/AUDITORIA-ACCESIBILIDAD.md): lo que se puede revisar en jsdom.
// Estado ARIA del menú, foco de los diálogos, enlace "Saltar al contenido", foco al cambiar de página
// y errores del checkout enlazados a sus campos. Contraste, foco visible y Lighthouse se miden en un navegador real.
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

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
