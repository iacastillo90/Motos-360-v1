/**
 * Contenido del sitio que el dueño edita en el panel (GET /v1/sitio): contacto, condiciones,
 * cifras, textos, testimonios, marcas, buscador por moto y páginas legales.
 * Se descarga al abrir el sitio (ver ui/components/Arranque.tsx), junto con el catálogo.
 */
import { aplicarVariables, variablesDe, type Sitio } from '@motos360/shared';
import { pedir } from '../lib/api';
import { fijarDatosSitio } from '../config/site';
import { conectarGoogle } from '../lib/analytics';
import { fijarCifras } from './contenido';

export type { Sitio };

let sitio: Sitio | null = null;
let variables: Record<string, string> = {};

/** El contenido vigente. Solo se usa después de que Arranque lo cargó. */
export function contenido(): Sitio {
  if (!sitio) throw new Error('El contenido del sitio todavía no se carga');
  return sitio;
}

/** Texto del sitio con sus {{variables}} reemplazadas (envío gratis, despacho, correo, etc.). */
export const txt = (texto: string) => aplicarVariables(texto, variables);

/** true cuando el contenido ya llegó de la API. */
export const sitioCargado = () => sitio !== null;
/** Vuelve al estado de una pestaña recién abierta (lo usan las pruebas para simular una recarga). */
export const olvidarSitio = () => {
  sitio = null;
};

export function fijarSitio(s: Sitio) {
  sitio = s;
  variables = variablesDe(s);
  fijarDatosSitio(s);
  fijarCifras(s);
  // Una API anterior no trae esta sección
  conectarGoogle(s.analitica?.ga4Id);
}

export async function cargarSitio() {
  const r = await pedir<{ contenido: Sitio; actualizado: string | null }>('/v1/sitio', { publico: true, timeoutMs: 12000 });
  fijarSitio(r.contenido);
  return r.contenido;
}
