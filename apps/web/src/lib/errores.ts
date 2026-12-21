/**
 * Errores no manejados del navegador → POST /v1/errores-cliente de la API (tarea 6.6, docs/OBSERVABILIDAD.md).
 *
 * Liviano a propósito (va en el JS inicial): sin zod ni librerías. Solo manda el mensaje, la ruta sin
 * consulta (la página del pedido lleva su enlace privado en ?t=) y la versión del build; nada que
 * identifique al cliente. La API los deja en su log y, cuando el dueño elija herramienta de errores,
 * los reenvía desde allá (la tienda no cambia).
 *
 * Apagado en desarrollo; se enciende con VITE_REPORTAR_ERRORES=1. En producción se puede apagar con 0.
 */
import { API_URL } from './api';

/** Máximo de reportes por página abierta (la API además limita por IP). */
const MAX_REPORTES = 5;

/** Ruido que no es de la tienda: extensiones del navegador, scripts de otro origen sin detalle, ResizeObserver. */
const IGNORAR = /^(Script error\.?|ResizeObserver loop)|(chrome|moz|safari(-web)?)-extension:\/\//i;

/** Versión del build: el nombre del archivo JS que trae este código (index-AbC123.js → index-AbC123). */
const version = () => (import.meta.url.match(/\/([\w.-]+?)\.js(?:$|\?)/)?.[1] ?? 'dev').slice(0, 60);

const sinConsulta = (texto: string) => texto.replace(/\?[^\s)#]*/g, '');

export interface OpcionesVigilancia {
  /** Fuerza encender o apagar el envío (las pruebas lo encienden). Por defecto, según el ambiente. */
  activo?: boolean;
  /** Dónde se escuchan los errores (por defecto window). */
  ventana?: Window;
}

export function reportesActivos(env: { PROD: boolean; VITE_REPORTAR_ERRORES?: string } = import.meta.env) {
  if (env.VITE_REPORTAR_ERRORES === '0') return false;
  return env.PROD || env.VITE_REPORTAR_ERRORES === '1';
}

/** Escucha `error` y `unhandledrejection`. Devuelve una función para dejar de escuchar. */
export function vigilarErrores({ activo = reportesActivos(), ventana = window }: OpcionesVigilancia = {}) {
  if (!activo) return () => {};
  const vistos = new Set<string>();

  const reportar = (motivo: unknown, tipo: 'error' | 'promesa', archivo = '') => {
    const err = motivo instanceof Error ? motivo : null;
    const mensaje = (err ? `${err.name}: ${err.message}` : String(motivo ?? 'Error sin detalle')).slice(0, 300);
    if (vistos.size >= MAX_REPORTES || vistos.has(mensaje) || IGNORAR.test(mensaje) || IGNORAR.test(archivo)) return;
    vistos.add(mensaje);
    const cuerpo = {
      mensaje,
      ruta: ventana.location.pathname.slice(0, 200),
      version: version(),
      tipo,
      ...(err?.stack ? { pila: sinConsulta(err.stack).slice(0, 1000) } : {}),
    };
    // keepalive: el reporte llega aunque el error haga que el cliente cierre o cambie de página
    fetch(`${API_URL}/v1/errores-cliente`, {
      method: 'POST',
      keepalive: true,
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json', 'X-Motos360': '1' },
      body: JSON.stringify(cuerpo),
    }).catch(() => {});
  };

  const alError = (e: ErrorEvent) => reportar(e.error ?? e.message, 'error', e.filename);
  const alRechazo = (e: PromiseRejectionEvent) => reportar(e.reason, 'promesa');
  ventana.addEventListener('error', alError);
  ventana.addEventListener('unhandledrejection', alRechazo);
  return () => {
    ventana.removeEventListener('error', alError);
    ventana.removeEventListener('unhandledrejection', alRechazo);
  };
}
