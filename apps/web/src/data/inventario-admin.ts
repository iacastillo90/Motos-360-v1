/**
 * Puente entre el panel de administración (demo) y la tienda.
 *
 * El panel guarda el inventario en el navegador (localStorage, clave CLAVE_INVENTARIO_ADMIN).
 * La tienda lee ese inventario al cargar y cada vez que el panel guarda un cambio,
 * así lo que el dueño edita (nombre, precio, fotos, unidades, descripción, publicar u ocultar)
 * se ve en el sitio sin backend.
 *
 * Cuando exista un backend (fase 5), este archivo se reemplaza por la lectura de la base de datos.
 */
import type { Compatibilidad, FamiliaId, Moto, Producto } from './types';

export const CLAVE_INVENTARIO_ADMIN = 'motos360_admin_productos';
/**
 * Marca de versión del inventario del panel. Si un navegador tiene datos de una versión anterior
 * de la demo, la tienda los ignora hasta que el panel los regenere.
 */
export const CLAVE_INVENTARIO_VERSION = 'motos360_admin_initialized_v2';
/** Evento que dispara el panel al guardar, para que la tienda se actualice sin recargar. */
export const EVENTO_INVENTARIO = 'motos360:inventario';

const FAMILIAS: FamiliaId[] = ['repuestos', 'lubricantes', 'accesorios'];
const TIPOS_MOTO: Moto['tipo'][] = ['calle', 'deportiva', 'touring', 'enduro', 'custom', 'atv'];

/** Lo mínimo que la tienda necesita del producto que guarda el panel. */
interface ProductoGuardado {
  id: string;
  sku?: string;
  nombre: string;
  categoria: string;
  subcategoria: string;
  marca: string;
  descripcion?: string;
  descripcionCorta?: string;
  precio: number;
  precioOferta?: number | null;
  stock: number;
  estado?: 'borrador' | 'publicado' | 'archivado';
  imagenes?: { url: string; orden: number; esPrincipal: boolean }[];
  compatibilidad?: { marca: string; modelo: string; anios?: number[] }[];
  fichaTecnica?: { cilindrada?: number; potencia?: string; peso?: string; frenos?: string; tipo?: string };
}

export function leerInventarioAdmin(): ProductoGuardado[] | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    if (!localStorage.getItem(CLAVE_INVENTARIO_VERSION)) return null;
    const raw = localStorage.getItem(CLAVE_INVENTARIO_ADMIN);
    if (!raw) return null;
    const lista = JSON.parse(raw);
    return Array.isArray(lista) ? (lista as ProductoGuardado[]) : null;
  } catch {
    return null;
  }
}

