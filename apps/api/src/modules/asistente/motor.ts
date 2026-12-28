/**
 * Motor de respuestas del asistente (tarea 5.2, docs/CHATBOT.md sección 3). Sin IA: botones, palabras
 * clave con tolerancia a tipeo, sinónimos configurables, el buscador del catálogo y el contenido del sitio.
 *
 * Es una función pura sobre los datos ya cargados (datos.ts): no lee ni escribe en la base. Así la usan
 * igual las rutas, el botón "Probar" del panel (5.5) y la evaluación de preguntas (5.6).
 *
 * Orden para el texto libre (se queda con el primero que responde):
 *   menú / saludo / despedida → hablar con una persona → pregunta frecuente → moto del cliente
 *   → motos 0 km → fuera de alcance conocido → productos → no entendido.
 * Gana lo más específico: una pregunta frecuente que cubre más palabras le gana a "hablar con una persona"
 * ("¿eres una persona?"), y algo fuera de alcance que cubre más le gana a la pregunta frecuente.
 */
import {
  compatibilidadSegura, compatibleCon, textoMoto, tieneCompatibilidad, TIPOS_MOTO, type AccionIntencion, type BloqueAsistente, type BotonAsistente,
  type Moto, type MotoBuscada, type Producto, type TarjetaMotoAsistente, type TarjetaProductoAsistente,
} from '@motos360/shared';
import { filtrarPorTexto } from '../catalogo/catalogo.service';
import type { DatosAsistente, Preparado } from './datos';
import { buscarFrase, buscarFraseConRelleno, buscarPalabrasSueltas, mejorFrase, parecidas, posicionesDe, rellenar, singular, tokens } from './texto';
import { enlaceWhatsapp, mensajeWhatsapp } from './whatsapp';

/** Lo que el asistente recuerda de la conversación (se guarda en la solicitud "chat"). */
export interface EstadoChat {
  moto?: MotoBuscada;
  /** Lo último que buscó, ya corregido ("pastillas freno"). */
  busca?: string;
  /** Productos que vio (tarjetas o fichas), del más antiguo al más nuevo. */
  vistos: string[];
  /** "No entendí" seguidos. */
  noEntendidos: number;
  ofertaHecha: boolean;
  derivo: boolean;
  /** Nombre que dejó con consentimiento. */
  cliente?: string;
}

export const estadoInicial = (): EstadoChat => ({ vistos: [], noEntendidos: 0, ofertaHecha: false, derivo: false });

export type Entrada = { tipo: 'texto'; texto: string } | { tipo: 'boton'; id: string };

/** respondida: lo resolvió; derivada: mandó al vendedor; no-entendida: no supo (queda en "sin respuesta"). */
export type ResultadoMotor = 'respondida' | 'derivada' | 'no-entendida';

export interface Respuesta {
  intencion: string;
  resultado: ResultadoMotor;
  bloques: BloqueAsistente[];
  botones: BotonAsistente[];
  acciones: { tipo: AccionIntencion; producto?: string }[];
  estado: EstadoChat;
  /** Texto para el listado de preguntas sin respuesta. */
  sinRespuesta?: string;
}

const ANIO_ACTUAL = new Date().getFullYear();
const esAnio = (w: string) => /^\d{4}$/.test(w) && +w >= 1950 && +w <= ANIO_ACTUAL + 1;

class Armado {
  bloques: BloqueAsistente[] = [];
  botones: BotonAsistente[] = [];
  acciones: Respuesta['acciones'] = [];
  constructor(
    readonly d: DatosAsistente,
    readonly estado: EstadoChat,
    readonly numero: string,
  ) {}

  frase(k: keyof DatosAsistente['config']['frases'], extra: Record<string, string> = {}) {
    return rellenar(this.d.config.frases[k], { ...this.d.variables, ...extra }, this.d.banderas);
  }
  texto(t: string) {
    if (t) this.bloques.push({ tipo: 'texto', texto: t });
    return this;
  }
  boton(id: string, texto?: string) {
    const fijo = this.d.config.botones[id as keyof DatosAsistente['config']['botones']];
    if (!this.botones.some((b) => b.id === id)) this.botones.push({ id, texto: texto ?? fijo ?? id });
    return this;
  }
  accion(tipo: AccionIntencion, producto?: string) {
    if (this.acciones.some((x) => x.tipo === tipo && x.producto === producto)) return this;
    this.acciones.push(producto ? { tipo, producto } : { tipo });
    return this;
  }
  fin(intencion: string, resultado: ResultadoMotor, sinRespuesta?: string): Respuesta {
    if (resultado !== 'no-entendida') this.estado.noEntendidos = 0;
    this.boton('menu');
    this.boton('vendedor');
    return { intencion, resultado, bloques: this.bloques, botones: this.botones, acciones: this.acciones, estado: this.estado, ...(sinRespuesta ? { sinRespuesta } : {}) };
  }
}

