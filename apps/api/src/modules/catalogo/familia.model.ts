import { Schema, model } from 'mongoose';
import { type Familia, type FamiliaId, type Subcategoria } from '@motos360/shared';

/** Documento de la colección "familias" (el _id es su dirección en la tienda, por ejemplo repuestos). */
export interface IFamilia {
  _id: FamiliaId;
  nombre: string;
  orden: number;
  subcategorias: Subcategoria[];
}

/** Familias del catálogo (Repuestos, Lubricantes, Accesorios y las que cree el dueño) con sus subcategorías. */
const familiaSchema = new Schema<IFamilia>(
  {
    _id: { type: String, required: true },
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
