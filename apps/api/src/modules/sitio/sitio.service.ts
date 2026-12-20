import { sitioSchema, type Sitio } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { invalidarCatalogo } from '../catalogo/cache-publica';
import { SitioModel } from './sitio.model';

export interface SitioRespuesta {
  contenido: Sitio;
  actualizado: string | null;
}

export async function obtenerSitio(): Promise<SitioRespuesta> {
  const d = await SitioModel.findById('principal').lean();
  if (!d) throw new ErrorHttp(503, 'El contenido del sitio todavía no está cargado (corre npm run seed)');
  // Un contenido guardado antes de que existiera una sección nueva la recibe con sus valores por defecto
  const r = sitioSchema.safeParse(d.contenido);
  return { contenido: r.success ? r.data : d.contenido, actualizado: d.updatedAt?.toISOString() ?? null };
}

export async function guardarSitio(contenido: Sitio, editadoPor?: string): Promise<SitioRespuesta> {
  const limpio = sitioSchema.parse(contenido);
  const d = await SitioModel.findByIdAndUpdate('principal', { $set: { contenido: limpio, editadoPor } }, { upsert: true, returnDocument: 'after' }).lean();
  invalidarCatalogo();
  return { contenido: d!.contenido, actualizado: d!.updatedAt?.toISOString() ?? null };
}
