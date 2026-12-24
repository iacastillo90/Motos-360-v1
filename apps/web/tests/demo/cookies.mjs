// Aviso de cookies (tarea 7.2): nada de analítica antes de aceptar. Revisa que sin elección no se cargue
// la herramienta ni se mande ningún evento, que no haya scripts de terceros, que aceptar y rechazar
// hagan lo que dicen y se guarden, que el aviso no salga en /admin y que el pie lo vuelva a abrir.
import { readFileSync } from 'fs';
import { JSDOM } from 'jsdom';
import { go, $$, click, close, esperar, recargar, llamadas, server, API_URL, sleep } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

// Los mismos módulos que usa la tienda montada en el harness
const analytics = await server.ssrLoadModule('/src/lib/analytics.ts');
const consentimiento = await server.ssrLoadModule('/src/lib/consentimiento.ts');

// Herramienta falsa: cuenta lo que la tienda le pide (la real, Google Analytics, se prueba en analitica.mjs)
const registro = { cargas: 0, eventos: [], detenciones: 0 };
analytics.usarHerramienta({
  cargar: () => { registro.cargas++; },
  evento: (nombre) => { registro.eventos.push(nombre); },
  detener: () => { registro.detenciones++; },
});

const aviso = () => document.querySelector('section[aria-label="Aviso de cookies"]');
const boton = (texto) => aviso() && [...aviso().querySelectorAll('button')].find((b) => b.textContent.trim() === texto);
const guardado = () => JSON.parse(localStorage.getItem('motos360:consentimiento') ?? 'null');
const ORIGEN_TIENDA = location.origin;

// ---------- Sin elección ----------
check('inicio: no hay elección guardada', guardado() === null && consentimiento.eleccionActual() === null);
await go('/admin');
await sleep(300);
check('/admin: el aviso no aparece en el panel', !aviso());

await go('/');
check('inicio: aparece el aviso de cookies', await esperar(() => !!aviso()));
check('aviso: se dibuja fuera de #root (el HTML del build no lo trae)', !document.getElementById('root').contains(aviso()));
check('aviso: es lo primero del <body> (primero con Tab)', document.body.firstElementChild?.contains(aviso()));
check('aviso: región con nombre', aviso()?.tagName === 'SECTION' && aviso().getAttribute('aria-label') === 'Aviso de cookies');
check('aviso: botones "Aceptar" y "Rechazar" con el mismo estilo', !!boton('Aceptar') && boton('Aceptar').className === boton('Rechazar')?.className);
check('aviso: enlaza a la política de privacidad', !!aviso()?.querySelector('a[href="/privacidad"]'));
check('aviso: no se roba el foco al aparecer', !aviso()?.contains(document.activeElement));

// ---------- Copia temprana de index.html (aparece con la página, antes que la app) ----------
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const scriptTemprano = /<script id="aviso-cookies-temprano">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
/** Corre el script de index.html en una página aparte, como la abriría el navegador. */
function paginaTemprana(ruta, guardadoPrevio) {
  const d = new JSDOM('<!doctype html><body><div id="aviso-cookies"></div><div id="root"></div></body>', { url: `http://localhost:3000${ruta}`, runScripts: 'outside-only' });
  if (guardadoPrevio) d.window.localStorage.setItem('motos360:consentimiento', JSON.stringify(guardadoPrevio));
  d.window.eval(scriptTemprano);
  return d.window;
}
const norm = (t) => (t ?? '').replace(/\s+/g, ' ').trim();
const t1 = paginaTemprana('/repuestos');
const temprano = t1.document.querySelector('#aviso-cookies section[aria-label="Aviso de cookies"]');
check('index.html: sin elección, la copia temprana del aviso aparece antes que la app', !!scriptTemprano && !!temprano);
check('index.html: la copia temprana tiene el mismo texto que el aviso de la app', norm(temprano?.textContent) === norm(aviso()?.textContent), `${norm(temprano?.textContent)} ≠ ${norm(aviso()?.textContent)}`);
check('index.html: la copia temprana tiene el mismo estilo que el aviso de la app', temprano?.className === aviso()?.className
  && [...(temprano?.querySelectorAll('button') ?? [])].every((b) => b.className === boton('Aceptar').className)
  && temprano?.querySelector('a[href="/privacidad"]')?.className === aviso().querySelector('a[href="/privacidad"]').className);
temprano.querySelector('button[data-analitica="0"]').dispatchEvent(new t1.MouseEvent('click', { bubbles: true }));
const g0 = JSON.parse(t1.localStorage.getItem('motos360:consentimiento') ?? 'null');
check('index.html: elegir en la copia temprana guarda lo mismo que la app (clave, versión y fecha) y la cierra', g0?.v === consentimiento.VERSION && g0?.analitica === false && !Number.isNaN(Date.parse(g0?.fecha)) && !t1.document.querySelector('#aviso-cookies section'));
check('index.html: con elección vigente la copia temprana no aparece', !paginaTemprana('/', { v: consentimiento.VERSION, fecha: new Date().toISOString(), analitica: false }).document.querySelector('#aviso-cookies section'));
check('index.html: con una elección de otra versión sí aparece', !!paginaTemprana('/', { v: consentimiento.VERSION - 1, fecha: new Date().toISOString(), analitica: true }).document.querySelector('#aviso-cookies section'));
check('index.html: en el panel (/admin) la copia temprana no aparece', !paginaTemprana('/admin').document.querySelector('#aviso-cookies section') && !paginaTemprana('/admin/pedidos').document.querySelector('#aviso-cookies section'));
check('index.html: la copia temprana no carga scripts', !t1.document.querySelector('script'));

