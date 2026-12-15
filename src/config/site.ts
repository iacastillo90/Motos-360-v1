/**
 * Datos centrales de Motos 360 Importadora.
 * Todo lo marcado CONFIRMAR viene de los demos de Todo Moto y debe validarlo el dueño.
 */
export const SITE = {
  nombre: 'Motos 360',
  nombreCompleto: 'Motos 360 Importadora',
  lema: 'Pasión que te mueve',
  url: 'https://motos360.cl', // CONFIRMAR dominio
  envioGratisMinimo: 40000, // CONFIRMAR
  cuotas: '3 cuotas sin interés',
  garantia: '6 meses de garantía',
  despacho: 'Despacho en 24 a 48 horas a todo Chile',
  mapsEmbed:
    'https://www.google.com/maps?q=Lira+683,+Santiago,+Chile&output=embed',
  mapsLink: 'https://www.google.com/maps/search/?api=1&query=Lira+683+Santiago+Chile',
} as const;

export const CONTACTO = {
  whatsapp: '56939126349', // CONFIRMAR
  whatsappTexto: '+56 9 3912 6349',
  telefono: '+56226656175', // CONFIRMAR
  telefonoTexto: '+56 2 2665 6175',
  direccion: 'Lira 683, Santiago Centro',
  region: 'Región Metropolitana, Chile',
  horarioSemana: 'Lunes a viernes 09:30 a 18:30',
  horarioSabado: 'Sábados 10:00 a 14:00',
  // Correo único del sitio (contacto, ventas y mayoristas). CONFIRMAR
  email: 'ventas@motos360.cl', // CONFIRMAR
  // Cuenta única de Instagram: la URL y el texto deben apuntar a la misma cuenta. CONFIRMAR
  instagram: 'https://www.instagram.com/motos360.cl/', // CONFIRMAR cuenta
  instagramTexto: '@motos360.cl', // CONFIRMAR
} as const;

export function whatsappLink(mensaje = 'Hola Motos 360, quiero hacer una consulta') {
  return `https://wa.me/${CONTACTO.whatsapp}?text=${encodeURIComponent(mensaje)}`;
}

export function formatCLP(value: number) {
  return '$' + Math.round(value).toLocaleString('es-CL');
}
