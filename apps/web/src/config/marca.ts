/**
 * LOGO E ÍCONOS DE MARCA: el único lugar donde se definen.
 * Para cambiar el logo, reemplaza los archivos en /public/brand con los mismos nombres,
 * o cambia aquí la ruta. Los colores de marca están en src/index.css («COLORES DE MARCA»).
 * Después de reemplazar el logo o el emblema, vuelve a generar sus versiones chicas con
 * `node apps/web/scripts/variantes-imagenes.mjs` y ajusta aquí la medida si cambió la proporción.
 */

/** srcset con las versiones chicas (`<nombre>-<ancho>.webp`) y el original. */
const conAnchos = (ruta: string, anchos: number[], original: number) =>
  [...anchos.map((a) => `${ruta.replace(/\.webp$/, `-${a}.webp`)} ${a}w`), `${ruta} ${original}w`].join(', ');

export const MARCA = {
  /** Logo con la moto y «Motos 360 Importadora», sin fondo y sin la frase. Se usa en el menú, el panel y el login. */
  logo: '/brand/motos360-logo.webp',
  /** Versiones del logo a 1x y 2x del menú (se ve a 56-68 px de alto, ≤ 127 px de ancho). */
  logoSrcSet: conAnchos('/brand/motos360-logo.webp', [128, 256], 447),
  /** Medida del original del logo: da la proporción y evita saltos mientras carga. */
  logoMedida: { ancho: 447, alto: 240 },
  /** Logo completo con «Pasión que te mueve» en gris claro, sin fondo, para fondos oscuros. */
  emblemaFondoOscuro: '/brand/motos360-emblema-fondo-oscuro.webp',
  emblemaFondoOscuroSrcSet: conAnchos('/brand/motos360-emblema-fondo-oscuro.webp', [225, 450], 900),
  /** Logo completo con «Pasión que te mueve» en gris oscuro, sin fondo, para fondos claros. */
  emblemaFondoClaro: '/brand/motos360-emblema-fondo-claro.webp',
  emblemaFondoClaroSrcSet: conAnchos('/brand/motos360-emblema-fondo-claro.webp', [225, 450], 900),
  /** Medida del original del emblema (los dos fondos). */
  emblemaMedida: { ancho: 900, alto: 530 },
  /** Ícono cuadrado (casco), para avatar y accesos directos. */
  icono: '/brand/motos360-icono.webp',
  alt: 'Motos 360 Importadora',
} as const;
