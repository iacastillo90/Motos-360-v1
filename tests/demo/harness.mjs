// Monta la app real en jsdom (sin navegador) y expone ayudas para recorrerla.
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { fileURLToPath } from 'url';
// Raíz del proyecto (dos carpetas arriba de tests/demo)
const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');
const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', { url: 'http://localhost:3000/', pretendToBeVisual: true });
const g = globalThis;
const w = dom.window;
for (const k of ['window','document','navigator','localStorage','sessionStorage','HTMLElement','HTMLAnchorElement','Node','Event','MouseEvent','KeyboardEvent','CustomEvent','getComputedStyle','requestAnimationFrame','cancelAnimationFrame','location','history','DOMParser','Element','SVGElement','HTMLInputElement','HTMLSelectElement','HTMLFormElement','FormData','PopStateEvent']) {
  try { Object.defineProperty(g, k, { value: w[k], configurable: true, writable: true }); } catch {}
}
w.scrollTo = () => {}; g.scrollTo = () => {};
w.HTMLElement.prototype.scrollIntoView = function () {};
w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
w.HTMLMediaElement.prototype.pause = function () {};
const IO = class { observe(){} unobserve(){} disconnect(){} takeRecords(){return []} };
w.IntersectionObserver = IO; g.IntersectionObserver = IO; w.ResizeObserver = IO; g.ResizeObserver = IO;
const mm = () => ({ matches: false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
w.matchMedia = mm; g.matchMedia = mm;

const server = await createServer({ root: ROOT, configFile: ROOT + '/vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
import { createRequire } from 'module';
const req = createRequire(ROOT + '/package.json');
const React = req('react');
const { createRoot } = req('react-dom/client');
if (process.env.SIN_PRECIOS) {
  const md = await server.ssrLoadModule('/src/data/motos-data.ts');
  md.MOTOS_DATA.forEach((m, i) => { if (process.env.SIN_PRECIOS === 'todas' || i % 2) m.precio = 0; });
}
const { default: App } = await server.ssrLoadModule('/src/App.tsx');
const root = createRoot(document.getElementById('root'));
root.render(React.createElement(App));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(400);
export const go = async (p) => { w.history.pushState({}, '', p); w.dispatchEvent(new w.PopStateEvent('popstate')); await sleep(250); };
export const text = () => document.body.textContent.replace(/\s+/g, ' ');
export const $$ = (s) => [...document.querySelectorAll(s)];
export const click = async (el) => { el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })); await sleep(200); };
export const path = () => w.location.pathname + w.location.search;
export const close = async () => { root.unmount(); await server.close(); };
export { w };
export { server };
