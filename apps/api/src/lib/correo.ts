/**
 * Avisos por correo (SMTP). En Hostinger: smtp.hostinger.com, puerto 465, con un buzón del dominio.
 * Si no hay SMTP_HOST o AVISO_SOLICITUDES_A, no se envía nada (y no falla).
 */
import nodemailer, { type Transporter } from 'nodemailer';
import type { Env } from '../config/env';
import type { Logger } from './logger';

export interface Correo {
  para: string[];
  asunto: string;
  /** Versión en texto plano: siempre va (algunos programas de correo solo muestran esta). */
  texto: string;
  /** Versión con diseño (opcional). Ver src/modules/correos. */
  html?: string;
  responderA?: string;
}

export interface Cartero {
  activo: boolean;
  enviar(c: Correo): Promise<void>;
}

export function crearCartero(env: Env, log: Logger, transporte?: Transporter): Cartero {
  const t =
    transporte ??
    (env.SMTP_HOST
      ? nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: env.SMTP_PORT,
          secure: env.SMTP_PORT === 465,
          auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
        })
      : null);
  const desde = env.SMTP_FROM ?? env.SMTP_USER ?? 'avisos@motos360.cl';
  return {
    activo: !!t,
    async enviar(c) {
      if (!t || !c.para.length) return;
      try {
        await t.sendMail({ from: desde, to: c.para.join(', '), subject: c.asunto, text: c.texto, ...(c.html ? { html: c.html } : {}), replyTo: c.responderA });
      } catch (err) {
        // Un correo que no sale nunca hace fallar la solicitud del cliente: queda en el registro.
        log.error({ err, asunto: c.asunto }, 'No se pudo enviar el aviso por correo');
      }
    },
  };
}
