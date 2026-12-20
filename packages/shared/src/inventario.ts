/**
 * Inventario con movimientos (tarea 4.2): cada cambio de stock queda anotado con su tipo, cantidad,
 * motivo, quién lo hizo y cuándo. El stock nunca queda negativo (lo asegura la API).
 */
import { z } from 'zod';
import { limpiarTexto } from './validacion';

export const TIPOS_MOVIMIENTO = ['entrada', 'merma', 'ajuste', 'venta', 'devolucion'] as const;
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];

/** Los que se registran a mano en el panel (permiso inventario.movimientos). Venta y devolución los anota la API. */
export const TIPOS_MOVIMIENTO_MANUAL = ['entrada', 'merma', 'ajuste'] as const;
export type TipoMovimientoManual = (typeof TIPOS_MOVIMIENTO_MANUAL)[number];

export const NOMBRE_TIPO_MOVIMIENTO: Record<TipoMovimiento, string> = {
  entrada: 'Entrada',
  merma: 'Merma',
  ajuste: 'Ajuste',
  venta: 'Venta',
  devolucion: 'Devolución',
};

/** Motivo que se anota cuando el stock se cambia escribiendo el número en la ficha del producto. */
export const MOTIVO_AJUSTE_FICHA = 'Editado en la ficha del producto';

/** Motivo de la primera entrada de un producto creado en el panel con stock. */
export const MOTIVO_STOCK_INICIAL = 'Stock inicial al crear el producto';

export const MAX_STOCK = 1_000_000;

const motivo = z
  .string({ error: 'Escribe el motivo' })
  .transform(limpiarTexto)
  .pipe(z.string().min(3, 'Escribe el motivo (al menos 3 letras)').max(200, 'El motivo es muy largo (máximo 200 caracteres)'));

const unidades = z
  .number({ error: 'La cantidad debe ser un número' })
  .int('La cantidad debe ser un número entero')
  .min(1, 'La cantidad debe ser mayor que 0')
  .max(MAX_STOCK);

/**
 * Movimiento manual desde el panel:
 * - entrada y merma: cantidad positiva (la merma resta).
 * - ajuste: cantidad con signo (+3 suma, -2 resta), por ejemplo después de contar el inventario.
 */
export const movimientoManualSchema = z.discriminatedUnion(
  'tipo',
  [
    z.object({ tipo: z.literal('entrada'), cantidad: unidades, motivo }).strict(),
    z.object({ tipo: z.literal('merma'), cantidad: unidades, motivo }).strict(),
    z
      .object({
        tipo: z.literal('ajuste'),
        cantidad: z
          .number({ error: 'La cantidad debe ser un número' })
          .int('La cantidad debe ser un número entero')
          .min(-MAX_STOCK)
          .max(MAX_STOCK)
          .refine((n) => n !== 0, 'El ajuste no puede ser 0'),
        motivo,
      })
      .strict(),
  ],
  { error: 'Elige entrada, merma o ajuste' },
);
export type MovimientoManual = z.infer<typeof movimientoManualSchema>;

/** Movimiento tal como lo muestra el panel. */
export interface MovimientoInventario {
  id: string;
  /** Slug del producto. */
  producto: string;
  tipo: TipoMovimiento;
  /** Con signo: positivo suma stock, negativo resta. */
  cantidad: number;
  stockAntes: number;
  stockDespues: number;
  motivo?: string;
  /** Correo de quien lo hizo, "cliente" (compra en línea) o "sistema" (pedido vencido, etc.). */
  quien: string;
  /** Número del pedido, en ventas y devoluciones. */
  pedido?: string;
  en: string;
}

export interface PaginaMovimientos {
  movimientos: MovimientoInventario[];
  total: number;
  pagina: number;
  paginas: number;
}

/** Producto con stock igual o bajo su mínimo (lista de alerta y dashboard). */
export interface ProductoStockBajo {
  id: string;
  nombre: string;
  sku?: string;
  stock: number;
  stockMinimo: number;
  oculto: boolean;
}

/** true si el producto tiene un mínimo definido y el stock llegó a él. */
export const stockBajo = (stock: number, stockMinimo: number | undefined) => (stockMinimo ?? 0) > 0 && stock <= (stockMinimo ?? 0);
