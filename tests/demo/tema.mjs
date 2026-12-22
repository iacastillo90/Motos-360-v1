// Modo claro y oscuro: claro por defecto, botón del menú, elección guardada, panel siempre oscuro y
// public/tema.js (que corre antes de pintar) con la misma regla que src/lib/tema.ts.
import { readFileSync } from 'fs';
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
check('el menú tiene un solo botón de modo, apagado', $$('header button[role="switch"]').length === 1 && boton()?.getAttribute('aria-checked') === 'false');
check('en claro el pie sigue oscuro, con el logo para fondo oscuro', !!document.querySelector('footer.zona-oscura') && /fondo-oscuro/.test(emblema('footer') ?? ''), emblema('footer'));
await go('/nosotros');
await hasta(() => !!emblema('main'));
check('en claro Nosotros usa el logo para fondo claro', /fondo-claro/.test(emblema('main') ?? ''), emblema('main'));

await click(boton());
check('al tocarlo pasa a oscuro y queda guardado', oscuro() && w.localStorage.getItem(CLAVE) === 'oscuro' && boton().getAttribute('aria-checked') === 'true');
check('en oscuro Nosotros usa el logo para fondo oscuro', /fondo-oscuro/.test(emblema('main') ?? ''), emblema('main'));
await go('/contacto');
check('el modo se mantiene al cambiar de página', oscuro() && boton()?.getAttribute('aria-checked') === 'true');
await click(boton());
check('al tocarlo de nuevo vuelve a claro', !oscuro() && w.localStorage.getItem(CLAVE) === 'claro');

await go('/admin');
check('el panel va en oscuro aunque la tienda esté en claro', (await hasta(oscuro)) && w.localStorage.getItem(CLAVE) === 'claro');
await go('/');
check('al volver del panel la tienda sigue en claro', (await hasta(() => !oscuro() && !!boton())));

w.localStorage.setItem(CLAVE, 'oscuro');
w.dispatchEvent(new w.StorageEvent('storage', { key: CLAVE }));
await sleep(50);
check('si se cambia en otra pestaña, esta también cambia', oscuro() && boton().getAttribute('aria-checked') === 'true');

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
