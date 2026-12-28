/** Búsqueda de productos en el catálogo, con sinónimos, tipeo y compatibilidad con la moto del cliente. */
import { compatibleCon, tieneCompatibilidad, type MotoBuscada, type Producto } from '@motos360/shared';
import { filtrarPorTexto } from '../../catalogo/catalogo.service';
import type { DatosAsistente, Preparado } from '../datos';
import { singular, tokens } from '../texto';

export function aplicarSinonimos(ws: string[], p: Preparado): string[] {
  const salida: string[] = [];
  for (let i = 0; i < ws.length; ) {
    const s = p.sinonimos.find((x) => x.variante.every((v, j) => ws[i + j] === v));
    if (s) {
      salida.push(...s.termino);
      i += s.variante.length;
    } else salida.push(ws[i++]);
  }
  return salida;
}

/** Números (cantidades, cilindradas) y tallas de ropa: ayudan a afinar, pero no son el producto. */
export const ACCESORIA = /^(\d+|tallas?|x{0,3}[sl]|m)$/;

export interface Hallazgo {
  lista: Producto[];
  consulta: string;
  corregida: boolean;
  /** Con moto: si la compatibilidad no está cargada o si no hay compatibles. */
  compat?: 'compatibles' | 'sin-datos' | 'ninguno';
}

/**
 * Busca en el catálogo con el mismo filtro del MCP (filtrarPorTexto): corrige el tipeo, aplica sinónimos
 * y saca el relleno. Si nada tiene todas las palabras, prueba sin los números ni las tallas y
 * después se queda con los que tienen la mayoría. `estricto` busca solo en nombre, marca y subcategoría.
 */
export function buscar(palabras: string[], d: DatosAsistente, moto?: MotoBuscada, literal = false, estricto = false): Hallazgo | null {
  const p = d.p;
  const corregidas = literal ? palabras : palabras.map((w) => (p.relleno.has(w) || ACCESORIA.test(w) ? w : p.vocab.corregir(w)));
  const corregida = corregidas.some((w, i) => w !== palabras[i]);
  let ws = [...new Set((literal ? corregidas : aplicarSinonimos(corregidas, p)).filter((w) => !p.relleno.has(w)))];
  if (!ws.length) return null;
  const mapa = estricto ? p.nombres : p.buscable;
  const texto = (x: Producto) => mapa.get(x.id)!;
  const filtrar = (l: string[]) => filtrarPorTexto(p.productos, { texto: l.map(singular).join(' ') }, texto);
  let lista = filtrar(ws);
  // Al buscar con menos palabras, la pieza que pidió no se pierde: "neumático trasero" sin neumáticos no es un foco trasero
  const pieza = ws.map(singular).find((w) => p.piezas.has(w));
  const conPieza = (l: Producto[]) => (pieza ? l.filter((x) => p.nombres.get(x.id)!.includes(pieza)) : l);
  const pedidas = ws;
  const principales = ws.filter((w) => !ACCESORIA.test(w));
  if (!lista.length && principales.length && principales.length < ws.length) {
    lista = filtrar(principales);
    if (lista.length) ws = principales;
  }
  // "Kit de transmisión completo": sin las palabras que ningún producto lleva en el nombre
  if (!lista.length && !estricto) {
    const conocidas = ws.filter((w) => !ACCESORIA.test(w) && p.productos.some((x) => p.nombres.get(x.id)!.includes(singular(w))));
    if (conocidas.length >= 2 && conocidas.length < ws.length) {
      lista = conPieza(filtrar(conocidas));
      if (lista.length) ws = conocidas;
    }
  }
  if (!lista.length && ws.length >= 3 && !estricto) {
    const claves = ws.map(singular);
    const conteo = p.productos.map((x) => ({ x, n: claves.filter((w) => texto(x).includes(w)).length })).filter((c) => c.n * 2 > claves.length);
    lista = conPieza(conteo.sort((a, b) => b.n - a.n).map((c) => c.x));
    // Lo que se muestra como "Busqué…" son solo las palabras que sirvieron
    ws = ws.filter((w) => lista.some((x) => texto(x).includes(singular(w))));
  }
  // "Se me quebró el tablero en una caída, ¿tendrán uno?": en un mensaje largo, basta con que nombre un producto
  if (!lista.length && pedidas.length >= 3 && !estricto) {
    const nucleo = pieza ?? pedidas.find((w) => w.length >= 4 && p.nucleos.has(singular(w)));
    if (nucleo) {
      ws = [nucleo];
      lista = filtrarPorTexto(p.productos, { texto: singular(nucleo) }, (x) => p.nombres.get(x.id)!);
    }
  }
  // Los agotados al final. Antes, primero lo que es el producto ("Filtro de aire…") que lo que solo lo nombra ("Aceite
  // para filtro de aire"), y con stock antes que por confirmar (el orden del catálogo se mantiene en cada grupo)
  const claves = ws.filter((w) => !ACCESORIA.test(w)).map(singular);
  const orden = (x: Producto) => {
    if (x.stock <= 0 && !x.stockPorConfirmar) return 6;
    const empieza = singular(tokens(x.nombre)[0] ?? '') === claves[0];
    const nombra = claves.every((w) => p.nombres.get(x.id)!.includes(w));
    return (empieza ? 0 : 2) + (nombra ? 0 : 2) + (x.stock > 0 ? 0 : 1);
  };
  lista = [0, 1, 2, 3, 4, 5, 6].flatMap((g) => lista.filter((x) => orden(x) === g));
  const h: Hallazgo = { lista, consulta: ws.join(' '), corregida };
  if (moto && lista.length) {
    if (!lista.some(tieneCompatibilidad)) {
      h.compat = 'sin-datos';
      // Sin compatibilidad cargada, al menos primero los que nombran el modelo ("FILTRO AIRE CB190R")
      const modelo = (moto.modelo ?? '').toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
      const veces = (x: Producto) => modelo.filter((w) => p.nombres.get(x.id)!.includes(w)).length;
      if (modelo.length) h.lista = [...lista].sort((x, y) => veces(y) - veces(x));
    }
    else {
      const comp = lista.filter((x) => compatibleCon(x, moto));
      h.compat = comp.length ? 'compatibles' : 'ninguno';
      h.lista = comp;
    }
  }
  return h;
}
