// Cabeceras de seguridad de la tienda (tarea 6.1, hallazgo M4 de docs/AUDITORIA-SEGURIDAD.md).
// Lee apps/web/nginx.conf (Docker) y apps/web/public/.htaccess (Hostinger) y revisa que:
// - los dos manden HSTS, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options y la CSP;
// - en nginx, cada location con add_header propio repita el bloque completo (add_header no se hereda);
// - la CSP permita lo que la tienda usa de verdad (API, mapa de Google, hashes de los <script> en línea de
//   index.html) y nada de 'unsafe-eval' ni scripts en línea sin hash;
// - si ya hay build (apps/web/dist), que todo <script> en línea de las páginas dibujadas tenga su hash en la CSP
//   y que la API con que se compiló esté permitida.
// No necesita MongoDB ni la API. Corre solo: node tests/cabeceras.mjs
import { createHash } from 'crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';
import { register } from 'tsx/esm/api';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const DIST = join(ROOT, 'dist');
const API_PRODUCCION = 'https://api.motos360.cl';
const API_STAGING = 'https://api-staging.motos360.cl';
const API_DOCKER = 'http://localhost:4000';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

const SEGURIDAD = ['Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy', 'X-Frame-Options'];
const CSP_NOMBRES = ['Content-Security-Policy', 'Content-Security-Policy-Report-Only'];

