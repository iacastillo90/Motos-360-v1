// Fichas creadas en el panel después de publicar (public/ficha.php): el enlace directo a un producto o una moto
// sin página dibujada responde 200 con su título y su foto, y lo que no existe sigue siendo 404 real.
// Corre ficha.php con el servidor de PHP contra una API falsa, y revisa la regla de public/_paginas/.htaccess.
// No necesita MongoDB ni el build. Sin PHP instalado revisa solo la regla y avisa (en el CI, sin PHP falla).
import { spawn, spawnSync } from 'child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { createServer } from 'http';
import { tmpdir } from 'os';
import { fileURLToPath } from 'url';
import { join } from 'path';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

// --- Regla de _paginas/.htaccess ---
const reglas = [...readFileSync(join(PUBLIC, '_paginas/.htaccess'), 'utf8').matchAll(/^\s*RewriteCond %\{REQUEST_FILENAME\} !-f\s+RewriteRule (\S+) (\S+) \[L\]/gm)];
const destino = (p) => reglas.find(([, patron]) => new RegExp(patron).test(p))?.[2];
check('.htaccess: producto y moto sin página dibujada van a ficha.php', destino('producto/casco-nuevo-01.html') === '/ficha.php' && destino('motos/moto-nueva.html') === '/ficha.php');
check('.htaccess: el resto sigue en 404.php', ['no-existe.html', 'producto/a/b.html', 'producto/x.md', 'repuestos/nueva.html'].every((p) => destino(p) === '/404.php'));

