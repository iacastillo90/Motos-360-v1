// Dibuja cada página pública en HTML durante el build, para que buscadores y agentes de IA
// lean el contenido sin ejecutar JavaScript. Corre después de `vite build` (npm run build).
//
// Los datos salen de la API (los mismos que ve un visitante): GET /v1/sitio y /v1/catalogo.
//   PRERENDER_API_URL       dónde consultar la API durante el build (por defecto, VITE_API_URL)
//   PRERENDER_REQUERIDO=1   falla si la API no responde (lo usa scripts/deploy-hostinger.sh)
//   VITE_AMBIENTE=staging   ambiente de pruebas (docs/STAGING.md): todas las páginas con noindex, robots.txt
//                           que bloquea todo, sin sitemap y con X-Robots-Tag en el .htaccess. En producción, vacía.
// Sin API y sin PRERENDER_REQUERIDO, avisa y el sitio queda como app sin dibujar (sirve para Docker).
//
// Genera en dist/:
//   index.html               inicio ya dibujado
//   _paginas/<ruta>.html     el resto de las páginas (el .htaccess las sirve en su URL limpia)
//   _paginas/<ruta>.md       la misma página en Markdown (para agentes)
//   404.html                 página de error (la sirve 404.php con código 404)
//   spa.html                 la app sin dibujar, para /admin y para las fichas creadas después de publicar (ficha.php)
//   sitemap.xml, llms.txt    índices para buscadores y agentes
//   .well-known/mcp/server-card.json   ficha del servidor MCP (que vive en la API: <API>/mcp)
//
// Lo que el dueño cambia en el panel se ve al tiro para las personas y en el servidor MCP;
// en estas páginas para agentes aparece en el próximo build.
import { JSDOM } from 'jsdom';
import { createServer, loadEnv } from 'vite';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const REPO = join(ROOT, '../..');
const DIST = join(ROOT, 'dist');
const inicio = Date.now();
const requerido = process.env.PRERENDER_REQUERIDO === '1';

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('prerender: falta dist/index.html. Corre primero vite build.');
  process.exit(1);
}

// Manifiesto de Vite (build.manifest en vite.config.ts): dice qué chunk carga cada página.
// Se lee aquí y se borra de dist/ para que no se publique (no hace falta en el servidor).
const RUTA_MANIFIESTO = join(DIST, '.vite/manifest.json');
const manifiesto = existsSync(RUTA_MANIFIESTO) ? JSON.parse(readFileSync(RUTA_MANIFIESTO, 'utf8')) : null;
rmSync(join(DIST, '.vite'), { recursive: true, force: true });
// La plantilla se lee antes de cualquier cambio a dist/index.html
const plantilla = readFileSync(join(DIST, 'index.html'), 'utf8');

// ---------- Staging (tarea 8.1) ----------
// Lo mismo que lee la app (import.meta.env.VITE_AMBIENTE, ver src/ui/hooks/usePageMeta.ts).
const STAGING = (process.env.VITE_AMBIENTE || loadEnv('production', REPO, 'VITE_').VITE_AMBIENTE || '').trim().toLowerCase() === 'staging';
const NOINDEX = 'noindex, nofollow';
const metaNoindex = `<meta name="robots" content="${NOINDEX}" />`;
if (STAGING) {
  process.env.VITE_AMBIENTE = 'staging';
  // Se hace antes de consultar la API: aunque el dibujo no corra, lo publicado ya queda sin indexar
  writeFileSync(join(DIST, 'robots.txt'), '# Motos 360 · ambiente de pruebas (staging): no indexar nada\nUser-agent: *\nDisallow: /\n');
  rmSync(join(DIST, 'sitemap.xml'), { force: true });
  writeFileSync(join(DIST, 'index.html'), plantilla.replace('<head>', () => `<head>\n    ${metaNoindex}`));
  // Encabezado en todo lo que sirve Apache (también los .md, las fotos y llms.txt)
  const rutaHt = join(DIST, '.htaccess');
  const ht = readFileSync(rutaHt, 'utf8').replace(/, <\/sitemap\.xml>; rel=\\"sitemap\\"; type=\\"application\/xml\\"/, '');
  writeFileSync(rutaHt, `# Ambiente de pruebas (staging): ningún archivo se indexa (scripts/prerender.mjs)\n<IfModule mod_headers.c>\n  Header always set X-Robots-Tag "${NOINDEX}"\n</IfModule>\n\n${ht}`);
  console.log('prerender: ambiente de pruebas (VITE_AMBIENTE=staging): noindex en todo, robots.txt bloquea todo y sin sitemap');
}

