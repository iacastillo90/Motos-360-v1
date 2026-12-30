// Prueba del build para buscadores y agentes: levanta la API real con un MongoDB de prueba, cambia un
// precio y oculta un producto como lo haría el dueño, compila la tienda (vite build + prerender) y
// revisa las páginas dibujadas, el sitemap, llms.txt, la ficha MCP y el .htaccess.
// Antes compila una vez como staging (VITE_AMBIENTE=staging, tarea 8.1) y revisa que todo quede con noindex;
// el build final es el de producción, que no debe traer nada de eso.
//
// Necesita MongoDB corriendo (docker compose up -d mongo). Deja el resultado en apps/web/dist.
import { spawn } from 'child_process';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';
import { register } from 'tsx/esm/api';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const API = join(ROOT, '../api');
const DIST = join(ROOT, 'dist');
const PUBLICA = 'https://api.motos360.cl';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

// --- API real en este proceso ---
register();
const mongoose = (await import('mongoose')).default;
const URI = process.env.MONGODB_URI_TEST?.replace(/motos360_test$/, 'motos360_prerender_test') ?? 'mongodb://localhost:27017/motos360_prerender_test';
await mongoose.connect(URI, { serverSelectionTimeoutMS: 5000 });
await mongoose.connection.dropDatabase();
const { crearApp } = await import(`${API}/src/app.ts`);
const { leerEnv } = await import(`${API}/src/config/env.ts`);
const { crearLogger } = await import(`${API}/src/lib/logger.ts`);
const { cargarCatalogoInicial } = await import(`${API}/src/seed/seed.ts`);
await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
await cargarCatalogoInicial();
// Cambios del dueño: nuevo precio y un producto oculto
const productos = mongoose.connection.collection('productos');
await productos.updateOne({ slug: 'motor-baterias-02' }, { $set: { precio: 45990, editadoEn: new Date() } });
await productos.updateOne({ slug: 'motor-baterias-01' }, { $set: { oculto: true } });
// Stock de muestra sin confirmar: la tienda no publica el número
await productos.updateOne({ slug: 'motor-baterias-04' }, { $set: { stockDeMuestra: true, stock: 777, oculto: false } });
// Una subcategoría completa oculta: no se ofrece vacía
await productos.updateMany({ subcategoria: 'reloj-velocimetro' }, { $set: { oculto: true } });
// Hallazgo B8: patrones especiales de String.replace escritos en el panel no deben romper el prerender
const NOMBRE_RARO = "Batería $& $1 $` $' $$ prueba";
await productos.updateOne({ slug: 'motor-baterias-03' }, { $set: { nombre: NOMBRE_RARO, editadoEn: new Date() } });
const visibles = await productos.countDocuments({ oculto: { $ne: true }, eliminadoEn: null });

const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: URI, JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: 'https://motos360.cl' });
const server = crearApp({ env, log: crearLogger('silent', false), factorLimites: 100 }).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const local = `http://127.0.0.1:${server.address().port}`;

// --- Build (en otro proceso: la API de este sigue respondiendo) ---
const compilar = (extra = {}) => new Promise((resolve) => {
  const env = { ...process.env, VITE_API_URL: PUBLICA, PRERENDER_API_URL: local, PRERENDER_REQUERIDO: '1', VITE_AMBIENTE: '', ...extra };
  const p = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd: ROOT, env });
  let salida = '';
  p.stdout.on('data', (d) => { salida += d; });
  p.stderr.on('data', (d) => { salida += d; });
  p.on('close', (code) => resolve({ code, salida }));
});
const leer = (r) => (existsSync(join(DIST, r)) ? readFileSync(join(DIST, r), 'utf8') : '');
const lineaDe = (b) => b.salida.split('\n').filter((l) => l.startsWith('prerender:')).pop() ?? '';
/** Todas las páginas HTML que se publican (inicio, 404, spa y _paginas/). */
const paginasHtml = () => {
  const lista = ['index.html', '404.html', 'spa.html'];
  const recorrer = (dir) => {
    for (const e of readdirSync(join(DIST, dir), { withFileTypes: true })) {
      const r = `${dir}/${e.name}`;
      if (e.isDirectory()) recorrer(r);
      else if (r.endsWith('.html')) lista.push(r);
    }
  };
  recorrer('_paginas');
  return lista;
};
const robotsDe = (html) => [...html.matchAll(/<meta name="robots" content="([^"]*)"/g)].map((m) => m[1]);

