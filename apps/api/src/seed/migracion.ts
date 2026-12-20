/**
 * Traspaso de los cambios guardados por el panel PHP (motos360-privado/cambios.json) a MongoDB.
 * Lo usa el script `npm run migrar-hostinger`.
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
  aplicados: number;
  fotos: number;
  ocultos: number;
  noEncontrados: string[];
  errores: string[];
}

/**
 * @param obtenerFoto devuelve los bytes de una foto del panel PHP a partir de su nombre (ej. "abc...-480.webp").
 * @param probar si es true, revisa todo pero no guarda nada.
 */
export async function migrarDesdePhp(datos: ArchivoPhp, obtenerFoto: (nombre: string) => Promise<Buffer>, probar = false): Promise<ResumenMigracion> {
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

  const r: ResumenMigracion = { aplicados: 0, fotos: 0, ocultos: 0, noEncontrados: [], errores: [] };
  const grupos: [TipoItem, Record<string, CambiosPhp> | undefined][] = [['producto', datos.productos], ['moto', datos.motos]];

  for (const [tipo, lista] of grupos) {
    const Modelo = (tipo === 'producto' ? ProductoModel : MotoModel) as typeof ProductoModel;
    for (const [id, c] of Object.entries(lista ?? {})) {
      try {
        if (!(await Modelo.exists({ slug: id }))) {
          r.noEncontrados.push(`${tipo}:${id}`);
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
