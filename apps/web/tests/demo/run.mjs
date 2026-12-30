// Corre todas las pruebas de la tienda contra la API real, una tras otra, y termina con error si alguna falla.
// Necesita MongoDB corriendo (docker compose up -d mongo).
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const pruebas = ['recorridos', 'ola-verano', 'tema', 'navegador-antiguo', 'formularios', 'testimonios', 'sin-precio', 'seo', 'panel', 'panel-catalogo', 'panel-fotos', 'panel-roles', 'panel-inventario', 'panel-resumen', 'estadisticas', 'panel-asistente', 'panel-ia', 'compra', 'compra-bordes', 'busqueda', 'contacto', 'sin-api', 'webmcp', 'accesibilidad', 'cookies', 'analitica', 'asistente', 'errores', '../prerender', '../fichas-nuevas', '../cabeceras', '../redirecciones-corte', '../verificar-corte'];
let fallas = 0;
for (const p of pruebas) {
  const archivo = fileURLToPath(new URL(`./${p}.mjs`, import.meta.url));
  console.log(`\n=== ${p} ===`);
  const r = spawnSync(process.execPath, [archivo], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', env: process.env });
  const lineas = (r.stdout || '').split('\n').filter((l) => /^(OK|FAIL)|OK, |FAIL$/.test(l));
  console.log(lineas.filter((l) => !l.startsWith('OK  ')).join('\n') || '(sin salida)');
  if (r.status !== 0) { fallas++; console.log((r.stderr || '').split('\n').slice(-12).join('\n')); }
}
console.log(fallas ? `\n${fallas} grupo(s) con fallas` : '\nTodo OK');
process.exit(fallas ? 1 : 0);
