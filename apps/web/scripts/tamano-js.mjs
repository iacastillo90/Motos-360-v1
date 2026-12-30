// Control de tamaño del JavaScript inicial de la tienda (meta de la 6.3: ≤ 150 kB gzip por ruta pública).
// Corre después de `npm run build` (con las páginas dibujadas por scripts/prerender.mjs):
//
//   npm run tamano-js -w @motos360/web          límite por defecto: 150 kB gzip
//   node scripts/tamano-js.mjs --limite=140     otro límite (en kB gzip, 1 kB = 1000 bytes)
//
// Para cada página pública dibujada (dist/index.html, dist/_paginas/**/*.html y dist/404.html) suma lo que
// el navegador baja antes de que la página sea interactiva: los <script type="module" src> y los
// <link rel="modulepreload"> del HTML. Comprime cada archivo con gzip (nivel 6, el de mod_deflate y nginx)
// y sale con código 1 si alguna ruta pasa del límite. Muestra una fila por grupo de rutas que bajan los mismos archivos.
//
// También revisa el widget del asistente (docs/CHATBOT.md 7.5): su chunk (WidgetAsistente-*.js) no puede ir en el
// JS inicial de ninguna página, y lo que baja al abrirlo debe pesar menos de 30 kB gzip.
//
// Y que zod no vaya en el JS inicial (eran ~29 kB gzip): la tienda importa de @motos360/shared solo módulos sin
// zod (limites-pedido.ts, variables-sitio.ts, mapas.ts...). Los esquemas se cargan con la página que valida.
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { fileURLToPath } from 'url';
import { gzipSync } from 'zlib';

const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const arg = process.argv.find((a) => a.startsWith('--limite='));
const LIMITE_KB = arg ? Number(arg.split('=')[1]) : 150;
if (!(LIMITE_KB > 0)) {
  console.error('tamano-js: --limite debe ser un número de kB mayor que 0');
  process.exit(2);
}
if (!existsSync(join(DIST, 'index.html'))) {
  console.error('tamano-js: falta dist/index.html. Corre primero npm run build.');
  process.exit(2);
}

/** Páginas públicas dibujadas: el inicio, _paginas/ y la 404 (spa.html es el panel y no cuenta). */
const paginas = [['/', 'index.html']];
const recorrer = (dir) => {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) recorrer(p);
    else if (n.endsWith('.html')) paginas.push([`/${relative(join(DIST, '_paginas'), p).replace(/\\/g, '/').replace(/\.html$/, '')}`, relative(DIST, p)]);
  }
};
if (existsSync(join(DIST, '_paginas'))) recorrer(join(DIST, '_paginas'));
else console.warn('tamano-js: no hay páginas dibujadas (dist/_paginas): se mide solo dist/index.html, sin el chunk de cada página.');
if (existsSync(join(DIST, '404.html'))) paginas.push(['/404', '404.html']);

