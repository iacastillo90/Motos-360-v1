// Prueba del build para buscadores y agentes: levanta la API real con un MongoDB de prueba, cambia un
// precio y oculta un producto como lo haría el dueño, compila la tienda (vite build + prerender) y
// revisa las páginas dibujadas, el sitemap, llms.txt, la ficha MCP y el .htaccess.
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
const visibles = await productos.countDocuments({ oculto: { $ne: true }, eliminadoEn: null });

const env = leerEnv({ NODE_ENV: 'test', MONGODB_URI: URI, JWT_SECRET: 'p'.repeat(40), CORS_ORIGINS: 'https://motos360.cl' });
const server = crearApp({ env, log: crearLogger('silent', false), factorLimites: 100 }).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const local = `http://127.0.0.1:${server.address().port}`;

// --- Build (en otro proceso: la API de este sigue respondiendo) ---
const build = await new Promise((resolve) => {
  const p = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
    cwd: ROOT,
    env: { ...process.env, VITE_API_URL: PUBLICA, PRERENDER_API_URL: local, PRERENDER_REQUERIDO: '1' },
  });
  let salida = '';
  p.stdout.on('data', (d) => { salida += d; });
  p.stderr.on('data', (d) => { salida += d; });
  p.on('close', (code) => resolve({ code, salida }));
});

check('build: termina bien', build.code === 0, build.salida.split('\n').slice(-15).join('\n'));
const leer = (r) => (existsSync(join(DIST, r)) ? readFileSync(join(DIST, r), 'utf8') : '');
const lineaPrerender = build.salida.split('\n').find((l) => l.startsWith('prerender:')) ?? '';
console.log('     ', lineaPrerender);

// --- Páginas ---
const inicio = leer('index.html');
check('inicio: viene dibujado con su título', /<div id="root"><.+<\/div>/s.test(inicio) && /<h1/.test(inicio));
// Hero (6.3, T1): el título se ve sin JavaScript, el póster es la imagen principal y el video no compite con él
const h1Inicio = inicio.match(/<h1[^>]*>.*?<\/h1>/s)?.[0] ?? '';
check('inicio: el título se ve completo sin JS (sin opacity ni animación congelada)', h1Inicio && !/style=|anim-/.test(h1Inicio), h1Inicio.slice(0, 200));
check('inicio: póster del hero en AVIF de 828 px para celular y con prioridad alta', /<source media="\(max-width: 767px\)" type="image\/avif" srcset="\/video\/hero-poster-828\.avif">/.test(inicio) && /<img[^>]*fetchpriority="high"[^>]*src="\/video\/hero-poster\.jpg"/.test(inicio));
check('inicio: el video no se descarga con la página (preload="none" y sin src)', /<video preload="none"(?![^>]*\ssrc=)[^>]*>/.test(inicio));
check('inicio: botón para pausar el video', /<button[^>]*aria-pressed="true"[^>]*aria-label="Pausar video de fondo"/.test(inicio));
for (const f of ['hero-poster-828.avif', 'hero-poster-828.webp', 'hero-poster-828.jpg', 'hero-poster-1280.avif', 'hero-poster-1280.webp', 'hero-movil.mp4']) {
  check(`inicio: existe public/video/${f}`, existsSync(join(DIST, 'video', f)));
}
const jsInicial = [...inicio.matchAll(/<(?:script type="module"[^>]*src|link rel="modulepreload"[^>]*href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
check('inicio: la librería motion no va en el JS inicial', jsInicial.length > 0 && jsInicial.every((f) => !/framerAppearId|MotionConfig/.test(leer(f))), jsInicial.join(', '));
check('inicio: JSON-LD del negocio con el contacto de la API', inicio.includes('"LocalBusiness"') && inicio.includes('ventas@motos360.cl'));
const bateria = leer('_paginas/producto/motor-baterias-02.html');
check('producto: muestra el precio que dejó el dueño', bateria.includes('$45.990') && bateria.includes('"price":45990'), bateria.length ? '' : 'no existe');
check('producto: canónica y versión Markdown', bateria.includes('rel="canonical" href="https://motos360.cl/producto/motor-baterias-02"') && bateria.includes('type="text/markdown"'));
check('producto oculto: no se dibuja', !existsSync(join(DIST, '_paginas/producto/motor-baterias-01.html')));
const md = leer('_paginas/contacto.md');
check('Markdown de contacto: trae teléfono y correo', md.includes('ventas@motos360.cl') && /\[\+56 2 2665 6175\]\(tel:/.test(md));
const n404 = leer('404.html');
check('404: página de error sin canónica y noindex', n404.includes('noindex') && !n404.includes('rel="canonical"'));
check('spa.html para /admin', leer('spa.html').includes('noindex'));

// --- Índices ---
const sitemap = leer('sitemap.xml');
const urls = (sitemap.match(/<loc>/g) || []).length;
check('sitemap: una URL por página pública', urls > visibles && sitemap.includes('https://motos360.cl/producto/motor-baterias-02') && !sitemap.includes('motor-baterias-01<'), String(urls));
const llms = leer('llms.txt');
check('llms.txt: contacto, motos y el MCP de la API', llms.startsWith('# Motos 360 Importadora') && llms.includes('## Motos 0 km') && llms.includes(`${PUBLICA}/mcp`));
const ficha = JSON.parse(leer('.well-known/mcp/server-card.json') || '{}');
check('ficha MCP: apunta a la API pública', ficha.endpoint === `${PUBLICA}/mcp` && ficha.remotes?.[0]?.url === `${PUBLICA}/mcp`, JSON.stringify(ficha.endpoint));
const ht = leer('.htaccess');
check('.htaccess: redirige el MCP anterior y las subcategorías antiguas', ht.includes(`RewriteRule ^api/mcp/?$ ${PUBLICA}/mcp [R=308,L]`) && ht.includes('cercha-partida') && !ht.includes('# @'));
check('.htaccess: /about, /contact, /terms y /privacy redirigen 301 a las páginas en español', ['^(about|about-us)/?$ /nosotros', '^contact/?$ /contacto', '^(terms|terms-of-service|legal)/?$ /terminos', '^(privacy|privacy-policy)/?$ /privacidad'].every((r) => ht.includes(`RewriteRule ${r} [R=301,L]`)));
check('WebMCP temprano: index.html trae el registro y la API pública', inicio.includes(`<meta name="motos360:api" content="${PUBLICA}"`) && inicio.includes('document.modelContext') && inicio.includes('navigator.modelContext'));
check('robots.txt: declara el sitemap y bloquea el panel', /Sitemap: https:\/\/motos360\.cl\/sitemap\.xml/.test(leer('robots.txt')) && leer('robots.txt').includes('Disallow: /admin'));
check('el sitio compilado apunta a la API pública', readFileSync(join(DIST, 'assets', readdirSync(join(DIST, 'assets')).find((f) => /^index-.*\.js$/.test(f))), 'utf8').includes(PUBLICA));

server.close();
await mongoose.connection.dropDatabase();
await mongoose.disconnect();
console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
