/** Texto libre: el orden de interpretación está en ../motor.ts y en docs/CHATBOT.md (3.2). */
import { textoMoto, type Moto, type Producto } from '@motos360/shared';
import { buscarFraseConRelleno, buscarPalabrasSueltas, mejorFrase, parecidas, posicionesDe, rellenar, singular, tokens } from '../texto';
import type { Armado, Respuesta } from './armado';
import { aplicarSinonimos, ACCESORIA, buscar } from './buscar';
import { detectarMoto, motosDelTexto } from './detectar-motos';
import { responderProductos, menu, bloqueVendedor, derivar, vendedor, preguntaFrecuente, elegirPieza, listaMotos, noEntendido } from './piezas';
import { bloqueProductos } from './tarjetas';

export function responderTexto(texto: string, a: Armado): Respuesta {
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
