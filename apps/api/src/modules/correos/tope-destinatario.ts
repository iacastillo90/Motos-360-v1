/**
 * Tope de correos automáticos por destinatario (hallazgo M5 de docs/AUDITORIA-SEGURIDAD.md).
 *
 * Crear un pedido no pide cuenta: cualquiera puede escribir el correo de otra persona y hacer que la
 * tienda le mande "Recibimos tu pedido" (y, si vence, "Tu pedido venció sin pago"). Para que la
 * tienda no sirva para llenar el buzón de alguien, esos correos automáticos (los que nadie de la
 * tienda revisó antes) tienen un tope por destinatario en una ventana de 24 horas. Los correos que
 * salen por una acción del panel (la cotización del despacho, despachado, etc.) no cuentan.
 *
 * Se guarda un hash del correo (no el correo) y cada registro se borra solo al vencer (índice TTL).
 */
import { createHash } from 'node:crypto';
import { Schema, model } from 'mongoose';

/** Correos automáticos que puede recibir una misma dirección cada VENTANA_TOPE_MS. */
export const MAX_CORREOS_AUTOMATICOS = 4;
export const VENTANA_TOPE_MS = 24 * 60 * 60 * 1000;

interface IEnvioCorreo {
  clave: string;
  cantidad: number;
  expira: Date;
}

const envioSchema = new Schema<IEnvioCorreo>(
  {
    clave: { type: String, required: true, unique: true },
    cantidad: { type: Number, default: 0 },
    expira: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { versionKey: false },
);

export const EnvioCorreoModel = model<IEnvioCorreo>('EnvioCorreo', envioSchema, 'envios_correo');

const claveDe = (email: string) => createHash('sha256').update(`motos360-correo|${email.toLowerCase().trim()}`).digest('hex');

/**
 * Suma un correo automático a la cuenta de `email` y dice si todavía se puede mandar (true) o si
 * ya llegó al tope de la ventana (false). Atómico: dos pedidos a la vez no se pisan.
 */
export async function puedeRecibirAutomatico(email: string, max = MAX_CORREOS_AUTOMATICOS): Promise<boolean> {
  const clave = claveDe(email);
  const ahora = Date.now();
  // Una ventana ya vencida (el índice TTL tarda hasta un minuto en borrarla) parte de cero
  await EnvioCorreoModel.deleteOne({ clave, expira: { $lte: new Date(ahora) } });
  const sumar = () =>
    EnvioCorreoModel.findOneAndUpdate({ clave }, { $inc: { cantidad: 1 }, $setOnInsert: { expira: new Date(ahora + VENTANA_TOPE_MS) } }, { upsert: true, returnDocument: 'after' }).lean();
  const d = await sumar().catch((e: { code?: number }) => (e?.code === 11000 ? sumar() : Promise.reject(e)));
  return (d?.cantidad ?? 0) <= max;
}
