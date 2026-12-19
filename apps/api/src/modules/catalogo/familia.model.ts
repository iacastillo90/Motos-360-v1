import { Schema, model } from 'mongoose';
import { FAMILIA_IDS, type Familia, type FamiliaId, type Subcategoria } from '@motos360/shared';

/** Documento de la colección "familias" (el _id es repuestos, lubricantes o accesorios). */
export interface IFamilia {
  _id: FamiliaId;
  nombre: string;
  orden: number;
  subcategorias: Subcategoria[];
}

/** Familias del catálogo (Repuestos, Lubricantes, Accesorios) con sus subcategorías. */
const familiaSchema = new Schema<IFamilia>(
  {
    _id: { type: String, enum: FAMILIA_IDS },
    nombre: { type: String, required: true },
    orden: { type: Number, default: 0 },
    subcategorias: {
      type: [{ _id: false, slug: { type: String, required: true }, nombre: { type: String, required: true } }],
      default: [],
    },
  },
  { timestamps: true, versionKey: false },
);

export function aFamilia(d: IFamilia): Familia {
  return {
    id: d._id,
    nombre: d.nombre,
    href: `/${d._id}`,
    subcategorias: (d.subcategorias ?? []).map((s) => ({ slug: s.slug, nombre: s.nombre })),
  };
}

export const FamiliaModel = model<IFamilia>('Familia', familiaSchema, 'familias');
