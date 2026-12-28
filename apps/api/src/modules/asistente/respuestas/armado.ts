/** Estado de la conversación y armado de una respuesta: textos, botones y acciones. */
import type { AccionIntencion, BloqueAsistente, BotonAsistente, MotoBuscada } from '@motos360/shared';
import type { DatosAsistente } from '../datos';
import { rellenar } from '../texto';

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

export class Armado {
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
