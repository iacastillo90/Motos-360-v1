// Colores en navegadores sin color-mix() ni oklch() (Chrome 109 en Windows 7 y 8): los respaldos que agrega
// respaldo-colores.ts tienen que seguir el modo claro u oscuro, y no quedar fijos en los colores del oscuro.
import { createServer } from 'vite';
import { fileURLToPath } from 'url';
import postcss from 'postcss';

let ok = 0, fail = 0;
const check = (n, c, extra = '') => { if (c) { ok++; console.log('OK  ', n); } else { fail++; console.log('FAIL', n, extra); } };

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');
const server = await createServer({ root: ROOT, configFile: ROOT + '/vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
const { code } = await server.transformRequest('/src/index.css?direct');
await server.close();

// Lo que ve un navegador antiguo: el CSS sin los bloques @supports de color-mix(), oklch() y degradados «in oklab».
const css = postcss.parse(code);
let mezclas = 0;
css.walkAtRules('supports', (r) => {
  if (!/color-mix|oklch|in oklab/.test(r.params)) return;
  if (/var\(--color-/.test(r.toString())) mezclas++;
  r.remove();
});
/** Último valor de una propiedad para un selector, contando lo anidado (&:hover, @media…). */
const valor = (selector, prop) => {
  let v;
  css.walkRules((r) => { if (r.selector === selector) r.walkDecls(prop, (d) => { v = d.value; }); });
  return v;
};

check('hay colores con transparencia que revisar', mezclas > 50, mezclas);
check('el fondo del menú sigue el modo', valor('.bg-fondo\\/85', 'background-color') === 'rgb(var(--rgb-fondo) / 85%)', valor('.bg-fondo\\/85', 'background-color'));
check('los bordes suaves siguen el modo', valor('.border-white\\/10', 'border-color') === 'rgb(var(--rgb-white) / 10%)', valor('.border-white\\/10', 'border-color'));
check('en claro el fondo es claro', valor(':root:not(.dark)', '--rgb-fondo') === '245 246 248', valor(':root:not(.dark)', '--rgb-fondo'));
check('las zonas oscuras siguen oscuras', valor('.zona-oscura', '--rgb-fondo') === '11 11 14', valor('.zona-oscura', '--rgb-fondo'));

const usadas = new Set(), definidas = new Set(), modernos = [];
css.walkDecls((d) => {
  for (const [, n] of d.value.matchAll(/var\(--rgb-([\w-]+)\)/g)) usadas.add(n);
  if (d.prop.startsWith('--rgb-')) definidas.add(d.prop.slice(6));
  // Sin optimizar, Tailwind deja color-mix(… oklch(…) …) de respaldo: el navegador antiguo lo descarta y usa el rgb() que sigue.
  if (d.value.startsWith('color-mix(')) return;
  if (/oklch\(|in oklab[,)]?$/.test(d.value)) modernos.push(`${d.prop}: ${d.value}`);
});
const faltan = [...usadas].filter((n) => !definidas.has(n));
check('cada color con respaldo tiene sus canales definidos', usadas.size > 5 && !faltan.length, faltan.join(', '));
check('no quedan oklch() ni degradados «in oklab» sin respaldo', !modernos.length, modernos.slice(0, 5).join(' | '));

console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
