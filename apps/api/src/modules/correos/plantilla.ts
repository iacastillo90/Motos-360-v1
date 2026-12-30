import type { CorreoArmado } from './diseno';
import type { DatosTienda } from './tienda';

/**
 * Una plantilla de correo: recibe sus datos y los de la tienda, y devuelve asunto, HTML y texto.
 * `ejemplo` da datos de muestra para la vista previa en desarrollo y para las pruebas.
 */
export interface Plantilla<D> {
  /** Para qué es y cuándo sale (se ve en la vista previa). */
  descripcion: string;
  /** A quién le llega: el cliente o la tienda. */
  para: 'cliente' | 'tienda';
  armar(datos: D, tienda: DatosTienda): CorreoArmado;
  ejemplo(): D;
}

/** Ayuda a TypeScript a deducir el tipo de los datos de la plantilla. */
export const definirPlantilla = <D>(p: Plantilla<D>) => p;
