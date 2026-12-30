/** Limpieza de fotos sin uso (tarea 4.7): lo que responde la API y lo que manda el panel. */
import { z } from 'zod';

/** Días que una foto recién subida (o recién asignada) queda fuera de la limpieza, aunque nada la use. */
export const DIAS_GRACIA_FOTOS = 7;
/** Cuántas fotos se muestran y se pueden borrar de una vez. */
export const MAX_FOTOS_LIMPIEZA = 200;

export interface FotoSinUso {
  /** Nombre base de la foto: identifica juntos sus dos tamaños. */
  id: string;
  grande: string;
  chica: string;
  /** Lo que ocupan sus dos tamaños. */
  bytes: number;
  subidaEn: string;
  subidaPor?: string;
}

export interface FotosSinUso {
  /** Las más antiguas primero, hasta MAX_FOTOS_LIMPIEZA. */
  fotos: FotoSinUso[];
  /** Todas las que están sin uso, aunque no quepan en `fotos`. */
  total: number;
  bytes: number;
  enUso: number;
  /** Sin uso, pero subidas o asignadas hace menos de DIAS_GRACIA_FOTOS. */
  recientes: number;
}

export interface ResultadoLimpiezaFotos {
  borradas: number;
  bytes: number;
  /** Pedidas que se conservaron (se empezaron a usar, son recientes, ya no estaban o falló el borrado). */
  conservadas: number;
}

/** El panel manda exactamente las fotos que la persona vio y confirmó. */
export const borrarFotosSchema = z
  .object({
    ids: z.array(z.string().regex(/^[a-f0-9]{24}$/, 'Foto no válida')).min(1, 'Elige al menos una foto').max(MAX_FOTOS_LIMPIEZA, `Se pueden borrar hasta ${MAX_FOTOS_LIMPIEZA} fotos a la vez`),
  })
  .strict();
