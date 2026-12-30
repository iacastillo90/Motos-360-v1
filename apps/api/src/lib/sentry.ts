/**
 * Sentry, la herramienta de errores elegida (tarea 6.6, decisión del 22-dic-2026, docs/OBSERVABILIDAD.md §4).
 *
 * Reglas:
 * - Solo se activa con `ERRORES_DSN` definido **y** en producción o staging (`NODE_ENV=production`;
 *   staging además lleva `AMBIENTE=staging`). En desarrollo y pruebas nunca envía nada.
 * - Sin datos personales: no recoge usuario, cookies, cabeceras, consulta de la URL ni cuerpos, y antes
 *   de enviar cada evento `limpiarEvento` quita correos, RUT, teléfonos, direcciones, tokens y claves.
 * - Sin integraciones automáticas (`initWithoutDefaultIntegrations`): no instrumenta HTTP, MongoDB ni
 *   el proceso. Todo lo que llega a Sentry pasa por `reportarError` (lib/reportar-error.ts), el mismo
 *   punto que escribe el log, así que se envía lo mismo que ya se registra.
 * - Sin trazas de rendimiento (plan gratis): solo errores.
 */
import * as Sentry from '@sentry/node';
import type { Env } from '../config/env';
import { esStaging } from '../middlewares/staging';
import { ocultarTokenUrl } from './logger';
import { usarDestinoExterno, type DestinoExterno } from './reportar-error';

export type AmbienteSentry = 'production' | 'staging';

/** Ambiente con el que se reporta, o null si en este ambiente Sentry no se activa. */
export function ambienteSentry(nodeEnv: Env['NODE_ENV'], ambiente: string | undefined = process.env.AMBIENTE): AmbienteSentry | null {
  if (nodeEnv !== 'production') return null;
  return esStaging(ambiente) ? 'staging' : 'production';
}

// ---------- Limpieza de datos personales ----------

