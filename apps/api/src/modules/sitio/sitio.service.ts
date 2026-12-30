import { asistenteDelSitio, esEmbedGoogleMaps, sitioSchema, type Sitio } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { invalidarCatalogo } from '../catalogo/cache-publica';
import { reservarFotos } from '../fotos/fotos.service';
import { respondeConIa } from '../asistente/ia/estado';
import { aprobados } from '../testimonios/testimonios.service';
import { SitioModel } from './sitio.model';

export interface SitioRespuesta {
  contenido: Sitio;
  actualizado: string | null;
}

export async function obtenerSitio(): Promise<SitioRespuesta> {
  const d = await SitioModel.findById('principal').lean();
  if (!d) throw new ErrorHttp(503, 'El contenido del sitio todavía no está cargado (corre npm run seed)');
  // Un mapa guardado antes de la regla de solo Google Maps (o metido directo en la base) no se sirve:
  // la tienda lo recibiría dentro de un iframe
  const contacto = (d.contenido as { contacto?: { mapsEmbed?: unknown } } | undefined)?.contacto;
  if (contacto && typeof contacto.mapsEmbed === 'string' && contacto.mapsEmbed !== '' && !esEmbedGoogleMaps(contacto.mapsEmbed)) contacto.mapsEmbed = '';
  // Un contenido guardado antes de que existiera una sección nueva la recibe con sus valores por defecto
  const r = sitioSchema.safeParse(d.contenido);
  return { contenido: r.success ? r.data : d.contenido, actualizado: d.updatedAt?.toISOString() ?? null };
}

export async function guardarSitio(contenido: Sitio, editadoPor?: string): Promise<SitioRespuesta> {
  const limpio = sitioSchema.parse(contenido);
  await reservarFotos(limpio, await SitioModel.findById('principal').lean());
  const d = await SitioModel.findByIdAndUpdate('principal', { $set: { contenido: limpio, editadoPor } }, { upsert: true, returnDocument: 'after' }).lean();
  invalidarCatalogo();
  return { contenido: d!.contenido, actualizado: d!.updatedAt?.toISOString() ?? null };
}

/**
 * Lo que recibe la tienda en GET /v1/sitio: el contenido del sitio con los testimonios aprobados
 * de clientes reales (4.10) en lugar de los de ejemplo. Mientras no haya ninguno aprobado, siguen
 * los de ejemplo que se editan en Sitio → Testimonios. El panel y el asistente leen obtenerSitio().
 */
export async function sitioPublico(): Promise<SitioRespuesta> {
  const [s, reales, conIa] = await Promise.all([obtenerSitio(), aprobados(), respondeConIa()]);
  const contenido = { ...s.contenido, ...(reales.length ? { testimonios: reales } : {}) };
  // La tienda avisa cuando los mensajes del asistente los procesa un proveedor de IA (9.3)
  if (contenido.asistente || conIa) contenido.asistente = { ...asistenteDelSitio(contenido), conIa };
  return { ...s, contenido };
}
