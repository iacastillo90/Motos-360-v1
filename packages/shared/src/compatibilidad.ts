/**
 * Regla de compatibilidad de un producto con una moto (marca, modelo y año).
 * La usa la API (asistente y, más adelante, el filtro ?moto= del catálogo); es la misma regla
 * que hoy aplica la tienda en apps/web/src/data/catalogo.ts.
 */
import type { Compatibilidad, Producto } from './tipos';

/** Moto que busca el cliente: la marca siempre; modelo y año si los dio. */
export interface MotoBuscada {
  marca: string;
  modelo?: string;
  anio?: number;
}

export const coincideCompatibilidad = (c: Compatibilidad, m: MotoBuscada) =>
  c.marca.toLowerCase() === m.marca.toLowerCase() &&
  (!m.modelo || c.modelo.toLowerCase() === m.modelo.toLowerCase()) &&
  (!m.anio || ((c.anioDesde ?? -Infinity) <= m.anio && m.anio <= (c.anioHasta ?? Infinity)));

/** El producto tiene cargada al menos una moto compatible. */
export const tieneCompatibilidad = (p: Pick<Producto, 'compatibilidad'>) => p.compatibilidad.length > 0;

export const compatibleCon = (p: Pick<Producto, 'compatibilidad'>, m: MotoBuscada) => p.compatibilidad.some((c) => coincideCompatibilidad(c, m));

export const textoMoto = (m: MotoBuscada) => [m.marca, m.modelo, m.anio].filter(Boolean).join(' ');
