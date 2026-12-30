/**
 * Pruebas de punta a punta (tarea 6.5): la tienda compilada y la API compilada, juntas, contra un
 * MongoDB real, en Chromium. Ver e2e/README.md.
 */
import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { API, BASE, DUENO, ESTADO_INICIAL, MONGO, PUERTO_API, PUERTO_IA, PUERTO_SMTP, PUERTO_WEB, WEB } from './entorno';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const DIST_WEB = fileURLToPath(new URL('./.web-dist', import.meta.url));
/** E2E_SIN_BUILD=1 reutiliza lo compilado en la corrida anterior (para iterar más rápido en local). */
const compilar = process.env.E2E_SIN_BUILD !== '1';
const CI = !!process.env.CI;
// Solo en local, si el Chromium instalado no es el de esta versión de Playwright:
// E2E_CHROMIUM=/ruta/al/chromium npm run e2e
const launchOptions = process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {};

export default defineConfig({
  testDir: './tests',
  // Comparten la base y el stock: una a la vez, en orden, es más predecible y igual tarda poco
  workers: 1,
  fullyParallel: false,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  globalSetup: './arranque.ts',
  globalTeardown: './cierre.ts',
  use: {
    baseURL: WEB,
    trace: 'off',
    screenshot: 'only-on-failure',
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
    storageState: ESTADO_INICIAL,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions },
    },
    {
      // Los recorridos que un cliente o el local hacen desde el teléfono, en pantalla de celular
      name: 'celular',
      testMatch: /(anular|asistente-ia|clave|compra|estadisticas|formularios|reserva|testimonio|vendedor)\.spec\.ts$/,
      use: { ...devices['Pixel 7'], launchOptions },
    },
  ],
  webServer: [
    {
      name: 'api',
      command: `${compilar ? 'npm run build -w @motos360/api && ' : ''}node --import ./e2e/ia-desvio.mjs apps/api/dist/server.js`,
      cwd: REPO,
      url: `${API}/salud`,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe',
      env: {
        NODE_ENV: 'development',
        PORT: String(PUERTO_API),
        MONGODB_URI: `${MONGO}/${BASE}`,
        JWT_SECRET: 'e2e-secreto-solo-para-pruebas-de-punta-a-punta-no-usar-en-ningun-servidor',
        CORS_ORIGINS: WEB,
        TIENDA_URL: WEB,
        API_PUBLIC_URL: API,
        SEED_ON_START: 'true',
        PAGO_SIMULADO: 'true',
        MP_ACCESS_TOKEN: '',
        SMTP_HOST: 'localhost',
        SMTP_PORT: String(PUERTO_SMTP),
        SMTP_USER: '',
        // El modo con IA del asistente, contra el proveedor de mentira (ia.ts)
        IA_SIMULADA: '',
        IA_CLAVE_CIFRADO: 'e2e-clave-de-cifrado-solo-para-pruebas-de-punta-a-punta',
        E2E_PUERTO_IA: String(PUERTO_IA),
        // Cada sesión de las pruebas trae su propia IP (tests/base.ts), como detrás del proxy del hosting
        TRUST_PROXY: '1',
        ADMIN_EMAIL: DUENO.email,
        ADMIN_PASSWORD: DUENO.clave,
        PEDIDOS_PENDIENTES_MAX: '20',
        LOG_LEVEL: 'warn',
      },
    },
    {
      name: 'tienda',
      // Sin el prerender: la tienda como app (lo que importa aquí es el comportamiento, no el HTML dibujado)
      command: `${compilar ? `npx vite build --outDir "${DIST_WEB}" --emptyOutDir --logLevel warn && ` : ''}npx vite preview --outDir "${DIST_WEB}" --port ${PUERTO_WEB} --strictPort --host localhost`,
      cwd: `${REPO}apps/web`,
      url: WEB,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'ignore',
      stderr: 'pipe',
      env: { VITE_API_URL: API, VITE_AMBIENTE: '' },
    },
  ],
});
