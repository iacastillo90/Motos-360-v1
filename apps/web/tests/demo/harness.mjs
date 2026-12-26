// Monta la tienda real en jsdom (sin navegador) contra la API real (apps/api) y un MongoDB de prueba.
//
// Necesita MongoDB corriendo:  docker compose up -d mongo
// La base de prueba se puede cambiar con MONGODB_URI_TEST (por defecto mongodb://localhost:27017/motos360_web_test).
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { register } from 'tsx/esm/api';

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');
const API = fileURLToPath(new URL('../../../api', import.meta.url)).replace(/[\\/]$/, '');
const ORIGEN = 'http://localhost:3000';
export const ADMIN = { email: 'dueno@motos360.cl', clave: 'clave-de-prueba-123' };

// --- API real, en este mismo proceso ---
register();
const mongoose = (await import('mongoose')).default;
const URI = process.env.MONGODB_URI_TEST?.replace(/motos360_test$/, 'motos360_web_test') ?? 'mongodb://localhost:27017/motos360_web_test';
await mongoose.connect(URI, { serverSelectionTimeoutMS: 5000 });
await mongoose.connection.dropDatabase();
const { crearApp } = await import(`${API}/src/app.ts`);
const { leerEnv } = await import(`${API}/src/config/env.ts`);
const { crearLogger } = await import(`${API}/src/lib/logger.ts`);
const { cargarCatalogoInicial } = await import(`${API}/src/seed/seed.ts`);
const { crearOActualizarAdmin } = await import(`${API}/src/modules/auth/auth.service.ts`);
await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
await cargarCatalogoInicial();
await crearOActualizarAdmin(ADMIN.email, ADMIN.clave, 'Dueño');
if (process.env.SIN_PRECIOS) {
  const motos = await mongoose.connection.collection('motos').find().sort({ orden: 1 }).toArray();
  for (const [i, m] of motos.entries()) {
    if (process.env.SIN_PRECIOS === 'todas' || i % 2) await mongoose.connection.collection('motos').updateOne({ _id: m._id }, { $set: { precio: 0 } });
  }
}
const env = leerEnv({ NODE_ENV: 'test', PAGO_SIMULADO: 'true', MONGODB_URI: URI, JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: ORIGEN, IA_SIMULADA: 'true', IA_CLAVE_CIFRADO: 'c'.repeat(64) });
const apiServer = crearApp({ env, log: crearLogger('silent', false), factorLimites: 100 }).listen(0, '127.0.0.1');
await new Promise((r) => apiServer.once('listening', r));
export const API_URL = `http://127.0.0.1:${apiServer.address().port}`;
process.env.VITE_API_URL = API_URL;
// Sin analítica real aunque el .env tenga un ID: las pruebas que la necesitan la conectan a mano
process.env.VITE_GA4_ID = '';
export { mongoose };

// Node no guarda cookies: el navegador de prueba las lleva a mano, y manda el Origin como lo haría un navegador.
const fetchNode = globalThis.fetch;
const cookies = new Map();
export const llamadas = [];
let apiCaida = false;
/** Simula que la API no responde (para probar la pantalla de error). */
export const caerApi = (v = true) => { apiCaida = v; };
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  llamadas.push({ u, metodo: init.method ?? 'GET', headers: { ...(init.headers ?? {}) }, credentials: init.credentials });
  if (apiCaida && u.startsWith(API_URL)) throw new TypeError('fetch failed');
  const headers = new Headers(init.headers ?? {});
  if (u.startsWith(API_URL)) {
    headers.set('Origin', ORIGEN);
    if (cookies.size) headers.set('Cookie', [...cookies].map(([k, v]) => `${k}=${v}`).join('; '));
  }
  const r = await fetchNode(u, { ...init, headers });
  for (const c of r.headers.getSetCookie?.() ?? []) {
    const [par] = c.split(';');
    const [k, ...v] = par.split('=');
    if (/Expires=Thu, 01 Jan 1970/i.test(c) || v.join('=') === '') cookies.delete(k); else cookies.set(k, v.join('='));
  }
  return r;
};

// --- Navegador falso ---
const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', { url: 'http://localhost:3000/', pretendToBeVisual: true });
const g = globalThis;
const w = dom.window;
for (const k of ['window','document','navigator','localStorage','sessionStorage','HTMLElement','HTMLAnchorElement','Node','Event','MouseEvent','KeyboardEvent','CustomEvent','getComputedStyle','requestAnimationFrame','cancelAnimationFrame','location','history','DOMParser','Element','SVGElement','HTMLInputElement','HTMLSelectElement','HTMLFormElement','PopStateEvent']) {
  try { Object.defineProperty(g, k, { value: w[k], configurable: true, writable: true }); } catch {}
}
// FormData de jsdom para leer formularios (new FormData(form)); el fetch de Node acepta el suyo.
const FormDataNode = globalThis.FormData;
g.FormData = function (form) { return form ? new w.FormData(form) : new FormDataNode(); };
w.scrollTo = () => {}; g.scrollTo = () => {};
w.HTMLElement.prototype.scrollIntoView = function () {};
w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
w.HTMLMediaElement.prototype.pause = function () {};
const IO = class { observe(){} unobserve(){} disconnect(){} takeRecords(){return []} };
w.IntersectionObserver = IO; g.IntersectionObserver = IO; w.ResizeObserver = IO; g.ResizeObserver = IO;
const mm = () => ({ matches: false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
w.matchMedia = mm; g.matchMedia = mm;

const server = await createServer({ root: ROOT, configFile: ROOT + '/vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
const req = createRequire(ROOT + '/package.json');
const React = req('react');
const { createRoot } = req('react-dom/client');
const { default: App } = await server.ssrLoadModule('/src/App.tsx');
const { olvidarCatalogo } = await server.ssrLoadModule('/src/data/catalogo.ts');
const { olvidarSitio } = await server.ssrLoadModule('/src/data/sitio.ts');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const text = () => document.body.textContent.replace(/\s+/g, ' ');
/** Espera hasta que se cumpla la condición (máximo ms). */
export const esperar = async (cond, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (cond()) return true; await sleep(50); } return false; };
let root = createRoot(document.getElementById('root'));
root.render(React.createElement(App));
await esperar(() => !document.querySelector('[aria-busy="true"]') && document.querySelector('main'), 10000);
/** Vuelve a abrir la tienda desde cero (como recargar la página). */
export const recargar = async () => {
  root.unmount();
  // Como una pestaña nueva: la tienda vuelve a pedir el contenido y el catálogo a la API
  olvidarCatalogo();
  olvidarSitio();
  root = createRoot(document.getElementById('root'));
  root.render(React.createElement(App));
  await sleep(100);
};
export const go = async (p) => { w.history.pushState({}, '', p); w.dispatchEvent(new w.PopStateEvent('popstate')); await sleep(250); };
export const $$ = (s) => [...document.querySelectorAll(s)];
export const click = async (el) => { el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })); await sleep(200); };
export const path = () => w.location.pathname + w.location.search;
export const setValor = (el, valor) => {
  const proto = el.tagName === 'TEXTAREA' ? w.HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? w.HTMLSelectElement.prototype : w.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, String(valor));
  el.dispatchEvent(new w.Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
};
export const enviar = async (form) => { form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300); };
export const close = async () => {
  root.unmount();
  await server.close();
  await new Promise((r) => apiServer.close(r));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
};
export { w, server };