// --- Staging (8.1): noindex en todas las páginas, robots.txt que bloquea todo y sin sitemap ---
// Con la carga de las páginas demorada: en una máquina lenta se guardaba una página con el contenido de la anterior
const buildStaging = await compilar({ VITE_AMBIENTE: 'staging', PRERENDER_DEMORA_MS: '400' });
check('staging: el build termina bien', buildStaging.code === 0, buildStaging.salida.split('\n').slice(-15).join('\n'));
console.log('     ', lineaDe(buildStaging));
{
  const htmls = paginasHtml();
  const sinNoindex = htmls.filter((f) => { const r = robotsDe(leer(f)); return r.length !== 1 || r[0] !== 'noindex, nofollow'; });
  check(`staging: las ${htmls.length} páginas dibujadas traen una sola <meta name="robots" content="noindex, nofollow">`, htmls.length > visibles && !sinNoindex.length, sinNoindex.slice(0, 5).join(', '));
  const h1 = (f) => (leer(f).match(/<h1[^>]*>(.*?)<\/h1>/s)?.[1] ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const h1Inicio = h1('index.html');
  const primeras = ['motos', 'repuestos', 'nosotros', 'contacto', 'terminos', 'motos/motorrad-ttx250', 'producto/motor-baterias-02'].map((p) => [p, h1(`_paginas/${p}.html`)]);
  check('carga lenta: cada página guarda su propio contenido y no el de la anterior', h1Inicio && new Set([h1Inicio, ...primeras.map(([, t]) => t)]).size === primeras.length + 1 && /^Motos 0 km$/i.test(primeras[0][1]) && /YTX5L-BS/.test(primeras[6][1]), JSON.stringify([['inicio', h1Inicio], ...primeras]));
  check('staging: el producto también tiene noindex', robotsDe(leer('_paginas/producto/motor-baterias-02.html'))[0] === 'noindex, nofollow');
  check('staging: spa.html no autoriza a ficha.php a indexar', !leer('spa.html').includes('data-indexar'));
  const robots = leer('robots.txt');
  check('staging: robots.txt bloquea todo y no declara sitemap', /^User-agent: \*$/m.test(robots) && /^Disallow: \/$/m.test(robots) && !/^Allow:/m.test(robots) && !/Sitemap:/i.test(robots), robots);
  check('staging: no se publica sitemap.xml ni se enlaza', !existsSync(join(DIST, 'sitemap.xml')) && !leer('index.html').includes('rel="sitemap"') && !leer('llms.txt').includes('sitemap.xml'));
  const ht = leer('.htaccess');
  check('staging: el .htaccess manda X-Robots-Tag: noindex en todo', ht.includes('Header always set X-Robots-Tag "noindex, nofollow"') && !ht.includes('</sitemap.xml>'));
  check('staging: llms.txt avisa que es un ambiente de pruebas', leer('llms.txt').includes('Ambiente de pruebas'));
}

// --- Producción ---
const build = await compilar();
check('build: termina bien', build.code === 0, build.salida.split('\n').slice(-15).join('\n'));
console.log('     ', lineaDe(build));

// --- Páginas ---
const inicio = leer('index.html');
check('inicio: viene dibujado con su título', /<div id="root"><.+<\/div>/s.test(inicio) && /<h1/.test(inicio));
// Hero (6.3, T1): el título se ve sin JavaScript, el póster es la imagen principal y el video no compite con él
const h1Inicio = inicio.match(/<h1[^>]*>.*?<\/h1>/s)?.[0] ?? '';
check('inicio: el título se ve completo sin JS (sin opacity ni animación congelada)', h1Inicio && !/style=|anim-/.test(h1Inicio), h1Inicio.slice(0, 200));
// En verano (mismas fechas que esVerano) el hero es la playa con scroll y su portada cambia según la forma de la pantalla
const diaHoy = (new Date().getMonth() + 1) * 100 + new Date().getDate();
const poster = diaHoy >= 1221 || diaHoy <= 320
  ? { celular: '<source media="(max-aspect-ratio: 1/1)" type="image/avif" srcset="/verano/portada-vertical.avif">', img: '/verano/portada.webp' }
  : { celular: '<source media="(max-width: 767px)" type="image/avif" srcset="/video/hero-poster-828.avif">', img: '/video/hero-poster.jpg' };
const imgPoster = (inicio.match(/<img[^>]*>/g) || []).find((x) => x.includes(`src="${poster.img}"`));
check('inicio: póster del hero en AVIF para celular y con prioridad alta', inicio.includes(poster.celular) && !!imgPoster?.includes('fetchpriority="high"'));
check('inicio: el video no se descarga con la página (preload="none" y sin src)', /<video preload="none"(?![^>]*\ssrc=)[^>]*>/.test(inicio));
check('inicio: botón para pausar el video', /<button[^>]*aria-pressed="true"[^>]*aria-label="Pausar video de fondo"/.test(inicio));
for (const f of ['hero-poster-828.avif', 'hero-poster-828.webp', 'hero-poster-828.jpg', 'hero-poster-1280.avif', 'hero-poster-1280.webp', 'hero-movil.mp4']) {
  check(`inicio: existe public/video/${f}`, existsSync(join(DIST, 'video', f)));
}
const jsInicial = [...inicio.matchAll(/<(?:script type="module"[^>]*src|link rel="modulepreload"[^>]*href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
check('inicio: la librería motion no va en el JS inicial', jsInicial.length > 0 && jsInicial.every((f) => !/framerAppearId|MotionConfig/.test(leer(f))), jsInicial.join(', '));
check('inicio: el aviso de cookies no viene dibujado en el HTML (solo su contenedor vacío y el script que lo muestra si falta elegir)', /<div id="aviso-cookies"><\/div>\s*<script id="aviso-cookies-temprano">/.test(inicio) && !/<section[^>]*aria-label="Aviso de cookies"/.test(inicio.replace(/<script\b[\s\S]*?<\/script>/g, '')));
check('inicio: el aviso de cookies no va en el JS inicial (se baja aparte)', jsInicial.every((f) => !leer(f).includes('Aviso de cookies')));
check('inicio: JSON-LD del negocio con el contacto de la API', inicio.includes('"LocalBusiness"') && inicio.includes('ventas@motos360.cl'));
const bateria = leer('_paginas/producto/motor-baterias-02.html');
check('producto: muestra el precio que dejó el dueño', bateria.includes('$45.990') && bateria.includes('"price":45990'), bateria.length ? '' : 'no existe');
check('producto: canónica y versión Markdown', bateria.includes('rel="canonical" href="https://motos360.cl/producto/motor-baterias-02"') && bateria.includes('type="text/markdown"'));
{
  const raro = leer('_paginas/producto/motor-baterias-03.html');
  const esperado = NOMBRE_RARO.replace(/&/g, '&amp;');
  const titulo = raro.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
  const ogTitulo = raro.match(/<meta property="og:title" content="([^"]*)"/)?.[1] ?? '';
  check('producto con "$&", "$1", "$`", "$\'" y "$$" en el nombre: título, og:title y cuerpo quedan tal cual (B8)',
    titulo.includes(esperado) && ogTitulo.includes(esperado) && raro.includes(`>${esperado}<`) && (raro.match(/<\/head>/g) ?? []).length === 1,
    `${titulo} | ${ogTitulo}`);
}
check('producto oculto: no se dibuja', !existsSync(join(DIST, '_paginas/producto/motor-baterias-01.html')));
const md = leer('_paginas/contacto.md');
check('Markdown de contacto: trae los WhatsApp y el correo, sin teléfono fijo', md.includes('ventas@motos360.cl') && md.includes('https://wa.me/56987654987') && !md.includes('(tel:'));
const n404 = leer('404.html');
check('404: página de error sin canónica y noindex', n404.includes('noindex') && !n404.includes('rel="canonical"'));
check('spa.html para /admin', leer('spa.html').includes('noindex'));
check('spa.html: trae la dirección del sitio y el permiso de indexar que usa ficha.php', leer('spa.html').includes('<meta name="motos360:sitio" content="https://motos360.cl" data-indexar />') && existsSync(join(DIST, 'ficha.php')));
check('producto: og:image con la foto y la dirección completa', /<meta property="og:image" content="https:\/\/motos360\.cl\/img\/motor\/baterias\/bateria-02-1200\.webp"/.test(bateria), bateria.match(/<meta property="og:image"[^>]*>/)?.[0]);
{
  const motos = leer('_paginas/motos.html');
  check('/motos: la imagen de fondo, oculta en el celular, carga perezosa y con su srcset', /<img[^>]*bento-motos-800\.webp"[^>]*>/.test(motos) && /loading="lazy"/.test(motos.match(/<img[^>]*bento-motos-800\.webp"[^>]*>/)[0]));
  const fotos = [...motos.matchAll(/<img[^>]*-480\.webp 480w[^>]*>/g)].map((m) => m[0]).filter((x) => !x.includes('bento'));
  check('/motos: solo la primera foto va con prioridad alta', /fetchpriority="high"/.test(fotos[0]) && !/loading="lazy"/.test(fotos[0]) && fotos.slice(1).every((x) => /loading="lazy"/.test(x)), String(fotos.length));
}
check('inicio: og:image con la dirección completa', inicio.includes('<meta property="og:image" content="https://motos360.cl/brand/og-image.jpg"'));

// --- Índices ---
const sitemap = leer('sitemap.xml');
const urls = (sitemap.match(/<loc>/g) || []).length;
check('sitemap: una URL por página pública', urls > visibles && sitemap.includes('https://motos360.cl/producto/motor-baterias-02') && !sitemap.includes('motor-baterias-01<'), String(urls));
{
  const f = leer('_paginas/producto/motor-baterias-04.html');
  const otra = leer('_paginas/producto/motor-baterias-02.html');
  check('stock por confirmar: la ficha y la tarjeta dicen "Consultar disponibilidad", sin número ni disponibilidad para Google', f.includes('Consultar disponibilidad') && !f.includes('777') && !f.includes('"availability"')
    && otra.includes('"availability"') && leer('_paginas/repuestos/baterias.html').includes('Consultar disponibilidad'));
}
check('subcategoría sin productos: conserva su página, pero sin sitemap, llms.txt ni menú', existsSync(join(DIST, '_paginas/repuestos/reloj-velocimetro.html'))
  && !sitemap.includes('/repuestos/reloj-velocimetro<') && sitemap.includes('/repuestos/bujias<')
  && !leer('llms.txt').includes('/repuestos/reloj-velocimetro.md') && !leer('index.html').includes('href="/repuestos/reloj-velocimetro"')
  && !leer('_paginas/repuestos.html').includes('href="/repuestos/reloj-velocimetro"') && leer('_paginas/repuestos.html').includes('href="/repuestos/bujias"'));
const llms = leer('llms.txt');
check('llms.txt: contacto, motos y el MCP de la API', llms.startsWith('# Motos 360 Importadora') && llms.includes('## Motos 0 km') && llms.includes(`${PUBLICA}/mcp`));
const ficha = JSON.parse(leer('.well-known/mcp/server-card.json') || '{}');
check('ficha MCP: apunta a la API pública', ficha.endpoint === `${PUBLICA}/mcp` && ficha.remotes?.[0]?.url === `${PUBLICA}/mcp`, JSON.stringify(ficha.endpoint));
const ht = leer('.htaccess');
check('.htaccess: redirige el MCP anterior y las subcategorías antiguas', ht.includes(`RewriteRule ^api/mcp/?$ ${PUBLICA}/mcp [R=308,L]`) && ht.includes('cercha-partida') && !ht.includes('# @'));
check('.htaccess: /about, /contact, /terms y /privacy redirigen 301 a las páginas en español', ['^(about|about-us)/?$ /nosotros', '^contact/?$ /contacto', '^(terms|terms-of-service|legal)/?$ /terminos', '^(privacy|privacy-policy)/?$ /privacidad'].every((r) => ht.includes(`RewriteRule ${r} [R=301,L]`)));
check('WebMCP temprano: index.html trae el registro y la API pública', inicio.includes(`<meta name="motos360:api" content="${PUBLICA}"`) && inicio.includes('document.modelContext') && inicio.includes('navigator.modelContext'));
check('robots.txt: declara el sitemap y bloquea el panel', /Sitemap: https:\/\/motos360\.cl\/sitemap\.xml/.test(leer('robots.txt')) && leer('robots.txt').includes('Disallow: /admin'));
// Sin VITE_AMBIENTE no queda nada del modo staging (8.1)
{
  const publicas = paginasHtml().filter((f) => f.startsWith('_paginas/') || f === 'index.html');
  const conNoindex = publicas.filter((f) => robotsDe(leer(f)).some((r) => /noindex/.test(r)));
  check('producción: ninguna página pública con noindex', publicas.length > visibles && !conNoindex.length, conNoindex.slice(0, 5).join(', '));
  check('producción: las páginas piden index, follow', robotsDe(inicio)[0] === 'index, follow' && robotsDe(bateria)[0] === 'index, follow');
  check('producción: robots.txt no bloquea todo y el .htaccess no manda X-Robots-Tag', !/^Disallow: \/$/m.test(leer('robots.txt')) && !ht.includes('X-Robots-Tag') && existsSync(join(DIST, 'sitemap.xml')) && !llms.includes('Ambiente de pruebas'));
}
check('el sitio compilado apunta a la API pública', readFileSync(join(DIST, 'assets', readdirSync(join(DIST, 'assets')).find((f) => /^index-.*\.js$/.test(f))), 'utf8').includes(PUBLICA));

server.close();
await mongoose.connection.dropDatabase();
await mongoose.disconnect();
console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
