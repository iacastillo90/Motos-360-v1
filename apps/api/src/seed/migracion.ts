/**
 * Traspaso de los cambios guardados por el panel PHP (motos360-privado/cambios.json) a MongoDB.
 * Lo usa el script `npm run migrar-hostinger` (plan de corte: docs/PLAN-CORTE.md).
 *
 * Por defecto es una prueba en seco: revisa todo, descarga las fotos para validarlas y dice qué haría,
 * sin escribir nada. Solo escribe con `escribir: true` (en el script, `--confirmar`).
 * Hallazgo M8: no pisa un producto o moto que el dueño ya editó en el panel nuevo después de su último
 * cambio en el panel PHP; lo informa en `saltados` (con `forzar: true` lo pisa igual).
 * El Excel de productos también cuenta como edición en el panel nuevo: si se subió antes que esta migración,
 * `completar: true` conserva lo que ya cambió ahí (por ejemplo, el precio) y trae el resto campo por campo.
 */
import { edicionItemSchema, type EdicionItem, type TipoItem } from '@motos360/shared';
import { aplicarAMoto, aplicarAProducto, editarItem } from '../modules/admin/items.service';
import { MotoModel, type MotoDoc } from '../modules/catalogo/moto.model';
import { ProductoModel, type ProductoDoc } from '../modules/catalogo/producto.model';
import { guardarArchivo, rutaFoto } from '../modules/fotos/fotos.service';
import { invalidarCatalogo } from '../modules/catalogo/cache-publica';
import { EDICIONES_DUENO, MOTOS_SEMILLA, PRODUCTOS_DUENO, PRODUCTOS_SEMILLA } from './seed';

/** Productos que vienen ocultos en el catálogo del sitio publicado ("Por Editar"): solo se muestran si el dueño los publicó. */
const PARTEN_OCULTOS = new Set(PRODUCTOS_DUENO.nuevos.filter((p) => p.oculto).map((p) => p.id));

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
  /** Qué cambia (o cambiaría) en cada ítem, con el valor de antes y el de después, para revisarlo con el dueño. */
  detalle: string[];
  /** Se aplican igual, pero conviene mirarlos: ofertas de muestra que quedaron muy por debajo del precio nuevo. */
  avisos: string[];
  errores: string[];
}

export interface OpcionesMigracion {
  /** false (por defecto) = prueba en seco. */
  escribir?: boolean;
  /** Pisa también lo editado en el panel nuevo después del panel PHP. */
  forzar?: boolean;
  /**
   * Para cuando el Excel u otras ediciones llegaron antes al panel nuevo: no salta esos ítems, sino que
   * decide campo por campo. Lo que el panel nuevo cambió después se conserva y el resto viene del PHP.
   */
  completar?: boolean;
}

/** Lo que se puede editar de un producto o moto, en un formato común. */
interface Valores {
  nombre: string;
  precio: number;
  precioOferta: number | null;
  descripcion: string;
  foto: { grande: string; chica: string };
  oculto: boolean;
}

const valores = (d: ProductoDoc | MotoDoc): Valores => ({
  nombre: d.nombre,
  precio: d.precio,
  precioOferta: 'precioOferta' in d ? (d.precioOferta ?? null) : null,
  descripcion: d.descripcion ?? '',
  foto: { grande: d.imagenLg, chica: d.imagenSm },
  oculto: !!d.oculto,
});

const originales = (d: ProductoDoc | MotoDoc): Omit<Valores, 'oculto'> => ({
  nombre: d.original.nombre,
  precio: d.original.precio,
  precioOferta: 'precioOferta' in d.original ? (d.original.precioOferta ?? null) : null,
  descripcion: d.original.descripcion ?? '',
  foto: { grande: d.original.imagenLg, chica: d.original.imagenSm },
});

const mismaFoto = (a: Valores['foto'], b: Valores['foto']) => a.grande === b.grande && a.chica === b.chica;

/**
 * Cambios del PHP que se aplican sin perder lo que ya cambió en el panel nuevo.
 * `nuevoManda`: el ítem se editó en el panel nuevo después, así que ahí solo se llenan los campos sin tocar.
 */
