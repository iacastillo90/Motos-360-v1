/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Dirección pública de la API (sin / al final). */
  readonly VITE_API_URL?: string;
  /** `staging` = ambiente de pruebas: todas las páginas con noindex (ver docs/STAGING.md). Vacío en producción. */
  readonly VITE_AMBIENTE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
