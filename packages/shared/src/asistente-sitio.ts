/**
 * Sección "asistente" del contenido del sitio (pública: la lee el widget desde GET /v1/sitio).
 * Va en un archivo aparte de asistente.ts para que la tienda no cargue la configuración del motor.
 */
import { z } from 'zod';
import { limpiarParrafos, limpiarTexto } from './validacion';

const txt = (max: number) => z.string().transform(limpiarTexto).pipe(z.string().min(1, 'Este campo es obligatorio').max(max));
const txtOpc = (max: number) => z.string().transform(limpiarTexto).pipe(z.string().max(max));
const parrafo = (max: number) => z.string().transform(limpiarParrafos).pipe(z.string().min(1, 'Este texto no puede quedar vacío').max(max));

export const asistenteSitioSchema = z
  .object({
    /** Interruptor: apagado, el widget no aparece y la API no atiende mensajes. */
    activo: z.boolean().default(false),
    /** Número al que se deriva (uno de contacto.whatsapps). Vacío = el primero de la lista. */
    whatsappDerivacion: z.union([z.literal(''), z.string().regex(/^\d{8,15}$/, 'El número va solo con dígitos y código de país')]).default(''),
    /** Horario de atención humana por WhatsApp, en texto ("de lunes a viernes desde las 09:30"). */
    horarioHumano: txtOpc(120).default(''),
    /** Respuesta para feriados y domingos. */
    feriados: txtOpc(200).default(''),
    saludo: parrafo(300).default('¡Hola, qué gusto que nos escribas! Soy el asistente automático de {{nombre}}. Te ayudo a buscar repuestos, elegir tu moto y resolver dudas de despacho, pagos o garantía.'),
    avisoPrivacidad: parrafo(600).default(
      'Soy un asistente automático, no una persona. Guardamos esta conversación para atenderte y mejorar el servicio. No escribas tu RUT, dirección ni datos de pago.',
    ),
    /** Cambia cuando cambia el aviso: se guarda junto al consentimiento. */
    versionAviso: txt(20).default('2026-12-20'),
    /**
     * El asistente responde con IA (9.3). No se edita aquí: GET /v1/sitio lo pone según el modo elegido en
     * Panel → Asistente, y con él la tienda avisa que un proveedor externo procesa los mensajes.
     */
    conIa: z.boolean().default(false),
  })
  .strict();
export type AsistenteSitio = z.infer<typeof asistenteSitioSchema>;

/** Sección del asistente con sus valores por defecto (el contenido guardado antes no la trae). */
export const asistenteDelSitio = (s: { asistente?: unknown }): AsistenteSitio => asistenteSitioSchema.parse(s.asistente ?? {});
