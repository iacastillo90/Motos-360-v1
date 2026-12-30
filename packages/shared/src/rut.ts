/**
 * RUT chileno: validación con dígito verificador (módulo 11) y formato único.
 *
 * Se acepta como lo escribe la gente: con o sin puntos, con o sin guion, con espacios alrededor
 * y con la K en mayúscula o minúscula ("12.345.678-5", "12345678-5", "123456785", "10.000.013-k").
 * Se guarda siempre normalizado: sin puntos, con guion y K mayúscula ("12345678-5").
 */
import { z } from 'zod';

/** Cuerpo de 7 u 8 dígitos (con o sin puntos bien puestos), guion opcional y dígito verificador. */
const FORMATO_RUT = /^(?:\d{1,2}\.\d{3}\.\d{3}|\d{7,8})-?[\dK]$/;

/** Dígito verificador (0-9 o K) de un cuerpo de RUT sin puntos. */
export function digitoVerificadorRut(cuerpo: string) {
  let suma = 0;
  let mult = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const dv = 11 - (suma % 11);
  return dv === 11 ? '0' : dv === 10 ? 'K' : String(dv);
}

/** Separa el RUT en cuerpo y dígito verificador si el formato es válido (sin revisar el dígito). */
function partesRut(rut: string) {
  const limpio = rut.replace(/\s+/g, '').toUpperCase();
  if (!FORMATO_RUT.test(limpio)) return null;
  const sinPuntos = limpio.replace(/[.-]/g, '');
  const cuerpo = sinPuntos.slice(0, -1).replace(/^0+/, '');
  if (cuerpo.length < 7) return null;
  return { cuerpo, dv: sinPuntos.slice(-1) };
}

/** Qué tiene de malo el RUT, o null si es válido. Mensajes para mostrar al cliente. */
export function problemaRut(rut: string): string | null {
  if (!rut.trim()) return 'Escribe el RUT';
  const p = partesRut(rut);
  if (!p) return 'Escribe el RUT con su dígito verificador, por ejemplo 12.345.678-5';
  if (digitoVerificadorRut(p.cuerpo) !== p.dv) return 'El RUT no es válido: revisa el dígito verificador';
  return null;
}

/** RUT chileno con dígito verificador (12.345.678-5). */
export const rutValido = (rut: string) => problemaRut(rut) === null;

/** Formato único para guardar y comparar: "12345678-5" (sin puntos, K mayúscula). null si no es válido. */
export function normalizarRut(rut: string): string | null {
  if (!rutValido(rut)) return null;
  const p = partesRut(rut)!;
  return `${p.cuerpo}-${p.dv}`;
}

/** Para mostrar: "12.345.678-5". null si no es válido. */
export function formatearRut(rut: string): string | null {
  const n = normalizarRut(rut);
  if (!n) return null;
  const [cuerpo, dv] = n.split('-');
  return `${cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${dv}`;
}

/** Campo RUT obligatorio: valida el dígito verificador y entrega el RUT normalizado ("12345678-5"). */
export const rutSchema = z
  .string({ error: 'Escribe el RUT' })
  .max(20, 'El RUT es demasiado largo')
  .superRefine((r, ctx) => {
    const problema = problemaRut(r);
    if (problema) ctx.addIssue({ code: 'custom', message: problema });
  })
  .transform((r) => normalizarRut(r)!);
