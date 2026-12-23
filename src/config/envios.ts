/**
 * Despacho por región (DEMO).
 * Las tarifas son referenciales para la demostración: CONFIRMAR con el dueño o reemplazar por la
 * cotización del courier (Starken, Chilexpress, Blue Express) cuando exista backend.
 */
import { SITE } from './site';

export interface RegionDespacho {
  nombre: string;
  /** Tarifa base en pesos para un pedido de repuestos o accesorios. */
  tarifa: number;
  /** Días hábiles estimados. */
  dias: string;
}

export const REGION_RM = 'Región Metropolitana';

export const REGIONES: RegionDespacho[] = [
  { nombre: 'Arica y Parinacota', tarifa: 9990, dias: '4 a 6' },
  { nombre: 'Tarapacá', tarifa: 8990, dias: '3 a 5' },
  { nombre: 'Antofagasta', tarifa: 7990, dias: '3 a 5' },
  { nombre: 'Atacama', tarifa: 6990, dias: '2 a 4' },
  { nombre: 'Coquimbo', tarifa: 5990, dias: '2 a 3' },
  { nombre: 'Valparaíso', tarifa: 4990, dias: '1 a 2' },
  { nombre: REGION_RM, tarifa: 3990, dias: '1 a 2' },
  { nombre: "O'Higgins", tarifa: 4990, dias: '1 a 2' },
  { nombre: 'Maule', tarifa: 5490, dias: '2 a 3' },
  { nombre: 'Ñuble', tarifa: 5990, dias: '2 a 3' },
  { nombre: 'Biobío', tarifa: 5990, dias: '2 a 3' },
  { nombre: 'La Araucanía', tarifa: 6490, dias: '2 a 4' },
  { nombre: 'Los Ríos', tarifa: 6990, dias: '3 a 4' },
  { nombre: 'Los Lagos', tarifa: 6990, dias: '3 a 5' },
  { nombre: 'Aysén', tarifa: 11990, dias: '5 a 8' },
  { nombre: 'Magallanes', tarifa: 11990, dias: '5 a 8' },
];

export const regionDespacho = (nombre: string) => REGIONES.find((r) => r.nombre === nombre);

/** Costo del despacho: gratis en la RM sobre el mínimo (si hay uno); en el resto, la tarifa de la región. */
export function costoDespacho(region: string, subtotal: number): number {
  if (region === REGION_RM && SITE.envioGratisMinimo > 0 && subtotal >= SITE.envioGratisMinimo) return 0;
  return regionDespacho(region)?.tarifa ?? 6990;
}
