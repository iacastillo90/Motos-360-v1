import { Types } from 'mongoose';

/** Identificador de un movimiento de stock de un pedido: parte con el id del pedido, para encontrarlo desde la marca del producto (ver stock-pedidos.ts). */
export const nuevaOperacion = (pedidoId: unknown) => `${String(pedidoId)}.${new Types.ObjectId()}`;
export const pedidoDe = (op: string) => op.split('.')[0];
