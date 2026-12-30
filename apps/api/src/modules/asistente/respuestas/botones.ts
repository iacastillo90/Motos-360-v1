/** Botones de la conversación. */
import { compatibleCon, tieneCompatibilidad, TIPOS_MOTO } from '@motos360/shared';
import { tokens } from '../texto';
import type { Armado, Respuesta } from './armado';
import { buscar, type Hallazgo } from './buscar';
import { responderProductos, menu, vendedor, preguntaFrecuente, elegirPieza, listaMotos } from './piezas';

export function responderBoton(id: string, a: Armado): Respuesta {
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