/* ---------- Tarjetas ---------- */

function tarjetaProducto(p: Producto, a: Armado, moto?: MotoBuscada): TarjetaProductoAsistente {
  const d = a.d;
  const precio = p.precioOferta ?? p.precio;
  const venta = d.sitio.tienda.ventaEnLinea && !p.stockPorConfirmar;
  return {
    id: p.id,
    nombre: p.nombre,
    marca: p.marca,
    precio: precio > 0 ? precio : null,
    precioNormal: p.precioOferta != null && p.precio > p.precioOferta ? p.precio : null,
    stock: p.stock,
    estadoStock: p.stockPorConfirmar ? 'consultar' : p.stock <= 0 ? 'agotado' : p.stock <= 3 ? 'ultimas' : 'disponible',
    imagen: d.enlaces.imagen(p.imagenSm || p.imagen),
    url: d.enlaces.url(`/producto/${p.id}`),
    accion: venta ? 'comprar' : 'cotizar',
    ...(venta || !d.whatsapp ? {} : { cotizarUrl: enlaceWhatsapp(d.whatsapp, a.frase('cotizarProducto', { producto: p.nombre })) }),
    ...(moto && tieneCompatibilidad(p) ? { compatible: compatibilidadSegura(p, moto) } : {}),
  };
}

const tarjetaMoto = (m: Moto, d: DatosAsistente): TarjetaMotoAsistente => ({
  id: m.id,
  nombre: m.nombre,
  marca: m.marca,
  modelo: m.modelo,
  anio: m.anio,
  cilindrada: m.cilindrada,
  precio: m.precio > 0 ? m.precio : null,
  imagen: d.enlaces.imagen(m.imagenSm || m.imagenPrincipal),
  url: d.enlaces.url(`/motos/${m.id}`),
});

function bloqueProductos(lista: Producto[], a: Armado, moto?: MotoBuscada) {
  const d = a.d;
  const max = d.config.maxTarjetas;
  const muestra = lista.slice(0, max);
  const familias = new Set(lista.map((p) => p.categoria));
  const subs = new Set(lista.map((p) => p.subcategoria));
  let verTodos: { texto: string; url: string } | undefined;
  if (lista.length > max && familias.size === 1) {
    const ruta = `/${lista[0].categoria}${subs.size === 1 ? `/${lista[0].subcategoria}` : ''}`;
    const q = moto ? `?moto=${encodeURIComponent([moto.marca, moto.modelo ?? '', moto.anio ?? ''].join('|').replace(/\|+$/, ''))}` : '';
    verTodos = { texto: d.config.frases.verTodos, url: d.enlaces.url(ruta + q) };
  }
  a.bloques.push({ tipo: 'productos', productos: muestra.map((p) => tarjetaProducto(p, a, moto)), total: lista.length, ...(verTodos ? { verTodos } : {}) });
  for (const p of muestra) if (!a.estado.vistos.includes(p.id)) a.estado.vistos.push(p.id);
  a.estado.vistos = a.estado.vistos.slice(-10);
}

/* ---------- Búsqueda de productos ---------- */

