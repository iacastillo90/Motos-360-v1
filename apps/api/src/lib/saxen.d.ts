/** Tipos mínimos de saxen (la librería no los trae): solo lo que usa lib/xlsx.ts. */
declare module 'saxen' {
  type Decodificar = (s: string) => string;
  export class Parser {
    on(evento: 'openTag', cb: (nombre: string, atributos: () => Record<string, string>, decodificar: Decodificar) => void): this;
    on(evento: 'closeTag', cb: (nombre: string) => void): this;
    on(evento: 'text', cb: (texto: string, decodificar: Decodificar) => void): this;
    on(evento: 'cdata', cb: (texto: string) => void): this;
    on(evento: 'error', cb: (err: Error) => void): this;
    parse(xml: string): Error | undefined;
  }
}
