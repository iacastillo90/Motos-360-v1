/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Dirección pública de la API (sin / al final). */
  readonly VITE_API_URL?: string;
  /** `staging` = ambiente de pruebas: todas las páginas con noindex (ver docs/STAGING.md). Vacío en producción. */
  readonly VITE_AMBIENTE?: string;
  /** Errores del navegador a la API (docs/OBSERVABILIDAD.md): `1` los manda también en desarrollo, `0` los apaga. */
  readonly VITE_REPORTAR_ERRORES?: string;
  /** ID de medición de Google Analytics 4 (G-XXXXXXX, docs/ANALITICA.md). Vacío = sin analítica. */
  readonly VITE_GA4_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
