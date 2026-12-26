// Corte del sitio estático al sitio nuevo (tarea 8.6, docs/PLAN-CORTE.md): cada URL pública del sitio que hoy
// vende (tests/corte/urls-sitio-estatico.json, relevada de chore/deploy-hostinger) tiene que llegar a algo válido
// en el sitio nuevo: una página que el build dibuja, la app (/admin, /checkout), un archivo que existe, una foto
// en la API o un 410 a propósito (el panel PHP, hallazgo M9). Nada de 404 nuevos, bucles ni más de dos saltos.
//
// Simula las reglas de public/.htaccess (las mismas que Apache/LiteSpeed en Hostinger) con las marcas que
// completa scripts/prerender.mjs, y revisa que nginx.conf (Docker) mande al mismo destino.
// Si hay build (apps/web/dist), repite la revisión con el .htaccess y las páginas reales del build.
// No necesita MongoDB ni la API. Corre solo: node tests/redirecciones-corte.mjs
import { existsSync, readFileSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';
import { register } from 'tsx/esm/api';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const DIST = join(ROOT, 'dist');
const SEED = join(ROOT, '../api/src/seed/datos');
const API = 'https://api.motos360.cl';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

const inventario = JSON.parse(readFileSync(join(ROOT, 'tests/corte/urls-sitio-estatico.json'), 'utf8'));
const G = inventario.grupos;
// Ya daban 404 en el sitio estático (CUENTAS apagado en src/config/site.ts) y en el nuevo no existen: siguen en 404.
const YA_ERAN_404 = new Set(['/login', '/cuenta']);

// ---------- Páginas del sitio nuevo (las mismas rutas que dibuja scripts/prerender.mjs, con los datos del seed) ----------
// Los de muestra más los que se crearon con las fotos del dueño (los ocultos también cuentan: su id existe)
const productos = [
  ...JSON.parse(readFileSync(join(SEED, 'productos.json'), 'utf8')),
  ...JSON.parse(readFileSync(join(SEED, 'productos-dueno.json'), 'utf8')).nuevos,
];
const motos = JSON.parse(readFileSync(join(SEED, 'motos.json'), 'utf8'));
const familias = JSON.parse(readFileSync(join(SEED, 'familias.json'), 'utf8'));
const paginasSeed = new Set([
  '/', '/motos', '/nosotros', '/contacto', '/terminos', '/privacidad', '/cambios-y-devoluciones',
  ...motos.map((m) => `/motos/${m.id}`),
  ...familias.flatMap((f) => [`/${f.id}`, ...f.subcategorias.map((s) => `/${f.id}/${s.slug}`)]),
  ...productos.map((p) => `/producto/${p.id}`),
]);
// Rutas que resuelve la app (spa.html) y existen en src/ui/components/Router.tsx
const RUTAS_APP = [/^\/admin(\/|$)/, /^\/carro$/, /^\/checkout$/, /^\/testimonio$/, /^\/pedido\/[^/]+$/];

// ---------- .htaccess con las marcas completadas como en scripts/prerender.mjs ----------
register();
const { SUBCATEGORIA_ALIAS } = await import(join(ROOT, 'src/data/categorias.ts'));
const prerender = readFileSync(join(ROOT, 'scripts/prerender.mjs'), 'utf8');
check('prerender completa la marca @fotos-php del .htaccess', prerender.includes("'# @fotos-php'") && prerender.includes('/v1/fotos/%2?'));
function completar(ht) {
  const alias = Object.entries(SUBCATEGORIA_ALIAS).flatMap(([fam, m]) => Object.entries(m).map(([v, n]) => `  RewriteRule ^${fam}/${v}/?$ /${fam}/${n} [R=301,L]`));
  return ht
    .replace('  # @alias-subcategorias', alias.join('\n'))
    .replace('  # @mcp', `  RewriteRule ^api/mcp/?$ ${API}/mcp [R=308,L]`)
    .replace('  # @fotos-php', `  RewriteCond %{QUERY_STRING} (^|&)f=([a-f0-9]{24}(-480)?\\.(webp|jpg))(&|$)\n  RewriteRule ^api/foto\\.php$ ${API}/v1/fotos/%2? [R=301,L]`);
}

/** Reglas de mod_rewrite en orden: { conds: [...], patron, destino, flags } */
function leerReglas(ht) {
  const bloque = ht.slice(ht.indexOf('<IfModule mod_rewrite.c>'), ht.indexOf('</IfModule>', ht.indexOf('<IfModule mod_rewrite.c>')));
  const reglas = [];
  let conds = [];
  for (const linea of bloque.split('\n').map((l) => l.trim())) {
    let m;
    if ((m = /^RewriteCond\s+(\S+)\s+(\S+)(?:\s+\[([^\]]+)\])?$/.exec(linea))) {
      conds.push({ variable: m[1], prueba: m[2], flags: (m[3] ?? '').split(',') });
    } else if ((m = /^RewriteRule\s+(\S+)\s+(\S+)(?:\s+\[([^\]]+)\])?$/.exec(linea))) {
      reglas.push({ conds, patron: m[1], destino: m[2], flags: (m[3] ?? '').split(',') });
      conds = [];
    } else if (/^Rewrite(Rule|Cond)/.test(linea)) throw new Error(`línea de mod_rewrite que la prueba no entiende: ${linea}`);
  }
  return reglas;
}

