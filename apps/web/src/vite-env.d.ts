/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Dirección pública de la API (sin / al final). */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
