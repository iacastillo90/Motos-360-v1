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
  /** approved, pending, in_process, in_mediation, rejected, cancelled, refunded, charged_back */
  estado: string;
  detalle?: string;
  /** Número de pedido al que corresponde (external_reference). */
  numero: string;
  monto: number;
  /** Pesos devueltos hasta ahora (reembolsos totales o parciales). */
  reembolsado?: number;
  moneda: string;
  pagadoEn?: Date;
}

export interface Pasarela {
  nombre: 'mercadopago' | 'simulada' | 'ninguna';
  crearCobro(d: DatosCobro): Promise<Cobro>;
  consultarPago(idPago: string): Promise<EstadoPago>;
  /** Pagos hechos para un pedido, del más antiguo al más nuevo (para los que se quedaron sin aviso). */
  buscarPagos(numero: string): Promise<EstadoPago[]>;
  /**
   * Comprueba la firma de un aviso (webhook). No se limita la antigüedad de ts: Mercado Pago puede
   * reintentar un aviso horas después y el pago igual se vuelve a consultar (consultarPago).
   * Sin clave configurada: true fuera de producción, false en producción.
   */
  avisoValido(cabeceras: { firma?: string; idSolicitud?: string }, idDato: string): boolean;
}

type FetchLike = typeof fetch;

/** Pago como lo entrega la API de Mercado Pago (consulta y búsqueda). */
interface PagoMp {
  id: number | string;
  status: string;
  status_detail?: string;
  external_reference?: string | null;
  transaction_amount: number;
  transaction_amount_refunded?: number | null;
  currency_id: string;
  date_approved?: string | null;
}

const leerPago = (p: PagoMp): EstadoPago => ({
  idPago: String(p.id),
  estado: p.status,
  detalle: p.status_detail,
  numero: p.external_reference ?? '',
  monto: p.transaction_amount,
  ...(p.transaction_amount_refunded ? { reembolsado: p.transaction_amount_refunded } : {}),
  moneda: p.currency_id,
  pagadoEn: p.date_approved ? new Date(p.date_approved) : undefined,
});

export function crearMercadoPago(env: Env, f: FetchLike = fetch): Pasarela {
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
      return leerPago(await pedirMp<PagoMp>(`/v1/payments/${encodeURIComponent(idPago)}`));
    },
    async buscarPagos(numero) {
      // Los más nuevos primero: si hubo muchos intentos, la primera página trae los que importan
      const q = new URLSearchParams({ external_reference: numero, sort: 'date_created', criteria: 'desc' });
      const { results = [] } = await pedirMp<{ results?: PagoMp[] }>(`/v1/payments/search?${q}`);
      return results.map(leerPago).reverse();
    },
    avisoValido({ firma, idSolicitud }, idDato) {
      // leerEnv ya exige la clave en producción; esto es solo una segunda barrera
      if (!env.MP_WEBHOOK_SECRET) return env.NODE_ENV !== 'production';
      // x-signature: "ts=1700000000,v1=<hmac sha256>"; plantilla: "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
      const partes = Object.fromEntries((firma ?? '').split(',').map((p) => p.trim().split('=') as [string, string]));
      if (!partes.ts || !partes.v1 || !/^\d{1,16}$/.test(partes.ts)) return false;
      const plantilla = `id:${idDato.toLowerCase()};${idSolicitud ? `request-id:${idSolicitud};` : ''}ts:${partes.ts};`;
      const esperada = createHmac('sha256', env.MP_WEBHOOK_SECRET).update(plantilla).digest('hex');
      const a = Buffer.from(esperada);
      const b = Buffer.from(partes.v1);
      return a.length === b.length && timingSafeEqual(a, b);
    },
  };
}

export type PasarelaActiva = 'mercadopago' | 'simulada' | 'ninguna';

/**
 * Qué pasarela usa la API según el entorno. Segura por defecto:
 * - Con MP_ACCESS_TOKEN, Mercado Pago.
 * - La simulada solo con PAGO_SIMULADO=true explícito y NODE_ENV development o test. Nunca en production,
 *   aunque PAGO_SIMULADO esté activo (y sin NODE_ENV la API ya funciona como production).
 * - Si no, ninguna: la tienda no puede cobrar y POST /v1/pedidos responde 503.
 */
export function elegirPasarela(env: Pick<Env, 'MP_ACCESS_TOKEN' | 'PAGO_SIMULADO' | 'NODE_ENV'>): PasarelaActiva {
  if (env.MP_ACCESS_TOKEN) return 'mercadopago';
  if (env.PAGO_SIMULADO && env.NODE_ENV !== 'production') return 'simulada';
  return 'ninguna';
}

/** Sin Mercado Pago configurado: no se puede cobrar. */
export function crearSinPasarela(): Pasarela {
  return {
    nombre: 'ninguna',
    crearCobro: async () => {
      throw new ErrorHttp(503, 'El pago en línea todavía no está configurado. Escríbenos por WhatsApp para completar tu compra.');
    },
    consultarPago: async () => {
      throw new ErrorHttp(503, 'Mercado Pago no está configurado');
    },
    buscarPagos: async () => [],
    avisoValido: () => false,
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
    buscarPagos: async (numero) => [...pagos.values()].filter((p) => p.numero === numero),
    avisoValido: () => true,
  };
}
