// Modo claro y oscuro: claro por defecto, botón del menú, elección guardada, panel siempre oscuro y
// public/tema.js (que corre antes de pintar) con la misma regla que src/lib/tema.ts.
import { existsSync, readFileSync } from 'fs';
import { JSDOM } from 'jsdom';
import { $$, click, close, go, sleep, w } from './harness.mjs';

let ok = 0, fail = 0;
const check = (n, c, extra = '') => { if (c) { ok++; console.log('OK  ', n); } else { fail++; console.log('FAIL', n, extra); } };
/** El panel se descarga aparte: el cambio de página puede tardar más que la pausa de go(). */
const hasta = async (cond) => { for (let i = 0; i < 100 && !cond(); i++) await sleep(50); return cond(); };
const CLAVE = 'motos360:tema';
const html = document.documentElement;
const oscuro = () => html.classList.contains('dark');
const boton = () => document.querySelector('header button[role="switch"][aria-label="Modo oscuro"]');
const emblema = (zona) => $$(`${zona} img`).map((i) => i.getAttribute('src')).find((s) => s.includes('emblema'));

await go('/');
check('sin elección: la tienda abre en claro', !oscuro());
check('el menú tiene un solo botón de modo, apagado', await hasta(() => $$('header button[role="switch"]').length === 1 && boton()?.getAttribute('aria-checked') === 'false'));
check('en claro el pie sigue oscuro, con el logo para fondo oscuro', !!document.querySelector('footer.zona-oscura') && /fondo-oscuro/.test(emblema('footer') ?? ''), emblema('footer'));
check('familias del inicio: el degradado sobre la foto es solo del modo oscuro (en claro la lavaría)', $$('[data-velo]').length === 6 && $$('[data-velo]').every((e) => e.classList.contains('hidden') && e.classList.contains('dark:block')));
const fotosBento = $$('img.bento-img');
const delModo = (clase) => fotosBento.filter((i) => i.classList.contains(clase));
check('familias del inicio: cada tarjeta trae una foto para claro y otra, recortada aparte, para oscuro', delModo('dark:hidden').length === 6 && delModo('dark:block').length === 6 && delModo('dark:block').every((i) => /-oscuro/.test(i.getAttribute('src')) && i.classList.contains('hidden')) && delModo('dark:hidden').every((i) => !/-oscuro/.test(i.getAttribute('src'))));
check('familias del inicio: el degradado va detrás de la foto, no encima', $$('[data-velo]').every((v) => [...v.parentElement.querySelectorAll('img.bento-img')].every((i) => v.compareDocumentPosition(i) & 4)));
check('familias del inicio: existen todos los archivos de las fotos', fotosBento.flatMap((i) => [i.getAttribute('src'), ...i.getAttribute('srcset').split(', ').map((x) => x.split(' ')[0])]).every((r) => existsSync(new URL(`../../public${r}`, import.meta.url))));
await go('/nosotros');
check('en claro Nosotros usa el logo para fondo claro', await hasta(() => /fondo-claro/.test(emblema('main') ?? '')), emblema('main'));

await click(boton());
check('al tocarlo pasa a oscuro y queda guardado', await hasta(() => oscuro() && w.localStorage.getItem(CLAVE) === 'oscuro' && boton().getAttribute('aria-checked') === 'true'));
check('en oscuro Nosotros usa el logo para fondo oscuro', await hasta(() => /fondo-oscuro/.test(emblema('main') ?? '')), emblema('main'));
await go('/contacto');
check('el modo se mantiene al cambiar de página', await hasta(() => /Contacta con/i.test(document.querySelector('main')?.textContent ?? '') && oscuro() && boton()?.getAttribute('aria-checked') === 'true'));
await click(boton());
check('al tocarlo de nuevo vuelve a claro', (await hasta(() => !oscuro())) && w.localStorage.getItem(CLAVE) === 'claro');

await go('/admin');
check('el panel va en oscuro aunque la tienda esté en claro', (await hasta(oscuro)) && w.localStorage.getItem(CLAVE) === 'claro');
await go('/');
check('al volver del panel la tienda sigue en claro', (await hasta(() => !oscuro() && !!boton())));

w.localStorage.setItem(CLAVE, 'oscuro');
w.dispatchEvent(new w.StorageEvent('storage', { key: CLAVE }));
check('si se cambia en otra pestaña, esta también cambia', await hasta(() => oscuro() && boton()?.getAttribute('aria-checked') === 'true'));

// --- Antes de que cargue la app ---
const leer = (r) => readFileSync(new URL(`../../${r}`, import.meta.url), 'utf8');
const index = leer('index.html');
const script = leer('public/tema.js');
check('index.html: abre en claro y carga tema.js en el <head>, sin async ni defer', !/<html[^>]*class="[^"]*\bdark\b/.test(index) && /<script src="\/tema\.js\?v=\d+"><\/script>[\s\S]*<\/head>/.test(index));
const abrir = (ruta, guardado) => {
  const d = new JSDOM('<!doctype html><html><head><meta name="theme-color" content="#f5f6f8"></head><body></body></html>', { url: `http://localhost:3000${ruta}`, runScripts: 'outside-only' });
  if (guardado) d.window.localStorage.setItem(CLAVE, guardado);
  d.window.eval(script);
  return d.window.document.documentElement.classList.contains('dark');
};
check('tema.js: claro sin elección o con claro guardado', !abrir('/') && !abrir('/repuestos', 'claro') && !abrir('/', 'otra-cosa'));
check('tema.js: oscuro si se eligió oscuro', abrir('/', 'oscuro'));
check('tema.js: el panel siempre en oscuro', abrir('/admin') && abrir('/admin/pedidos', 'claro') && !abrir('/administracion'));

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
