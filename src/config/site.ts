/**
 * Datos centrales de Motos 360 Importadora.
 * Todo lo marcado CONFIRMAR viene de los demos de Todo Moto y debe validarlo el dueño.
 */
export const SITE = {
  nombre: 'Motos 360',
  nombreCompleto: 'Motos 360 Importadora',
  lema: 'Pasión que te mueve',
  url: 'https://motos360.cl', // CONFIRMAR dominio
  // Sin envío gratis, cuotas ni plazo de despacho hasta que el dueño los confirme (docs/DATOS-POR-CONFIRMAR.md).
  /** Monto sobre el cual el despacho en la RM es gratis. 0 = no hay envío gratis. */
  envioGratisMinimo: 0 as number,
  garantia: 'Garantía legal de 6 meses',
  despacho: 'Despacho a todo Chile: te cotizamos el envío',
  mapsEmbed:
    'https://www.google.com/maps?q=Lira+683,+Santiago,+Chile&output=embed',
  mapsLink: 'https://www.google.com/maps/search/?api=1&query=Lira+683+Santiago+Chile',
} as const;

/**
 * Funciones del sitio que se pueden apagar sin borrar código.
 * Apagadas: sus rutas muestran la página 404, sus botones y enlaces no se dibujan
 * y sus páginas no se incluyen en el build. Para volver a activarlas, cambiar a true.
 */
// Constantes sueltas (no dentro de un objeto) para que el build pueda descartar el código apagado.
/** Carrito, checkout y botones "Agregar al carrito". Apagado: se cotiza por WhatsApp. */
export const TIENDA_ONLINE = false;
/** Acceso / registro y "Mi cuenta". */
export const CUENTAS = false;
/** Panel /admin del dueño: edita precio, descripción y foto de lo publicado (necesita la API PHP de public/api). */
export const ADMIN = true;

export const FUNCIONES = { tiendaOnline: TIENDA_ONLINE, cuentas: CUENTAS, admin: ADMIN } as const;

export const CONTACTO = {
  // Los dos WhatsApp de la empresa, dados por el dueño. Al tocar cualquier botón de WhatsApp
  // se abre un selector para elegir a cuál escribir (ver WhatsAppSelector).
  whatsapps: [
    { numero: '56987654987', texto: '+56 9 8765 4987' },
    { numero: '56966028916', texto: '+56 9 6602 8916' },
  ],
  // Primer número: es el destino del enlace si el selector no se puede abrir.
  whatsapp: '56987654987',
  whatsappTexto: '+56 9 8765 4987 / +56 9 6602 8916',
  direccion: 'Lira 683, Santiago Centro',
  region: 'Región Metropolitana, Chile',
  horarioSemana: 'Lunes a viernes 09:30 a 18:00',
  /** Si queda vacío, el sitio muestra solo el de la semana. */
  horarioSabado: 'Sábados 10:00 a 14:00' as string,
  // Correo único del sitio (contacto y ventas). CONFIRMAR
  email: 'ventas@motos360.cl', // CONFIRMAR
  // Cuenta única de Instagram: la URL y el texto deben apuntar a la misma cuenta. CONFIRMAR
  instagram: 'https://www.instagram.com/motos360.cl/', // CONFIRMAR cuenta
  instagramTexto: '@motos360.cl', // CONFIRMAR
} as const;

/** Horario completo. Se usa en todas partes para que no aparezcan horarios distintos. */
export const HORARIO = [CONTACTO.horarioSemana, CONTACTO.horarioSabado].filter(Boolean).join(' · ');

export function whatsappLink(mensaje = 'Hola Motos 360, quiero hacer una consulta', numero: string = CONTACTO.whatsapp) {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

export function formatCLP(value: number) {
  return '$' + Math.round(value).toLocaleString('es-CL');
}
