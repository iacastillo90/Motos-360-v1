/** Carga de motos compatibles en grupo (tarea 2.3): propuestas a partir del nombre, y agregar o quitar una moto en muchos productos. */
import { MAX_COMPATIBLES, mismaCompatibilidad, mismaMoto, type CompatibilidadGrupo, type ResultadoCompatibilidad, type SugerenciaMoto } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { invalidarCatalogo } from './cache-publica';
import { aCompatibilidad, ProductoModel } from './producto.model';
import { motosEnNombre } from './sugerencias-moto';

const vigentes = { eliminadoEn: null };

/** Lo que falta por confirmar: si el producto ya tiene esa marca y modelo, no se vuelve a proponer. */
export async function sugerirMotos(): Promise<SugerenciaMoto[]> {
  const productos = await ProductoModel.find(vigentes).sort({ orden: 1 }).select('slug nombre compatibilidad').lean();
  return productos.flatMap((p) => {
    const actuales = aCompatibilidad(p.compatibilidad);
    return motosEnNombre(p.nombre)
      .filter((s) => !actuales.some((c) => mismaMoto(c, s.moto)))
      .map((s) => ({ id: p.slug, ...s }));
  });
}

/** Agrega o quita una moto exacta (mismos años y cilindrada). No toca las demás motos de cada producto. */
export async function cambiarEnGrupo({ accion, moto, productos }: CompatibilidadGrupo): Promise<ResultadoCompatibilidad> {
  const docs = await ProductoModel.find({ slug: { $in: productos }, ...vigentes }).select('slug nombre compatibilidad').lean();
  if (docs.length !== new Set(productos).size) throw new ErrorHttp(409, 'Alguno de los productos ya no existe. Recarga la página e intenta de nuevo.');
  const tiene = (d: (typeof docs)[number]) => aCompatibilidad(d.compatibilidad).some((c) => mismaCompatibilidad(c, moto));
  const cambian = docs.filter((d) => tiene(d) === (accion === 'quitar'));
  if (accion === 'agregar') {
    const lleno = cambian.find((d) => (d.compatibilidad?.length ?? 0) >= MAX_COMPATIBLES);
    if (lleno) throw new ErrorHttp(400, `"${lleno.nombre}" ya tiene el máximo de ${MAX_COMPATIBLES} motos`);
  }
  if (cambian.length) {
    // $push y $pull tocan solo esa moto: si alguien edita la ficha en este instante, no se pisan sus otras motos
    const iguales = cambian.flatMap((d) => (d.compatibilidad ?? []).filter((c) => mismaCompatibilidad(aCompatibilidad([c])[0], moto)));
    await ProductoModel.updateMany(
      { slug: { $in: cambian.map((d) => d.slug) }, ...vigentes },
      accion === 'agregar'
        ? { $push: { compatibilidad: moto } }
        : {
            $pull: {
              compatibilidad: {
                marca: { $in: iguales.map((c) => c.marca) },
                modelo: { $in: iguales.map((c) => c.modelo) },
                cilindrada: moto.cilindrada ?? null,
                anioDesde: moto.anioDesde ?? null,
                anioHasta: moto.anioHasta ?? null,
              },
            },
          },
    );
    invalidarCatalogo();
  }
  return { cambiados: cambian.map((d) => d.slug) };
}
