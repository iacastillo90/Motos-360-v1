/**
 * Cobro de los pedidos.
 *
 * - Mercado Pago (Checkout Pro): se crea una "preferencia" con el detalle y el total, el cliente paga
 *   en la página de Mercado Pago y vuelve a la tienda. Mercado Pago avisa cada pago a
 *   POST /v1/pagos/mercadopago/aviso; la API siempre vuelve a consultar el pago a Mercado Pago
 *   antes de darlo por bueno (nunca confía en lo que trae el aviso ni el navegador).
 * - Simulada: solo fuera de producción y sin MP_ACCESS_TOKEN, para probar el flujo en local.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Env } from '../../config/env';
import { ErrorHttp } from '../../lib/errores';

export interface DatosCobro {
  numero: string;
  lineas: { productoId: string; nombre: string; cantidad: number; precioUnitario: number; imagen?: string }[];
  costoDespacho: number;
  cliente: { nombre: string; email: string };
  /** Adónde vuelve el cliente: la página de su pedido. */
  urlVuelta: string;
  venceEn: Date;
}

export interface Cobro {
  referencia: string;
  urlPago: string;
}

/** Estado de un pago, tal como lo informa la pasarela. */
export interface EstadoPago {
  idPago: string;
  /** approved, pending, in_process, rejected, cancelled, refunded, charged_back */
  estado: string;
  detalle?: string;
  /** Número de pedido al que corresponde (external_reference). */
  numero: string;
  monto: number;
  moneda: string;
  pagadoEn?: Date;
}

export interface Pasarela {
  nombre: 'mercadopago' | 'simulada';
  crearCobro(d: DatosCobro): Promise<Cobro>;
  consultarPago(idPago: string): Promise<EstadoPago>;
  /**
   * Comprueba la firma de un aviso (webhook) y que no sea viejo (ver MARGEN_AVISO_MS).
   * Sin clave configurada: true fuera de producción, false en producción.
   */
  avisoValido(cabeceras: { firma?: string; idSolicitud?: string }, idDato: string): boolean;
}

type FetchLike = typeof fetch;

/** Antigüedad máxima (hacia atrás o hacia adelante) del ts de un aviso firmado: evita que se reutilicen avisos viejos. */
export const MARGEN_AVISO_MS = 10 * 60 * 1000;

