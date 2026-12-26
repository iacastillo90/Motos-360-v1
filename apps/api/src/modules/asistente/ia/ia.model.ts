import { Schema, model } from 'mongoose';
import type { ConfigIa, ProveedorIaId } from '@motos360/shared';

/**
 * Configuración del modo con IA: un solo documento (_id "principal"), aparte de asistente_config, que sí se
 * devuelve completa al panel. Los tokens van cifrados (cifrado.ts) y ninguna ruta los devuelve.
 */
export interface IAsistenteIa {
  _id: string;
  config?: Partial<ConfigIa>;
  tokens?: Partial<Record<ProveedorIaId, { dato: string; final: string; guardado: Date }>>;
  ultimoError?: { mensaje: string; en: Date };
  editadoPor?: string;
}

export const AsistenteIaModel = model<IAsistenteIa>(
  'AsistenteIa',
  new Schema<IAsistenteIa>(
    { _id: { type: String, default: 'principal' }, config: Schema.Types.Mixed, tokens: Schema.Types.Mixed, ultimoError: Schema.Types.Mixed, editadoPor: String },
    { timestamps: true, versionKey: false },
  ),
  'asistente_ia',
);

/** Gasto por día de Chile (_id "2026-12-26"). Sin datos de clientes. */
export interface IGastoIa {
  _id: string;
  usd: number;
  respuestas: number;
}

export const GastoIaModel = model<IGastoIa>(
  'GastoIa',
  new Schema<IGastoIa>({ _id: String, usd: { type: Number, default: 0 }, respuestas: { type: Number, default: 0 } }, { versionKey: false }),
  'asistente_ia_gasto',
);

/**
 * Lo que la IA puede leer: textos públicos de la tienda, uno por documento (_id "producto:frenos-01"). Se arma
 * solo desde el catálogo publicado y el contenido del sitio. No lleva precio ni stock (se leen en vivo), así
 * una venta no obliga a rehacer su vector. MongoDB Atlas genera los vectores del campo `texto`.
 */
export interface IConocimiento {
  _id: string;
  texto: string;
  huella: string;
}

export const ConocimientoModel = model<IConocimiento>(
  'ConocimientoIa',
  new Schema<IConocimiento>({ _id: String, texto: { type: String, required: true }, huella: { type: String, required: true } }, { versionKey: false }),
  'asistente_conocimiento',
);
