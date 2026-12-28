/**
 * Conexión con los proveedores de IA (tarea 9.3). Dos conectores para los cinco: Claude con su SDK oficial, y
 * ChatGPT, Gemini, DeepSeek y Llama (vía OpenRouter) con el formato de Chat Completions, que todos aceptan.
 *
 * Las direcciones son fijas: el dueño elige de una lista y nunca escribe una URL. El token no se escribe en
 * logs ni en errores: ErrorIa lleva un mensaje propio, nunca el del proveedor.
 */
import Anthropic from '@anthropic-ai/sdk';
import { modeloIa, type PrecioIa, type ProveedorIaId } from '@motos360/shared';

/** El cliente espera 12 s (apps/web/src/lib/asistente.ts): la IA tiene que terminar antes, con tiempo para el modo guiado. */
const ESPERA_MS = 8_000;
const MAX_SALIDA = 1_500;

export interface PeticionIa {
  sistema: string;
  mensajes: { de: 'cliente' | 'asistente'; texto: string }[];
  /** Esquema JSON de la respuesta. */
  esquema: Record<string, unknown>;
}

export interface SalidaIa {
  texto: string;
  /** Lo que cobró. null = el proveedor no lo dijo. */
  usd: number | null;
}

export interface ConectorIa {
  completar(p: PeticionIa): Promise<SalidaIa>;
}

export type ConectarIa = (proveedor: ProveedorIaId, modelo: string, token: string) => ConectorIa;

/** Falla del proveedor, con un mensaje que el dueño entiende. `usd`: lo que igual cobró, si respondió; null = no se sabe. */
export class ErrorIa extends Error {
  constructor(
    message: string,
    public usd: number | null = 0,
  ) {
    super(message);
  }
}

function errorDeEstado(status: number | undefined): ErrorIa {
  if (status === 401 || status === 403) return new ErrorIa('El proveedor rechazó el token. Revisa que esté bien copiado y activo.');
  if (status === 402) return new ErrorIa('La cuenta del proveedor no tiene saldo.');
  if (status === 429) return new ErrorIa('El proveedor frenó las solicitudes: la cuenta llegó a su límite o no tiene saldo.');
  if (status === 404) return new ErrorIa('El proveedor no reconoce ese modelo, o la cuenta no tiene acceso a él.');
  if (status && status < 500) return new ErrorIa(`El proveedor no aceptó la solicitud (código ${status}).`);
  if (status) return new ErrorIa(`El proveedor está con problemas (código ${status}).`);
  // Si se cortó la espera, el proveedor pudo haber generado (y cobrado) la respuesta igual
  return new ErrorIa('No se pudo conectar con el proveedor, o tardó demasiado.', null);
}

const costo = (p: PrecioIa, entrada: number, cache: number, salida: number) => (entrada * p.entrada + cache * p.entradaCache + salida * p.salida) / 1_000_000;

function precioDe(proveedor: ProveedorIaId, modelo: string): PrecioIa {
  const m = modeloIa(proveedor, modelo);
  if (!m) throw new ErrorIa('El modelo elegido ya no está disponible. Elige otro en el panel.');
  return m.precio;
}

/**
 * Lo más que puede costar una solicitud, para apartarlo del tope antes de llamar. Cuenta 2 caracteres por token
 * (en español son más de 3), el recargo de Claude por escribir en su caché y la salida completa.
 */
export const costoMaximo = (proveedor: ProveedorIaId, modelo: string, p: PeticionIa) => costo(precioDe(proveedor, modelo), (JSON.stringify(p).length / 2) * 1.25, 0, MAX_SALIDA);

