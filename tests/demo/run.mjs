// Corre todas las pruebas de la demo, una tras otra, y termina con error si alguna falla.
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { readFileSync } from 'fs';

// Grupos que necesitan funciones que se pueden apagar en src/config/site.ts
const sitio = readFileSync(fileURLToPath(new URL('../../src/config/site.ts', import.meta.url)), 'utf8');
const activa = (nombre) => new RegExp(`export const ${nombre} = true`).test(sitio);
const requiere = { panel: ['ADMIN'], compra: ['TIENDA_ONLINE', 'CUENTAS', 'ADMIN'] };

const pruebas = ['recorridos', 'ola-verano', 'tema', 'navegador-antiguo', 'sin-precio', 'seo', 'panel', 'compra'];
let fallas = 0;
for (const p of pruebas) {
  const faltan = (requiere[p] || []).filter((f) => !activa(f));
  if (faltan.length) { console.log(`\n=== ${p} ===\nomitido: ${faltan.join(', ')} apagado en src/config/site.ts`); continue; }
  const archivo = fileURLToPath(new URL(`./${p}.mjs`, import.meta.url));
  console.log(`\n=== ${p} ===`);
  const r = spawnSync(process.execPath, [archivo], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  const lineas = (r.stdout || '').split('\n').filter((l) => /^(OK|FAIL)|OK, |FAIL$/.test(l));
  console.log(lineas.filter((l) => !l.startsWith('OK  ')).join('\n') || '(sin salida)');
  if (r.status !== 0) { fallas++; console.log((r.stderr || '').split('\n').slice(-8).join('\n')); }
}
console.log(fallas ? `\n${fallas} grupo(s) con fallas` : '\nTodo OK');
process.exit(fallas ? 1 : 0);
