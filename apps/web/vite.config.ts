import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {respaldoColores} from './respaldo-colores';
import {defineConfig, loadEnv, type Plugin} from 'vite';

/**
 * Si una función se apaga en src/config/site.ts (por ejemplo ADMIN), sus páginas dejan de estar
 * enlazadas desde la app, pero el empaquetador igual genera sus archivos. Este paso los quita
 * del build para que no queden publicados en el servidor.
 */
function quitarChunksSinUso(): Plugin {
  return {
    name: 'quitar-chunks-sin-uso',
    apply: 'build',
    generateBundle(_opciones, bundle) {
      const usados = new Set<string>();
      const visitar = (nombre: string) => {
        const c = bundle[nombre];
        if (!c || c.type !== 'chunk' || usados.has(nombre)) return;
        usados.add(nombre);
        c.imports.forEach(visitar);
        // La lista de imports dinámicos conserva los que el minificador ya eliminó del código:
        // solo cuenta los que siguen nombrados en el código del chunk.
        c.dynamicImports.filter((d) => c.code.includes(d.split('/').pop()!)).forEach(visitar);
      };
      for (const [nombre, c] of Object.entries(bundle)) if (c.type === 'chunk' && c.isEntry) visitar(nombre);
      for (const [nombre, c] of Object.entries(bundle)) {
        if (c.type !== 'chunk' || usados.has(nombre)) continue;
        // Si el chunk traía CSS propio, se va con él
        c.viteMetadata?.importedCss.forEach((css) => delete bundle[css]);
        delete bundle[nombre];
      }
    },
  };
}

/**
 * Escribe la dirección de la API en index.html (<meta name="motos360:api">), la misma que usa la app
 * (src/lib/api.ts): el registro temprano de WebMCP la necesita antes de que cargue la app.
 */
function apiEnHtml(envDir: string): Plugin {
  let api = 'http://localhost:4000';
  return {
    name: 'api-en-html',
    configResolved(c) {
      api = (process.env.VITE_API_URL || loadEnv(c.mode, envDir, 'VITE_').VITE_API_URL || api).replace(/\/$/, '');
    },
    transformIndexHtml: (html) => html.replace('__API_URL__', api.replace(/"/g, '&quot;')),
  };
}

const ENV_DIR = path.resolve(import.meta.dirname, '../..');

export default defineConfig(() => {
  return {
    // El .env vive en la raíz del monorepo (lo comparten la tienda y la API).
    envDir: ENV_DIR,
    plugins: [react(), tailwindcss(), quitarChunksSinUso(), apiEnHtml(ENV_DIR)],
    css: { postcss: { plugins: [respaldoColores()] } },
    build: {
      // dist/.vite/manifest.json: scripts/prerender.mjs lo usa para precargar el chunk de cada página
      // (<link rel="modulepreload">) y luego lo borra para que no se publique.
      manifest: true,
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