function conectorClaude(modelo: string, token: string, fetchPropio?: typeof fetch): ConectorIa {
  const cliente = new Anthropic({
    apiKey: token,
    authToken: null,
    baseURL: 'https://api.anthropic.com',
    maxRetries: 0,
    timeout: ESPERA_MS,
    // Que una variable del hosting (ANTHROPIC_LOG) o una traza no dejen escrito lo que preguntó el cliente
    logLevel: 'off',
    openTelemetry: false,
    fetchOptions: { redirect: 'error' },
    ...(fetchPropio ? { fetch: fetchPropio } : {}),
  });
  const precio = precioDe('claude', modelo);
  return {
    async completar(p) {
      let r: Anthropic.Message;
      try {
        r = await cliente.messages.create({
          model: modelo,
          max_tokens: MAX_SALIDA,
          system: [{ type: 'text', text: p.sistema, cache_control: { type: 'ephemeral' } }],
          messages: p.mensajes.map((m) => ({ role: m.de === 'cliente' ? ('user' as const) : ('assistant' as const), content: m.texto })),
          output_config: { effort: 'low', format: { type: 'json_schema', schema: p.esquema } },
        });
      } catch (e) {
        throw errorDeEstado(e instanceof Anthropic.APIError ? e.status : undefined);
      }
      const u = r.usage;
      // Escribir en la caché cuesta 1,25 veces la entrada normal
      const usd = costo(precio, u.input_tokens + (u.cache_creation_input_tokens ?? 0) * 1.25, u.cache_read_input_tokens ?? 0, u.output_tokens);
      if (r.stop_reason !== 'end_turn') throw new ErrorIa('El proveedor no completó la respuesta.', usd);
      return { texto: r.content.map((b) => (b.type === 'text' ? b.text : '')).join(''), usd };
    },
  };
}

type Compatible = Exclude<ProveedorIaId, 'claude'>;
const esquemaEstricto = (p: PeticionIa) => ({ type: 'json_schema', json_schema: { name: 'respuesta', strict: true, schema: p.esquema } });

/** En qué se diferencia cada servicio que habla Chat Completions. */
const COMPATIBLES: Record<Compatible, { url: string; extra: (p: PeticionIa) => Record<string, unknown> }> = {
  chatgpt: {
    url: 'https://api.openai.com/v1/chat/completions',
    extra: (p) => ({ max_completion_tokens: MAX_SALIDA, reasoning_effort: 'none', store: false, response_format: esquemaEstricto(p) }),
  },
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    extra: (p) => ({ max_tokens: MAX_SALIDA, reasoning_effort: 'low', response_format: esquemaEstricto(p) }),
  },
  // DeepSeek solo acepta "json_object": la forma de la respuesta va descrita en las instrucciones
  deepseek: {
    url: 'https://api.deepseek.com/chat/completions',
    extra: () => ({ max_tokens: MAX_SALIDA, thinking: { type: 'disabled' }, response_format: { type: 'json_object' } }),
  },
  // Solo servicios que respetan el esquema y que no guardan los mensajes para entrenar
  llama: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    extra: (p) => ({ max_tokens: MAX_SALIDA, response_format: esquemaEstricto(p), provider: { require_parameters: true, data_collection: 'deny' } }),
  },
};

interface RespuestaChat {
  choices?: { finish_reason?: string; message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } | null; cost?: number };
}

function conectorCompatible(proveedor: Compatible, modelo: string, token: string, fetchPropio: typeof fetch = fetch): ConectorIa {
  const { url, extra } = COMPATIBLES[proveedor];
  const precio = precioDe(proveedor, modelo);
  return {
    async completar(p) {
      let r: RespuestaChat;
      try {
        const res = await fetchPropio(url, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(ESPERA_MS),
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: modelo,
            messages: [{ role: 'system', content: p.sistema }, ...p.mensajes.map((m) => ({ role: m.de === 'cliente' ? 'user' : 'assistant', content: m.texto }))],
            ...extra(p),
          }),
        });
        if (!res.ok) throw errorDeEstado(res.status);
        r = (await res.json()) as RespuestaChat;
      } catch (e) {
        throw e instanceof ErrorIa ? e : errorDeEstado(undefined);
      }
      const entrada = r.usage?.prompt_tokens ?? 0;
      const cache = Math.min(entrada, r.usage?.prompt_tokens_details?.cached_tokens ?? 0);
      // Gemini cuenta lo que razona solo en el total
      const salida = Math.max(r.usage?.completion_tokens ?? 0, (r.usage?.total_tokens ?? 0) - entrada);
      const usd = r.usage ? Math.max(costo(precio, entrada - cache, cache, salida), r.usage.cost ?? 0) : null;
      const c = r.choices?.[0];
      if (c?.finish_reason !== 'stop' || !c.message?.content) throw new ErrorIa('El proveedor no completó la respuesta.', usd);
      return { texto: c.message.content, usd };
    },
  };
}

/** `fetchPropio`: las pruebas pasan uno con respuestas de ejemplo. */
export const conectarIa =
  (fetchPropio?: typeof fetch): ConectarIa =>
  (proveedor, modelo, token) =>
    proveedor === 'claude' ? conectorClaude(modelo, token, fetchPropio) : conectorCompatible(proveedor, modelo, token, fetchPropio);
