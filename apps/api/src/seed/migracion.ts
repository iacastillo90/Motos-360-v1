/**
 * Traspaso de los cambios guardados por el panel PHP (motos360-privado/cambios.json) a MongoDB.
 * Lo usa el script `npm run migrar-hostinger` (plan de corte: docs/PLAN-CORTE.md).
 *
 * Por defecto es una prueba en seco: revisa todo, descarga las fotos para validarlas y dice qué haría,
 * sin escribir nada. Solo escribe con `escribir: true` (en el script, `--confirmar`).
 * Hallazgo M8: no pisa un producto o moto que el dueño ya editó en el panel nuevo después de su último
 * cambio en el panel PHP; lo informa en `saltados` (con `forzar: true` lo pisa igual).
 */
import { edicionItemSchema, type EdicionItem, type TipoItem } from '@motos360/shared';
import { editarItem } from '../modules/admin/items.service';
import { MotoModel } from '../modules/catalogo/moto.model';
import { ProductoModel } from '../modules/catalogo/producto.model';
import { guardarArchivo, rutaFoto } from '../modules/fotos/fotos.service';
import { invalidarCatalogo } from '../modules/catalogo/cache-publica';

export interface CambiosPhp {
  nombre?: string;
  precio?: number;
  precioOferta?: number | null;
  descripcion?: string;
  foto?: { grande: string; chica: string };
  oculto?: boolean;
  editado?: string;
}
export interface ArchivoPhp {
  productos?: Record<string, CambiosPhp>;
  motos?: Record<string, CambiosPhp>;
}

export const PATRON_FOTO_PHP = /^\/api\/foto\.php\?f=([a-f0-9]{24}(?:-480)?\.(?:webp|jpg))$/;

export interface ResumenMigracion {
  /** 'prueba' = no se escribió nada. */
  modo: 'prueba' | 'escritura';
  aplicados: number;
  fotos: number;
  ocultos: number;
  noEncontrados: string[];
  /** Editados en el panel nuevo después del último cambio en el PHP: no se tocaron (M8). */
  saltados: string[];
  /** Qué campos se aplican (o aplicarían) a cada ítem, para revisarlo con el dueño. */
  detalle: string[];
  errores: string[];
}

export interface OpcionesMigracion {
  /** false (por defecto) = prueba en seco. */
  escribir?: boolean;
  /** Pisa también lo editado en el panel nuevo después del panel PHP. */
  forzar?: boolean;
}

/** ¿El ítem se editó en el panel nuevo después del cambio guardado en el PHP? */
export function editadoDespues(editadoEnMongo: Date | null | undefined, editadoPhp: string | undefined): boolean {
  if (!editadoEnMongo) return false;
  const php = editadoPhp ? new Date(editadoPhp) : null;
  // Sin fecha en el PHP no se puede saber cuál es más nuevo: se respeta lo del panel nuevo.
  if (!php || Number.isNaN(php.getTime())) return true;
  // Un segundo de holgura: la migración anterior guarda la misma fecha del PHP.
  return editadoEnMongo.getTime() > php.getTime() + 1000;
}

/**
 * @param obtenerFoto devuelve los bytes de una foto del panel PHP a partir de su nombre (ej. "abc...-480.webp").
 * @param opciones `escribir: true` para guardar; sin eso, solo revisa y cuenta.
 */
export async function migrarDesdePhp(
  datos: ArchivoPhp,
  obtenerFoto: (nombre: string) => Promise<Buffer>,
  { escribir = false, forzar = false }: OpcionesMigracion = {},
): Promise<ResumenMigracion> {
  const probar = !escribir;
  const copiadas = new Map<string, string>();
  async function copiarFoto(ruta: string): Promise<string> {
    const m = PATRON_FOTO_PHP.exec(ruta);
    if (!m) throw new Error(`Ruta de foto desconocida: ${ruta}`);
    const nombre = m[1];
    if (!copiadas.has(nombre)) {
      const bytes = await obtenerFoto(nombre);
      if (!probar) await guardarArchivo(nombre, bytes, nombre.endsWith('.webp') ? 'image/webp' : 'image/jpeg', { migradaDe: 'hostinger-php' });
      copiadas.set(nombre, rutaFoto(nombre));
    }
    return copiadas.get(nombre)!;
  }

  const r: ResumenMigracion = { modo: probar ? 'prueba' : 'escritura', aplicados: 0, fotos: 0, ocultos: 0, noEncontrados: [], saltados: [], detalle: [], errores: [] };
  const grupos: [TipoItem, Record<string, CambiosPhp> | undefined][] = [['producto', datos.productos], ['moto', datos.motos]];

  for (const [tipo, lista] of grupos) {
    const Modelo = (tipo === 'producto' ? ProductoModel : MotoModel) as typeof ProductoModel;
    for (const [id, c] of Object.entries(lista ?? {})) {
      try {
        const actual = await Modelo.findOne({ slug: id }, { editadoEn: 1 }).lean();
        if (!actual) {
          r.noEncontrados.push(`${tipo}:${id}`);
          continue;
        }
        if (!forzar && editadoDespues(actual.editadoEn, c.editado)) {
          r.saltados.push(`${tipo}:${id} (editado en el panel nuevo el ${actual.editadoEn!.toISOString()})`);
          continue;
        }
        const edicion: EdicionItem = edicionItemSchema.parse({
          ...(c.nombre !== undefined ? { nombre: c.nombre } : {}),
          ...(c.precio !== undefined ? { precio: c.precio } : {}),
          ...(tipo === 'producto' && c.precioOferta !== undefined ? { precioOferta: c.precioOferta } : {}),
          ...(c.descripcion ? { descripcion: c.descripcion } : {}),
          ...(c.foto ? { foto: { grande: await copiarFoto(c.foto.grande), chica: await copiarFoto(c.foto.chica) } } : {}),
          ...(c.oculto ? { oculto: true } : {}),
        });
        if (!probar) {
          await editarItem(tipo, id, edicion);
          // Se conserva la fecha en que el dueño hizo el cambio.
          const fecha = c.editado ? new Date(c.editado) : null;
          if (fecha && !Number.isNaN(fecha.getTime())) await Modelo.updateOne({ slug: id, editadoEn: { $ne: null } }, { $set: { editadoEn: fecha } });
        }
        r.detalle.push(`${tipo}:${id}: ${Object.keys(edicion).join(', ') || 'vuelve al original'}`);
        if (c.foto) r.fotos++;
        if (c.oculto) r.ocultos++;
        r.aplicados++;
      } catch (e) {
        r.errores.push(`${tipo}:${id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }
  // editarItem ya invalida la caché del catálogo; la fecha corregida con updateOne también cuenta
  if (!probar) invalidarCatalogo();
  return r;
}
