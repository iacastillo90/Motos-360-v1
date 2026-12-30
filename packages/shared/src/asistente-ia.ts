/**
 * Modo con IA del asistente (tarea 9.3, docs/ASISTENTE-IA.md). El dueño elige en el panel entre el modo
 * guiado (sin IA, el de siempre) y el modo con IA, con qué proveedor y con cuánto presupuesto.
 *
 * El token del proveedor se manda una sola vez (tokenIaSchema) y la API nunca lo devuelve: el panel
 * recibe solo sus últimos 4 caracteres (EstadoTokenIa).
 */
import { z } from 'zod';

export const MODOS_ASISTENTE = ['guiado', 'ia'] as const;
export type ModoAsistente = (typeof MODOS_ASISTENTE)[number];

export const PROVEEDORES_IA = ['claude', 'chatgpt', 'gemini', 'deepseek', 'llama'] as const;
export type ProveedorIaId = (typeof PROVEEDORES_IA)[number];

/** Precio en USD por millón de tokens. Para topar el gasto se usa siempre el valor más alto que publica el proveedor. */
export interface PrecioIa {
  entrada: number;
  entradaCache: number;
  salida: number;
}

export interface ModeloIa {
  id: string;
  nombre: string;
  precio: PrecioIa;
}

export interface FichaProveedorIa {
  nombre: string;
  /** Dónde se crea el token. */
  urlToken: string;
  /** Aviso para el dueño antes de elegirlo. */
  nota?: string;
  /** El primero es el que se propone. */
  modelos: readonly [ModeloIa, ...ModeloIa[]];
}

/** Precios revisados en las páginas oficiales el 26-dic-2026. Cambian: ver docs/ASISTENTE-IA.md. */
export const FICHAS_IA: Record<ProveedorIaId, FichaProveedorIa> = {
  claude: {
    nombre: 'Claude (Anthropic)',
    urlToken: 'https://platform.claude.com/settings/keys',
    modelos: [
      { id: 'claude-haiku-5-5', nombre: 'Haiku 5.5 (económico)', precio: { entrada: 0.1, entradaCache: 0.01, salida: 0.5 } },
      { id: 'claude-sonnet-5-6', nombre: 'Sonnet 5.6 (más capaz)', precio: { entrada: 2, entradaCache: 0.1, salida: 10 } },
    ],
  },
  chatgpt: {
    nombre: 'ChatGPT (OpenAI)',
    urlToken: 'https://platform.openai.com/api-keys',
    modelos: [{ id: 'gpt-6-luna', nombre: 'GPT-6 Luna (económico)', precio: { entrada: 0.1, entradaCache: 0.01, salida: 0.5 } }],
  },
  gemini: {
    nombre: 'Gemini (Google)',
    urlToken: 'https://aistudio.google.com/apikey',
    nota: 'Usa una cuenta con facturación: en el plan gratis, Google puede usar los mensajes para mejorar sus productos.',
    modelos: [
      { id: 'gemini-3.1-flash-lite', nombre: '3.1 Flash-Lite (económico)', precio: { entrada: 0.25, entradaCache: 0.25, salida: 1.5 } },
      { id: 'gemini-3.5-flash-lite', nombre: '3.5 Flash-Lite', precio: { entrada: 0.3, entradaCache: 0.3, salida: 2.5 } },
    ],
  },
  deepseek: {
    nombre: 'DeepSeek',
    urlToken: 'https://platform.deepseek.com/api_keys',
    nota: 'DeepSeek declara que guarda los datos en China. Revísalo con el abogado antes de usarlo con clientes.',
    modelos: [
      { id: 'deepseek-flash', nombre: 'Flash (económico)', precio: { entrada: 0.3, entradaCache: 0.006, salida: 1.2 } },
      { id: 'deepseek-v4-pro', nombre: 'V4 Pro', precio: { entrada: 1.32, entradaCache: 0.044, salida: 3.96 } },
    ],
  },
  llama: {
    nombre: 'Llama (Meta, vía OpenRouter)',
    urlToken: 'https://openrouter.ai/settings/keys',
    nota: 'Llama se usa a través de OpenRouter, que reparte los mensajes entre varios servicios.',
    modelos: [{ id: 'meta-llama/llama-3.3-70b-instruct', nombre: 'Llama 3.3 70B', precio: { entrada: 0.4, entradaCache: 0.4, salida: 0.7 } }],
  },
};

export const modeloIa = (proveedor: ProveedorIaId, id: string): ModeloIa | undefined => FICHAS_IA[proveedor].modelos.find((m) => m.id === id);

const usd = (max: number) => z.number({ error: 'Escribe un monto en dólares' }).min(0.1, 'El mínimo es 0,1 dólares').max(max, `El máximo es ${max} dólares`);

/** PUT /v1/admin/asistente/ia. */
export const configIaSchema = z
  .object({
    modo: z.enum(MODOS_ASISTENTE, 'Elige un modo'),
    proveedor: z.enum(PROVEEDORES_IA, 'Elige un proveedor'),
    modelo: z.string().max(80),
    /** Al llegar a cualquiera de los dos topes, el asistente vuelve solo al modo guiado. */
    topeDiarioUsd: usd(100),
    topeMensualUsd: usd(1000),
  })
  .strict()
  .refine((c) => !!modeloIa(c.proveedor, c.modelo), { path: ['modelo'], message: 'Ese modelo no es del proveedor elegido' })
  .refine((c) => c.topeDiarioUsd <= c.topeMensualUsd, { path: ['topeDiarioUsd'], message: 'El tope diario no puede ser mayor que el mensual' });
export type ConfigIa = z.infer<typeof configIaSchema>;

export const CONFIG_IA_INICIAL: ConfigIa = { modo: 'guiado', proveedor: 'claude', modelo: FICHAS_IA.claude.modelos[0].id, topeDiarioUsd: 1, topeMensualUsd: 20 };

/** PUT /v1/admin/asistente/ia/token. */
export const tokenIaSchema = z
  .object({
    proveedor: z.enum(PROVEEDORES_IA, 'Elige un proveedor'),
    token: z.string().trim().min(20, 'El token parece incompleto').max(400, 'El token es demasiado largo').regex(/^[\x21-\x7e]+$/, 'El token no lleva espacios ni tildes'),
  })
  .strict();

/** Token guardado: solo se muestran los últimos 4 caracteres. */
export interface EstadoTokenIa {
  final: string;
  guardado: string;
}

/**
 * vectorial: la búsqueda por significado de MongoDB Atlas está lista. preparando: Atlas está armando el
 * índice. palabras: esta base no la tiene (por ejemplo, la local) y se busca solo por palabras.
 */
export type EstadoBusquedaIa = 'vectorial' | 'preparando' | 'palabras';

/** GET /v1/admin/asistente/ia. */
export interface PanelIa {
  config: ConfigIa;
  tokens: Partial<Record<ProveedorIaId, EstadoTokenIa>>;
  /** false: falta IA_CLAVE_CIFRADO en la API y no se pueden guardar tokens. */
  puedeGuardarTokens: boolean;
  /** true: respuestas de prueba, sin proveedor real (solo desarrollo). */
  simulada: boolean;
  gasto: { hoyUsd: number; mesUsd: number; respuestasMes: number };
  conocimiento: { documentos: number; busqueda: EstadoBusquedaIa };
  /** Última falla del proveedor, para que el dueño sepa por qué responde el modo guiado. */
  ultimoError: { mensaje: string; en: string } | null;
}

/** POST /v1/admin/asistente/ia/probar. */
export interface PruebaConexionIa {
  ok: boolean;
  mensaje: string;
}
