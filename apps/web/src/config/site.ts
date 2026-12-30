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

/** Horario completo. Se usa en todas partes para que no aparezcan horarios distintos. */
export const horario = () => [CONTACTO.horarioSemana, CONTACTO.horarioSabado].filter(Boolean).join(' · ');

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

/** Saludo de los mensajes prellenados de WhatsApp, con el nombre de la tienda que viene del panel. */
export const saludo = () => `Hola ${SITE.nombre || 'Motos 360'}`;

/** Mensaje de los botones de WhatsApp que no hablan de un producto. */
export const mensajeConsulta = () => `${saludo()}, quiero hacer una consulta`;

/**
 * Enlace a WhatsApp con el mensaje prellenado. El número sale siempre del panel → Sitio
 * (por defecto el primero; el WhatsAppSelector deja elegir entre todos).
 */
export function whatsappLink(mensaje = mensajeConsulta(), numero: string = CONTACTO.whatsapp) {
  return `https://wa.me/${numero.replace(/\D/g, '')}?text=${encodeURIComponent(mensaje)}`;
}

/** Enlace para llamar. Por defecto, el teléfono del local que se configura en el panel → Sitio. */
export function telLink(numero: string = CONTACTO.telefono) {
  return `tel:${numero.replace(/[^+\d]/g, '')}`;
}

export function formatCLP(value: number) {
  return '$' + Math.round(value).toLocaleString('es-CL');
}