const CORREO = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
/** RUT chileno con o sin puntos y con dígito verificador (incluida la K). */
const RUT = /\b\d{1,2}\.?\d{3}\.?\d{3}-?[\dkK]\b/g;
/** Series largas de dígitos: teléfonos (+56 9 …), tarjetas, números de documento. */
const DIGITOS = /\+?\d[\d.\s()-]{7,}\d/g;
/** JWT (la sesión del panel) y cabeceras Authorization pegadas en un mensaje. */
const JWT = /\beyJ[\w-]+\.[\w-]+\.[\w-]+/g;
const AUTORIZACION = /\b(Bearer|Basic)\s+[\w.~+/=-]+/gi;
/** Tokens de Mercado Pago (APP_USR-…, TEST-…). */
const TOKEN_MP = /\b(APP_USR|TEST)-[\w-]{10,}/g;
/** Usuario y clave dentro de una URI (mongodb://usuario:clave@host, smtp://…). */
const CREDENCIALES_URI = /(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi;
/** Parámetros de consulta con secretos, además del enlace privado del pedido (?t=, que oculta ocultarTokenUrl). */
const PARAM_SECRETO = /([?&](?:token|access_token|key|clave|password|secret|code)=)[^&#\s]*/gi;

/**
 * Claves cuyo valor nunca se envía: datos de clientes (correo, RUT, teléfono, dirección, nombre),
 * cuerpos de pedidos y formularios, y secretos. Se compara con el inicio de la clave, sin mayúsculas.
 */
const CLAVE_PRIVADA =
  /^(e-?mail|correo|tel[eé]fono|telefono|phone|celular|movil|direcci[oó]n|direccion|address|calle|comuna|nombre|apellido|cliente|comprador|destinatario|usuario|user|password|pass|clave|contrase|token|secret|secreto|authorization|cookie|session|sesion|body|cuerpo|datos|pedido|items|carrito|dsn|uri)/i;
/** Claves cortas que se comparan enteras (o seguidas de mayúscula, guion o guion bajo): `rut` sí, `ruta` no. */
const CLAVE_PRIVADA_CORTA = /^(rut|ip)($|[A-Z_-])/;
const esClavePrivada = (k: string) => CLAVE_PRIVADA.test(k) || CLAVE_PRIVADA_CORTA.test(k);

const OCULTO = '[oculto]';
const PROFUNDIDAD_MAX = 6;

/** Quita de un texto lo que podría identificar a una persona o abrir una cuenta o un pedido. */
export function limpiarTextoSentry(texto: string): string {
  return ocultarTokenUrl(texto)
    .replace(CREDENCIALES_URI, '$1[credenciales]@')
    .replace(PARAM_SECRETO, '$1[oculto]')
    .replace(JWT, '[token]')
    .replace(AUTORIZACION, '$1 [oculto]')
    .replace(TOKEN_MP, '[token]')
    .replace(CORREO, '[correo]')
    .replace(RUT, '[rut]')
    .replace(DIGITOS, '[número]');
}

/** Recorre un valor (objeto, arreglo o texto) y devuelve una copia limpia. */
export function limpiarValor(valor: unknown, profundidad = 0): unknown {
  if (typeof valor === 'string') return limpiarTextoSentry(valor);
  if (valor === null || typeof valor !== 'object') return valor;
  if (profundidad >= PROFUNDIDAD_MAX) return '[recortado]';
  if (Array.isArray(valor)) return valor.map((v) => limpiarValor(v, profundidad + 1));
  const salida: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(valor)) {
    salida[k] = esClavePrivada(k) ? OCULTO : limpiarValor(v, profundidad + 1);
  }
  return salida;
}

/** Forma mínima de un evento de Sentry que se limpia (los demás campos pasan tal cual). */
type EventoLimpiable = Sentry.ErrorEvent;

/**
 * Último filtro antes de enviar (`beforeSend`). Aunque las opciones de `init` ya no recogen datos de
 * la solicitud, se borra lo mismo aquí por si una versión futura del SDK los agrega.
 */
export function limpiarEvento<E extends EventoLimpiable>(evento: E): E {
  delete evento.user;
  delete evento.request;
  delete evento.breadcrumbs;
  delete evento.server_name; // nombre de la máquina del hosting: no aporta y puede identificar la cuenta
  if (evento.message) evento.message = limpiarTextoSentry(evento.message);
  if (evento.logentry?.message) evento.logentry.message = limpiarTextoSentry(evento.logentry.message);
  if (evento.logentry?.params) evento.logentry.params = limpiarValor(evento.logentry.params) as unknown[];
  if (evento.extra) evento.extra = limpiarValor(evento.extra) as Record<string, unknown>;
  if (evento.contexts) evento.contexts = limpiarValor(evento.contexts) as typeof evento.contexts;
  if (evento.tags) evento.tags = limpiarValor(evento.tags) as typeof evento.tags;
  if (evento.transaction) evento.transaction = limpiarTextoSentry(evento.transaction);
  for (const ex of evento.exception?.values ?? []) {
    if (ex.value) ex.value = limpiarTextoSentry(ex.value);
    for (const marco of ex.stacktrace?.frames ?? []) {
      delete marco.vars; // variables locales: pueden traer el pedido o el cliente completo
    }
  }
  return evento;
}

// ---------- Conexión ----------

/** Lo que usa `conectarSentry` del SDK (se reemplaza en las pruebas). */
export interface SdkSentry {
  init: (opciones: Sentry.NodeOptions) => unknown;
  captureException: (err: unknown, contexto?: { tags?: Record<string, string>; extra?: Record<string, unknown> }) => unknown;
  close: (esperaMs?: number) => PromiseLike<boolean>;
}

const sdkReal: SdkSentry = {
  init: (o) => Sentry.initWithoutDefaultIntegrations(o),
  captureException: (err, c) => Sentry.captureException(err, c),
  close: (ms) => Sentry.close(ms),
};

/** Opciones de `init` (exportadas para revisarlas en las pruebas). */
export function opcionesSentry(dsn: string, ambiente: AmbienteSentry, version?: string): Sentry.NodeOptions {
  return {
    dsn,
    environment: ambiente,
    ...(version ? { release: version } : {}),
    // Nada de datos personales ni de la solicitud (equivale a sendDefaultPii: false en el SDK 11)
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
    },
    defaultIntegrations: false,
    integrations: [],
    maxBreadcrumbs: 0,
    sendClientReports: false,
    beforeBreadcrumb: () => null,
    beforeSend: (evento) => limpiarEvento(evento),
  };
}

let sdkActivo: SdkSentry | null = null;

/**
 * Activa Sentry si corresponde y lo conecta a `reportarError`. Devuelve el ambiente con que quedó
 * activo, o null si no se activó (sin DSN, o en desarrollo o pruebas).
 */
export function conectarSentry(
  env: Pick<Env, 'NODE_ENV' | 'ERRORES_DSN' | 'ERRORES_VERSION'>,
  ambiente: string | undefined = process.env.AMBIENTE,
  sdk: SdkSentry = sdkReal,
): AmbienteSentry | null {
  const amb = ambienteSentry(env.NODE_ENV, ambiente);
  if (!env.ERRORES_DSN || !amb) return null;
  sdk.init(opcionesSentry(env.ERRORES_DSN, amb, env.ERRORES_VERSION));
  const destino: DestinoExterno = (err, ctx) => {
    sdk.captureException(err, {
      tags: { origen: ctx.origen, ...(ctx.idSolicitud ? { idSolicitud: ctx.idSolicitud } : {}) },
      ...(ctx.extra ? { extra: ctx.extra } : {}), // beforeSend la limpia igual
    });
  };
  usarDestinoExterno(destino);
  sdkActivo = sdk;
  return amb;
}

/** Envía lo pendiente y cierra Sentry (al apagar la API). Si no está activo, termina al tiro. */
export async function cerrarSentry(esperaMs = 2000): Promise<void> {
  const sdk = sdkActivo;
  if (!sdk) return;
  sdkActivo = null;
  usarDestinoExterno(null);
  try {
    await sdk.close(esperaMs);
  } catch {
    // Apagando: si Sentry no responde, igual se sale.
  }
}
