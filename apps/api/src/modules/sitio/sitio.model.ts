import { Schema, model } from 'mongoose';
import type { Sitio } from '@motos360/shared';

/** Un solo documento (_id "principal") con todo el contenido editable del sitio. Se valida con sitioSchema al guardar. */
export interface ISitio {
  _id: string;
  contenido: Sitio;
  editadoPor?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const sitioSchema = new Schema<ISitio>(
  {
    _id: { type: String, default: 'principal' },
    contenido: { type: Schema.Types.Mixed, required: true },
    editadoPor: String,
  },
  { timestamps: true, versionKey: false, minimize: false },
);

export const SitioModel = model<ISitio>('Sitio', sitioSchema, 'sitio');