/** Quita etiquetas HTML y espacios de más: la tienda muestra la descripción como texto. */
export const textoPlano = (html = '') =>
  html.replace(/<\/(p|li|h\d)>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

const fotosOrdenadas = (g: ProductoGuardado) =>
  [...(g.imagenes ?? [])].sort((a, b) => Number(b.esPrincipal) - Number(a.esPrincipal) || a.orden - b.orden).map((i) => i.url);

const compatibilidad = (g: ProductoGuardado): Compatibilidad[] =>
  (g.compatibilidad ?? [])
    .filter((c) => c.marca && c.modelo && c.marca !== 'Universal')
    .map((c) => {
      const anios = (c.anios ?? []).filter(Number.isFinite);
      return anios.length
        ? { marca: c.marca, modelo: c.modelo, anioDesde: Math.min(...anios), anioHasta: Math.max(...anios) }
        : { marca: c.marca, modelo: c.modelo };
    });

function aProducto(g: ProductoGuardado, base?: Producto): Producto {
  const fotos = fotosOrdenadas(g);
  const principal = fotos[0];
  // Si la foto principal es la original, se mantienen sus tres tamaños; si el dueño subió otra, se usa esa.
  const fotoOriginal = !principal || (base && [base.imagen, base.imagenSm, base.imagenLg].includes(principal));
  const oferta = g.precioOferta && g.precioOferta > 0 && g.precioOferta < g.precio ? g.precioOferta : undefined;
  return {
    ...(base ?? { demo: true, specs: undefined }),
    id: g.id,
    sku: g.sku ?? base?.sku,
    nombre: g.nombre,
    categoria: g.categoria as FamiliaId,
    subcategoria: g.subcategoria,
    marca: g.marca || 'Genérico',
    precio: g.precio,
    precioOferta: oferta,
    stock: Math.max(0, Math.floor(g.stock || 0)),
    descripcion: textoPlano(g.descripcion) || textoPlano(g.descripcionCorta) || base?.descripcion,
    compatibilidad: compatibilidad(g),
    imagen: fotoOriginal && base ? base.imagen : principal ?? '/img/placeholder.webp',
    imagenSm: fotoOriginal && base ? base.imagenSm : principal ?? '/img/placeholder.webp',
    imagenLg: fotoOriginal && base ? base.imagenLg : principal ?? '/img/placeholder.webp',
    demo: base?.demo ?? true,
  };
}

function aMoto(g: ProductoGuardado, base?: Moto): Moto {
  const fotos = fotosOrdenadas(g);
  const ft = g.fichaTecnica ?? {};
  const tipo = (TIPOS_MOTO as string[]).includes(g.subcategoria) ? (g.subcategoria as Moto['tipo']) : base?.tipo ?? 'calle';
  const principal = fotos[0];
  const fotoOriginal = !principal || (base && [base.imagenPrincipal, base.imagenSm, base.imagenLg].includes(principal));
  const modelo = g.nombre.replace(new RegExp(`^${g.marca}\\s+`, 'i'), '').trim() || g.nombre;
  return {
    id: g.id,
    nombre: g.nombre,
    tipo,
    marca: g.marca,
    modelo: base?.modelo ?? modelo,
    anio: base?.anio ?? new Date().getFullYear(),
    cilindrada: ft.cilindrada ?? base?.cilindrada ?? 0,
    potencia: ft.potencia ?? base?.potencia ?? '',
    peso: ft.peso ?? base?.peso ?? '',
    freno: ft.frenos ?? base?.freno ?? '',
    precio: g.precio || 0,
    descripcion: textoPlano(g.descripcion) || base?.descripcion || '',
    imagenes: fotoOriginal && base ? base.imagenes : fotos,
    imagenPrincipal: fotoOriginal && base ? base.imagenPrincipal : principal ?? '/img/placeholder.webp',
    imagenSm: fotoOriginal && base ? base.imagenSm : principal ?? '/img/placeholder.webp',
    imagenLg: fotoOriginal && base ? base.imagenLg : principal ?? '/img/placeholder.webp',
    demo: base?.demo ?? true,
  };
}

/**
 * Combina el catálogo del repo con lo que guardó el panel.
 * Sin datos del panel, devuelve el catálogo tal cual.
 * Con datos del panel, el panel manda: lo borrado o no publicado no se muestra y lo nuevo se agrega.
 */
export function aplicarInventarioAdmin(baseProductos: Producto[], baseMotos: Moto[]) {
  const guardado = leerInventarioAdmin();
  if (!guardado) return { productos: [...baseProductos], motos: [...baseMotos] };

  const visibles = guardado.filter((g) => (g.estado ?? 'publicado') === 'publicado' && g.nombre);
  const porId = new Map(visibles.map((g) => [g.id, g]));
  const idsBase = new Set([...baseProductos.map((p) => p.id), ...baseMotos.map((m) => m.id)]);

  const productos: Producto[] = [];
  for (const p of baseProductos) {
    const g = porId.get(p.id);
    if (g && FAMILIAS.includes(g.categoria as FamiliaId)) productos.push(aProducto(g, p));
  }
  const motos: Moto[] = [];
  for (const m of baseMotos) {
    const g = porId.get(m.id);
    if (g && g.categoria === 'motos') motos.push(aMoto(g, m));
  }
  // Productos y motos creados en el panel: aparecen primero, como novedades.
  const nuevos = visibles.filter((g) => !idsBase.has(g.id));
  productos.unshift(...nuevos.filter((g) => FAMILIAS.includes(g.categoria as FamiliaId)).map((g) => aProducto(g)));
  motos.unshift(...nuevos.filter((g) => g.categoria === 'motos').map((g) => aMoto(g)));
  return { productos, motos };
}
