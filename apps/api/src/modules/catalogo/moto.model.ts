import { Schema, model, type HydratedDocument } from 'mongoose';
import { TIPOS_MOTO, type Moto, type TipoMoto } from '@motos360/shared';

export interface OriginalMoto {
  nombre: string;
  precio: number;
  descripcion: string;
  imagenPrincipal: string;
  imagenSm: string;
  imagenLg: string;
  imagenes: string[];
}

/** Documento de la colección "motos". */
export interface IMoto {
  slug: string;
  nombre: string;
  tipo: TipoMoto;
  marca: string;
  modelo: string;
  anio: number;
  cilindrada: number;
  potencia: string;
  peso: string;
  freno: string;
  precio: number;
  descripcion: string;
  imagenes: string[];
  imagenPrincipal: string;
  imagenSm: string;
  imagenLg: string;
  demo: boolean;
  oculto: boolean;
  orden: number;
  editadoEn: Date | null;
  /** Borrado desde el panel (se guarda para que la carga inicial no lo vuelva a crear). */
  eliminadoEn: Date | null;
  /** true si se creó desde el panel (no viene del catálogo inicial). */
  creadoEnPanel: boolean;
  original: OriginalMoto;
  createdAt?: Date;
  updatedAt?: Date;
}

const originalSchema = new Schema<OriginalMoto>(
  {
    nombre: { type: String, required: true },
    precio: { type: Number, required: true },
    descripcion: { type: String, default: '' },
    imagenPrincipal: { type: String, required: true },
    imagenSm: { type: String, required: true },
    imagenLg: { type: String, required: true },
    imagenes: { type: [String], default: [] },
  },
  { _id: false },
);

const motoSchema = new Schema<IMoto>(
  {
    /** Slug público (URL /motos/<slug>). Nunca cambia. */
    slug: { type: String, required: true, unique: true, match: /^[a-z0-9][a-z0-9-]{0,79}$/ },
    nombre: { type: String, required: true, trim: true, maxlength: 120 },
    tipo: { type: String, required: true, enum: TIPOS_MOTO, index: true },
    marca: { type: String, required: true },
    modelo: { type: String, required: true },
    anio: { type: Number, required: true },
    cilindrada: { type: Number, required: true },
    potencia: { type: String, default: '' },
    peso: { type: String, default: '' },
    freno: { type: String, default: '' },
    /** 0 = "Precio a consultar". */
    precio: { type: Number, required: true, min: 0 },
    descripcion: { type: String, default: '' },
    imagenes: { type: [String], default: [] },
    imagenPrincipal: { type: String, required: true },
    imagenSm: { type: String, required: true },
    imagenLg: { type: String, required: true },
    demo: { type: Boolean, default: true },
    oculto: { type: Boolean, default: false, index: true },
    orden: { type: Number, default: 0 },
    editadoEn: { type: Date, default: null },
    eliminadoEn: { type: Date, default: null, index: true },
    creadoEnPanel: { type: Boolean, default: false },
    original: { type: originalSchema, required: true },
  },
  { timestamps: true, versionKey: false },
);

// Motos vigentes en su orden y ultimoCambio(), igual que en productos (auditoría R17)
motoSchema.index({ eliminadoEn: 1, orden: 1 });
motoSchema.index({ updatedAt: -1 });

export type MotoDoc = HydratedDocument<IMoto>;

export function aMoto(d: IMoto): Moto {
  return {
    id: d.slug,
    nombre: d.nombre,
    tipo: d.tipo,
    marca: d.marca,
    modelo: d.modelo,
    anio: d.anio,
    cilindrada: d.cilindrada,
    potencia: d.potencia ?? '',
    peso: d.peso ?? '',
    freno: d.freno ?? '',
    precio: d.precio,
    descripcion: d.descripcion ?? '',
    imagenes: [...(d.imagenes ?? [])],
    imagenPrincipal: d.imagenPrincipal,
    imagenSm: d.imagenSm,
    imagenLg: d.imagenLg,
    demo: d.demo ?? false,
  };
}

export const MotoModel = model<IMoto>('Moto', motoSchema, 'motos');
