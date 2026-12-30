/** Modo con IA (9.3): viste con tarjetas, botones y derivación lo que redactó la IA. */
import { compatibilidadSegura, textoMoto } from '@motos360/shared';
import type { DatosAsistente } from '../datos';
import { Armado, type EstadoChat, type Respuesta } from './armado';
import { derivar, vendedor, preguntaFrecuente } from './piezas';
import { tarjetaMoto, bloqueProductos } from './tarjetas';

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
