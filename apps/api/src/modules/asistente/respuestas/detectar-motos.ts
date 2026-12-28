/** Detección de la moto del cliente y de motos 0 km en lo que escribió. */
import { TIPOS_MOTO, type Moto, type MotoBuscada } from '@motos360/shared';
import type { Preparado } from '../datos';
import { buscarFrase, mejorFrase, parecidas, singular } from '../texto';
import type { Armado } from './armado';

const ANIO_ACTUAL = new Date().getFullYear();
const esAnio = (w: string) => /^\d{4}$/.test(w) && +w >= 1950 && +w <= ANIO_ACTUAL + 1;

export function detectarMoto(t: string[], p: Preparado, conocida: (w: string) => boolean): { moto: MotoBuscada; posiciones: number[] } | null {
  const posiciones: number[] = [];
  let marca: string | undefined;
  for (const m of p.marcasBuscador) {
    const pos = buscarFrase(t, m.tokens, conocida);
    if (pos) {
      marca = m.marca;
      posiciones.push(...pos);
      break;
    }
  }
  // Calce del modelo: 2 = exacto, 1 = con tipeo ("cb190" ≈ "cb190r"), 0 = solo el nombre sin números ("ninja" ≈ "ninja 400")
  let mejor: { m: (typeof p.modelosBuscador)[number]; pos: number[]; calce: number } | null = null;
  let empate = false;
  for (const m of p.modelosBuscador) {
    if ((marca && m.marca !== marca) || m.junto.length < 3) continue;
    const letras = m.junto.replace(/\d/g, '');
    for (let i = 0; i < t.length; i++)
      for (let n = 1; n <= 3 && i + n <= t.length; n++) {
        const pos = Array.from({ length: n }, (_, j) => i + j);
        if (pos.some((x) => posiciones.includes(x))) continue;
        const junto = t.slice(i, i + n).join('');
        if (!/[a-z]/.test(junto)) continue;
        const calce = junto === m.junto ? 2 : parecidas(junto, m.junto, conocida) ? 1 : n === 1 && letras.length >= 4 && junto === letras && !/\d/.test(junto) ? 0 : -1;
        if (calce < 0) continue;
        const gana = !mejor || calce > mejor.calce || (calce === mejor.calce && pos.length > mejor.pos.length);
        if (mejor && calce === mejor.calce && pos.length === mejor.pos.length && m !== mejor.m) empate = true;
        if (gana) {
          mejor = { m, pos, calce };
          empate = false;
        }
      }
  }
  // "pulsar" sirve para Pulsar NS200 y Pulsar 150: queda la marca, sin modelo
  if (mejor && empate && mejor.calce === 0) {
    marca = mejor.m.marca;
    posiciones.push(...mejor.pos);
    mejor = null;
  }
  if (mejor) {
    marca = mejor.m.marca;
    posiciones.push(...mejor.pos);
  }
  if (!marca) return null;
  const iAnio = t.findIndex(esAnio);
  if (iAnio >= 0) posiciones.push(iAnio);
  return { moto: { marca, ...(mejor ? { modelo: mejor.m.modelo } : {}), ...(iAnio >= 0 ? { anio: +t[iAnio] } : {}) }, posiciones };
}

export function motosDelTexto(t: string[], a: Armado, conocida: (w: string) => boolean): Moto[] | null {
  const p = a.d.p;
  const porNombre = p.clavesMotos.filter(({ claves }) =>
    t.some((_, i) => [1, 2, 3].some((n) => i + n <= t.length && claves.some((k) => k.length >= 3 && parecidas(t.slice(i, i + n).join(''), k, conocida)))),
  );
  // "moto 250", "motos deportivas", "tienen motos?"
  const tipoDe = (w: string) => TIPOS_MOTO.find((x) => singular(w) === x || parecidas(w, x, conocida));
  const esTipo = (w: string) => !!tipoDe(w) || /^\d{2,4}$/.test(w);
  const iMoto = t.findIndex((w) => w === 'moto' || w === 'motos');
  const frase = mejorFrase(t, p.palabras.motos, conocida);
  if (!porNombre.length && !frase && (iMoto < 0 || esAnio(t[iMoto + 1] ?? '') || t[iMoto - 1] === 'mi')) return null;
  // "tienen motos?" o "moto 150" solo cuentan si no vienen con otra cosa ("pastillas para moto 150" busca pastillas)
  if (!porNombre.length && !frase && t.some((w) => !p.relleno.has(w) && !esTipo(w))) return null;
  let lista = porNombre.length ? porNombre.map((x) => x.moto) : p.motos;
  const tipos = t.map(tipoDe).filter((x) => !!x);
  if (tipos.length) lista = lista.filter((m) => tipos.includes(m.tipo));
  const cc = t.map((w) => +w).find((n, i) => /^\d{2,4}$/.test(t[i]) && !esAnio(t[i]) && n >= 50 && n <= 1500);
  if (cc) lista = lista.filter((m) => Math.abs(m.cilindrada - cc) <= 10);
  return lista;
}
