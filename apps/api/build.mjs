/**
 * Compila la API a JavaScript en dist/ (un archivo por punto de entrada).
 * El paquete @motos360/shared y los datos del catálogo inicial quedan incluidos;
 * las demás dependencias se instalan con npm en el servidor.
 *
 *   node build.mjs           → dist/
 *   node build.mjs --deploy  → deploy/  (dist + package.json listo para subir a Hostinger)
 */
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const pkg = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));
const deploy = process.argv.includes('--deploy');
const salida = deploy ? 'deploy' : 'dist';

await rm(salida, { recursive: true, force: true });
await build({
  entryPoints: {
    server: 'src/server.ts',
    'scripts/seed': 'src/scripts/seed.ts',
    'scripts/crear-admin': 'src/scripts/crear-admin.ts',
    'scripts/migrar-hostinger': 'src/scripts/migrar-hostinger.ts',
  },
  outdir: deploy ? `${salida}/dist` : salida,
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  sourcemap: true,
  // Las dependencias de npm quedan afuera; @motos360/shared se incluye.
  external: Object.keys(pkg.dependencies),
  logLevel: 'info',
});

if (deploy) {
  const { devDependencies, scripts, ...resto } = pkg;
  await writeFile(
    `${salida}/package.json`,
    JSON.stringify({ ...resto, scripts: { start: scripts.start, seed: scripts['seed:prod'], 'crear-admin': scripts['crear-admin:prod'], 'migrar-hostinger': scripts['migrar-hostinger:prod'] } }, null, 2) + '\n',
  );
  await mkdir(salida, { recursive: true });
  console.log(`Listo: ${salida}/ (sube esta carpeta a la app Node.js de Hostinger)`);
}