function combinar(php: CambiosPhp, a: Valores, o: Omit<Valores, 'oculto'>, nuevoManda: boolean): CambiosPhp {
  const cambio = {
    nombre: a.nombre !== o.nombre,
    precio: a.precio !== o.precio,
    descripcion: a.descripcion !== o.descripcion,
    foto: !mismaFoto(a.foto, o.foto),
  };
  const r: Record<string, unknown> = { ...php };
  for (const campo of ['nombre', 'precio', 'descripcion', 'foto'] as const) {
    if (cambio[campo] && (nuevoManda || php[campo] === undefined)) r[campo] = a[campo];
  }
  // El Excel del dueño no trae ofertas: las del PHP se conservan si siguen bajo el precio que queda.
  // Solo gana la del panel nuevo si ahí se puso otra (que falte no cuenta: el Excel quita las de muestra).
  const ofertaNueva = a.precioOferta !== o.precioOferta;
  const precio = (r.precio as number | undefined) ?? o.precio;
  if (ofertaNueva && (php.precioOferta === undefined || (nuevoManda && a.precioOferta !== null))) r.precioOferta = a.precioOferta;
  else if (php.precioOferta != null && php.precioOferta >= precio) r.precioOferta = null;
  if (a.oculto) r.oculto = true;
  return r as CambiosPhp;
}

/**
 * El catálogo inicial ya trae las ediciones del dueño hasta el 24-dic-2026. Si después volvió un campo a como
 * estaba, el PHP deja de mencionarlo: aquí se repone el valor de partida, para no quedarse con la edición vieja.
 */
function conRevertidos(tipo: TipoItem, id: string, php: CambiosPhp, o: Omit<Valores, 'oculto'>): CambiosPhp {
  const e = (tipo === 'producto' ? EDICIONES_DUENO.productos : EDICIONES_DUENO.motos)[id];
  const base = (tipo === 'producto' ? PRODUCTOS_SEMILLA : MOTOS_SEMILLA).find((x) => x.id === id);
  if (!e || !base) return php;
  const r = { ...php };
  if (php.nombre === undefined && e.nombre === o.nombre) r.nombre = base.nombre;
  if (php.precio === undefined && e.precio === o.precio) r.precio = base.precio;
  if (!php.descripcion && e.descripcion !== undefined && e.descripcion === o.descripcion) r.descripcion = base.descripcion;
  if (php.precioOferta === undefined && e.precioOferta != null && e.precioOferta === o.precioOferta) r.precioOferta = ('precioOferta' in base && base.precioOferta) || null;
  return r;
}

const pesos = (n: number | null) => (n === null ? 'sin oferta' : `$${n.toLocaleString('es-CL')}`);

