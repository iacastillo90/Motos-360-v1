/** Ayudas para la lista de productos y motos del panel (los datos vienen de GET /v1/admin/items). */
import type { ItemAdmin } from '@motos360/shared';

export type { ItemAdmin };

export const gruposDe = (items: ItemAdmin[]) => ['Todos', ...Array.from(new Set(items.map((i) => i.grupo)))];

export const buscarItem = (items: ItemAdmin[], tipo: string | undefined, id: string | undefined) =>
  items.find((i) => i.tipo === tipo && i.id === id);

/** Para buscar sin tildes ni mayúsculas. */
export const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
