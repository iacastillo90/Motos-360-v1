/**
 * Google Analytics 4 para la tienda (tarea 7.3). Solo lo usa lib/analytics.ts, que decide cuándo cargarlo:
 * nunca antes de que la persona acepte el aviso de cookies.
 *
 * Privacidad: las direcciones salen limpias (limpiarUrl). El enlace privado de un pedido (/pedido/M360-1?t=…) se
 * informa como /pedido, sin número ni token, y las búsquedas o filtros tampoco viajan. Sin señales ni datos para
 * publicidad. La "Medición mejorada" de Google agrega eventos por su cuenta con la dirección completa de los enlaces:
 * hay que apagarla en la propiedad (docs/ANALITICA.md), y por si se olvida, filtrarEnvio los detiene antes de salir.
 */
import { FORMATO_GA4 } from '@motos360/shared';
import type { Herramienta, Vista } from './analytics';

/** Nombres de los eventos de la tienda → los que GA4 reconoce para sus informes de venta. El resto pasa igual. */
const NOMBRES: Record<string, string> = {
  ver_producto: 'view_item',
  agregar_al_carro: 'add_to_cart',
  iniciar_pago: 'begin_checkout',
  compra: 'purchase',
};

const CAMPANA = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

type VentanaGA = Window & { dataLayer?: unknown[] } & Record<`ga-disable-${string}`, boolean | undefined>;

/** ID de medición con el formato de GA4 (G-XXXXXXX), o null: vacío o mal escrito, la analítica queda apagada. */
export const idValido = (id?: string) => {
  const limpio = id?.trim().toUpperCase() ?? '';
  return FORMATO_GA4.test(limpio) ? limpio : null;
};

/** Dirección sin datos de la persona: de la tienda, la ruta y la campaña; de otro sitio, solo el dominio. */
export function limpiarUrl(url: string): string {
  if (!url) return '';
  let u: URL;
  try {
    u = new URL(url, location.origin);
  } catch {
    return '';
  }
  // La vuelta desde el pago no es una visita que trajo Mercado Pago
  if (/(^|\.)mercadopago\./.test(u.hostname)) return '';
  if (u.origin !== location.origin) return `${u.origin}/`;
  const campana = new URLSearchParams();
  for (const k of CAMPANA) {
    const v = u.searchParams.get(k);
    if (v) campana.set(k, v);
  }
  const consulta = campana.toString();
  return `${u.origin}${u.pathname.replace(/^\/pedido\/.*/, '/pedido')}${consulta ? `?${consulta}` : ''}`;
}

/** Marca los eventos que manda la tienda. Google la envía como el parámetro `ep.origen`. */
const ORIGEN = 'tienda';

/** Saca de un envío a Google lo que no mandó la tienda y limpia sus direcciones. null = no se envía. */
export function filtrarEnvio(url: string, cuerpo = ''): { url: string; cuerpo: string } | null {
  const texto = (p: URLSearchParams) => p.toString().replace(/\+/g, '%20');
  // user_engagement es de Google y solo lleva el tiempo en la página
  const propio = (p: URLSearchParams) => p.get('ep.origen') === ORIGEN || p.get('en') === 'user_engagement';
  const limpiar = (p: URLSearchParams) => {
    for (const k of ['dl', 'dr']) if (p.has(k)) p.set(k, limpiarUrl(p.get(k)!));
    if (p.get('dl') === `${location.origin}/pedido`) p.set('dt', 'Pedido');
    return p;
  };
  const u = new URL(url);
  // Un evento solo va en la dirección; varios juntos van en el cuerpo, uno por línea
  if (u.searchParams.has('en') && !propio(u.searchParams)) return null;
  const lineas = cuerpo.split(/\r?\n/).filter(Boolean).map((l) => new URLSearchParams(l));
  const quedan = lineas.filter(propio);
  if (!u.searchParams.has('en') && !quedan.length) return null;
  return { url: `${u.origin}${u.pathname}?${texto(limpiar(u.searchParams))}`, cuerpo: quedan.map((l) => texto(limpiar(l))).join('\r\n') };
}

const RECIBE_GOOGLE = /^https:\/\/([a-z0-9-]+\.)*(google-analytics|google)\.com\/([a-z0-9]+\/)*collect\?/;

/** Pasa por filtrarEnvio lo que gtag.js manda con fetch o sendBeacon. Se pone antes de cargar su script. */
function vigilarEnvios() {
  // Un cuerpo que no es texto no se puede revisar: no sale
  const revisar = (url: string, cuerpo: unknown) => (cuerpo == null || typeof cuerpo === 'string' ? filtrarEnvio(url, cuerpo ?? '') : null);

  const fetchOriginal = window.fetch;
  window.fetch = function (entrada, opciones) {
    const url = entrada instanceof Request ? entrada.url : String(entrada);
    if (!RECIBE_GOOGLE.test(url)) return fetchOriginal.call(window, entrada, opciones);
    const r = revisar(url, entrada instanceof Request ? entrada.body : opciones?.body);
    return r ? fetchOriginal.call(window, r.url, { ...opciones, body: r.cuerpo || undefined }) : Promise.resolve(new Response(null, { status: 204 }));
  };
  const avisoOriginal = navigator.sendBeacon?.bind(navigator);
  if (!avisoOriginal) return;
  navigator.sendBeacon = (destino, cuerpo) => {
    const url = String(destino);
    if (!RECIBE_GOOGLE.test(url)) return avisoOriginal(destino, cuerpo);
    const r = revisar(url, cuerpo);
    return r ? avisoOriginal(r.url, r.cuerpo || undefined) : true;
  };
}

/** Borra las cookies de Google Analytics (_ga y _ga_XXXX), estén en este dominio o en el principal. */
function borrarCookies() {
  const partes = location.hostname.split('.');
  const dominios = ['', ...partes.map((_, i) => `; domain=.${partes.slice(i).join('.')}`)];
  for (const c of document.cookie.split(';')) {
    const nombre = c.split('=')[0].trim();
    if (!/^_ga(_|$)/.test(nombre)) continue;
    for (const d of dominios) document.cookie = `${nombre}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT${d}`;
  }
}

export function crearGa4(id: string): Herramienta {
  const w = window as unknown as VentanaGA;
  // gtag.js exige el objeto `arguments`: un arreglo normal lo ignora
  const gtag: (...args: unknown[]) => void = function () {
    (w.dataLayer ??= []).push(arguments);
  };
  let insertado = false;

  return {
    cargar() {
      w[`ga-disable-${id}`] = false;
      if (insertado) return;
      insertado = true;
      vigilarEnvios();
      gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
      gtag('js', new Date());
      gtag('config', id, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        page_location: limpiarUrl(location.href),
        page_referrer: limpiarUrl(document.referrer),
      });
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
      document.head.appendChild(s);
    },
    vista({ url, titulo, anterior }: Vista) {
      const page_location = limpiarUrl(url);
      // El título de la página de un pedido lleva su número
      const page_title = new URL(page_location).pathname === '/pedido' ? 'Pedido' : titulo;
      // `set` deja estos datos para todos los eventos siguientes, también los que gtag manda solo
      gtag('set', { page_location, page_title, page_referrer: limpiarUrl(anterior) });
      gtag('event', 'page_view', { origen: ORIGEN });
    },
    evento(nombre, datos) {
      gtag('event', NOMBRES[nombre] ?? nombre, { ...datos, origen: ORIGEN });
    },
    detener() {
      w[`ga-disable-${id}`] = true;
      borrarCookies();
    },
  };
}
