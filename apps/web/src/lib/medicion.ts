/**
 * Medición propia de la tienda (tarea 4.13, docs/ESTADISTICAS.md): lo que alimenta el menú Estadísticas del panel.
 * La usa lib/analytics.ts igual que a Google Analytics, así que rige la misma regla: sin consentimiento no se
 * manda ni se guarda nada.
 *
 * Junta páginas, productos vistos, búsquedas y clics por zona, y los manda a POST /v1/medicion en grupos, para no
 * hacer esperar a nadie. El id de la visita es al azar y dura lo que la visita: no sirve para reconocer a la persona
 * otro día. Va en el JS inicial: sin zod ni librerías (la API valida).
 */
import { API_URL } from './api';
import type { Herramienta } from './analytics';

type Evento =
  | { t: 'pagina'; ruta: string }
  | { t: 'producto' | 'carro' | 'whatsapp'; id: string }
  | { t: 'busqueda'; texto: string; resultados: number }
  | { t: 'zona'; id: string; n: number };

const CLAVE_VISITA = 'motos360:visita';
/** Los mismos topes de la API. */
const DURACION_VISITA = 30 * 60 * 1000;
const MAX_EVENTOS = 30;
const MAX_TOQUES = 50;

const ESPERA_ENVIO = 8000;
/** Cada cuánto avisa que la página sigue abierta ("en línea"). */
const LATIDO = 60_000;
/** Una búsqueda cuenta cuando la persona deja de escribir. */
const ESPERA_BUSQUEDA = 1500;

const enPanel = () => location.pathname.startsWith('/admin');

let visitaEnMemoria: { id: string; en: number } | null = null;
/** El id de la visita, o uno nuevo si pasaron 30 minutos sin actividad. */
function visita(): string {
  let v = visitaEnMemoria;
  try {
    v = JSON.parse(localStorage.getItem(CLAVE_VISITA) ?? 'null') ?? v;
  } catch {
    /* sin localStorage: dura lo que la pestaña */
  }
  const ahora = Date.now();
  const vigente = v && /^[a-f0-9]{32}$/.test(v.id) && ahora - v.en < DURACION_VISITA;
  const id = vigente ? v!.id : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  visitaEnMemoria = { id, en: ahora };
  try {
    localStorage.setItem(CLAVE_VISITA, JSON.stringify(visitaEnMemoria));
  } catch {
    /* modo privado */
  }
  return id;
}

export function crearMedicionPropia(): Herramienta {
  let cola: Evento[] = [];
  let toques = new Map<string, number>();
  let envio: ReturnType<typeof setTimeout> | undefined;
  let latido: ReturnType<typeof setInterval> | undefined;
  let busqueda: { texto: string; resultados: number; reloj: ReturnType<typeof setTimeout> } | null = null;
  let ultimaBusqueda = '';

  const enviar = () => {
    clearTimeout(envio);
    envio = undefined;
    const eventos: Evento[] = [...cola, ...[...toques].map(([id, n]) => ({ t: 'zona' as const, id, n: Math.min(n, MAX_TOQUES) }))];
    cola = [];
    toques = new Map();
    const id = visita();
    for (let i = 0; i === 0 || i < eventos.length; i += MAX_EVENTOS) {
      // keepalive: llega aunque la persona cierre la página. Sin cookies: no lee la sesión del panel
      fetch(`${API_URL}/v1/medicion`, {
        method: 'POST',
        keepalive: true,
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json', 'X-Motos360': '1' },
        body: JSON.stringify({ visita: id, eventos: eventos.slice(i, i + MAX_EVENTOS) }),
      }).catch(() => {});
    }
  };
  const programar = () => {
    envio ??= setTimeout(enviar, ESPERA_ENVIO);
  };
  const anotar = (e: Evento) => {
    cola.push(e);
    programar();
  };
  const cerrarBusqueda = () => {
    if (!busqueda) return;
    clearTimeout(busqueda.reloj);
    const { texto, resultados } = busqueda;
    busqueda = null;
    if (texto === ultimaBusqueda) return;
    ultimaBusqueda = texto;
    anotar({ t: 'busqueda', texto, resultados });
  };

  const alTocar = (e: MouseEvent) => {
    const zona = enPanel() ? null : (e.target as Element | null)?.closest?.<HTMLElement>('[data-zona]')?.dataset.zona;
    if (!zona) return;
    toques.set(zona, (toques.get(zona) ?? 0) + 1);
    programar();
  };
  const alCambiarVisibilidad = () => {
    if (enPanel()) return;
    if (document.visibilityState === 'hidden') {
      cerrarBusqueda();
      if (cola.length || toques.size) enviar();
    } else enviar();
  };

  return {
    cargar() {
      document.addEventListener('click', alTocar, true);
      document.addEventListener('visibilitychange', alCambiarVisibilidad);
      latido = setInterval(() => {
        if (!enPanel() && document.visibilityState !== 'hidden') enviar();
      }, LATIDO);
    },
    vista({ url }) {
      cerrarBusqueda();
      ultimaBusqueda = '';
      anotar({ t: 'pagina', ruta: new URL(url).pathname.slice(0, 200) });
    },
    evento(nombre, datos) {
      const id = (datos?.items as { item_id: string }[] | undefined)?.[0]?.item_id;
      if (!id) return;
      if (nombre === 'ver_producto') anotar({ t: 'producto', id });
      if (nombre === 'agregar_al_carro') anotar({ t: 'carro', id });
    },
    interno(e) {
      if (e.t === 'whatsapp') return anotar(e);
      clearTimeout(busqueda?.reloj);
      const texto = e.texto.trim().slice(0, 80);
      busqueda = texto.length < 2 ? null : { texto, resultados: e.resultados, reloj: setTimeout(cerrarBusqueda, ESPERA_BUSQUEDA) };
    },
    detener() {
      document.removeEventListener('click', alTocar, true);
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
      clearInterval(latido);
      clearTimeout(envio);
      clearTimeout(busqueda?.reloj);
      envio = undefined;
      busqueda = null;
      cola = [];
      toques = new Map();
      visitaEnMemoria = null;
      try {
        localStorage.removeItem(CLAVE_VISITA);
      } catch {
        /* modo privado */
      }
    },
  };
}
