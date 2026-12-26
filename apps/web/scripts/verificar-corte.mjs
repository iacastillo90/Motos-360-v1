// Revisión del corte (tarea 8.6, docs/PLAN-CORTE.md): pide cada URL del sitio estático
// (tests/corte/urls-sitio-estatico.json) al sitio indicado y revisa que termine bien en el sitio nuevo.
// Solo hace GET (como un visitante): no cambia nada en el servidor. Usarlo en staging antes del corte
// y en producción justo después:
//
//   node apps/web/scripts/verificar-corte.mjs https://staging.motos360.cl
//   node apps/web/scripts/verificar-corte.mjs https://motos360.cl            # tras publicar
//   node apps/web/scripts/verificar-corte.mjs https://motos360.cl --sin-archivos   # sin las ~550 fotos (más rápido)
//   ... --api https://otra-api   # si la API no está en api.<sitio> (o api-staging.<dominio> para staging)
//
// Espera: páginas, fichas y archivos en 200 (siguiendo hasta 3 redirecciones del mismo sitio), /login y /cuenta
// en 404 (ya lo eran), las fichas de productos y motos que el dueño ocultó en 404 (le pregunta a la API cuáles
// se muestran), /api/*.php en 410 y /api/foto.php?f=… en 301 hacia <API>/v1/fotos/….
// Termina con código 1 si algo no calza y lista qué.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

const base = (process.argv[2] || '').replace(/\/$/, '');
if (!/^https?:\/\/[^/]+$/.test(base)) {
  console.error('Uso: node apps/web/scripts/verificar-corte.mjs https://motos360.cl [--sin-archivos]');
  process.exit(2);
}
const { hostname } = new URL(base);
const dominio = hostname.replace(/^www\./, '');
const iApi = process.argv.indexOf('--api');
const api = (iApi > 0 ? process.argv[iApi + 1] ?? '' : `https://${dominio.startsWith('staging.') ? `api-${dominio}` : `api.${dominio}`}`).replace(/\/$/, '');
const sinArchivos = process.argv.includes('--sin-archivos');
const inventario = JSON.parse(readFileSync(fileURLToPath(new URL('../tests/corte/urls-sitio-estatico.json', import.meta.url)), 'utf8'));
const YA_ERAN_404 = new Set(['/login', '/cuenta']);

/** Fichas que la tienda muestra hoy: las demás del inventario están ocultas o borradas y tienen que dar 404. */
async function fichasVisibles() {
  try {
    const r = await fetch(`${api}/v1/catalogo`, { headers: { 'User-Agent': 'motos360-verificar-corte' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`respondió ${r.status}`);
    const { productos, motos } = await r.json();
    return new Set([...productos.map((p) => `/producto/${p.id}`), ...motos.map((m) => `/motos/${m.id}`)]);
  } catch (e) {
    console.error(`✗ No se pudo leer ${api}/v1/catalogo (${e.message}). Revisa que la API esté encendida, o indica su dirección con --api.`);
    process.exit(1);
  }
}
const visibles = await fichasVisibles();
const esFicha = (ruta) => /^\/(producto|motos)\/[^/]+$/.test(ruta);
const oculta = (ruta) => esFicha(ruta) && !visibles.has(ruta);

async function pedir(url) {
  const saltos = [];
  let actual = url;
  for (let i = 0; i <= 3; i++) {
    const r = await fetch(actual, { redirect: 'manual', headers: { Accept: 'text/html,*/*', 'User-Agent': 'motos360-verificar-corte' }, signal: AbortSignal.timeout(20000) });
    await r.arrayBuffer().catch(() => {});
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) {
      const siguiente = new URL(loc, actual).href;
      saltos.push(`${r.status} ${siguiente}`);
      if (new URL(siguiente).origin !== new URL(base).origin) return { status: r.status, saltos, fuera: siguiente };
      actual = siguiente;
      continue;
    }
    return { status: r.status, saltos };
  }
  return { status: 0, saltos, error: 'demasiadas redirecciones' };
}

function esperado(grupo, ruta) {
  if (grupo === 'php') return (r) => r.status === 410 || (ruta === '/api/_comun.php' && r.status === 403);
  if (grupo === 'fotosPhp') return (r) => r.status === 301 && /\/v1\/fotos\/[a-f0-9]{24}(-480)?\.(webp|jpg)$/.test(r.fuera ?? '');
  if (YA_ERAN_404.has(ruta) || oculta(ruta)) return (r) => r.status === 404;
  return (r) => r.status === 200 && !r.fuera;
}

const lista = Object.entries(inventario.grupos)
  .filter(([g]) => !(sinArchivos && g === 'archivos'))
  .flatMap(([grupo, urls]) => urls.map((ruta) => ({ grupo, ruta })));
console.log(`Revisando ${lista.length} URL del sitio estático (${inventario.commit}) en ${base}…`);
const ocultas = lista.filter((x) => oculta(x.ruta)).length;
if (ocultas) console.log(`  ${ocultas} fichas están ocultas o borradas en el panel: tienen que dar 404.`);

const malas = [];
let hechas = 0;
const cola = [...lista];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let x = cola.shift(); x; x = cola.shift()) {
    try {
      const r = await pedir(base + x.ruta);
      if (!esperado(x.grupo, x.ruta)(r)) malas.push(`${x.ruta} (${x.grupo}): ${r.status}${r.saltos.length ? ` [${r.saltos.join(' → ')}]` : ''}${r.error ? ` ${r.error}` : ''}${oculta(x.ruta) ? ' (oculta en el panel: tiene que dar 404)' : ''}`);
    } catch (e) {
      malas.push(`${x.ruta} (${x.grupo}): ${e.message}`);
    }
    if (++hechas % 100 === 0) console.log(`  ${hechas}/${lista.length}`);
  }
}));

if (malas.length) {
  console.log(`\n✗ ${malas.length} de ${lista.length} no calzan:\n  ${malas.sort().join('\n  ')}`);
  process.exit(1);
}
console.log(`\n✔ Las ${lista.length} URL terminan donde corresponde.`);
