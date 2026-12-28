/** Respuestas ya armadas que comparten los botones, el texto libre y el modo con IA. */
import { textoMoto, type Moto, type MotoBuscada } from '@motos360/shared';
import { rellenar } from '../texto';
import { enlaceWhatsapp, mensajeWhatsapp } from '../whatsapp';
import type { Armado, ResultadoMotor } from './armado';
import type { Hallazgo } from './buscar';
import { tarjetaMoto, bloqueProductos } from './tarjetas';

export function responderProductos(h: Hallazgo, a: Armado, original: string[], moto?: MotoBuscada) {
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

export function menu(a: Armado, saludo = false) {
  if (saludo) a.texto(rellenar(a.d.asistente.saludo, a.d.variables));
  a.texto(a.frase('menu'));
  for (const id of ['repuesto_moto', 'motos', 'despacho', 'horarios', 'vendedor']) a.boton(id);
  return a.fin(saludo ? 'saludo' : 'menu', 'respondida');
}

/** Botón de WhatsApp con el mensaje armado y, si no dejó sus datos, el formulario con consentimiento. */
export function bloqueVendedor(a: Armado) {
  const d = a.d;
  if (d.asistente.horarioHumano) a.texto(a.frase('horarioHumano'));
  if (d.whatsapp) a.bloques.push({ tipo: 'whatsapp', texto: d.config.frases.abrirWhatsapp, url: enlaceWhatsapp(d.whatsapp, mensajeWhatsapp(d, a.estado, a.numero)) });
  if (!a.estado.cliente)
    a.bloques.push({ tipo: 'contacto', texto: a.frase('pedirContacto'), consentimiento: a.frase('consentimiento'), privacidad: d.enlaces.url('/privacidad') });
  a.estado.derivo = true;
}

export function derivar(a: Armado, intencion: string, resultado: ResultadoMotor = 'derivada', sinRespuesta?: string) {
  bloqueVendedor(a);
  return a.fin(intencion, resultado, sinRespuesta);
}

export function vendedor(a: Armado) {
  a.texto(a.frase('vendedor'));
  return derivar(a, 'vendedor');
}

export function preguntaFrecuente(id: string, a: Armado) {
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

export function elegirPieza(a: Armado, moto: MotoBuscada) {
  a.texto(a.frase('elegirPieza', { moto: textoMoto(moto) }));
  const repuestos = a.d.p.familias.find((f) => f.id === 'repuestos');
  for (const sc of (repuestos?.subcategorias ?? []).slice(0, 8)) a.boton(`pieza:${sc.slug}`, sc.nombre);
  return a.fin('moto', 'respondida');
}

export function listaMotos(lista: Moto[], a: Armado) {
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

export function noEntendido(a: Armado, texto: string) {
  a.estado.noEntendidos++;
  if (a.estado.noEntendidos >= 2) {
    a.texto(a.frase('noEntendiDeNuevo'));
    return derivar(a, 'no-entendido', 'no-entendida', texto);
  }
  a.texto(a.frase('noEntendi'));
  for (const id of ['repuesto_moto', 'motos', 'despacho', 'horarios']) a.boton(id);
  return a.fin('no-entendido', 'no-entendida', texto);
}
