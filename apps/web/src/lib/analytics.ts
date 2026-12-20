/**
 * Punto único de la analítica de la tienda. Hoy no hay ninguna herramienta conectada (la 7.3 elige
 * GA4 o Plausible): mientras tanto todo aquí es un "no hace nada".
 *
 * Regla de la 7.2: nada de analítica sin consentimiento. Este módulo no carga la herramienta ni manda
 * eventos mientras `tieneConsentimiento('analitica')` sea false (ver src/lib/consentimiento.ts).
 *
 * Para la 7.3: crear la herramienta (que inserte su <script> recién en `cargar`) y conectarla con
 * `usarHerramienta(...)` en este archivo; las páginas solo llaman `evento('ver_producto', {...})`.
 */
import { suscribir, tieneConsentimiento } from './consentimiento';

export interface Herramienta {
  /** Carga la herramienta (inserta su script). Se llama una sola vez y solo con consentimiento. */
  cargar(): void;
  /** Manda un evento. Solo se llama con consentimiento y después de `cargar`. */
  evento(nombre: string, datos?: Record<string, unknown>): void;
  /** La persona retiró el consentimiento: dejar de medir (p. ej. borrar las cookies de la herramienta). */
  detener?(): void;
}

let herramienta: Herramienta | null = null;
let cargada = false;

function sincronizar() {
  if (!herramienta) return;
  if (tieneConsentimiento('analitica')) {
    if (!cargada) {
      cargada = true;
      herramienta.cargar();
    }
  } else if (cargada) {
    cargada = false;
    herramienta.detener?.();
  }
}

/** Conecta la herramienta de analítica (7.3). Se carga recién cuando haya consentimiento. */
export function usarHerramienta(h: Herramienta | null) {
  if (herramienta && cargada) herramienta.detener?.();
  herramienta = h;
  cargada = false;
  sincronizar();
}

/** Registra un evento del embudo. Sin consentimiento (o sin herramienta) no hace nada y no guarda nada. */
export function evento(nombre: string, datos?: Record<string, unknown>) {
  if (!herramienta || !tieneConsentimiento('analitica')) return;
  sincronizar();
  herramienta.evento(nombre, datos);
}

/** Escucha los cambios de consentimiento (aceptar, rechazar, otra pestaña). Devuelve cómo dejar de escuchar. */
export function iniciarAnalitica() {
  sincronizar();
  return suscribir(sincronizar);
}