/** "precio $20.000 → $10.000, oculto" */
function describirCambio(a: Valores, d: Valores): string {
  const partes: string[] = [];
  if (a.nombre !== d.nombre) partes.push(`nombre "${a.nombre}" → "${d.nombre}"`);
  if (a.precio !== d.precio) partes.push(`precio ${pesos(a.precio)} → ${pesos(d.precio)}`);
  if (a.precioOferta !== d.precioOferta) partes.push(`oferta ${pesos(a.precioOferta)} → ${pesos(d.precioOferta)}`);
  if (a.descripcion !== d.descripcion) partes.push('descripción');
  if (!mismaFoto(a.foto, d.foto)) partes.push('foto');
  if (a.oculto !== d.oculto) partes.push(d.oculto ? 'se oculta' : 'se muestra');
  return partes.join(', ') || 'sin cambios';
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
  { escribir = false, forzar = false, completar = false }: OpcionesMigracion = {},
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

  const r: ResumenMigracion = { modo: probar ? 'prueba' : 'escritura', aplicados: 0, fotos: 0, ocultos: 0, noEncontrados: [], saltados: [], detalle: [], avisos: [], errores: [] };
  const grupos: [TipoItem, Record<string, CambiosPhp> | undefined][] = [['producto', datos.productos], ['moto', datos.motos]];

  for (const [tipo, lista] of grupos) {
    const Modelo = (tipo === 'producto' ? ProductoModel : MotoModel) as typeof ProductoModel;
    for (const [id, c] of Object.entries(lista ?? {})) {
      try {
        const doc = (await Modelo.findOne({ slug: id, eliminadoEn: null })) as ProductoDoc | MotoDoc | null;
        if (!doc) {
          r.noEncontrados.push(`${tipo}:${id}`);
          continue;
        }
        const fechaNueva = doc.editadoEn;
        const nuevoManda = !forzar && editadoDespues(fechaNueva, c.editado);
        if (nuevoManda && !completar) {
          r.saltados.push(`${tipo}:${id} (editado en el panel nuevo el ${fechaNueva!.toISOString()})`);
          continue;
        }
        const antes = valores(doc);
        // La foto se valida y copia solo si es la del PHP; la que ya está en el panel nuevo se deja igual
        const base = originales(doc);
        const php = conRevertidos(tipo, id, c, base);
        const cambios = completar ? combinar(php, antes, base, nuevoManda) : php;
        if (tipo === 'producto' && !nuevoManda && PARTEN_OCULTOS.has(id)) cambios.oculto = c.oculto ?? true;
        const fotoPhp = !!cambios.foto && cambios.foto === c.foto;
        const foto = fotoPhp ? { grande: await copiarFoto(c.foto!.grande), chica: await copiarFoto(c.foto!.chica) } : cambios.foto;
        const edicion: EdicionItem = edicionItemSchema.parse({
          ...(cambios.nombre !== undefined ? { nombre: cambios.nombre } : {}),
          ...(cambios.precio !== undefined ? { precio: cambios.precio } : {}),
          ...(tipo === 'producto' && cambios.precioOferta !== undefined ? { precioOferta: cambios.precioOferta } : {}),
          ...(cambios.descripcion ? { descripcion: cambios.descripcion } : {}),
          ...(foto ? { foto } : {}),
          ...(cambios.oculto ? { oculto: true } : {}),
        });
        // Se aplica primero en memoria: así la prueba muestra lo mismo que se guardaría, con sus errores
        if (tipo === 'producto') aplicarAProducto(doc as ProductoDoc, edicion);
        else aplicarAMoto(doc as MotoDoc, edicion);
        const despues = valores(doc);
        if (!probar) {
          await editarItem(tipo, id, edicion);
          // Se conserva la fecha en que el dueño hizo el cambio (o la del panel nuevo, si es la que manda)
          const fecha = nuevoManda ? fechaNueva : c.editado ? new Date(c.editado) : null;
          if (fecha && !Number.isNaN(fecha.getTime())) await Modelo.updateOne({ slug: id, editadoEn: { $ne: null } }, { $set: { editadoEn: fecha } });
        }
        r.detalle.push(`${tipo}:${id}: ${describirCambio(antes, despues)}`);
        const inicial = (tipo === 'producto' ? EDICIONES_DUENO.productos : EDICIONES_DUENO.motos)[id];
        if (despues.oculto && !c.oculto && inicial?.oculto) r.avisos.push(`${tipo}:${id}: el dueño lo volvió a mostrar, pero aquí sigue oculto (partió oculto o se ocultó después)`);
        // El dueño cambió el precio pero no la oferta que traía el catálogo de muestra
        if (!despues.oculto && c.precio !== undefined && c.precioOferta === undefined && despues.precioOferta !== null && despues.precioOferta < despues.precio / 2) {
          r.avisos.push(`${tipo}:${id}: queda con la oferta de muestra de ${pesos(despues.precioOferta)} y su precio es ${pesos(despues.precio)}`);
        }
        if (fotoPhp) r.fotos++;
        if (c.oculto) r.ocultos++;
        r.aplicados++;
      } catch (e) {
        r.errores.push(`${tipo}:${id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }
  // Restaurado por completo en el PHP (solo si la base partió con las ediciones del dueño): no se deshace solo, porque una lista incompleta borraría precios reales
  const [slugConPrecio] = Object.entries(EDICIONES_DUENO.productos).find(([id, e]) => e.precio !== undefined && e.precio !== PRODUCTOS_SEMILLA.find((p) => p.id === id)?.precio) ?? [];
  const conEdiciones = !!slugConPrecio && !!(await ProductoModel.exists({ slug: slugConPrecio, 'original.precio': EDICIONES_DUENO.productos[slugConPrecio].precio }));
  for (const [tipo, lista, iniciales] of !conEdiciones ? [] : [['producto', datos.productos, EDICIONES_DUENO.productos], ['moto', datos.motos, EDICIONES_DUENO.motos]] as const) {
    for (const id of Object.keys(iniciales)) if (!lista?.[id]) r.avisos.push(`${tipo}:${id}: ya no está en el panel PHP; revisa si el dueño lo restauró`);
  }
  // editarItem ya invalida la caché del catálogo; la fecha corregida con updateOne también cuenta
  if (!probar) invalidarCatalogo();
  return r;
}
