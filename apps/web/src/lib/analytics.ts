/**
 * Punto único de la analítica de la tienda. Alimenta dos herramientas:
 * - la medición propia (4.13, docs/ESTADISTICAS.md), que se ve en el panel → Estadísticas;
 * - Google Analytics 4 (7.3, docs/ANALITICA.md), que se enciende al poner su ID en Panel → Configuración.
 *
 * Regla de la 7.2: nada de analítica sin consentimiento. Este módulo no carga la herramienta ni manda
 * eventos mientras `tieneConsentimiento('analitica')` sea false (ver src/lib/consentimiento.ts).
 * Tampoco mide a quien trabaja en la tienda (ver src/lib/equipo.ts).
 *
 * Las páginas no llaman aquí directo: usan los eventos de src/lib/embudo.ts.
 */
import { suscribir, tieneConsentimiento } from './consentimiento';
import { esEquipo, guardarEquipo } from './equipo';
import { crearGa4, idValido } from './ga4';
import { crearMedicionPropia } from './medicion';

export interface Vista {
  url: string;
  titulo: string;
  /** De dónde viene: la página anterior de la tienda o el sitio que trajo a la persona. */
  anterior: string;
}

/** Lo que solo ve la medición propia: nunca se manda a Google. */
export type EventoInterno = { t: 'whatsapp'; id: string } | { t: 'busqueda'; texto: string; resultados: number };

export interface Herramienta {
  /** Carga la herramienta (inserta su script). Solo con consentimiento; se repite si se retira y se vuelve a dar. */
  cargar(): void;
  /** Página vista. Mismas condiciones que `evento`. */
  vista?(v: Vista): void;
  /** Manda un evento. Solo se llama con consentimiento y después de `cargar`. */
  evento(nombre: string, datos?: Record<string, unknown>): void;
  /** Mismas condiciones que `evento`. Google Analytics no lo implementa. */
  interno?(e: EventoInterno): void;
  /** La persona retiró el consentimiento: dejar de medir (p. ej. borrar las cookies de la herramienta). */
  detener?(): void;
}

interface EventoDePagina {
  nombre: string;
  datos?: Record<string, unknown>;
  alEnviar?: () => void;
}

let herramienta: Herramienta | null = null;
let cargada = false;
// La página abierta y sus eventos (ver producto, iniciar pago). Solo en memoria y solo la actual: si la persona
// acepta estando en ella, se cuenta desde ahí. Al pasar a otra página sin aceptar, se olvida.
let actual: Vista | null = null;
let dePagina = new Map<string, EventoDePagina>();

function mandar({ nombre, datos, alEnviar }: EventoDePagina) {
  herramienta!.evento(nombre, datos);
  alEnviar?.();
}

function sincronizar() {
  if (!herramienta) return;
  if (tieneConsentimiento('analitica') && !esEquipo()) {
    if (!cargada) {
      cargada = true;
      herramienta.cargar();
      if (actual) herramienta.vista?.(actual);
      dePagina.forEach(mandar);
    }
  } else if (cargada) {
    cargada = false;
    herramienta.detener?.();
  }
}

/** ¿Se puede mandar algo ahora? Carga la herramienta si recién se aceptó, o la detiene si ya no corresponde. */
function lista() {
  sincronizar();
  return cargada;
}

/** Quien entró al panel es del equipo: desde ahora sus visitas no se miden en este navegador. */
export function marcarEquipo() {
  guardarEquipo();
  sincronizar();
}

/** Varias herramientas como una sola. */
export const juntar = (hs: Herramienta[]): Herramienta => ({
  cargar: () => hs.forEach((h) => h.cargar()),
  vista: (v) => hs.forEach((h) => h.vista?.(v)),
  evento: (nombre, datos) => hs.forEach((h) => h.evento(nombre, datos)),
  interno: (e) => hs.forEach((h) => h.interno?.(e)),
  detener: () => hs.forEach((h) => h.detener?.()),
});

/** Conecta la herramienta de analítica. Se carga recién cuando haya consentimiento. */
export function usarHerramienta(h: Herramienta | null) {
  if (herramienta && cargada) herramienta.detener?.();
  herramienta = h;
  cargada = false;
  sincronizar();
}

/** Registra un evento del embudo. Sin consentimiento (o sin herramienta) no hace nada y no guarda nada. */
export function evento(nombre: string, datos?: Record<string, unknown>) {
  if (lista()) herramienta!.evento(nombre, datos);
}

/** Registra algo solo en la medición propia (lo buscado y el producto que se cotiza). */
export function eventoInterno(e: EventoInterno) {
  if (lista()) herramienta!.interno?.(e);
}

/** Página vista (PageLayout). Volver a dibujar la misma página no cuenta de nuevo. */
export function pagina() {
  const url = location.href;
  const ruta = (u: string) => new URL(u).pathname;
  if (actual && ruta(actual.url) === ruta(url)) return;
  const permitida = lista();
  actual = { url, titulo: document.title, anterior: actual?.url ?? document.referrer };
  dePagina = new Map();
  if (permitida) herramienta!.vista?.(actual);
}

/**
 * Evento propio de la página abierta: se manda una vez por visita a la página (`clave`), y si la persona acepta
 * el aviso estando en ella, se manda en ese momento. `alEnviar` corre solo cuando de verdad se mandó.
 */
export function eventoDePagina(clave: string, nombre: string, datos?: Record<string, unknown>, alEnviar?: () => void) {
  if (dePagina.has(clave)) return;
  const permitida = lista();
  const e = { nombre, datos, alEnviar };
  dePagina.set(clave, e);
  if (permitida) mandar(e);
}

/** Escucha los cambios de consentimiento (aceptar, rechazar, otra pestaña). Devuelve cómo dejar de escuchar. */
export function iniciarAnalitica() {
  sincronizar();
  return suscribir(sincronizar);
}

if (typeof window !== 'undefined') {
  usarHerramienta(crearMedicionPropia());
}

let google: string | null = null;

/** Suma Google Analytics con el ID que el dueño puso en el panel. Se llama al llegar el contenido del sitio, antes de dibujar la tienda. */
export function conectarGoogle(ga4Id?: string) {
  const id = idValido(ga4Id);
  if (id === google) return;
  google = id;
  usarHerramienta(juntar([crearMedicionPropia(), ...(id ? [crearGa4(id)] : [])]));
}