function aplicarSinonimos(ws: string[], p: Preparado): string[] {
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
const ACCESORIA = /^(\d+|tallas?|x{0,3}[sl]|m)$/;

interface Hallazgo {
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

function responderProductos(h: Hallazgo, a: Armado, original: string[], moto?: MotoBuscada) {
  const e = a.estado;
  e.busca = h.consulta;
  if (h.corregida) {
    a.texto(a.frase('busque', { busca: h.consulta }));
    a.boton(`literal:${original.join(' ').slice(0, 100)}`, a.d.config.botones.literal);
  }
  if (h.compat === 'ninguno') {
    a.texto(a.frase('noCompatibles', { moto: textoMoto(moto!) }));
    return derivar(a, 'productos', 'derivada');
  }
  if (h.compat === 'sin-datos') a.texto(a.frase('sinCompatibilidad', { moto: textoMoto(moto!) }));
  const total = String(h.lista.length);
  a.texto(moto && h.compat === 'compatibles' ? a.frase('resultadosMoto', { moto: textoMoto(moto), total }) : a.frase('resultados', { total }));
  bloqueProductos(h.lista, a, moto);
  if (moto) a.boton('otra_pieza');
  return a.fin('productos', 'respondida');
}

/* ---------- Piezas de la respuesta ---------- */

function menu(a: Armado, saludo = false) {
  if (saludo) a.texto(rellenar(a.d.asistente.saludo, a.d.variables));
  a.texto(a.frase('menu'));
  for (const id of ['repuesto_moto', 'motos', 'despacho', 'horarios', 'vendedor']) a.boton(id);
  return a.fin(saludo ? 'saludo' : 'menu', 'respondida');
}

/** Botón de WhatsApp con el mensaje armado y, si no dejó sus datos, el formulario con consentimiento. */
function bloqueVendedor(a: Armado) {
  const d = a.d;
  if (d.asistente.horarioHumano) a.texto(a.frase('horarioHumano'));
  if (d.whatsapp) a.bloques.push({ tipo: 'whatsapp', texto: d.config.frases.abrirWhatsapp, url: enlaceWhatsapp(d.whatsapp, mensajeWhatsapp(d, a.estado, a.numero)) });
  if (!a.estado.cliente)
    a.bloques.push({ tipo: 'contacto', texto: a.frase('pedirContacto'), consentimiento: a.frase('consentimiento'), privacidad: d.enlaces.url('/privacidad') });
  a.estado.derivo = true;
}

function derivar(a: Armado, intencion: string, resultado: ResultadoMotor = 'derivada', sinRespuesta?: string) {
  bloqueVendedor(a);
  return a.fin(intencion, resultado, sinRespuesta);
}

function vendedor(a: Armado) {
  a.texto(a.frase('vendedor'));
  return derivar(a, 'vendedor');
}

function preguntaFrecuente(id: string, a: Armado) {
  const q = a.d.p.preguntas.find((x) => x.id === id);
  if (!q) return menu(a);
  a.texto(rellenar(q.respuesta, a.d.variables, a.d.banderas));
  for (const e of q.enlaces) a.bloques.push({ tipo: 'enlace', texto: e.texto, url: e.ruta === 'mapa' ? a.d.sitio.contacto.mapsLink : a.d.enlaces.url(e.ruta) });
  if (q.accion) a.accion(q.accion);
  for (const s of q.siguientes) {
    const sig = a.d.p.preguntas.find((x) => x.id === s);
    if (sig) a.boton(`faq:${sig.id}`, sig.titulo);
  }
  if (q.derivar) return derivar(a, `faq:${q.id}`);
  return a.fin(`faq:${q.id}`, 'respondida');
}

function elegirPieza(a: Armado, moto: MotoBuscada) {
  a.texto(a.frase('elegirPieza', { moto: textoMoto(moto) }));
  const repuestos = a.d.p.familias.find((f) => f.id === 'repuestos');
  for (const sc of (repuestos?.subcategorias ?? []).slice(0, 8)) a.boton(`pieza:${sc.slug}`, sc.nombre);
  return a.fin('moto', 'respondida');
}

function listaMotos(lista: Moto[], a: Armado) {
  const d = a.d;
  if (!lista.length) {
    a.texto(a.frase('sinMotos'));
    a.bloques.push({ tipo: 'enlace', texto: d.config.frases.verMotos, url: d.enlaces.url('/motos') });
    return a.fin('motos', 'respondida');
  }
  a.texto(a.frase('motos'));
  const max = d.config.maxTarjetas;
  a.bloques.push({
    tipo: 'motos',
    motos: lista.slice(0, max).map((m) => tarjetaMoto(m, d)),
    total: lista.length,
    ...(lista.length > max ? { verTodos: { texto: d.config.frases.verMotos, url: d.enlaces.url('/motos') } } : {}),
  });
  return a.fin('motos', 'respondida');
}

/* ---------- Detección de la moto del cliente y de motos 0 km ---------- */

function detectarMoto(t: string[], p: Preparado, conocida: (w: string) => boolean): { moto: MotoBuscada; posiciones: number[] } | null {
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

function motosDelTexto(t: string[], a: Armado, conocida: (w: string) => boolean): Moto[] | null {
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

/* ---------- Entradas ---------- */

function noEntendido(a: Armado, texto: string) {
  a.estado.noEntendidos++;
  if (a.estado.noEntendidos >= 2) {
    a.texto(a.frase('noEntendiDeNuevo'));
    return derivar(a, 'no-entendido', 'no-entendida', texto);
  }
  a.texto(a.frase('noEntendi'));
  for (const id of ['repuesto_moto', 'motos', 'despacho', 'horarios']) a.boton(id);
  return a.fin('no-entendido', 'no-entendida', texto);
}

function responderTexto(texto: string, a: Armado): Respuesta {
  const p = a.d.p;
  const t = tokens(texto);
  const conocida = (w: string) => p.vocab.conoce(w);
  const frases = (l: string[][]) => posicionesDe(t, l, conocida);
  if (!t.length) return noEntendido(a, texto);
  const normal = t.join(' ');
  const significativas = (fuera: Set<number>) => t.filter((w, i) => !fuera.has(i) && !p.relleno.has(w));

  // Menú, saludo y despedida (solos)
  const menuPos = frases(p.palabras.menu);
  const saludo = frases(p.palabras.saludo);
  const despedida = frases(p.palabras.despedida);
  const cortesia = new Set([...saludo, ...despedida, ...menuPos]);
  if (!significativas(cortesia).length) {
    if (menuPos.size) return menu(a);
    if (despedida.size) return a.texto(a.frase('despedida')).fin('despedida', 'respondida');
    if (saludo.size) return menu(a, true);
  }

  // Acciones de intención de compra que vienen en el texto
  const stock = frases(p.palabras.stock);
  const cotizacion = frases(p.palabras.cotizacion);
  if (cotizacion.size) a.accion('cotizacion');

  // La moto del cliente ("para mi cb190 2022"): se recuerda aunque la pregunta sea otra
  const m = detectarMoto(t, p, conocida);
  if (m) {
    a.estado.moto = m.moto;
    a.accion('moto');
  }
  const deMoto = new Set(m?.posiciones ?? []);

  // Pregunta frecuente: la que más palabras con sentido cubre (a igualdad, la frase tal cual, después la de más
  // palabras y después la primera de la lista)
  const peso = (pos: Iterable<number>) => [...pos].filter((i) => !p.relleno.has(t[i])).length;
  let faq: { id: string; pos: Set<number>; puntos: number; prioridad: boolean } | null = null;
  for (const q of p.preguntas) {
    let puntos = 0;
    const pos = new Set<number>();
    for (const f of q.frases) {
      const exacta = buscarFraseConRelleno(t, f, p.relleno, conocida)?.filter((i) => !deMoto.has(i));
      const l = exacta?.length ? exacta : (buscarPalabrasSueltas(t, f, p.relleno, conocida)?.filter((i) => !deMoto.has(i)) ?? []);
      for (const i of l) pos.add(i);
      if (exacta?.length) puntos = Math.max(puntos, 0.5 + exacta.length / 100);
    }
    puntos += peso(pos) + (q.prioridad ? 100 : 0);
    if (pos.size && (!faq || puntos > faq.puntos)) faq = { id: q.id, pos, puntos, prioridad: !!q.prioridad };
  }

  // Hablar con una persona, salvo que esa palabra sea parte de una pregunta más larga ("¿eres una persona?")
  const persona = mejorFrase(t, p.palabras.persona, conocida);
  if (persona && !faq?.prioridad && !(faq && faq.pos.size > persona.largo && persona.posiciones.every((i) => faq.pos.has(i)))) return vendedor(a);

  // Fuera de alcance conocido: diagnóstico, estado de pedido, reclamos
  let fuera: { id: string; respuesta: string; puntos: number } | null = null;
  for (const f of p.fuera) {
    const puntos = peso(new Set(f.frases.flatMap((x) => buscarFraseConRelleno(t, x, p.relleno, conocida) ?? [])));
    const calza = f.frases.some((x) => buscarFraseConRelleno(t, x, p.relleno, conocida));
    if (calza && (!fuera || puntos > fuera.puntos)) fuera = { id: f.id, respuesta: f.respuesta, puntos };
  }
  const responderFuera = (f: { id: string; respuesta: string }) => {
    a.texto(rellenar(f.respuesta, a.d.variables, a.d.banderas));
    return derivar(a, `fuera:${f.id}`);
  };
  // "¿Dónde está mi pedido?" calza con "dónde está" (la dirección), pero pregunta por su compra
  if (faq && fuera && !faq.prioridad && (fuera.puntos > peso(faq.pos) || (fuera.id === 'pedido' && (faq.id === 'ubicacion' || faq.id === 'despacho-plazo')))) return responderFuera(fuera);
  if (faq) {
    const r = preguntaFrecuente(faq.id, a);
    // "¿cuánto sale el envío de un casco?": responde la pregunta y además muestra el producto
    const resto = t.filter((_, i) => !faq.pos.has(i) && !cortesia.has(i) && !deMoto.has(i));
    const nombraProducto = aplicarSinonimos(resto.map((w) => (p.relleno.has(w) ? w : p.vocab.corregir(w))), p).some((w) => !p.relleno.has(w) && p.nucleos.has(singular(w)));
    const nombrado = nombraProducto ? buscar(resto, a.d, a.estado.moto, false, true) : null;
    // Un consejo ("¿qué aceite le pongo?") muestra los productos de su tema si el cliente no nombró uno
    const tema = p.preguntas.find((q) => q.id === faq.id)?.buscar;
    const h = nombrado?.lista.length ? nombrado : tema ? buscar(tokens(tema), a.d, a.estado.moto) : null;
    if (h?.lista.length && h.compat !== 'ninguno') {
      if (h.compat === 'sin-datos' && h.lista[0].categoria === 'repuestos') a.texto(a.frase('sinCompatibilidad', { moto: textoMoto(a.estado.moto!) }));
      a.estado.busca = h.consulta;
      bloqueProductos(h.lista, a, a.estado.moto);
      r.bloques = a.bloques;
      if (stock.size) a.accion('stock');
    }
    return r;
  }

  const usadas = new Set([...cortesia, ...(m?.posiciones ?? []), ...cotizacion]);

  // "¿Tienen batería para scooter?": nombra un producto antes del tipo de moto, así que busca el producto
  const deTipoMoto = frases(p.palabras.motos);
  // Igual con una de nuestras motos: "pastillas para una motorrad 150" busca pastillas
  if (!m) for (const [i, w] of t.entries()) if (p.clavesMotos.some((x) => x.claves.some((k) => k.length >= 3 && parecidas(w, k, conocida)))) deTipoMoto.add(i);
  const antes = t.slice(0, Math.min(...deTipoMoto)).filter((w, i) => !usadas.has(i) && !p.relleno.has(w) && !ACCESORIA.test(w));
  const pideProducto = !m && deTipoMoto.size > 0 && antes.length > 0 && !!buscar(antes, a.d, undefined, false, true)?.lista.length;
  if (pideProducto) for (const i of deTipoMoto) usadas.add(i);

  // "El casco más barato", "la moto más económica": del precio menor al mayor, con los "a consultar" al final
  const barato = t.some((w) => /^(barat|economic)[oa]s?$/.test(w));
  const valor = (x: Producto | Moto) => ('precioOferta' in x && x.precioOferta != null ? x.precioOferta : x.precio) || Infinity;
  const porPrecio = <T extends Producto | Moto>(l: T[]) => [...l].sort((x, y) => (valor(x) === valor(y) ? 0 : valor(x) - valor(y)));

  // Motos 0 km
  if (!m && !pideProducto) {
    const motos = motosDelTexto(t, a, conocida);
    if (motos) return listaMotos(barato ? porPrecio(motos) : motos, a);
  }

  if (fuera) return responderFuera(fuera);

  // Productos
  const resto = t.filter((_, i) => !usadas.has(i));
  if (resto.some((w) => !p.relleno.has(w))) {
    const h = buscar(resto, a.d, a.estado.moto);
    if (h?.lista.length || h?.compat === 'ninguno') {
      if (stock.size) a.accion('stock');
      const hayStock = (x: Producto) => x.stock > 0 || !!x.stockPorConfirmar;
      if (barato) {
        // Solo los que lo llevan en el nombre: un baúl "para un casco" no es el casco más barato
        const propios = h.lista.filter((x) => h.consulta.split(' ').every((w) => p.nombres.get(x.id)!.includes(singular(w))));
        const base = propios.length ? propios : h.lista;
        h.lista = [...porPrecio(base.filter(hayStock)), ...base.filter((x) => !hayStock(x))];
      }
      return responderProductos(h, a, resto, a.estado.moto);
    }
    if (h) {
      // Se muestra lo que escribió (no la corrección, que no sirvió)
      a.estado.busca = resto.filter((w) => !p.relleno.has(w)).join(' ');
      // De un mensaje largo no se sabe qué busca: mejor pedir que lo diga de otra forma que repetirlo entero
      a.texto(resto.filter((w) => !p.relleno.has(w)).length > 4 ? a.frase('noEntendi') : a.frase('sinResultados', { busca: a.estado.busca }));
      for (const f of p.familias) a.bloques.push({ tipo: 'enlace', texto: f.nombre, url: a.d.enlaces.url(f.href) });
      a.estado.noEntendidos++;
      if (a.estado.noEntendidos >= 2) bloqueVendedor(a);
      return a.fin('sin-resultados', 'no-entendida', normal);
    }
  }
  if (m) return elegirPieza(a, m.moto);
  if (cotizacion.size) {
    a.texto(a.frase('cotizar'));
    return derivar(a, 'cotizacion');
  }
  if (stock.size) return a.texto(a.frase('aclararProducto')).fin('aclarar', 'respondida');
  return noEntendido(a, normal);
}

function responderBoton(id: string, a: Armado): Respuesta {
  const d = a.d;
  const [cmd, ...resto] = id.split(':');
  const arg = resto.join(':');
  const partes = arg.split('|');
  switch (cmd) {
    case 'menu':
      return menu(a);
    case 'vendedor':
    case 'whatsapp_si':
      return vendedor(a);
    case 'whatsapp_no':
      return a.texto(a.frase('ofertaNo')).fin('oferta-no', 'respondida');
    case 'despacho':
      return preguntaFrecuente('despacho-costo', a);
    case 'horarios':
      return preguntaFrecuente('horario', a);
    case 'faq':
      return preguntaFrecuente(arg, a);
    case 'repuesto_moto': {
      a.texto(a.frase('elegirMarca'));
      for (const b of d.sitio.buscador.slice(0, 12)) a.boton(`marca:${b.marca}`, b.marca);
      return a.fin('moto', 'respondida');
    }
    case 'marca': {
      const b = d.sitio.buscador.find((x) => x.marca === arg);
      if (!b) return menu(a);
      a.texto(a.frase('elegirModelo', { marca: b.marca }));
      for (const m of b.modelos.slice(0, 12)) a.boton(`modelo:${b.marca}|${m.modelo}`, m.modelo);
      return a.fin('moto', 'respondida');
    }
    case 'modelo': {
      const m = d.sitio.buscador.find((x) => x.marca === partes[0])?.modelos.find((x) => x.modelo === partes[1]);
      if (!m) return menu(a);
      a.texto(a.frase('elegirAnio', { marca: partes[0], modelo: m.modelo }));
      for (const y of [...m.anios].sort((x, z) => z - x).slice(0, 12)) a.boton(`anio:${partes[0]}|${m.modelo}|${y}`, String(y));
      return a.fin('moto', 'respondida');
    }
    case 'anio': {
      const m = d.sitio.buscador.find((x) => x.marca === partes[0])?.modelos.find((x) => x.modelo === partes[1]);
      if (!m) return menu(a);
      const anio = Number(partes[2]);
      a.estado.moto = { marca: partes[0], modelo: m.modelo, ...(m.anios.includes(anio) ? { anio } : {}) };
      a.accion('moto');
      return elegirPieza(a, a.estado.moto);
    }
    case 'otra_pieza':
      return a.estado.moto ? elegirPieza(a, a.estado.moto) : menu(a);
    case 'pieza': {
      const sub = d.p.familias.flatMap((f) => f.subcategorias).find((s) => s.slug === arg);
      if (!sub) return menu(a);
      const lista = d.p.productos.filter((p) => p.subcategoria === sub.slug);
      const moto = a.estado.moto;
      const h: Hallazgo = { lista, consulta: sub.nombre.toLowerCase(), corregida: false };
      if (moto && lista.length) {
        if (!lista.some(tieneCompatibilidad)) h.compat = 'sin-datos';
        else {
          h.lista = lista.filter((p) => compatibleCon(p, moto));
          h.compat = h.lista.length ? 'compatibles' : 'ninguno';
        }
      }
      return responderProductos(h, a, [], moto);
    }
    case 'motos': {
      a.texto(a.frase('elegirTipoMoto'));
      for (const tipo of TIPOS_MOTO.filter((x) => d.p.motos.some((m) => m.tipo === x))) a.boton(`motos_tipo:${tipo}`, tipo[0].toUpperCase() + tipo.slice(1));
      a.boton('motos_tipo:todas', d.config.botones.todas);
      return a.fin('motos', 'respondida');
    }
    case 'motos_tipo':
      return listaMotos(arg === 'todas' ? d.p.motos : d.p.motos.filter((m) => m.tipo === arg), a);
    case 'literal': {
      const ws = tokens(arg);
      const h = ws.length ? buscar(ws, d, a.estado.moto, true) : null;
      if (h?.lista.length) return responderProductos(h, a, ws, a.estado.moto);
      a.texto(a.frase('sinResultados', { busca: arg }));
      return a.fin('sin-resultados', 'no-entendida', tokens(arg).join(' '));
    }
  }
  return menu(a);
}

/** Responde una entrada (botón o texto ya sin datos personales) sobre el estado de la conversación. */
export function responder(entrada: Entrada, estado: EstadoChat, d: DatosAsistente, numero = ''): Respuesta {
  const a = new Armado(d, { ...estado, vistos: [...estado.vistos] }, numero);
  return entrada.tipo === 'boton' ? responderBoton(entrada.id, a) : responderTexto(entrada.texto, a);
}

/** Lo que redactó la IA, ya revisado (ia/conversar.ts). Los ids son de productos y motos publicados. */
export type SalidaConversada =
  | { estado: 'responde'; texto: string; productos: string[]; motos: string[] }
  | { estado: 'sin_datos' | 'fuera_de_tema' | 'vendedor' | 'crisis' };

/**
 * Arma la respuesta del modo con IA (9.3) con las mismas piezas del modo guiado: la IA pone el texto, y las
 * tarjetas con precio y stock, los botones y la derivación salen de aquí. `base` es lo que habría respondido
 * el modo guiado: de ahí se toman la moto detectada y las acciones que suman al puntaje.
 */
export function responderConversada(x: SalidaConversada, base: Respuesta, previo: EstadoChat, d: DatosAsistente, numero = '', pregunta = ''): Respuesta {
  const estado: EstadoChat = { ...base.estado, vistos: [...previo.vistos], derivo: previo.derivo, noEntendidos: previo.noEntendidos };
  const a = new Armado(d, estado, numero);
  a.acciones = base.acciones;
  switch (x.estado) {
    case 'fuera_de_tema':
      return a.texto(a.frase('iaFueraDeTema')).fin('ia:fuera-de-tema', 'respondida');
    case 'sin_datos':
      a.texto(a.frase('iaSinDatos'));
      return derivar(a, 'ia:sin-datos', 'derivada', pregunta);
    case 'vendedor':
      // Texto fijo: aquí la IA no cita de dónde lo sacó, y podría prometer algo en nombre de la tienda
      a.texto(a.frase('vendedor'));
      return derivar(a, 'ia:vendedor');
    case 'crisis':
      // La IA solo avisa; lo que se le dice a la persona es el texto revisado, sin sumar intención de compra
      a.acciones = [];
      return d.p.preguntas.some((q) => q.id === 'crisis') ? preguntaFrecuente('crisis', a) : vendedor(a);
    case 'responde': {
      a.texto(x.texto);
      const productos = x.productos.map((id) => d.p.productos.find((p) => p.id === id)).filter((p) => !!p);
      const motos = x.motos.map((id) => d.p.motos.find((m) => m.id === id)).filter((m) => !!m);
      if (productos.length) bloqueProductos(productos, a, estado.moto);
      // La advertencia la pone el servidor: no depende de que la IA se acuerde de decirlo
      const moto = estado.moto;
      if (moto && productos.some((p) => p.categoria === 'repuestos' && !compatibilidadSegura(p, moto))) a.texto(a.frase('iaCompatibilidad', { moto: textoMoto(moto) }));
      if (motos.length) a.bloques.push({ tipo: 'motos', motos: motos.slice(0, d.config.maxTarjetas).map((m) => tarjetaMoto(m, d)), total: motos.length });
      return a.fin('ia:responde', 'respondida');
    }
  }
}
