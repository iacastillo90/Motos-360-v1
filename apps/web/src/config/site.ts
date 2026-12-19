/**
 * Datos centrales de Motos 360: marca, contacto y condiciones comerciales.
 * Ya no se escriben aquí: vienen de la API (GET /v1/sitio) y el dueño los edita en el panel → Sitio.
 * Estos objetos se llenan al abrir el sitio (src/data/sitio.ts) y se leen siempre desde aquí.
 */
import type { Sitio } from '@motos360/shared';

export const SITE = {
  nombre: '',
  nombreCompleto: '',
  lema: '',
  url: '',
  envioGratisMinimo: 0,
  cuotas: '',
  garantia: '',
  despacho: '',
  anuncio: '',
  mapsEmbed: '',
  mapsLink: '',
};

/** Panel /admin del dueño (precios, fotos, títulos, ocultos y solicitudes). Necesita la API (apps/api). */
export const ADMIN = true;

export const CONTACTO = {
  /** Los WhatsApp de la empresa. Al tocar cualquier botón de WhatsApp se elige a cuál escribir (WhatsAppSelector). */
  whatsapps: [] as { numero: string; texto: string }[],
  /** Primer número: es el destino del enlace si el selector no se puede abrir. */
  whatsapp: '',
  whatsappTexto: '',
  telefono: '',
  telefonoTexto: '',
  direccion: '',
  region: '',
  horarioSemana: '',
  horarioSabado: '',
  email: '',
  instagram: '',
  instagramTexto: '',
};

/** Copia los datos que llegaron de la API (los objetos se actualizan en el lugar). */
export function fijarDatosSitio(s: Sitio) {
  Object.assign(SITE, s.marca, s.comercial, { mapsEmbed: s.contacto.mapsEmbed, mapsLink: s.contacto.mapsLink });
  const { mapsEmbed: _e, mapsLink: _l, ...c } = s.contacto;
  Object.assign(CONTACTO, c, {
    whatsapps: [...c.whatsapps],
    whatsapp: c.whatsapps[0]?.numero ?? '',
    whatsappTexto: c.whatsapps.map((w) => w.texto).join(' / '),
  });
}

export function whatsappLink(mensaje = `Hola ${SITE.nombre || 'Motos 360'}, quiero hacer una consulta`, numero: string = CONTACTO.whatsapp) {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

export function formatCLP(value: number) {
  return '$' + Math.round(value).toLocaleString('es-CL');
}
