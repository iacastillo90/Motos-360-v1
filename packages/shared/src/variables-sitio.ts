/**
 * Variables {{nombre}}, {{despacho}}, etc. de los textos del sitio.
 * Sin zod a propósito: la tienda las usa al arrancar y no debe cargar los esquemas de validación
 * (ver el criterio de la 6.3: JS inicial ≤ 150 kB gzip).
 */
import type { Sitio } from './sitio';

/** Datos que se pueden usar entre llaves dobles en los textos del sitio. */
export const VARIABLES_TEXTO = [
  'nombre', 'nombreCompleto', 'direccion', 'region', 'email', 'whatsapp', 'telefono', 'horario',
  'envioGratis', 'cuotas', 'garantia', 'despacho', 'garantiaMeses', 'cuotasSinInteres', 'repuestosEnStock',
  'aniosEnRubro', 'regionesDespacho', 'respuestaMayorista',
] as const;

/** Valores de cada variable para un contenido dado. */
export function variablesDe(s: Sitio): Record<(typeof VARIABLES_TEXTO)[number], string> {
  return {
    nombre: s.marca.nombre,
    nombreCompleto: s.marca.nombreCompleto,
    direccion: s.contacto.direccion,
    region: s.contacto.region,
    email: s.contacto.email,
    whatsapp: s.contacto.whatsapps.map((w) => w.texto).join(' / '),
    telefono: s.contacto.telefonoTexto,
    horario: [s.contacto.horarioSemana, s.contacto.horarioSabado].filter(Boolean).join(' · '),
    envioGratis: '$' + Math.round(s.comercial.envioGratisMinimo).toLocaleString('es-CL'),
    cuotas: s.comercial.cuotas,
    garantia: s.comercial.garantia,
    despacho: s.cifras.despacho,
    garantiaMeses: String(s.cifras.garantiaMeses),
    cuotasSinInteres: String(s.cifras.cuotasSinInteres),
    repuestosEnStock: s.cifras.repuestosEnStock,
    aniosEnRubro: s.cifras.aniosEnRubro,
    regionesDespacho: String(s.cifras.regionesDespacho),
    respuestaMayorista: s.cifras.respuestaMayorista,
  };
}

/** Reemplaza {{variable}} por su valor. Una variable desconocida queda tal cual, para que se note. */
export const aplicarVariables = (texto: string, v: Record<string, string>) =>
  texto.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (todo, k: string) => v[k] ?? todo);

/** ID de medición de Google Analytics 4. */
export const FORMATO_GA4 = /^G-[A-Z0-9]{6,15}$/;