analytics.evento('ver_producto', { id: 'x' });
check('sin elección: no se carga la analítica ni se manda ningún evento', registro.cargas === 0 && registro.eventos.length === 0, JSON.stringify(registro));
check('sin elección: tieneConsentimiento("analitica") es false', consentimiento.tieneConsentimiento('analitica') === false && consentimiento.tieneConsentimiento('necesarias') === true);

/** Scripts con src y llamadas de red que no son de la tienda ni de su API. */
const deTerceros = () => [
  ...$$('script[src]').map((s) => s.src).filter((u) => new URL(u, ORIGEN_TIENDA).origin !== ORIGEN_TIENDA),
  ...llamadas.map((l) => l.u).filter((u) => !u.startsWith(API_URL) && new URL(u, ORIGEN_TIENDA).origin !== ORIGEN_TIENDA),
];
for (const ruta of ['/', '/motos', '/contacto']) {
  await go(ruta);
  check(`${ruta}: sin scripts ni llamadas a terceros`, deTerceros().length === 0, deTerceros().join(' | '));
}
check('sin elección: la tienda no deja cookies propias en el navegador', document.cookie === '', document.cookie);

// ---------- Rechazar ----------
await click(boton('Rechazar'));
check('rechazar: el aviso se cierra', !aviso());
const g1 = guardado();
check('rechazar: se guarda con versión, fecha y analítica = false', g1?.v === consentimiento.VERSION && !Number.isNaN(Date.parse(g1?.fecha)) && g1?.analitica === false, JSON.stringify(g1));
analytics.evento('agregar_al_carro');
check('rechazar: la analítica sigue sin cargarse ni recibir eventos', registro.cargas === 0 && registro.eventos.length === 0);

await recargar();
await esperar(() => document.querySelector('main'));
await sleep(200);
check('rechazar: la elección persiste (al volver a abrir la tienda no aparece el aviso)', !aviso());

// ---------- Otra pestaña ----------
localStorage.setItem('motos360:consentimiento', JSON.stringify({ v: consentimiento.VERSION, fecha: new Date().toISOString(), analitica: true }));
window.dispatchEvent(new window.StorageEvent('storage', { key: 'motos360:consentimiento' }));
await sleep(50);
check('otra pestaña: aceptar allá permite la analítica acá', consentimiento.tieneConsentimiento('analitica') && registro.cargas === 1);
localStorage.setItem('motos360:consentimiento', JSON.stringify(g1));
window.dispatchEvent(new window.StorageEvent('storage', { key: 'motos360:consentimiento' }));
await sleep(50);
check('otra pestaña: rechazar allá detiene la analítica acá', !consentimiento.tieneConsentimiento('analitica') && registro.detenciones === 1);

// ---------- Enlace del pie ----------
const preferencias = () => $$('footer button').find((b) => b.textContent.trim() === 'Preferencias de cookies');
check('pie: hay un botón "Preferencias de cookies"', !!preferencias());
// Como si la copia temprana de index.html siguiera a la vista cuando el aviso de la app se monta
document.getElementById('aviso-cookies').insertAdjacentHTML('afterbegin', paginaTemprana('/').document.getElementById('aviso-cookies').innerHTML);
preferencias().focus();
await click(preferencias());
check('pie: "Preferencias de cookies" reabre el aviso', await esperar(() => !!aviso()));
check('aviso de la app: reemplaza la copia temprana (queda uno solo)', $$('section[aria-label="Aviso de cookies"]').length === 1 && !document.querySelector('[data-temprano]'));
check('pie: el aviso reabierto recibe el foco', await esperar(() => document.activeElement === aviso()));

// ---------- Aceptar ----------
await click(boton('Aceptar'));
check('aceptar: el aviso se cierra', !aviso());
check('aceptar: el foco vuelve a "Preferencias de cookies"', document.activeElement === preferencias(), document.activeElement?.outerHTML?.slice(0, 80));
check('aceptar: se guarda analítica = true', guardado()?.analitica === true && consentimiento.tieneConsentimiento('analitica'));
analytics.evento('iniciar_pago');
check('aceptar: la analítica queda permitida (se carga una vez y recibe el evento)', registro.cargas === 2 && registro.eventos.join() === 'iniciar_pago', JSON.stringify(registro));

await recargar();
await esperar(() => document.querySelector('main'));
await sleep(200);
check('aceptar: la elección persiste', !aviso() && guardado()?.analitica === true);

// ---------- Cambiar de opinión ----------
await click(preferencias());
await esperar(() => !!aviso());
await click(boton('Rechazar'));
check('rechazar después de aceptar: se detiene la analítica', registro.detenciones === 2 && !consentimiento.tieneConsentimiento('analitica'));
analytics.evento('compra');
check('rechazar después de aceptar: no se mandan más eventos', registro.eventos.join() === 'iniciar_pago');

// ---------- Versión vieja ----------
localStorage.setItem('motos360:consentimiento', JSON.stringify({ v: 0, fecha: new Date().toISOString(), analitica: true }));
window.dispatchEvent(new window.StorageEvent('storage', { key: 'motos360:consentimiento' }));
check('versión anterior: se vuelve a preguntar y no cuenta como aceptada', await esperar(() => !!aviso()) && !consentimiento.tieneConsentimiento('analitica'));

analytics.usarHerramienta(null);
await close();
console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