// ---------- nginx.conf ----------
const nginx = readFileSync(join(ROOT, 'nginx.conf'), 'utf8').replace(/^\s*#.*$/gm, '');
const maps = {};
for (const m of nginx.matchAll(/map\s+\S+\s+\$(\w+)\s*\{([^}]*)\}/g)) {
  maps[m[1]] = Object.fromEntries([...m[2].matchAll(/^\s*(\S+)\s+"([^"]*)"\s*;/gm)].map((x) => [x[1], x[2]]));
}
const valorNginx = (v) => (v.startsWith('$') ? maps[v.slice(1)]?.default : v.replace(/^"|"$/g, ''));
/** add_header de un bloque (sin entrar a los bloques hijos): { nombre: valor crudo } */
const cabecerasDe = (texto) => Object.fromEntries([...texto.matchAll(/^\s*add_header\s+(\S+)\s+("[^"]*"|\S+)(\s+always)?\s*;/gm)].map((m) => [m[1], { valor: m[2], always: !!m[3] }]));

const server = nginx.slice(nginx.indexOf('server {'));
const locations = [...server.matchAll(/location\s+([^{]+)\{([^{}]*)\}/g)].map((m) => ({ ruta: m[1].trim(), cuerpo: m[2] }));
const nivelServer = cabecerasDe(server.replace(/location\s+[^{]+\{[^{}]*\}/g, ''));
const cspNginxNombre = CSP_NOMBRES.find((n) => nivelServer[n]);

const completo = (cab) => [...SEGURIDAD, cspNginxNombre].every((n) => cab[n]?.always);
check('nginx: el server pone las seis cabeceras de seguridad con `always`', !!cspNginxNombre && completo(nivelServer), JSON.stringify(Object.keys(nivelServer)));
const conPropias = locations.filter((l) => /add_header/.test(l.cuerpo));
check('nginx: hay locations con add_header propio (index.html, /assets, imágenes)', conPropias.length >= 3, String(conPropias.length));
for (const l of conPropias) {
  const cab = cabecerasDe(l.cuerpo);
  const distintas = [...SEGURIDAD, cspNginxNombre].filter((n) => cab[n]?.valor !== nivelServer[n]?.valor);
  check(`nginx: location ${l.ruta} repite todas las cabeceras del server (add_header no se hereda)`, completo(cab) && !distintas.length, distintas.join(', '));
}
check('nginx: /assets/ con `^~` (si no, el location de extensiones lo tapa y pierde su Cache-Control)', locations.some((l) => l.ruta === '^~ /assets/'));
// /admin, /pedido y las páginas dibujadas no deben anular las del server
for (const ruta of ['^/(admin|carro|checkout|pedido|testimonio)(/|$)', '/']) {
  const l = locations.find((x) => x.ruta.replace(/^(~\*?|=)\s+/, '') === ruta);
  check(`nginx: location ${ruta} existe y hereda las cabeceras del server`, !!l && !/add_header/.test(l.cuerpo));
}

const hsts = maps.hsts_tienda ?? {};
check('nginx: HSTS solo por HTTPS (vacío por http, max-age de un año por https o X-Forwarded-Proto)',
  nivelServer['Strict-Transport-Security']?.valor === '$hsts_tienda' && hsts.default === '' &&
  Object.entries(hsts).filter(([k]) => k !== 'default').length === 2 &&
  Object.entries(hsts).filter(([k]) => k !== 'default').every(([, v]) => /max-age=(\d+)/.exec(v)?.[1] >= 31536000), JSON.stringify(hsts));

const n = Object.fromEntries([...SEGURIDAD, cspNginxNombre].map((h) => [h, valorNginx(nivelServer[h]?.valor ?? '')]));

// ---------- .htaccess ----------
const htaccess = readFileSync(join(ROOT, 'public/.htaccess'), 'utf8');
const bloqueHeaders = htaccess.slice(htaccess.indexOf('<IfModule mod_headers.c>'));
const ht = Object.fromEntries([...bloqueHeaders.matchAll(/^ {2}Header always set (\S+) "((?:[^"\\]|\\.)*)"\s*$/gm)].map((m) => [m[1], m[2]]));
const cspHtNombre = CSP_NOMBRES.find((x) => ht[x]);
check('.htaccess: manda las seis cabeceras con `Header always set` (también en 301 y 404)', !!cspHtNombre && SEGURIDAD.every((h) => ht[h]), JSON.stringify(Object.keys(ht)));
check('.htaccess: las cabeceras de seguridad no están dentro de un FilesMatch (aplican a todo)',
  [...SEGURIDAD, cspHtNombre].every((h) => !new RegExp(`<FilesMatch[^>]*>(?:(?!</FilesMatch>)[\\s\\S])*${h}`).test(bloqueHeaders)));
check('.htaccess: HSTS de al menos un año, sin preload (todavía)', /max-age=(\d+)/.exec(ht['Strict-Transport-Security'] ?? '')?.[1] >= 31536000 && !/preload/.test(ht['Strict-Transport-Security']));

// ---------- Ambos ----------
for (const [nombre, x] of [['nginx', n], ['.htaccess', ht]]) {
  check(`${nombre}: X-Content-Type-Options nosniff`, x['X-Content-Type-Options'] === 'nosniff');
  check(`${nombre}: Referrer-Policy strict-origin-when-cross-origin`, x['Referrer-Policy'] === 'strict-origin-when-cross-origin');
  check(`${nombre}: X-Frame-Options DENY`, x['X-Frame-Options'] === 'DENY');
  const pp = Object.fromEntries((x['Permissions-Policy'] ?? '').split(/,\s*/).map((p) => p.split('=')));
  const apagadas = ['camera', 'microphone', 'geolocation', 'payment', 'usb', 'bluetooth', 'serial', 'hid', 'display-capture', 'browsing-topics'];
  check(`${nombre}: Permissions-Policy apaga cámara, micrófono, ubicación, pago y otras`, apagadas.every((f) => pp[f] === '()'), apagadas.filter((f) => pp[f] !== '()').join(', '));
  check(`${nombre}: Permissions-Policy no deja nada abierto a otros sitios`, Object.values(pp).every((v) => v === '()' || v === '(self)'));
}
check('ambos: la misma Permissions-Policy', n['Permissions-Policy'] === ht['Permissions-Policy']);
check('ambos: la CSP en el mismo modo (hoy Report-Only)', cspNginxNombre === cspHtNombre, `${cspNginxNombre} / ${cspHtNombre}`);

const leerCsp = (texto) => Object.fromEntries((texto ?? '').split(';').map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([k, ...v]) => [k, v]));
const cspN = leerCsp(n[cspNginxNombre]);
const cspH = leerCsp(ht[cspHtNombre]);
const sinLocal = (v) => v.filter((s) => s !== API_DOCKER);
check('ambos: la misma CSP (nginx suma solo la API de Docker local)',
  JSON.stringify(Object.keys(cspN)) === JSON.stringify(Object.keys(cspH)) && Object.keys(cspN).every((k) => JSON.stringify(sinLocal(cspN[k])) === JSON.stringify(cspH[k])));
check('nginx: la CSP permite la API de Docker local (VITE_API_URL por defecto)', cspN['connect-src']?.includes(API_DOCKER) && cspN['img-src']?.includes(API_DOCKER));

// Hashes de los <script> en línea de index.html (WebMCP y aviso de cookies)
const sha = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;
const enLinea = (html) => [...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .filter((m) => !/\bsrc=/.test(m[1] ?? '') && !/type="application\/(ld\+)?json"/.test(m[1] ?? ''))
  .map((m) => sha(m[2]));
const hashesIndex = enLinea(readFileSync(join(ROOT, 'index.html'), 'utf8'));

const permiteFrame = (lista, url) => {
  const u = new URL(url);
  return lista.some((s) => {
    if (!/^https:\/\//.test(s)) return false;
    const f = new URL(s);
    if (f.host !== u.host || u.protocol !== 'https:') return false;
    return f.pathname.endsWith('/') ? u.pathname.startsWith(f.pathname) : u.pathname === f.pathname;
  });
};
register();
const { esEmbedGoogleMaps } = await import(join(ROOT, '../../packages/shared/src/mapas.ts'));
const mapaSeed = JSON.parse(readFileSync(join(ROOT, '../api/src/seed/datos/sitio.json'), 'utf8')).contacto?.mapsEmbed;
const mapasBuenos = [mapaSeed, 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3', 'https://www.google.com/maps/embed/v1/place?key=X&q=Lira+683'];
const mapasMalos = ['https://evil.example/maps/embed', 'https://www.google.com/search?q=x', 'https://maps.google.com/maps/embed', 'https://www.google.com/maps/place/Lira'];

for (const [nombre, csp] of [['nginx', cspN], ['.htaccess', cspH]]) {
  const s = (d) => csp[d] ?? [];
  check(`${nombre}: CSP default-src 'self', object-src 'none', base-uri 'self', form-action 'self'`,
    s('default-src').join() === "'self'" && s('object-src').join() === "'none'" && s('base-uri').join() === "'self'" && s('form-action').join() === "'self'");
  check(`${nombre}: CSP frame-ancestors 'none' (nadie incrusta la tienda)`, s('frame-ancestors').join() === "'none'");
  check(`${nombre}: CSP script-src sin 'unsafe-inline', 'unsafe-eval' ni comodines`, s('script-src').includes("'self'") && !s('script-src').some((x) => /unsafe|\*|^https?:$|^data:|^blob:/.test(x)));
  const faltan = hashesIndex.filter((h) => !s('script-src').includes(h));
  check(`${nombre}: CSP script-src tiene el hash de los ${hashesIndex.length} <script> en línea de index.html`, hashesIndex.length >= 2 && !faltan.length, `actualiza la CSP con: ${faltan.join(' ')}`);
  const sobran = s('script-src').filter((x) => x.startsWith("'sha256-") && !hashesIndex.includes(x));
  check(`${nombre}: CSP script-src no guarda hashes viejos`, !sobran.length, sobran.join(' '));
  check(`${nombre}: CSP connect-src permite la API (fetch del catálogo, panel, WebMCP)`, [API_PRODUCCION, API_STAGING, "'self'"].every((o) => s('connect-src').includes(o)));
  // Google Analytics sin publicidad (7.3): solo los dominios que pide Google, y los scripts de uno solo
  const GTM = 'https://www.googletagmanager.com', GA = 'https://*.google-analytics.com';
  check(`${nombre}: CSP permite Google Analytics y ningún otro script externo`,
    s('script-src').filter((x) => /^https?:/.test(x)).join() === GTM && [GTM, GA].every((o) => s('img-src').includes(o)) && [GTM, GA, 'https://*.google.com'].every((o) => s('connect-src').includes(o)));
  check(`${nombre}: CSP img-src permite las fotos de la API y data:/blob: (panel)`, [API_PRODUCCION, API_STAGING, "'self'", 'data:', 'blob:'].every((o) => s('img-src').includes(o)));
  check(`${nombre}: CSP font-src, media-src, manifest-src y worker-src solo 'self'`, ['font-src', 'media-src', 'manifest-src', 'worker-src'].every((d) => s(d).join() === "'self'"));
  check(`${nombre}: CSP frame-src solo con direcciones de Google Maps`, s('frame-src').length > 0 && s('frame-src').every((x) => x.startsWith('https://www.google.com/maps')));
  check(`${nombre}: CSP frame-src deja pasar los mapas que acepta el panel (incluido el del seed)`,
    mapasBuenos.every((u) => esEmbedGoogleMaps(u) && permiteFrame(s('frame-src'), u)), mapasBuenos.filter((u) => !permiteFrame(s('frame-src'), u)).join(' '));
  check(`${nombre}: CSP frame-src no deja pasar otras páginas`, mapasMalos.every((u) => !permiteFrame(s('frame-src'), u)), mapasMalos.filter((u) => permiteFrame(s('frame-src'), u)).join(' '));
}

// ---------- Build (si existe): scripts en línea que agregue el prerender y API compilada ----------
if (existsSync(join(DIST, 'index.html'))) {
  const html = [];
  (function recorrer(dir) {
    for (const nombre of readdirSync(dir)) {
      const ruta = join(dir, nombre);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else if (/\.(html|php)$/.test(nombre)) html.push(ruta);
    }
  })(DIST);
  const hashesDist = new Set(html.flatMap((f) => enLinea(readFileSync(f, 'utf8'))));
  const sinHash = [...hashesDist].filter((h) => !cspH['script-src']?.includes(h));
  check(`build: los <script> en línea de las ${html.length} páginas de dist tienen su hash en la CSP`, !sinHash.length, sinHash.join(' '));
  const api = /<meta name="motos360:api" content="([^"]*)"/.exec(readFileSync(join(DIST, 'index.html'), 'utf8'))?.[1];
  // Las pruebas compilan contra una API local en otro puerto (tests/demo/harness.mjs): eso no se publica, solo se avisa.
  const local = api && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(api) && new URL(api).origin !== API_DOCKER;
  if (local) console.log(`(build compilado contra ${api}, API de pruebas: no se revisa en la CSP)`);
  else if (api && /^https?:\/\//.test(api)) {
    const origen = new URL(api).origin;
    const conocida = [API_PRODUCCION, API_STAGING, API_DOCKER].includes(origen);
    check(`build: la API con que se compiló (${origen}) está en la CSP de nginx${conocida && origen !== API_DOCKER ? ' y .htaccess' : ''}`,
      cspN['connect-src'].includes(origen) && (origen === API_DOCKER || cspH['connect-src'].includes(origen)), conocida ? '' : 'agrégala a connect-src e img-src');
  }
} else console.log('(sin apps/web/dist: se omite la revisión del build)');

console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
