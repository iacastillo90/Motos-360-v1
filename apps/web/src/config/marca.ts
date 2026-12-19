/**
 * LOGO E ÍCONOS DE MARCA: el único lugar donde se definen.
 * Para cambiar el logo, reemplaza los archivos en /public/brand con los mismos nombres,
 * o cambia aquí la ruta. Los colores de marca están en src/index.css («COLORES DE MARCA»).
 */
export const MARCA = {
  /** Logo con la moto y «Motos 360 Importadora», sin fondo y sin la frase. Se usa en el menú, el panel y el login. */
  logo: '/brand/motos360-logo.webp',
  /** Logo completo con «Pasión que te mueve» en gris claro, sin fondo, para fondos oscuros. */
  emblemaFondoOscuro: '/brand/motos360-emblema-fondo-oscuro.webp',
  /** Logo completo con «Pasión que te mueve» en gris oscuro, sin fondo, para fondos claros. */
  emblemaFondoClaro: '/brand/motos360-emblema-fondo-claro.webp',
  /** Ícono cuadrado (casco), para avatar y accesos directos. */
  icono: '/brand/motos360-icono.webp',
  alt: 'Motos 360 Importadora',
} as const;