// ---------- API ----------
// La dirección pública (la que queda en el sitio) y la que se usa para leer durante el build
const API_PUBLICA = (process.env.VITE_API_URL || loadEnv('production', REPO, 'VITE_').VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');
const API_BUILD = (process.env.PRERENDER_API_URL || API_PUBLICA).replace(/\/$/, '');
process.env.VITE_API_URL = API_PUBLICA;

const fetchReal = globalThis.fetch;
/** Durante el dibujo la app consulta la API pública; aquí se redirige a la del build. */
const fetchBuild = (url, init) => {
  const u = String(url);
  return fetchReal(u.startsWith(API_PUBLICA) ? API_BUILD + u.slice(API_PUBLICA.length) : u, init);
};

try {
  const r = await fetchReal(`${API_BUILD}/v1/sitio`, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`respondió ${r.status}`);
} catch (e) {
  const msg = `prerender: la API no responde en ${API_BUILD} (${e.message}).`;
  if (requerido) {
    console.error(`${msg} Para publicar hacen falta las páginas dibujadas: revisa PRERENDER_API_URL o VITE_API_URL.`);
    process.exit(1);
  }
  console.warn(`${msg} El sitio queda como app sin dibujar (sirve para Docker o desarrollo, no para publicar).`);
  process.exit(0);
}

// ---------- Navegador simulado (igual que las pruebas de tests/demo) ----------
const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
  url: 'https://motos360.cl/',
  pretendToBeVisual: true,
});
const g = globalThis;
const w = dom.window;
for (const k of ['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'HTMLElement', 'HTMLAnchorElement', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'location', 'history', 'DOMParser', 'Element', 'SVGElement', 'HTMLInputElement', 'HTMLSelectElement', 'HTMLFormElement', 'FormData', 'PopStateEvent']) {
  try { Object.defineProperty(g, k, { value: w[k], configurable: true, writable: true }); } catch { /* */ }
}
// ScrollToTop (Router.tsx) sube la página cuando React ya mostró la ruta nueva: es la señal que espera dibujar()
let rutaMostrada = '';
w.scrollTo = () => { rutaMostrada = w.location.pathname; }; g.scrollTo = w.scrollTo;
w.HTMLElement.prototype.scrollIntoView = function () {};
w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
w.HTMLMediaElement.prototype.pause = function () {};
w.HTMLMediaElement.prototype.load = function () {};
const IO = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
w.IntersectionObserver = IO; g.IntersectionObserver = IO; w.ResizeObserver = IO; g.ResizeObserver = IO;
// Escritorio: el sitio dibuja la versión de computador
const mm = (q) => ({ matches: /min-width/.test(q), media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
w.matchMedia = mm; g.matchMedia = mm;
Object.defineProperty(w, 'innerWidth', { value: 1440, configurable: true });
g.fetch = fetchBuild;
w.fetch = fetchBuild;

// Solo para tests/prerender.mjs: demora la carga de cada página, como en una máquina lenta (ver dibujar)
const DEMORA = Number(process.env.PRERENDER_DEMORA_MS) || 0;
const cargaLenta = {
  name: 'prerender-carga-lenta',
  enforce: 'pre',
  async load(id) {
    if (/\/src\/ui\/pages\//.test(id)) await new Promise((r) => setTimeout(r, DEMORA));
    return null;
  },
};

const server = await createServer({
  plugins: DEMORA ? [cargaLenta] : [],
  root: ROOT,
  configFile: join(ROOT, 'vite.config.ts'),
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
});
const req = createRequire(join(ROOT, 'package.json'));
const React = req('react');
const { createRoot } = req('react-dom/client');

const cargar = (m) => server.ssrLoadModule(m);
const { SITE, CONTACTO } = await cargar('/src/config/site.ts');
const { PRODUCTOS, MOTOS, precioFinal, marcaVisible } = await cargar('/src/data/catalogo.ts');
const { FAMILIAS, SUBCATEGORIA_ALIAS } = await cargar('/src/data/categorias.ts');
const { contenido, txt } = await cargar('/src/data/sitio.ts');
const { default: App } = await cargar('/src/App.tsx');

const raiz = document.getElementById('root');
const root = createRoot(raiz);
root.render(React.createElement(App));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Navega a la ruta y espera a que la página termine de dibujarse (carga de la API y carga diferida incluidas).
 * Mientras baja el código de la página nueva, React deja la anterior en pantalla: sin esperar `rutaMostrada`, en
 * una máquina lenta se guardaba la página anterior con la dirección de la nueva.
 */
async function dibujar(ruta) {
  w.history.pushState({}, '', ruta);
  w.dispatchEvent(new w.PopStateEvent('popstate'));
  let previo = '';
  let iguales = 0;
  for (let i = 0; i < 600; i++) {
    await sleep(25);
    if (rutaMostrada !== ruta) continue;
    const main = raiz.querySelector('main');
    // Se compara el texto (no el HTML): hay efectos de luz que cambian estilos todo el tiempo
    const html = main ? `${w.location.pathname}|${raiz.textContent}` : '';
    if (main && main.children.length && raiz.querySelector('h1') && html === previo) {
      if (++iguales >= 3) return;
    } else iguales = 0;
    previo = html;
  }
  if (raiz.querySelector('[role="alert"]')) throw new Error(`prerender: la tienda no pudo cargar los datos de la API (${API_BUILD})`);
  throw new Error(`prerender: ${ruta} no terminó de dibujarse`);
}

// La primera página espera la carga del sitio y del catálogo desde la API
await dibujar('/');
const S = contenido();

// ---------- Rutas ----------
const rutas = [
  { ruta: '/', tipo: 'inicio', prioridad: '1.0' },
  { ruta: '/motos', tipo: 'motos', prioridad: '0.9' },
  ...MOTOS.map((m) => ({ ruta: `/motos/${m.id}`, tipo: 'moto', item: m, prioridad: '0.8' })),
  ...FAMILIAS.flatMap((f) => [
    { ruta: f.href, tipo: 'familia', familia: f, prioridad: '0.9' },
    ...f.subcategorias.map((s) => ({ ruta: `${f.href}/${s.slug}`, tipo: 'familia', familia: f, sub: s, prioridad: '0.7' })),
  ]),
  ...PRODUCTOS.map((p) => ({ ruta: `/producto/${p.id}`, tipo: 'producto', item: p, prioridad: '0.6' })),
  { ruta: '/nosotros', tipo: 'nosotros', prioridad: '0.6' },
  { ruta: '/contacto', tipo: 'contacto', prioridad: '0.7' },
  { ruta: '/terminos', tipo: 'pagina', prioridad: '0.3' },
  { ruta: '/privacidad', tipo: 'pagina', prioridad: '0.3' },
  { ruta: '/cambios-y-devoluciones', tipo: 'pagina', prioridad: '0.3' },
];

// Una subcategoría sin productos a la venta conserva su página (su dirección puede estar enlazada), pero no se le
// ofrece a buscadores ni agentes: sería una página vacía
const cuantos = (f, s) => PRODUCTOS.filter((p) => p.categoria === f.id && p.subcategoria === s.slug).length;
const vacia = (r) => !!r.sub && !cuantos(r.familia, r.sub);

// ---------- Utilidades ----------
const WEB = SITE.url.replace(/\/$/, '');
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = (ruta) => `${WEB}${ruta === '/' ? '/' : ruta}`;
/** Las fotos del repo viven en el sitio; las subidas al panel, en la API (ya vienen con su dirección completa). */
const img = (src) => (/^https?:/.test(src) ? src : `${WEB}${src}`);
const mdDe = (ruta) => (ruta === '/' ? '/index.md' : `${ruta}.md`);
const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
const escribir = (archivo, texto) => {
  mkdirSync(dirname(archivo), { recursive: true });
  writeFileSync(archivo, texto);
};
const URL_MCP = `${API_PUBLICA}/mcp`;

// ---------- Datos estructurados (schema.org) ----------
const ID_NEGOCIO = `${WEB}/#negocio`;
const ID_SITIO = `${WEB}/#sitio`;
const horas = (texto) => (texto.match(/(\d{1,2}:\d{2})\s*a\s*(\d{1,2}:\d{2})/) || []).slice(1).map((h) => h.padStart(5, '0'));
const [abreLV, cierraLV] = horas(CONTACTO.horarioSemana);
const [abreS, cierraS] = horas(CONTACTO.horarioSabado || '');
const [calle, ...resto] = CONTACTO.direccion.split(',').map((x) => x.trim());
const resumenSitio = txt(S.inicio.texto);
/** Teléfono de los datos estructurados: el del local o, si no hay, el primer WhatsApp. */
const telefonoPrincipal = CONTACTO.telefono || `+${CONTACTO.whatsapps[0].numero}`;

const negocio = {
  '@type': ['LocalBusiness', 'MotorcycleDealer'],
  '@id': ID_NEGOCIO,
  name: SITE.nombreCompleto,
  alternateName: SITE.nombre,
  slogan: SITE.lema,
  description: resumenSitio,
  url: `${WEB}/`,
  logo: `${WEB}/brand/motos360-logo.png`,
  image: `${WEB}/brand/og-image.jpg`,
  telephone: telefonoPrincipal,
  email: CONTACTO.email,
  address: {
    '@type': 'PostalAddress',
    streetAddress: calle,
    ...(resto.length ? { addressLocality: resto.join(', ') } : {}),
    addressRegion: CONTACTO.region.split(',')[0].trim(),
    addressCountry: 'CL',
  },
  hasMap: SITE.mapsLink,
  ...(abreLV
    ? {
        openingHoursSpecification: [
          { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: abreLV, closes: cierraLV },
          ...(abreS ? [{ '@type': 'OpeningHoursSpecification', dayOfWeek: 'Saturday', opens: abreS, closes: cierraS }] : []),
        ],
      }
    : {}),
  contactPoint: [
    ...CONTACTO.whatsapps.map((x) => ({ '@type': 'ContactPoint', telephone: `+${x.numero}`, contactType: 'sales', availableLanguage: 'es', contactOption: 'WhatsApp' })),
    { '@type': 'ContactPoint', telephone: telefonoPrincipal, email: CONTACTO.email, contactType: 'customer service', availableLanguage: 'es' },
  ],
  ...(CONTACTO.instagram ? { sameAs: [CONTACTO.instagram] } : {}),
};
const sitio = { '@type': 'WebSite', '@id': ID_SITIO, url: `${WEB}/`, name: SITE.nombreCompleto, inLanguage: 'es-CL', publisher: { '@id': ID_NEGOCIO } };

function migas(r, titulo) {
  if (r.ruta === '/') return null;
  const items = [{ name: 'Inicio', item: `${WEB}/` }];
  if (r.tipo === 'moto') items.push({ name: 'Motos', item: abs('/motos') });
  if (r.tipo === 'familia' && r.sub) items.push({ name: r.familia.nombre, item: abs(r.familia.href) });
  if (r.tipo === 'producto') {
    const f = FAMILIAS.find((x) => x.id === r.item.categoria);
    if (f) items.push({ name: f.nombre, item: abs(f.href) });
  }
  items.push({ name: titulo, item: abs(r.ruta) });
  return { '@type': 'BreadcrumbList', itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, ...x })) };
}

function nodoProducto(p) {
  const precio = precioFinal(p);
  return {
    '@type': 'Product',
    '@id': `${abs(`/producto/${p.id}`)}#producto`,
    name: p.nombre,
    url: abs(`/producto/${p.id}`),
    image: img(p.imagenLg || p.imagen),
    ...(p.descripcion ? { description: p.descripcion } : {}),
    ...(p.sku ? { sku: p.sku } : {}),
    ...(marcaVisible(p) ? { brand: { '@type': 'Brand', name: p.marca } } : {}),
    category: p.subcategoria,
    ...(precio > 0
      ? {
          offers: {
            '@type': 'Offer',
            price: precio,
            priceCurrency: 'CLP',
            ...(p.stockPorConfirmar ? {} : { availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' }),
            url: abs(`/producto/${p.id}`),
            seller: { '@id': ID_NEGOCIO },
          },
        }
      : {}),
  };
}

function nodoMoto(m) {
  return {
    '@type': 'Motorcycle',
    '@id': `${abs(`/motos/${m.id}`)}#moto`,
    name: m.nombre,
    url: abs(`/motos/${m.id}`),
    image: m.imagenes.map(img),
    description: m.descripcion,
    brand: { '@type': 'Brand', name: m.marca },
    model: m.modelo,
    vehicleModelDate: String(m.anio),
    itemCondition: 'https://schema.org/NewCondition',
    ...(m.precio > 0
      ? { offers: { '@type': 'Offer', price: m.precio, priceCurrency: 'CLP', url: abs(`/motos/${m.id}`), seller: { '@id': ID_NEGOCIO } } }
      : {}),
  };
}

const tipoPagina = { inicio: 'WebPage', contacto: 'ContactPage', nosotros: 'AboutPage', familia: 'CollectionPage', motos: 'CollectionPage' };

function grafo(r, titulo, descripcion) {
  const pagina = {
    '@type': tipoPagina[r.tipo] || (r.tipo === 'producto' || r.tipo === 'moto' ? 'ItemPage' : 'WebPage'),
    '@id': `${abs(r.ruta)}#pagina`,
    url: abs(r.ruta),
    name: titulo,
    description: descripcion,
    inLanguage: 'es-CL',
    isPartOf: { '@id': ID_SITIO },
    about: { '@id': ID_NEGOCIO },
  };
  const nodos = [negocio, sitio, pagina];
  const m = migas(r, titulo.replace(/ \| .*$/, ''));
  if (m) nodos.push(m);
  if (r.tipo === 'producto') nodos.push(nodoProducto(r.item));
  if (r.tipo === 'moto') nodos.push(nodoMoto(r.item));
  if (r.tipo === 'familia' || r.tipo === 'motos') {
    const items = r.tipo === 'motos'
      ? MOTOS.map((x) => ({ url: abs(`/motos/${x.id}`), name: x.nombre }))
      : PRODUCTOS.filter((p) => p.categoria === r.familia.id && (!r.sub || p.subcategoria === r.sub.slug)).map((p) => ({ url: abs(`/producto/${p.id}`), name: p.nombre }));
    pagina.mainEntity = { '@type': 'ItemList', numberOfItems: items.length, itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, ...x })) };
  }
  return { '@context': 'https://schema.org', '@graph': nodos };
}

