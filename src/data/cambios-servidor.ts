/**
 * Cambios que el dueño hizo desde el panel /admin y que viven en el servidor (Hostinger + PHP).
 *
 * La tienda descarga /api/cambios.php al abrir y los aplica sobre el catálogo del repo
 * (src/data/catalogo.json y src/data/motos-data.ts). Si la API no responde (por ejemplo en
 * `npm run dev` sin PHP), se muestra el catálogo del repo tal cual.
 */
import type { Moto, Producto } from './types';

export interface FotoSubida {
  /** 1200 px, para la ficha. */
  grande: string;
  /** 480 px, para las tarjetas. */
  chica: string;
}

/** Lo que se puede cambiar de un producto o moto ya publicado. */
export interface CambiosItem {
  /** Título que ve el cliente en el catálogo y la ficha. */
  nombre?: string;
  precio?: number;
  /** Solo productos. null = sin oferta. */
  precioOferta?: number | null;
  descripcion?: string;
  foto?: FotoSubida;
  /** false muestra un producto que viene oculto en el catálogo del repo. */
  oculto?: boolean;
  editado?: string;
}

export interface CambiosCatalogo {
  productos: Record<string, CambiosItem>;
  motos: Record<string, CambiosItem>;
  actualizado?: string | null;
}

export const URL_CAMBIOS = '/api/cambios.php';

let cambios: CambiosCatalogo = { productos: {}, motos: {} };

export const cambiosActuales = () => cambios;

const esObjeto = (v: unknown): v is Record<string, CambiosItem> => !!v && typeof v === 'object' && !Array.isArray(v);

export function fijarCambios(datos: Partial<CambiosCatalogo>) {
  cambios = {
    productos: esObjeto(datos.productos) ? datos.productos : {},
    motos: esObjeto(datos.motos) ? datos.motos : {},
    actualizado: datos.actualizado ?? null,
  };
}

/** Descarga los cambios del servidor. Nunca falla: sin respuesta, deja el catálogo como está. */
export async function cargarCambios(msMaximo = 2500): Promise<boolean> {
  if (typeof fetch === 'undefined') return false;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), msMaximo);
  try {
    const r = await fetch(URL_CAMBIOS, { cache: 'no-store', signal: ctrl.signal });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return false;
    fijarCambios(await r.json());
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

const fotoValida = (f?: FotoSubida) => !!f && typeof f.grande === 'string' && typeof f.chica === 'string';
const tituloValido = (s: unknown): s is string => typeof s === 'string' && s.trim().length >= 3;
const precioValido = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

export function aplicarAProducto(p: Producto, c?: CambiosItem): Producto | null {
  // Lo que el dueño decidió en el panel manda sobre el estado del repo.
  if (c?.oculto ?? p.oculto) return null;
  if (!c) return p;
  const precio = precioValido(c.precio) ? c.precio : p.precio;
  let precioOferta = p.precioOferta;
  if (c.precioOferta === null) precioOferta = undefined;
  else if (precioValido(c.precioOferta)) precioOferta = c.precioOferta;
  if (precioOferta !== undefined && precioOferta >= precio) precioOferta = undefined;
  const r: Producto = { ...p, precio, precioOferta };
  if (tituloValido(c.nombre)) r.nombre = c.nombre.trim();
  if (typeof c.descripcion === 'string' && c.descripcion.trim()) r.descripcion = c.descripcion.trim();
  if (fotoValida(c.foto)) {
    r.imagen = c.foto!.grande;
    r.imagenLg = c.foto!.grande;
    r.imagenSm = c.foto!.chica;
  }
  return r;
}

export function aplicarAMoto(m: Moto, c?: CambiosItem): Moto | null {
  if (!c) return m;
  if (c.oculto) return null;
  const r: Moto = { ...m, precio: precioValido(c.precio) ? c.precio : m.precio };
  if (tituloValido(c.nombre)) r.nombre = c.nombre.trim();
  if (typeof c.descripcion === 'string' && c.descripcion.trim()) r.descripcion = c.descripcion.trim();
  if (fotoValida(c.foto)) {
    r.imagenPrincipal = c.foto!.grande;
    r.imagenLg = c.foto!.grande;
    r.imagenSm = c.foto!.chica;
    // La foto nueva pasa a ser la primera de la galería; las demás se mantienen.
    r.imagenes = [c.foto!.grande, ...m.imagenes.slice(1)];
  }
  return r;
}

/** Aplica los cambios del servidor sobre el catálogo base. */
export function aplicarCambios(baseProductos: Producto[], baseMotos: Moto[], c: CambiosCatalogo = cambios) {
  return {
    productos: baseProductos.map((p) => aplicarAProducto(p, c.productos[p.id])).filter((p): p is Producto => !!p),
    motos: baseMotos.map((m) => aplicarAMoto(m, c.motos[m.id])).filter((m): m is Moto => !!m),
  };
}
