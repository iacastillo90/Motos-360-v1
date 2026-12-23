// Genera las variantes chicas de las imágenes fijas de la tienda (logo, emblema del pie y
// tarjetas «bento» del inicio) y comprime los íconos PNG del manifest. Se corre a mano, una vez,
// cada vez que cambia una de esas imágenes; los archivos que deja van al repo junto con el original.
//
//   node apps/web/scripts/variantes-imagenes.mjs          (desde la raíz del repo)
//
// Usa `sharp`, que ya es dependencia de la API: no agrega nada al package.json de la web.
// Las fotos de productos y motos no pasan por aquí: ya vienen en 480 y 1200 px (las del seed en
// public/img y las subidas por el panel las genera la API en modules/fotos).
//
// Qué genera (siempre a partir del original, sin sufijo de ancho):
//   brand/motos360-logo-128.webp y -256.webp           logo del menú a 1x y 2x (se ve a ≤ 127 px de ancho)
//   brand/motos360-emblema-fondo-*-225.webp y -450.webp emblema del pie a 1x y 2x (se ve a 218 px de ancho)
//   img/bento/bento-*-320.webp, -480.webp y -800.webp   tarjetas del inicio (solo anchos menores que el original);
//                                                      las bento-*-oscuro son las fotos del modo oscuro
//   brand/icon-192.png, icon-512.png, apple-touch-icon-180.png: los recomprime con paleta (mismo nombre)
//     si todavía no la tienen, así correr el script de nuevo no les baja la calidad.
import { createRequire } from 'module';
import { existsSync, readdirSync, statSync, writeFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const sharp = createRequire(fileURLToPath(new URL('../../api/package.json', import.meta.url)))('sharp');

const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
const hechos = [];

/** Guarda `origen` redimensionado a `ancho` px en WebP (con transparencia si la tiene). */
async function variante(origen, destino, ancho) {
  const datos = await sharp(join(PUBLIC, origen)).resize({ width: ancho, withoutEnlargement: true }).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toBuffer();
  writeFileSync(join(PUBLIC, destino), datos);
  const { width, height } = await sharp(datos).metadata();
  hechos.push(`${destino.padEnd(52)} ${String(width).padStart(4)}×${String(height).padEnd(4)} ${kb(datos.length)}`);
}

// Logo del menú: se ve a 56-68 px de alto (104-127 px de ancho). Se parte del PNG sin pérdida.
for (const ancho of [128, 256]) await variante('brand/motos360-logo.png', `brand/motos360-logo-${ancho}.webp`, ancho);

// Emblema del pie: se ve a 128 px de alto (218 px de ancho).
for (const fondo of ['oscuro', 'claro']) {
  for (const ancho of [225, 450]) await variante(`brand/motos360-emblema-fondo-${fondo}.webp`, `brand/motos360-emblema-fondo-${fondo}-${ancho}.webp`, ancho);
}

// Tarjetas bento del inicio.
const BENTO = 'img/bento';
for (const archivo of readdirSync(join(PUBLIC, BENTO))) {
  if (!/^bento-[a-z]+(-oscuro)?\.webp$/.test(archivo)) continue;
  const { width = 0 } = await sharp(join(PUBLIC, BENTO, archivo)).metadata();
  for (const ancho of [320, 480, 800]) {
    if (ancho < width) await variante(`${BENTO}/${archivo}`, `${BENTO}/${archivo.replace('.webp', `-${ancho}.webp`)}`, ancho);
  }
}

// Íconos PNG (manifest y Apple): misma medida y nombre, con paleta de 256 colores.
for (const archivo of ['brand/icon-192.png', 'brand/icon-512.png', 'brand/apple-touch-icon-180.png']) {
  const ruta = join(PUBLIC, archivo);
  if (!existsSync(ruta)) continue;
  const meta = await sharp(ruta).metadata();
  if (meta.isPalette) {
    hechos.push(`${archivo.padEnd(52)} ya tenía paleta, se deja igual`);
    continue;
  }
  const antes = statSync(ruta).size;
  const datos = await sharp(ruta).png({ palette: true, quality: 85, effort: 10, compressionLevel: 9 }).toBuffer();
  if (datos.length < antes) writeFileSync(ruta, datos);
  hechos.push(`${archivo.padEnd(52)} ${kb(antes)} → ${kb(Math.min(antes, datos.length))}`);
}

console.log(hechos.join('\n'));