// ---------- HTML a Markdown (solo el contenido principal) ----------
const SALTAR = new Set(['SCRIPT', 'STYLE', 'SVG', 'svg', 'FORM', 'BUTTON', 'SELECT', 'INPUT', 'TEXTAREA', 'NOSCRIPT', 'VIDEO', 'IFRAME', 'TEMPLATE']);
const BLOQUES = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'ASIDE', 'UL', 'OL', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TABLE', 'TR', 'DL', 'DT', 'DD', 'FIGURE', 'BLOCKQUOTE', 'NAV', 'MAIN']);

function aMarkdown(el) {
  const lineas = [];
  let actual = '';
  const cortar = () => { const t = actual.replace(/\s+/g, ' ').trim(); if (t) lineas.push(t); actual = ''; };
  const textoEnLinea = (n) => {
    if (n.nodeType === 3) return n.textContent;
    if (n.nodeType !== 1 || SALTAR.has(n.tagName) || n.getAttribute('aria-hidden') === 'true' || n.hidden) return '';
    if (n.tagName === 'BR') return ' ';
    let t = '';
    for (const c of n.childNodes) t += textoEnLinea(c);
    if (n.tagName === 'A') {
      const href = n.getAttribute('href') || '';
      const limpio = t.replace(/\s+/g, ' ').trim();
      if (!limpio) return '';
      if (/^\//.test(href)) return ` [${limpio}](${WEB}${href}) `;
      if (/^(https?:|mailto:|tel:)/.test(href)) return ` [${limpio}](${href}) `;
      return limpio;
    }
    if (n.tagName === 'STRONG' || n.tagName === 'B') { const x = t.trim(); return x ? ` **${x}** ` : ''; }
    return t;
  };
  const tieneBloques = (n) => [...n.children].some((c) => BLOQUES.has(c.tagName));
  const recorrer = (n) => {
    if (n.nodeType === 3) { actual += n.textContent; return; }
    if (n.nodeType !== 1 || SALTAR.has(n.tagName) || n.getAttribute('aria-hidden') === 'true' || n.hidden) return;
    const tag = n.tagName;
    const h = /^H([1-6])$/.exec(tag);
    if (h) { cortar(); const t = textoEnLinea(n).replace(/\s+/g, ' ').trim(); if (t) lineas.push('', `${'#'.repeat(+h[1])} ${t}`, ''); return; }
    if (tag === 'LI' && !tieneBloques(n)) { cortar(); const t = textoEnLinea(n).replace(/\s+/g, ' ').trim(); if (t) lineas.push(`- ${t}`); return; }
    if (tag === 'IMG') return;
    if ((tag === 'P' || tag === 'A' || tag === 'SPAN' || tag === 'DT' || tag === 'DD') && !tieneBloques(n)) {
      if (tag === 'P' || tag === 'DT' || tag === 'DD') cortar();
      actual += textoEnLinea(n);
      if (tag === 'P' || tag === 'DT' || tag === 'DD') cortar();
      return;
    }
    const bloque = BLOQUES.has(tag);
    if (bloque) cortar();
    for (const c of n.childNodes) recorrer(c);
    if (bloque) cortar();
  };
  recorrer(el);
  cortar();
  // Sin líneas repetidas seguidas ni más de una línea en blanco
  const salida = [];
  for (const l of lineas) {
    if (l === '' && salida[salida.length - 1] === '') continue;
    if (l !== '' && l === salida[salida.length - 1]) continue;
    salida.push(l);
  }
  return salida.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const horario = [CONTACTO.horarioSemana, CONTACTO.horarioSabado].filter(Boolean).join(' · ');
const pieMarkdown = [
  '---',
  `**${SITE.nombreCompleto}** · ${CONTACTO.direccion}, ${CONTACTO.region}`,
  `- Horario: ${horario}`,
  `- WhatsApp: ${CONTACTO.whatsapps.map((x) => `[${x.texto}](https://wa.me/${x.numero})`).join(' / ')}`,
  `- ${CONTACTO.telefono ? `Teléfono: [${CONTACTO.telefonoTexto || CONTACTO.telefono}](tel:${CONTACTO.telefono}) · ` : ''}Correo: [${CONTACTO.email}](mailto:${CONTACTO.email})`,
  `- Más páginas: ${WEB}/llms.txt`,
].join('\n');

// ---------- Precargas del <head> ----------
// Página (módulo de src/ui/pages, ver Router.tsx) que carga cada tipo de ruta. El inicio va en el chunk principal.
const PAGINA_DE = {
  motos: 'MotosPages', moto: 'MotosPages', familia: 'CatalogPage', producto: 'ProductDetailPage',
  nosotros: 'AboutUsPage', contacto: 'ContactPage',
  '/404': 'MayoristasPage',
  '/terminos': 'LegalPages', '/privacidad': 'LegalPages', '/cambios-y-devoluciones': 'LegalPages',
};
if (!manifiesto) throw new Error('prerender: falta dist/.vite/manifest.json (build.manifest en vite.config.ts)');
const entrada = manifiesto['index.html'];
/** Archivos que ya baja el HTML (el script principal y sus imports estáticos). */
const yaCargados = new Set();
const marcar = (clave) => {
  const c = manifiesto[clave];
  if (!c || yaCargados.has(c.file)) return;
  yaCargados.add(c.file);
  (c.imports || []).forEach(marcar);
};
marcar('index.html');

/**
 * <link rel="modulepreload"> del chunk de la página y de los chunks que importa (que no estén ya en el
 * principal): así se piden junto con el JS principal y no después de él (R14 de docs/AUDITORIA-RENDIMIENTO.md).
 */
function precargarChunk(pagina) {
  const clave = `src/ui/pages/${pagina}.tsx`;
  if (!manifiesto[clave]) throw new Error(`prerender: ${clave} no está en el manifiesto de Vite (¿cambió Router.tsx?)`);
  const archivos = [];
  const visitar = (k) => {
    const c = manifiesto[k];
    if (!c || yaCargados.has(c.file) || archivos.includes(c.file)) return;
    archivos.push(c.file);
    (c.imports || []).forEach(visitar);
  };
  visitar(clave);
  return archivos.map((f) => `<link rel="modulepreload" crossorigin href="/${f}" />`);
}

// Conexión con la API abierta desde el <head> (DNS, TCP y TLS) mientras baja el JS, que luego pide
// /v1/sitio y /v1/catalogo sin cookies ni encabezados propios (pedir(..., { publico: true })): sin preflight.
// No se precargan esos dos GET con <link rel="preload" as="fetch">: compiten con el póster y Lighthouse
// móvil midió el LCP del inicio y del catálogo ~80 ms peor (docs/AUDITORIA-RENDIMIENTO.md, R12).
const precargaApi = [`<link rel="preconnect" href="${esc(API_PUBLICA)}" crossorigin />`];

/**
 * Póster del hero (LCP del inicio): se precarga en el <head> la variante AVIF que elegirá el <picture>
 * según el ancho (celular: 828 px, computador: 1280 px). Las rutas salen del HTML dibujado (HeroSection.tsx).
 */
function precargarPoster(cuerpo) {
  const picture = /<picture>([\s\S]*?)<\/picture>/.exec(cuerpo)?.[1] ?? '';
  const avif = [...picture.matchAll(/<source\b([^>]*)>/g)]
    .map(([, a]) => ({ media: /media="([^"]*)"/.exec(a)?.[1], tipo: /type="([^"]*)"/.exec(a)?.[1], src: /srcset="([^"]*)"/.exec(a)?.[1] }))
    .filter((x) => x.tipo === 'image/avif' && x.src);
  const celular = avif.find((x) => x.media);
  const computador = avif.find((x) => !x.media);
  if (!celular || !computador) return null;
  const link = (src, media) => `<link rel="preload" as="image" type="image/avif" href="${src}" media="${media}" fetchpriority="high" />`;
  return [link(celular.src, celular.media), link(computador.src, `not all and ${celular.media}`)];
}

// ---------- Plantilla ----------
// motos360:sitio lo lee ficha.php (fichas creadas después de publicar): la dirección del sitio y, fuera de staging, si se indexa
const metaSitio = `<meta name="motos360:sitio" content="${esc(WEB)}"${STAGING ? '' : ' data-indexar'} />`;
writeFileSync(join(DIST, 'spa.html'), plantilla.replace('<head>', () => `<head>\n    ${metaNoindex}\n    ${metaSitio}`));

/**
 * Los íconos SVG se dejan vacíos en el HTML dibujado: pesan más de la mitad de la página y no
 * aportan texto. Conservan su tamaño, así que el diseño no salta; React los dibuja al cargar.
 */
const aligerar = (html) => html.replace(/(<svg\b[^>]*>)[\s\S]*?<\/svg>/g, '$1</svg>');

function armarHtml({ ruta, titulo, descripcion, robots, contenido: completo, ld, md, precargas = [], imagen = '/brand/og-image.jpg' }) {
  const cuerpo = aligerar(completo);
  const cabeza = [
    ...precargas,
    ...precargaApi,
    `<link rel="canonical" href="${esc(abs(ruta))}" />`,
    `<meta property="og:url" content="${esc(abs(ruta))}" />`,
    `<meta name="robots" content="${esc(STAGING ? NOINDEX : robots)}" />`,
    md ? `<link rel="alternate" type="text/markdown" href="${esc(md)}" title="Versión en Markdown" />` : '',
    STAGING ? '' : '<link rel="sitemap" type="application/xml" href="/sitemap.xml" />',
    ld ? jsonLd(ld) : '',
  ].filter(Boolean).join('\n    ');
  // Siempre con funciones de reemplazo (hallazgo B8): con un texto, "$&", "$1" o "$'" escritos en el
  // panel (un nombre, una descripción) se reemplazarían por pedazos de la plantilla y romperían la página
  const html = plantilla
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(titulo)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, (_, a, b) => `${a}${esc(descripcion)}${b}`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, (_, a, b) => `${a}${esc(titulo)}${b}`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, (_, a, b) => `${a}${esc(descripcion)}${b}`)
    // Dirección completa y, en las fichas, la foto del producto: WhatsApp y Facebook no leen rutas relativas
    .replace(/(<meta property="og:image" content=")[^"]*(")/, (_, a, b) => `${a}${esc(img(imagen))}${b}`)
    .replace('</head>', () => `    ${cabeza}\n  </head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${cuerpo}</div>`);
  if (!html.includes(cuerpo.slice(0, 50))) throw new Error(`prerender: no se pudo insertar el contenido de ${ruta}`);
  return html;
}

const meta = (n, a = 'name') => document.head.querySelector(`meta[${a}="${n}"]`)?.getAttribute('content') ?? '';
const problemas = [];
const paginas = [];

for (const r of rutas) {
  await dibujar(r.ruta);
  const titulo = document.title;
  const descripcion = meta('description');
  const robots = meta('robots') || 'index, follow';
  const h1 = raiz.querySelectorAll('h1').length;
  if (h1 !== 1) problemas.push(`${r.ruta}: ${h1} títulos h1`);
  if (!STAGING && /noindex/.test(robots)) problemas.push(`${r.ruta}: quedó como noindex`);
  // En staging la app misma (usePageMeta) tiene que pedir noindex: es lo que ve un buscador que ejecuta JS
  if (STAGING && !/noindex/.test(robots)) problemas.push(`${r.ruta}: en staging la app no puso noindex (¿VITE_AMBIENTE llegó a usePageMeta?)`);
  const main = raiz.querySelector('main');
  const markdown = `${aMarkdown(main)}\n\n${pieMarkdown}\n`;
  let precargas = [];
  if (r.ruta === '/') {
    precargas = precargarPoster(raiz.innerHTML) ?? [];
    if (!precargas.length) problemas.push('/: no se encontró el <picture> del hero con fuentes AVIF para precargar el póster');
  } else {
    const pagina = PAGINA_DE[r.tipo] ?? PAGINA_DE[r.ruta];
    if (!pagina) throw new Error(`prerender: falta la página de ${r.ruta} (tipo ${r.tipo}) en PAGINA_DE`);
    precargas = precargarChunk(pagina);
  }
  const imagen = r.tipo === 'producto' ? r.item.imagenLg || r.item.imagen : r.tipo === 'moto' ? r.item.imagenLg || r.item.imagenes[0] : undefined;
  const html = armarHtml({ ruta: r.ruta, titulo, descripcion, robots, contenido: raiz.innerHTML, ld: grafo(r, titulo, descripcion), md: mdDe(r.ruta), precargas, imagen });
  const md = `<!-- ${titulo} · ${abs(r.ruta)} -->\n> ${descripcion}\n\n${markdown}`;
  if (r.ruta === '/') {
    escribir(join(DIST, 'index.html'), html);
    escribir(join(DIST, '_paginas/index.md'), md);
  } else {
    escribir(join(DIST, `_paginas${r.ruta}.html`), html);
    escribir(join(DIST, `_paginas${r.ruta}.md`), md);
  }
  paginas.push({ ...r, titulo, descripcion, bytes: Buffer.byteLength(html), bytesMd: Buffer.byteLength(md) });
}

// Página 404
await dibujar('/esta-ruta-no-existe');
const html404 = armarHtml({
  ruta: '/404', titulo: document.title, descripcion: meta('description'), robots: 'noindex, nofollow',
  contenido: raiz.innerHTML, ld: null, md: null, precargas: precargarChunk(PAGINA_DE['/404']),
}).replace(/\s*<link rel="canonical"[^>]*>/, '').replace(/\s*<meta property="og:url"[^>]*>/, '');
escribir(join(DIST, '404.html'), html404);

root.unmount();
await server.close();

// ---------- sitemap.xml (en staging no se publica) ----------
const hoy = new Date().toISOString().slice(0, 10);
if (!STAGING) escribir(join(DIST, 'sitemap.xml'), [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...paginas.filter((p) => !vacia(p)).map((p) => `  <url><loc>${esc(abs(p.ruta))}</loc><lastmod>${hoy}</lastmod><priority>${p.prioridad}</priority></url>`),
  '</urlset>',
  '',
].join('\n'));

// ---------- llms.txt ----------
const enlace = (p) => `- [${p.titulo.replace(/ \| .*$/, '')}](${WEB}${mdDe(p.ruta)}): ${p.descripcion}`;
const porRuta = Object.fromEntries(paginas.map((p) => [p.ruta, p]));
const llms = [
  `# ${SITE.nombreCompleto}`,
  '',
  ...(STAGING ? ['> Ambiente de pruebas (staging): los precios, el stock y los pedidos de este sitio no son reales.', ''] : []),
  `> ${resumenSitio} Local en ${CONTACTO.direccion}, ${CONTACTO.region}. Las ventas se cotizan por WhatsApp o en el local.`,
  '',
  `- Dirección: ${CONTACTO.direccion}, ${CONTACTO.region} ([mapa](${SITE.mapsLink}))`,
  `- Horario: ${horario}`,
  `- WhatsApp: ${CONTACTO.whatsapps.map((x) => `${x.texto} (https://wa.me/${x.numero})`).join(' / ')}`,
  `- ${CONTACTO.telefono ? `Teléfono: ${CONTACTO.telefonoTexto || CONTACTO.telefono} · ` : ''}Correo: ${CONTACTO.email}`,
  ...(CONTACTO.instagram ? [`- Instagram: ${CONTACTO.instagram}`] : []),
  '',
  'Cada página del sitio tiene una versión en Markdown: agrega .md a la URL (el inicio es /index.md) o pide la página con la cabecera Accept: text/markdown.',
  '',
  '## Páginas principales',
  ...['/', '/motos', ...FAMILIAS.map((f) => f.href), '/nosotros', '/contacto'].filter((x) => porRuta[x]).map((x) => enlace(porRuta[x])),
  '',
  '## Motos 0 km',
  ...MOTOS.map((m) => `- [${m.nombre}](${WEB}/motos/${m.id}.md): ${m.anio}, ${m.cilindrada} cc, ${m.precio ? `$${m.precio.toLocaleString('es-CL')} CLP` : 'precio a consultar'}`),
  '',
  '## Catálogo de productos',
  ...FAMILIAS.flatMap((f) => [
    `- [${f.nombre}](${WEB}${f.href}.md): ${PRODUCTOS.filter((p) => p.categoria === f.id).length} productos`,
    ...f.subcategorias.filter((s) => cuantos(f, s)).map((s) => `  - [${s.nombre}](${WEB}${f.href}/${s.slug}.md): ${cuantos(f, s)} productos`),
  ]),
  '',
  '## Herramientas para agentes',
  `- Servidor MCP (Streamable HTTP, solo lectura, con los precios al día): ${URL_MCP} · ficha: ${WEB}/.well-known/mcp/server-card.json`,
  '- En el navegador, el sitio registra herramientas WebMCP: buscar_productos, ver_producto, listar_motos y datos_contacto.',
  '',
  '## Políticas',
  ...['/terminos', '/privacidad', '/cambios-y-devoluciones'].map((x) => enlace(porRuta[x])),
  '',
  ...(STAGING ? [] : [
    '## Optional',
    `- [Mapa del sitio](${WEB}/sitemap.xml): todas las páginas, incluidas las ${PRODUCTOS.length} fichas de producto`,
    '',
  ]),
].join('\n');
escribir(join(DIST, 'llms.txt'), llms);

// ---------- Ficha del servidor MCP (el servidor vive en la API) ----------
const ficha = await (await fetchReal(`${API_BUILD}/.well-known/mcp/server-card.json`)).json();
ficha.endpoint = URL_MCP;
ficha.remotes = ficha.remotes.map((x) => ({ ...x, url: URL_MCP }));
escribir(join(DIST, '.well-known/mcp/server-card.json'), `${JSON.stringify(ficha, null, 2)}\n`);

// ---------- .htaccess: redirecciones de subcategorías antiguas y del MCP anterior ----------
const htaccess = join(DIST, '.htaccess');
const alias = Object.entries(SUBCATEGORIA_ALIAS).flatMap(([fam, m]) =>
  Object.entries(m)
    // Una subcategoría que hoy existe con ese slug (por ejemplo, creada por el dueño) no se redirige
    .filter(([viejo]) => !FAMILIAS.some((f) => f.id === fam && f.subcategorias.some((s) => s.slug === viejo)))
    .map(([viejo, nuevo]) => `  RewriteRule ^${fam}/${viejo}/?$ /${fam}/${nuevo} [R=301,L]`));
let ht = readFileSync(htaccess, 'utf8');
for (const marca of ['# @alias-subcategorias', '# @mcp', '# @fotos-php']) {
  if (!ht.includes(marca)) throw new Error(`prerender: falta la marca ${marca} en public/.htaccess`);
}
ht = ht
  .replace('  # @alias-subcategorias', () => `  # Subcategorías con nombre antiguo (generado por scripts/prerender.mjs)\n${alias.join('\n')}`)
  // 308 conserva el POST: los agentes que tenían la dirección anterior siguen funcionando
  .replace('  # @mcp', () => `  RewriteRule ^api/mcp/?$ ${URL_MCP} [R=308,L]`)
  // Fotos del panel PHP antiguo (corte 8.6): /api/foto.php?f=<nombre> → <API>/v1/fotos/<nombre> (el "?" final quita la consulta)
  .replace('  # @fotos-php', () => `  RewriteCond %{QUERY_STRING} (^|&)f=([a-f0-9]{24}(-480)?\\.(webp|jpg))(&|$)\n  RewriteRule ^api/foto\\.php$ ${API_PUBLICA}/v1/fotos/%2? [R=301,L]`);
writeFileSync(htaccess, ht);

// ---------- Resumen ----------
const kb = (b) => `${(b / 1024).toFixed(0)} KB`;
const masGrande = [...paginas].sort((a, b) => b.bytes - a.bytes)[0];
console.log(`prerender: ${paginas.length} páginas + 404${STAGING ? ' (staging, noindex)' : ''} en ${((Date.now() - inicio) / 1000).toFixed(1)} s con datos de ${API_BUILD} · más pesada ${masGrande.ruta} (${kb(masGrande.bytes)})`);
if (problemas.length) {
  console.error('prerender: revisar\n  ' + problemas.join('\n  '));
  process.exit(1);
}
process.exit(0);