/**
 * Evalúa una visita (por https, navegador con Accept: text/html) como lo haría mod_rewrite en el .htaccess de la raíz.
 * @returns { tipo: 'redirige', codigo, destino } | { tipo: 'gone' } | { tipo: 'archivo', ruta } | { tipo: 'interno', ruta }
 */
function evaluar(reglas, existe, url) {
  const u = new URL(url, 'https://motos360.cl');
  const p = decodeURIComponent(u.pathname).slice(1);
  const query = u.search.slice(1);
  const variables = { HTTPS: 'on', 'HTTP:X-Forwarded-Proto': 'https', HTTP_HOST: 'motos360.cl', 'HTTP:Accept': 'text/html', QUERY_STRING: query, REQUEST_URI: `/${p}` };
  for (const r of reglas) {
    const m = new RegExp(r.patron).exec(p);
    if (!m) continue;
    let condOk = true, enO = null, ultimo = [];
    for (const c of r.conds) {
      let v;
      if (c.variable === '%{REQUEST_FILENAME}') {
        const neg = c.prueba.startsWith('!');
        const t = existe(p);
        v = (c.prueba.replace('!', '') === '-f' ? t === 'archivo' : t === 'carpeta') !== neg;
      } else {
        const valor = variables[c.variable.slice(2, -1)];
        if (valor === undefined) throw new Error(`variable desconocida en el .htaccess: ${c.variable}`);
        const neg = c.prueba.startsWith('!');
        const prueba = neg ? c.prueba.slice(1) : c.prueba;
        if (prueba.startsWith('=')) v = valor === prueba.slice(1);
        else {
          const mm = new RegExp(prueba, c.flags.includes('NC') ? 'i' : '').exec(valor);
          if (mm && !neg) ultimo = mm;
          v = !!mm;
        }
        v = v !== neg;
      }
      if (c.flags.includes('OR')) { enO = (enO ?? false) || v; continue; }
      if (enO !== null) { v = enO || v; enO = null; }
      condOk = condOk && v;
    }
    if (!condOk) continue;
    const destino = r.destino.replace(/\$(\d)/g, (_, i) => m[+i] ?? '').replace(/%(\d)/g, (_, i) => ultimo[+i] ?? '');
    if (r.flags.includes('G')) return { tipo: 'gone' };
    const red = r.flags.find((f) => f.startsWith('R='));
    if (red) {
      const sinConsulta = destino.endsWith('?');
      const base = sinConsulta ? destino.slice(0, -1) : destino;
      return { tipo: 'redirige', codigo: +red.slice(2), destino: base + (!sinConsulta && query && !base.includes('?') ? `?${query}` : '') };
    }
    if (destino === '-') return { tipo: 'archivo', ruta: p };
    return { tipo: 'interno', ruta: destino.replace(/^\//, '') };
  }
  return { tipo: 'archivo', ruta: p };
}

/** ¿Dónde termina la URL vieja? Sigue redirecciones dentro del sitio (máximo 5). */
function seguir(reglas, existe, url) {
  const saltos = [];
  let actual = url;
  for (let i = 0; i < 5; i++) {
    const r = evaluar(reglas, existe, actual);
    if (r.tipo !== 'redirige') return { final: r, url: actual, saltos };
    saltos.push(`${r.codigo} ${r.destino}`);
    if (/^https?:\/\//.test(r.destino)) return { final: { tipo: 'externo', destino: r.destino }, url: r.destino, saltos };
    if (saltos.length > 1 && r.destino === url) return { final: { tipo: 'bucle' }, url: actual, saltos };
    actual = r.destino;
  }
  return { final: { tipo: 'bucle' }, url: actual, saltos };
}

/** ¿El destino final es válido en el sitio nuevo? Devuelve el motivo si no lo es. */
function validar(destino, paginas, existe, viejo) {
  const { final, url } = destino;
  const ruta = new URL(url, 'https://motos360.cl').pathname;
  switch (final.tipo) {
    case 'gone': return /^\/api\/[^/]+\.php$/.test(ruta) ? null : 'responde 410 y no es del panel PHP';
    case 'externo': return /^https:\/\/api\.motos360\.cl\/v1\/fotos\/[a-f0-9]{24}(-480)?\.(webp|jpg)$/.test(final.destino) ? null : `sale del sitio a ${final.destino}`;
    case 'bucle': return 'bucle o demasiados saltos';
    case 'archivo': {
      if (ruta === '/' || ruta === '/index.html') return null;
      return existe(ruta.slice(1)) === 'archivo' ? null : `el archivo ${ruta} no existe en el sitio nuevo`;
    }
    case 'interno': {
      if (final.ruta === 'spa.html') return RUTAS_APP.some((re) => re.test(ruta)) ? null : `${ruta} cae en la app pero no es una ruta de Router.tsx`;
      if (final.ruta === '404.php') return YA_ERAN_404.has(viejo) ? null : '404';
      const pag = /^_paginas\/(.+)\.html$/.exec(final.ruta);
      if (pag) return paginas.has(`/${pag[1]}`) || YA_ERAN_404.has(viejo) ? null : `404: el build no dibuja ${ruta}`;
      return `reescritura inesperada a ${final.ruta}`;
    }
    default: return `resultado desconocido ${final.tipo}`;
  }
}

const todas = Object.entries(G).flatMap(([grupo, urls]) => urls.map((url) => ({ grupo, url })));
check(`inventario: ${todas.length} URL del sitio estático (${inventario.commit}), con las ${productos.length} fichas de producto y ${motos.length} de motos del catálogo inicial`,
  G.productos.length === productos.length && G.motos.length === motos.length && G.paginas.includes('/') && G.php.includes('/api/cambios.php'), JSON.stringify(Object.fromEntries(Object.entries(G).map(([k, v]) => [k, v.length]))));
check('inventario: las fichas del sitio estático conservan su id en el seed del sitio nuevo',
  G.productos.every((u) => paginasSeed.has(u)) && G.motos.every((u) => paginasSeed.has(u)),
  [...G.productos, ...G.motos].filter((u) => !paginasSeed.has(u)).join(' '));

function revisar(nombre, ht, paginas, existe) {
  const reglas = leerReglas(ht);
  const malas = [], largas = [], destinos = {};
  for (const { grupo, url } of todas) {
    const d = seguir(reglas, existe, url);
    destinos[url] = d;
    const motivo = validar(d, paginas, existe, url);
    if (motivo) malas.push(`${url} (${grupo}): ${motivo}${d.saltos.length ? ` [${d.saltos.join(' → ')}]` : ''}`);
    if (d.saltos.length > 2) largas.push(`${url}: ${d.saltos.join(' → ')}`);
  }
  check(`${nombre}: cada URL del sitio estático llega a un destino válido`, !malas.length, `\n    ${malas.slice(0, 30).join('\n    ')}`);
  check(`${nombre}: ninguna URL vieja da más de dos saltos`, !largas.length, largas.join('; '));
  return destinos;
}

const htFuente = completar(readFileSync(join(ROOT, 'public/.htaccess'), 'utf8'));
check('.htaccess: sin marcas sin completar (las que deja el prerender)', !/# @/.test(htFuente));
const existeFuente = (p) => {
  if (p === '') return 'carpeta';
  // Lo que genera el build además de public/
  if (['index.html', 'spa.html', '404.html', 'sitemap.xml', 'llms.txt'].includes(p)) return 'archivo';
  const f = join(ROOT, 'public', p);
  if (!existsSync(f)) return null;
  return statSync(f).isDirectory() ? 'carpeta' : 'archivo';
};
const destinos = revisar('.htaccess', htFuente, paginasSeed, existeFuente);

// Casos puntuales del mapa de docs/PLAN-CORTE.md
const espera = (url, saltos, final) => {
  const d = destinos[url] ?? seguir(leerReglas(htFuente), existeFuente, url);
  check(`.htaccess: ${url} → ${saltos.join(' → ') || final}`, JSON.stringify(d.saltos) === JSON.stringify(saltos) && (!final || d.final.tipo === final), `${d.saltos.join(' → ')} (${d.final.tipo})`);
};
espera('/producto/repuestos-frenos-01', [], 'interno');
espera('/motos/motorrad-r250-azul', [], 'interno');
espera('/repuestos/frenos', [], 'interno');
// El enlace que se manda a los clientes para dejar su testimonio abre la app, no la 404
check('.htaccess: /testimonio abre la app', seguir(leerReglas(htFuente), existeFuente, '/testimonio').final.ruta === 'spa.html');
espera('/quienes-somos', ['301 /nosotros']);
espera('/mayoristas', ['302 /contacto']);
espera('/catalog', ['301 /repuestos']);
espera('/catalog?moto=honda', ['301 /repuestos?moto=honda']);
espera('/catalog/motos', ['301 /motos']);
espera('/catalog/lubricantes/aceites', ['301 /lubricantes/aceites', '301 /lubricantes/4t']);
espera('/catalog/accesorios/cascos/123', ['301 /accesorios/cascos']);
espera('/catalog/ofertas', ['301 /repuestos']);
espera('/repuestos/cercha-partida', ['301 /repuestos/cerchas-de-partida']);
espera('/contacto/', ['301 /contacto']);
espera('/api/foto.php?f=0123456789abcdef01234567-480.webp', [`301 ${API}/v1/fotos/0123456789abcdef01234567-480.webp`], 'externo');
espera('/api/foto.php?f=../../motos360-privado/cambios.json', [], 'gone');
espera('/api/cambios.php', [], 'gone');
espera('/api/subir-foto.php', [], 'gone');
espera('/api/mcp', [`308 ${API}/mcp`], 'externo');
espera('/img/repuestos/frenos/frenos-01.webp', [], 'archivo');

// ---------- nginx.conf (Docker): mismo destino para el catálogo antiguo, las páginas y el PHP ----------
const nginx = readFileSync(join(ROOT, 'nginx.conf'), 'utf8').replace(/^\s*#.*$/gm, '');
const server = nginx.slice(nginx.indexOf('server {'));
const regexLoc = [...server.matchAll(/location\s+~(\*?)\s+("[^"]+"|\S+)\s*\{([^{}]*)\}/g)]
  .map((m) => ({ re: new RegExp(m[2].replace(/^"|"$/g, ''), m[1] ? 'i' : ''), cuerpo: m[3] }));
/** Primer location con regex que calza (como nginx) y lo que responde si es un `return`. */
function nginxResponde(url) {
  const u = new URL(url, 'https://motos360.cl');
  for (const l of regexLoc) {
    const m = l.re.exec(u.pathname);
    if (!m) continue;
    const r = /return\s+(\d{3})(?:\s+(\S+))?\s*;/.exec(l.cuerpo);
    if (!r) return null;
    const destino = r[2]?.replace(/\$(\d)/g, (_, i) => m[+i] ?? '').replace('$is_args', u.search ? '?' : '').replace('$args', u.search.slice(1));
    return { codigo: +r[1], destino };
  }
  return null;
}
const distintas = [];
for (const { grupo, url } of todas.filter((x) => ['paginas', 'catalogAntiguo', 'php'].includes(x.grupo))) {
  const d = destinos[url];
  const ap = d.final.tipo === 'gone' ? '410' : d.saltos[0] ?? '-';
  const n = nginxResponde(url);
  const ng = n ? (n.codigo === 410 ? '410' : `${n.codigo} ${n.destino}`) : '-';
  if (ap !== ng) distintas.push(`${url} (${grupo}): .htaccess ${ap}, nginx ${ng}`);
}
for (const url of ['/catalog/?moto=yamaha', '/catalog/repuestos/frenos?moto=yamaha', '/catalog/motos/x/y']) {
  const a = seguir(leerReglas(htFuente), existeFuente, url).saltos.at(-1);
  const n = nginxResponde(url);
  if (`${n?.codigo} ${n?.destino}` !== a) distintas.push(`${url}: .htaccess ${a}, nginx ${n?.codigo} ${n?.destino}`);
}
check('nginx: lleva las URL viejas al mismo destino que el .htaccess', !distintas.length, `\n    ${distintas.join('\n    ')}`);
check('nginx: el 410 del PHP va antes del location de extensiones (si no, daría 404)', nginxResponde('/api/sesion.php')?.codigo === 410);

// ---------- Build real (si existe): .htaccess completado por el prerender y páginas dibujadas ----------
if (existsSync(join(DIST, '.htaccess')) && existsSync(join(DIST, '_paginas'))) {
  const htDist = readFileSync(join(DIST, '.htaccess'), 'utf8');
  check('build: el .htaccess no deja marcas sin completar (deploy-hostinger.sh lo exige)', !/# @/.test(htDist));
  const api = /RewriteRule \^api\/foto\\\.php\$ (\S+)\/v1\/fotos\/%2\? \[R=301,L\]/.exec(htDist)?.[1];
  check('build: la redirección de las fotos del PHP apunta a la API con que se compiló', !!api && /^https?:\/\//.test(api), String(api));
  const existeDist = (p) => {
    if (p === '') return 'carpeta';
    const f = join(DIST, p);
    if (!existsSync(f)) return null;
    return statSync(f).isDirectory() ? 'carpeta' : 'archivo';
  };
  const paginasDist = { has: (r) => existsSync(join(DIST, '_paginas', `${r}.html`)) || r === '/' };
  // Las fichas que el build no dibujó son productos ocultos o borrados en esa base: se informan, no fallan
  const sinFicha = [...G.productos, ...G.motos].filter((u) => !paginasDist.has(u));
  if (sinFicha.length) console.log(`(build: ${sinFicha.length} ficha(s) vieja(s) sin página en este build, ocultas o borradas en su base: ${sinFicha.join(' ')}. Darán 404)`);
  const sinOcultas = { has: (r) => paginasDist.has(r) || sinFicha.includes(r) };
  const htApi = api && api !== API ? htDist.replaceAll(`${api}/`, `${API}/`) : htDist;
  revisar('build', htApi, sinOcultas, existeDist);
} else console.log('(sin apps/web/dist con páginas dibujadas: se omite la revisión del build)');

console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