const cache = new Map();
/** Bytes sin comprimir y en gzip de un archivo de dist/ (rutas locales, p. ej. /assets/index-xxx.js). */
function medir(src) {
  if (!cache.has(src)) {
    const archivo = join(DIST, src.replace(/^\//, '').split(/[?#]/)[0]);
    if (!existsSync(archivo)) throw new Error(`tamano-js: el HTML pide ${src} y no existe en dist/`);
    const b = readFileSync(archivo);
    cache.set(src, { bruto: b.length, gzip: gzipSync(b, { level: 6 }).length });
  }
  return cache.get(src);
}

const atributo = (tag, nombre) => new RegExp(`\\b${nombre}\\s*=\\s*["']([^"']*)["']`).exec(tag)?.[1];
/** JS que baja la página al cargar: scripts de módulo con src y modulepreload (solo los del mismo sitio). */
function jsInicial(html) {
  const archivos = new Set();
  for (const [tag] of html.matchAll(/<script\b[^>]*>/g)) {
    const src = atributo(tag, 'src');
    if (atributo(tag, 'type') === 'module' && src) archivos.add(src);
  }
  for (const [tag] of html.matchAll(/<link\b[^>]*>/g)) {
    const href = atributo(tag, 'href');
    if (atributo(tag, 'rel') === 'modulepreload' && href) archivos.add(href);
  }
  return [...archivos].filter((s) => s.startsWith('/') && !s.startsWith('//'));
}

const kB = (b) => (b / 1000).toFixed(1);
const grupos = new Map();
const pasadas = [];
for (const [ruta, archivo] of paginas) {
  const js = jsInicial(readFileSync(join(DIST, archivo), 'utf8'));
  if (!js.length) throw new Error(`tamano-js: ${archivo} no carga ningún <script type="module">`);
  const total = js.reduce((t, s) => { const m = medir(s); return { bruto: t.bruto + m.bruto, gzip: t.gzip + m.gzip }; }, { bruto: 0, gzip: 0 });
  const clave = js.join(' ');
  if (!grupos.has(clave)) grupos.set(clave, { rutas: [], js, ...total });
  grupos.get(clave).rutas.push(ruta);
  if (total.gzip > LIMITE_KB * 1000) pasadas.push({ ruta, ...total });
}

const filas = [...grupos.values()].sort((a, b) => b.gzip - a.gzip).map((g) => [
  g.rutas.length > 1 ? `${g.rutas[0]} (+${g.rutas.length - 1} rutas)` : g.rutas[0],
  g.js.map((s) => s.split('/').pop()).join(', '),
  kB(g.bruto),
  kB(g.gzip),
  g.gzip > LIMITE_KB * 1000 ? 'PASA' : 'ok',
]);
const titulos = ['Ruta', 'Archivos JS', 'kB', 'kB gzip', `≤ ${LIMITE_KB}`];
const anchos = titulos.map((t, i) => Math.max(t.length, ...filas.map((f) => f[i].length)));
const linea = (f) => f.map((c, i) => (i >= 2 && i <= 3 ? c.padStart(anchos[i]) : c.padEnd(anchos[i]))).join(' | ');
console.log(`JS inicial por ruta (${paginas.length} páginas, gzip nivel 6, 1 kB = 1000 bytes)\n`);
console.log(linea(titulos));
console.log(anchos.map((a) => '-'.repeat(a)).join('-|-'));
filas.forEach((f) => console.log(linea(f)));

// Widget del asistente (docs/CHATBOT.md 7.5): no puede ir en el JS inicial de ninguna página y lo que se
// descarga al abrirlo (su chunk más los que importa y la página no trae) debe pesar menos de 30 kB gzip.
const LIMITE_WIDGET_KB = 30;
const ASSETS = join(DIST, 'assets');
const widget = existsSync(ASSETS) ? readdirSync(ASSETS).filter((n) => /^WidgetAsistente-[\w-]+\.js$/.test(n)) : [];
let falloWidget = '';
if (widget.length !== 1) falloWidget = `se esperaba un chunk WidgetAsistente-*.js en dist/assets y hay ${widget.length}`;
else {
  const inicial = new Set(jsInicial(readFileSync(join(DIST, 'index.html'), 'utf8')));
  const enInicial = [...grupos.values()].filter((g) => g.js.some((s) => s.endsWith(`/${widget[0]}`))).flatMap((g) => g.rutas);
  const bajados = new Set();
  const visitar = (n) => {
    const src = `/assets/${n}`;
    if (bajados.has(src) || inicial.has(src) || !existsSync(join(ASSETS, n))) return;
    bajados.add(src);
    for (const [, dep] of readFileSync(join(ASSETS, n), 'utf8').matchAll(/(?:from|import)\s*["']\.\/([\w.-]+\.js)["']/g)) visitar(dep);
  };
  visitar(widget[0]);
  const gz = [...bajados].reduce((t, s) => t + medir(s).gzip, 0);
  console.log(`\nWidget del asistente al abrirlo: ${[...bajados].map((s) => s.split('/').pop()).join(', ')} = ${kB(gz)} kB gzip (≤ ${LIMITE_WIDGET_KB})`);
  if (enInicial.length) falloWidget = `el widget va en el JS inicial de ${enInicial.join(', ')}`;
  else if (gz >= LIMITE_WIDGET_KB * 1000) falloWidget = `el widget pesa ${kB(gz)} kB gzip (límite ${LIMITE_WIDGET_KB})`;
}
// zod fuera del JS inicial: su clase ZodError aparece en cualquier chunk que traiga zod
const conZod = [...grupos.values()].filter((g) => g.js.some((s) => readFileSync(join(DIST, s.replace(/^\//, '').split(/[?#]/)[0]), 'utf8').includes('ZodError')));
if (conZod.length) {
  console.error(`\ntamano-js: zod va en el JS inicial de ${conZod.flatMap((g) => g.rutas).slice(0, 5).join(', ')}${conZod.length > 1 ? '…' : ''}: importa de @motos360/shared solo lo que no usa zod (ver limites-pedido.ts).`);
  process.exitCode = 1;
}
if (falloWidget) {
  console.error(`\ntamano-js: ${falloWidget}`);
  process.exitCode = 1;
}

if (pasadas.length) {
  console.error(`\ntamano-js: ${pasadas.length} ruta(s) pasan de ${LIMITE_KB} kB gzip de JS inicial:`);
  pasadas.slice(0, 20).forEach((p) => console.error(`  ${p.ruta}: ${kB(p.gzip)} kB gzip`));
  if (pasadas.length > 20) console.error(`  ... y ${pasadas.length - 20} más`);
  process.exit(1);
}
if (!falloWidget && !conZod.length) console.log(`\nTodas las rutas quedan en ≤ ${LIMITE_KB} kB gzip de JS inicial.`);
