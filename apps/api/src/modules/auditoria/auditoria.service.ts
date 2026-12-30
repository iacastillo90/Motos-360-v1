import type { Request } from 'express';
import type { CambioRegistrado, EntidadAuditoria } from '@motos360/shared';
import { CambioModel } from './cambio.model';

/** Campos que nunca se guardan en el registro, aunque lleguen en el detalle. */
const PROHIBIDOS = /clave|password|token|hash|secret/i;

export interface NuevoCambio {
  accion: string;
  entidad: EntidadAuditoria;
  entidadId: string;
  detalle?: Record<string, string | number | boolean | null | undefined>;
}

const limpiar = (d?: NuevoCambio['detalle']) => {
  if (!d) return null;
  const r = Object.fromEntries(Object.entries(d).filter(([k, v]) => v !== undefined && !PROHIBIDOS.test(k))) as Record<string, string | number | boolean | null>;
  return Object.keys(r).length ? r : null;
};

/**
 * Anota un cambio hecho desde el panel con el usuario de la sesión.
 * Si el registro falla, el cambio ya está hecho: se deja en el log y no se hace fallar la solicitud.
 */
export async function registrarCambio(req: Request, c: NuevoCambio, quien?: { email: string; id?: string }) {
  const autor = quien ?? (req.sesion ? { email: req.sesion.email, id: req.sesion.sub } : { email: 'desconocido' });
  try {
    await CambioModel.create({
      quien: autor.email,
      usuarioId: autor.id ?? null,
      accion: c.accion,
      entidad: c.entidad,
      entidadId: c.entidadId,
      detalle: limpiar(c.detalle),
    });
  } catch (err) {
    req.log?.error({ err, accion: c.accion, entidad: c.entidad, entidadId: c.entidadId }, 'No se pudo anotar el cambio en el registro');
  }
}

export const POR_PAGINA = 50;

export async function listarCambios(f: { entidad?: EntidadAuditoria; entidadId?: string; quien?: string; pagina?: number }) {
  const filtro: Record<string, unknown> = {};
  if (f.entidad) filtro.entidad = f.entidad;
  if (f.entidadId) filtro.entidadId = f.entidadId;
  if (f.quien) filtro.quien = f.quien;
  const pagina = f.pagina ?? 1;
  const [total, docs] = await Promise.all([
    CambioModel.countDocuments(filtro),
    CambioModel.find(filtro).sort({ en: -1, _id: -1 }).skip((pagina - 1) * POR_PAGINA).limit(POR_PAGINA).lean(),
  ]);
  const cambios: CambioRegistrado[] = docs.map((d) => ({
    id: String(d._id),
    quien: d.quien,
    accion: d.accion,
    entidad: d.entidad,
    entidadId: d.entidadId,
    ...(d.detalle ? { detalle: d.detalle } : {}),
    en: d.en.toISOString(),
  }));
  return { total, pagina, porPagina: POR_PAGINA, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)), cambios };
}