if (spawnSync('php', ['-v']).status !== 0) {
  if (process.env.CI) check('PHP disponible en el CI', false);
  else console.log('Sin PHP instalado: no se prueba ficha.php (el CI sí la prueba)');
} else {
  // --- API falsa ---
  const items = {
    '/v1/productos/casco-nuevo': { id: 'casco-nuevo', nombre: 'Casco "Pro" & $1 <b>', marca: 'LS2', descripcion: '', imagen: '/img/a.webp', imagenLg: 'https://api.motos360.cl/v1/fotos/x.webp' },
    '/v1/productos/sin-marca': { id: 'sin-marca', nombre: 'Guantes', marca: 'Genérico', imagen: '/img/g.webp', descripcion: `Protección ${'cómoda y ñandú '.repeat(20)}` },
    '/v1/productos/generico': { id: 'generico', nombre: 'Espejo', marca: 'Genérico', imagen: '/img/e.webp' },
    '/v1/motos/moto-nueva': { id: 'moto-nueva', nombre: 'Moto X', marca: 'Motorrad', modelo: 'R300', descripcion: 'Una moto.', imagenLg: '/img/m.webp' },
  };
  const pedidas = [];
  const api = createServer((req, res) => {
    pedidas.push(req.url);
    if (req.url.endsWith('/caida')) return res.writeHead(500).end('x');
    const i = items[req.url];
    res.writeHead(i ? 200 : 404, { 'Content-Type': 'application/json' }).end(JSON.stringify(i ?? { error: 'No existe' }));
  }).listen(0, '127.0.0.1');
  await new Promise((r) => api.once('listening', r));

  // --- Sitio publicado de mentira ---
  const dir = mkdtempSync(join(tmpdir(), 'fichas-'));
  for (const f of ['ficha.php', '404.php']) copyFileSync(join(PUBLIC, f), join(dir, f));
  writeFileSync(join(dir, '404.html'), '<title>Página no encontrada</title>');
  writeFileSync(join(dir, 'router.php'), "<?php require __DIR__ . '/ficha.php';");
  const indice = readFileSync(join(PUBLIC, '../index.html'), 'utf8').replace(/(<meta name="motos360:api" content=")[^"]*/, `$1http://127.0.0.1:${api.address().port}`);
  const spa = (indexar) => writeFileSync(join(dir, 'spa.html'), indice.replace('<head>', `<head>\n<meta name="robots" content="noindex, nofollow" />\n<meta name="motos360:sitio" content="https://motos360.cl"${indexar ? ' data-indexar' : ''} />`));
  spa(true);

  const libre = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => libre.once('listening', r));
  const puerto = libre.address().port;
  await new Promise((r) => libre.close(r));
  const php = spawn('php', ['-S', `127.0.0.1:${puerto}`, '-t', dir, join(dir, 'router.php')], { stdio: 'ignore' });
  const ver = async (ruta) => { const r = await fetch(`http://127.0.0.1:${puerto}${ruta}`); return { estado: r.status, cab: r.headers, html: await r.text() }; };
  const meta = (html, n) => html.match(new RegExp(`<meta (?:name|property)="${n}" content="([^"]*)"`))?.[1];
  try {
    for (let i = 0; i < 50; i++) { try { await ver('/'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

    let r = await ver('/producto/casco-nuevo?utm=1');
    const nombre = 'Casco &quot;Pro&quot; &amp; $1 &lt;b&gt;';
    check('producto nuevo: 200, indexable y con la app', r.estado === 200 && meta(r.html, 'robots') === 'index, follow' && !r.cab.get('x-robots-tag') && r.html.includes('<div id="root"></div>'), `${r.estado} ${meta(r.html, 'robots')}`);
    check('producto nuevo: título y og:title con el nombre escapado', r.html.includes(`<title>${nombre} | Motos 360</title>`) && meta(r.html, 'og:title') === `${nombre} | Motos 360`, r.html.match(/<title>.*?<\/title>/)?.[0]);
    check('producto nuevo: foto de la API en og:image y canónica sin la consulta', meta(r.html, 'og:image') === 'https://api.motos360.cl/v1/fotos/x.webp' && r.html.includes('<link rel="canonical" href="https://motos360.cl/producto/casco-nuevo" />'));
    check('sin descripción: una con el nombre y la marca', meta(r.html, 'description')?.startsWith(`${nombre} LS2 en Motos 360`), meta(r.html, 'description'));
    r = await ver('/producto/generico');
    check('la marca "Genérico" no se muestra', meta(r.html, 'description')?.startsWith('Espejo en Motos 360') && meta(r.html, 'og:image') === 'https://motos360.cl/img/e.webp', meta(r.html, 'description'));
    r = await ver('/producto/sin-marca');
    const d = meta(r.html, 'description') ?? '';
    check('descripción larga: recortada sin cortar palabras ni tildes', [...d].length <= 156 && /(cómoda|y|ñandú)…$/.test(d), d);
    r = await ver('/motos/moto-nueva');
    check('moto nueva: 200 con marca y modelo', r.estado === 200 && r.html.includes('<title>Motorrad R300 | Motos 360</title>'), String(r.estado));

    r = await ver('/producto/no-existe');
    check('producto que no existe u oculto: 404 real con noindex', r.estado === 404 && r.cab.get('x-robots-tag') === 'noindex' && r.html.includes('Página no encontrada'), String(r.estado));
    const antes = pedidas.length;
    const raras = await Promise.all(['/producto/..%2f..%2fadmin', '/producto/A_B', '/ficha.php', '/otra/cosa'].map(ver));
    check('direcciones raras: 404 sin consultar la API', raras.every((x) => x.estado === 404) && pedidas.length === antes, raras.map((x) => x.estado).join());
    r = await ver('/producto/caida');
    check('API caída: 503 con la app y sin indexar', r.estado === 503 && r.cab.get('retry-after') === '300' && meta(r.html, 'robots') === 'noindex, nofollow' && r.html.includes('<div id="root">'), String(r.estado));
    spa(false);
    r = await ver('/producto/casco-nuevo');
    check('staging: la ficha nueva abre, pero con noindex', r.estado === 200 && meta(r.html, 'robots') === 'noindex, nofollow', meta(r.html, 'robots'));
  } finally {
    php.kill();
    api.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
