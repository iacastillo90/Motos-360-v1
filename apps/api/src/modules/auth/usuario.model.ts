import { Schema, model, type HydratedDocument } from 'mongoose';

export interface IUsuario {
  email: string;
  nombre: string;
  claveHash: string;
  /** 'admin' es el valor de los usuarios creados antes de los roles: se lee como dueño (rolDe). */
  rol: 'dueno' | 'vendedor' | 'admin';
  activo: boolean;
  intentosFallidos: number;
  bloqueadoHasta: Date | null;
  ultimoIngreso: Date | null;
  versionSesion: number;
  /** Recuperación de clave: hash SHA-256 del enlace enviado por correo (nunca el enlace) y su vencimiento. */
  recuperacionHash: string | null;
  recuperacionVence: Date | null;
}

/** Personas que pueden entrar al panel /admin. La clave se guarda solo como hash (bcrypt). */
const usuarioSchema = new Schema<IUsuario>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    nombre: { type: String, default: '' },
    claveHash: { type: String, required: true, select: false },
    rol: { type: String, enum: ['dueno', 'vendedor', 'admin'], default: 'dueno' },
    activo: { type: Boolean, default: true },
    intentosFallidos: { type: Number, default: 0 },
    bloqueadoHasta: { type: Date, default: null },
    ultimoIngreso: { type: Date, default: null },
    /** Se sube al cambiar la clave: invalida las sesiones abiertas. */
    versionSesion: { type: Number, default: 0 },
    recuperacionHash: { type: String, default: null, select: false },
    recuperacionVence: { type: Date, default: null, select: false },
  },
  { timestamps: true, versionKey: false },
);

export type UsuarioDoc = HydratedDocument<IUsuario>;
export const UsuarioModel = model<IUsuario>('Usuario', usuarioSchema, 'usuarios');
