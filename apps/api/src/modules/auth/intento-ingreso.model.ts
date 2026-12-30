import { Schema, model } from 'mongoose';

/**
 * Claves malas seguidas por correo + IP (hallazgo M3 de docs/AUDITORIA-SEGURIDAD.md). El bloqueo
 * tras 5 intentos vale solo para esa pareja: alguien desde otra conexión no puede dejar al dueño
 * fuera del panel escribiendo claves malas con su correo.
 *
 * `clave` es un hash de correo + IP (no se guarda la IP). Cada documento se borra solo al vencer
 * (`expira`, índice TTL): dura como mucho la ventana de conteo o el bloqueo.
 */
export interface IIntentoIngreso {
  clave: string;
  /** Correo en minúsculas, para olvidar los intentos al restablecer la clave o reactivar al usuario. */
  email: string;
  intentos: number;
  bloqueadoHasta: Date | null;
  expira: Date;
}

const intentoSchema = new Schema<IIntentoIngreso>(
  {
    clave: { type: String, required: true, unique: true },
    email: { type: String, required: true, index: true },
    intentos: { type: Number, default: 0 },
    bloqueadoHasta: { type: Date, default: null },
    expira: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { versionKey: false },
);

export const IntentoIngresoModel = model<IIntentoIngreso>('IntentoIngreso', intentoSchema, 'intentos_ingreso');
