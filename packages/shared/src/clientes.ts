/**
 * Clientes del panel (tarea 4.4). No se guardan aparte: la lista se arma con los pedidos y las solicitudes,
 * así que borrar una solicitud (4.8) también saca sus datos de aquí.
 */
import { z } from 'zod';

/** De dónde salió cada cliente. "compra" = tiene un pedido pagado; "pedido" = dejó un pedido, pero sin compra vigente. */
export const ORIGENES_CLIENTE = ['compra', 'pedido', 'contacto', 'reserva-moto', 'mayorista', 'newsletter', 'chat'] as const;
export type OrigenCliente = (typeof ORIGENES_CLIENTE)[number];

export const NOMBRE_ORIGEN_CLIENTE: Record<OrigenCliente, string> = {
  compra: 'Compró',
  pedido: 'Pedido sin compra',
  contacto: 'Contacto',
  'reserva-moto': 'Reserva de moto',
  mayorista: 'Mayorista',
  newsletter: 'Newsletter',
  chat: 'Chat',
};

export interface Cliente {
  /** Correo o, si no dejó, su teléfono: identifica al cliente en la lista. */
  id: string;
  nombre: string;
  email: string;
  telefono: string;
  origenes: OrigenCliente[];
  /** Pedidos pagados que siguen vigentes (sin anular ni devolver). */
  compras: number;
  /** Suma de esas compras en pesos, menos lo reembolsado en parte. */
  totalComprado: number;
  /** Último pedido o solicitud (ISO). */
  ultimoContacto: string;
}

export interface PaginaClientes {
  total: number;
  pagina: number;
  paginas: number;
  clientes: Cliente[];
}

export const filtroClientesSchema = z.object({
  q: z.string().trim().max(80).optional(),
  origen: z.enum(ORIGENES_CLIENTE).optional(),
});
export type FiltroClientes = z.infer<typeof filtroClientesSchema>;
