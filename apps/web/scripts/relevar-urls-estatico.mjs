// Releva las URL públicas del sitio estático que hoy vende (rama chore/deploy-hostinger) y las deja en
// tests/corte/urls-sitio-estatico.json. Las usa tests/redirecciones-corte.mjs (cada URL vieja debe tener destino
// en el sitio nuevo) y scripts/verificar-corte.mjs (revisión el día del corte). Plan: docs/PLAN-CORTE.md.
//
// Solo lee la rama con `git show` (no la cambia ni hace checkout). Repetirlo el día antes del corte:
//   git fetch origin chore/deploy-hostinger && node apps/web/scripts/relevar-urls-estatico.mjs
//   RAMA=otra-rama node apps/web/scripts/relevar-urls-estatico.mjs
import { execFileSync } from 'child_process';
import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const RAMA = process.env.RAMA || 'origin/chore/deploy-hostinger';
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const leer = (ruta) => git('show', `${RAMA}:${ruta}`);

const commit = git('rev-parse', '--short', RAMA).trim();
const archivos = git('ls-tree', '-r', '--full-tree', '--name-only', RAMA).split('\n').filter(Boolean);

// Páginas fijas: rutas del router sin parámetros (las apagadas en FUNCIONES quedan igual: hoy dan 404)
const router = leer('src/ui/components/Router.tsx');
const paginas = [...router.matchAll(/path="([^"]+)"/g)].map((m) => m[1]).filter((p) => !p.includes(':') && !p.includes('*'));
// El panel del dueño (/admin/*): en el sitio nuevo es el panel MERN, en la misma dirección
paginas.push('/admin');

// Fichas: productos (catalogo.json) y motos (motos-data.ts, una por `id:` con 4 espacios)
const catalogo = JSON.parse(leer('src/data/catalogo.json'));
const productos = catalogo.map((p) => `/producto/${p.id}`);
const motos = [...leer('src/data/motos-data.ts').matchAll(/^ {4}id: '([a-z0-9-]+)',$/gm)].map((m) => `/motos/${m[1]}`);

// Catálogo por familia y subcategoría (las que tienen productos y las del menú)
const categorias = leer('src/data/categorias.ts');
const familias = [...categorias.matchAll(/id: '(\w+)',\s*nombre: '[^']*',\s*href: '([^']+)',\s*subcategorias: \[([\s\S]*?)\]/g)];
const subcategorias = familias.flatMap(([, , href, subs]) => [...subs.matchAll(/slug: '([^']+)'/g)].map((s) => `${href}/${s[1]}`));
for (const p of catalogo) subcategorias.push(`/${p.categoria}/${p.subcategoria}`);
// Slugs antiguos de subcategoría que el sitio estático redirigía en la app
const alias = [...categorias.matchAll(/^ {2}(\w+): \{([^}]*)\}/gm)].flatMap(([, fam, pares]) =>
  [...pares.matchAll(/'?([\w-]+)'?: '[^']+'/g)].map((x) => `/${fam}/${x[1]}`));

// Rutas antiguas /catalog/... (demos anteriores): una muestra de cada forma que aceptaba la app
const catalogAntiguo = ['/catalog', '/catalog/motos', '/catalog/repuestos', '/catalog/lubricantes/aceites', '/catalog/accesorios/cascos/123', '/catalog/ofertas', '/catalog/otra/frenos'];

// Archivos públicos (fotos, video, íconos) y el panel PHP (public/api)
const publicos = archivos.filter((a) => a.startsWith('public/') && !a.startsWith('public/api/') && !/(^|\/)(\.htaccess|_redirects)$/.test(a)).map((a) => a.slice('public'.length));
const php = archivos.filter((a) => /^public\/api\/[^/]+\.php$/.test(a)).map((a) => a.slice('public'.length));
// Fotos subidas desde el panel PHP: la URL que guardaba cambios.json (nombre de ejemplo con el formato real)
const fotosPhp = ['/api/foto.php?f=0123456789abcdef01234567.webp', '/api/foto.php?f=0123456789abcdef01234567-480.webp'];

const unicos = (xs) => [...new Set(xs)].sort();
const salida = {
  descripcion: 'URL públicas del sitio estático (chore/deploy-hostinger). Generado por apps/web/scripts/relevar-urls-estatico.mjs: no editar a mano.',
  rama: RAMA,
  commit,
  grupos: {
    paginas: unicos(paginas),
    productos: unicos(productos),
    motos: unicos(motos),
    subcategorias: unicos(subcategorias),
    aliasSubcategorias: unicos(alias),
    catalogAntiguo,
    archivos: unicos(publicos),
    php: unicos(php),
    fotosPhp,
  },
};
if (salida.grupos.productos.length < 100 || salida.grupos.motos.length < 5) throw new Error('relevar: muy pocas fichas, revisa el formato de catalogo.json o motos-data.ts');
const destino = join(ROOT, 'tests/corte/urls-sitio-estatico.json');
writeFileSync(destino, `${JSON.stringify(salida, null, 2)}\n`);
const total = Object.values(salida.grupos).reduce((n, g) => n + g.length, 0);
console.log(`relevar: ${total} URL de ${RAMA} (${commit}) → ${destino}`);
console.log(Object.entries(salida.grupos).map(([k, v]) => `  ${k}: ${v.length}`).join('\n'));
