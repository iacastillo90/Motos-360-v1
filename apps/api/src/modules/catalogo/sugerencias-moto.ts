/**
 * Propone la moto compatible a partir del nombre del producto ("FILTRO AIRE GN125 HIBARI" → Suzuki GN125).
 * Es una ayuda para que el dueño cargue miles de productos, nunca un dato: no se guarda ni se muestra
 * en la tienda hasta que él la confirma. Ante la duda no propone, o propone con un aviso.
 */
import { claveMoto, MARCAS_MOTO, type Compatibilidad } from '@motos360/shared';
import { MODELOS_MOTO } from './modelos-moto';

/** Cómo aparecen abreviadas o mal escritas las marcas en los nombres. */
const OTRAS_MARCAS: Record<string, string> = { susuki: 'Suzuki', suz: 'Suzuki', kawa: 'Kawasaki', yam: 'Yamaha', hon: 'Honda' };

const POR_CLAVE = new Map<string, Compatibilidad>();
for (const [marca, modelos] of Object.entries(MODELOS_MOTO)) {
  for (const [modelo, cilindrada, otras = []] of modelos) for (const n of [modelo, ...otras]) POR_CLAVE.set(claveMoto(n), { marca, modelo, ...(cilindrada ? { cilindrada } : {}) });
}
/** Palabras seguidas que puede ocupar un modelo: "GLH STORM 125", "YZF R 15". */
const MAX_PALABRAS = 4;

const MARCA_POR_CLAVE = new Map([...MARCAS_MOTO.map((m) => [claveMoto(m), m] as const), ...Object.entries(OTRAS_MARCAS)]);

/** Lo que suele venir después de una barra sin ser otra moto: fabricante del repuesto, origen o posición. */
const NO_ES_MOTO = new Set(['npc', 'hibari', 'ichiban', 'ichimax', 'shibumi', 'guangbo', 'japon', 'taiwan', 'univers', 'tr', 'del', 'sola', 'hype']);

/** "9802" = 1998 a 2002, "0409" = 2004 a 2009. Puede ser un código: por eso solo se avisa. */
function pareceAnios(palabra: string): boolean {
  if (/^(19[6-9]|20[0-3])\d$/.test(palabra)) return true;
  const m = /^(\d\d)(\d\d)$/.exec(palabra);
  if (!m) return false;
  const [a, b] = [m[1], m[2]].map((x) => (Number(x) >= 70 ? 1900 : 2000) + Number(x));
  return a <= b && b <= 2030;
}

export interface MotoEnNombre {
  moto: Compatibilidad;
  avisos: string[];
}

/** Lo que sigue es otro modelo conocido: también se propone, así que no hace falta avisar. */
const pareceModelo = (trozos: { t: string }[]) => [1, 2, 3].some((n) => trozos.length >= n && POR_CLAVE.has(trozos.slice(0, n).map((x) => x.t).join('')));

export function motosEnNombre(nombre: string): MotoEnNombre[] {
  const limpio = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const trozos = [...limpio.matchAll(/[a-z0-9]+(?:\.\d+)?/g)].map((m) => ({ t: m[0].replace(/[^a-z0-9]/g, ''), desde: m.index, hasta: m.index + m[0].length }));
  if (trozos.some((x) => /^univ(ersal(es)?)?$/.test(x.t))) return [];
  const marcas = new Set(trozos.flatMap((x) => MARCA_POR_CLAVE.get(x.t) ?? []));

  const halladas: Compatibilidad[] = [];
  let hayMas = false;
  /** El nombre sin los modelos reconocidos: ahí se busca si dice la versión. */
  let resto = limpio;
  for (let i = 0; i < trozos.length; ) {
    let n = Math.min(MAX_PALABRAS, trozos.length - i);
    let moto: Compatibilidad | undefined;
    for (; n >= 1; n--) {
      const tramo = trozos.slice(i, i + n);
      // Una barra separa motos distintas: "CBR250/TITAN" no es un solo modelo
      if (tramo.some((x, k) => k > 0 && limpio.slice(tramo[k - 1].hasta, x.desde).includes('/'))) continue;
      moto = POR_CLAVE.get(tramo.map((x) => x.t).join(''));
      if (moto) break;
    }
    if (!moto) {
      i++;
      continue;
    }
    const fin = trozos[i + n - 1].hasta;
    // "NXR125/150", "XL250S/R", "EN/GN125": la otra moto viene abreviada y no se adivina
    const sigue = /^\s*\/\s*([a-z0-9]+)/.exec(limpio.slice(fin))?.[1];
    const previa = /([a-z0-9]+)\s*\/\s*$/.exec(limpio.slice(0, trozos[i].desde))?.[1];
    if (sigue && !NO_ES_MOTO.has(sigue) && !pareceModelo(trozos.slice(i + n))) hayMas = true;
    if (previa && /\d|^[a-z]{2,3}$/.test(previa) && !NO_ES_MOTO.has(previa) && !MARCA_POR_CLAVE.has(previa) && !halladas.length) hayMas = true;
    if (!halladas.some((x) => x.marca === moto.marca && x.modelo === moto.modelo)) halladas.push(moto);
    resto = resto.slice(0, trozos[i].desde) + ' '.repeat(fin - trozos[i].desde) + resto.slice(fin);
    i += n;
  }
  // Si el nombre dice otra marca, el modelo calzó por casualidad
  const validas = halladas.filter((m) => !marcas.size || marcas.has(m.marca));
  const avisos = [
    ...(hayMas ? ['El nombre parece mencionar otra moto más'] : []),
    ...(trozos.some((x) => pareceAnios(x.t)) || /[a-z](19|20)\d\d\b|\b[789]\d\s*\/\s*\d\d\b/.test(limpio) ? ['El nombre parece indicar años: revisa desde y hasta cuál sirve'] : []),
  ];
  if (/\b(v ?\d|[23]\.0|new|nuev[oa]|antigu[oa]|inyectad[oa])\b/.test(resto)) avisos.push('El nombre menciona una versión: si importa, escríbela en el modelo o pon los años');
  return validas.map((moto) => ({ moto: { ...moto }, avisos }));
}
