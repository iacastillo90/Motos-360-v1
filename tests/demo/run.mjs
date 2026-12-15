// Corre todas las pruebas de la demo, una tras otra, y termina con error si alguna falla.
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const pruebas = ['recorridos', 'sin-precio', 'seo', 'panel', 'compra'];
let fallas = 0;
for (const p of pruebas) {
  const archivo = fileURLToPath(new URL(`./${p}.mjs`, import.meta.url));
  console.log(`\n=== ${p} ===`);
  const r = spawnSync(process.execPath, [archivo], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  const lineas = (r.stdout || '').split('\n').filter((l) => /^(OK|FAIL)|OK, |FAIL$/.test(l));
  console.log(lineas.filter((l) => !l.startsWith('OK  ')).join('\n') || '(sin salida)');
  if (r.status !== 0) { fallas++; console.log((r.stderr || '').split('\n').slice(-8).join('\n')); }
}
console.log(fallas ? `\n${fallas} grupo(s) con fallas` : '\nTodo OK');
process.exit(fallas ? 1 : 0);