export function crearMercadoPago(env: Env, f: FetchLike = fetch, ahora: () => number = Date.now): Pasarela {
  const base = env.MP_API_URL.replace(/\/$/, '');
  const token = env.MP_ACCESS_TOKEN!;
  const pedirMp = async <T>(ruta: string, init: RequestInit = {}): Promise<T> => {
    let r: Response;
    try {
      r = await f(`${base}${ruta}`, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new ErrorHttp(502, 'No pudimos conectar con Mercado Pago. Intenta de nuevo en un momento.');
    }
    const cuerpo = (await r.json().catch(() => ({}))) as T & { message?: string };
    if (!r.ok) throw new ErrorHttp(r.status === 404 ? 404 : 502, r.status === 404 ? 'Pago no encontrado en Mercado Pago' : 'Mercado Pago no aceptó la solicitud. Intenta de nuevo en un momento.');
    return cuerpo;
  };

  return {
    nombre: 'mercadopago',
    async crearCobro(d) {
      const items = d.lineas.map((l) => ({
        id: l.productoId,
        title: l.nombre.slice(0, 250),
        quantity: l.cantidad,
        unit_price: l.precioUnitario,
        currency_id: 'CLP',
        ...(l.imagen && /^https:/.test(l.imagen) ? { picture_url: l.imagen } : {}),
      }));
      if (d.costoDespacho > 0) items.push({ id: 'despacho', title: 'Despacho', quantity: 1, unit_price: d.costoDespacho, currency_id: 'CLP' });
      const pref = await pedirMp<{ id: string; init_point: string; sandbox_init_point?: string }>('/checkout/preferences', {
        method: 'POST',
        // Un reintento con la misma clave no crea dos cobros
        headers: { 'X-Idempotency-Key': `pref-${d.numero}-${d.venceEn.getTime()}` },
        body: JSON.stringify({
          items,
          payer: { name: d.cliente.nombre, email: d.cliente.email },
          external_reference: d.numero,
          back_urls: { success: d.urlVuelta, pending: d.urlVuelta, failure: d.urlVuelta },
          auto_return: 'approved',
          ...(env.API_PUBLIC_URL ? { notification_url: `${env.API_PUBLIC_URL.replace(/\/$/, '')}/v1/pagos/mercadopago/aviso?source_news=webhooks` } : {}),
          statement_descriptor: 'MOTOS360',
          expires: true,
          expiration_date_to: d.venceEn.toISOString(),
          binary_mode: false,
        }),
      });
      // Con credenciales de prueba (TEST-...) se usa el enlace de pruebas
      const url = token.startsWith('TEST-') && pref.sandbox_init_point ? pref.sandbox_init_point : pref.init_point;
      return { referencia: pref.id, urlPago: url };
    },
    async consultarPago(idPago) {
      const p = await pedirMp<{
        id: number | string;
        status: string;
        status_detail?: string;
        external_reference?: string;
        transaction_amount: number;
        currency_id: string;
        date_approved?: string | null;
      }>(`/v1/payments/${encodeURIComponent(idPago)}`);
      return {
        idPago: String(p.id),
        estado: p.status,
        detalle: p.status_detail,
        numero: p.external_reference ?? '',
        monto: p.transaction_amount,
        moneda: p.currency_id,
        pagadoEn: p.date_approved ? new Date(p.date_approved) : undefined,
      };
    },
    avisoValido({ firma, idSolicitud }, idDato) {
      // leerEnv ya exige la clave en producción; esto es solo una segunda barrera
      if (!env.MP_WEBHOOK_SECRET) return env.NODE_ENV !== 'production';
      // x-signature: "ts=1700000000,v1=<hmac sha256>"; plantilla: "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
      const partes = Object.fromEntries((firma ?? '').split(',').map((p) => p.trim().split('=') as [string, string]));
      if (!partes.ts || !partes.v1 || !/^\d{1,16}$/.test(partes.ts)) return false;
      // Mercado Pago manda ts en segundos o en milisegundos según la versión: se aceptan ambos
      const tsNum = Number(partes.ts);
      const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
      if (Math.abs(ahora() - tsMs) > MARGEN_AVISO_MS) return false;
      const plantilla = `id:${idDato.toLowerCase()};${idSolicitud ? `request-id:${idSolicitud};` : ''}ts:${partes.ts};`;
      const esperada = createHmac('sha256', env.MP_WEBHOOK_SECRET).update(plantilla).digest('hex');
      const a = Buffer.from(esperada);
      const b = Buffer.from(partes.v1);
      return a.length === b.length && timingSafeEqual(a, b);
    },
  };
}

/**
 * Pasarela de prueba para desarrollo: el "pago" se aprueba o rechaza en una página de la API
 * (GET /v1/pagos/simulado/:numero). Nunca está disponible en producción.
 */
export function crearSimulada(urlApi: () => string): Pasarela & { pagos: Map<string, EstadoPago> } {
  const pagos = new Map<string, EstadoPago>();
  return {
    nombre: 'simulada',
    pagos,
    async crearCobro(d) {
      return { referencia: `sim-${d.numero}`, urlPago: `${urlApi()}/v1/pagos/simulado/${d.numero}?vuelta=${encodeURIComponent(d.urlVuelta)}` };
    },
    async consultarPago(idPago) {
      const p = pagos.get(idPago);
      if (!p) throw new ErrorHttp(404, 'Pago no encontrado');
      return p;
    },
    avisoValido: () => true,
  };
}
