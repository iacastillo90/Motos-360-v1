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

/* ---------- Datos personales de una persona: entregar y borrar (Ley 19.628 y Ley 21.719) ---------- */

/** Días desde el último cambio de un pedido anulado sin pagar antes de poder anonimizarlo: un pago atrasado todavía puede llegar. */
export const DIAS_ESPERA_ANONIMIZAR = 7;

export const NOMBRE_ANONIMO = 'Datos eliminados';

/** Qué pasa con un registro al borrar los datos: se borra entero, queda sin datos de la persona o no se toca. */
export type AlBorrar = 'borra' | 'anonimiza' | 'conserva';

/** Un pedido, solicitud, chat o testimonio que es (o puede ser) de la persona. */
export interface RegistroPersona {
  /** "pedido:<id>", "solicitud:<id>" o "testimonio:<id>". */
  clave: string;
  titulo: string;
  /** Una línea para reconocerlo: nombre, correo y teléfono que tiene ese registro. */
  resumen: string;
  /** Fecha (ISO). */
  en: string;
  /** Por qué aparece. Un testimonio no guarda correo ni teléfono: solo puede coincidir el nombre. */
  coincide: 'correo' | 'telefono' | 'nombre';
  /** false = puede ser de otra persona (teléfono compartido, mismo nombre): quien atiende lo tiene que confirmar. */
  seguro: boolean;
  alBorrar: AlBorrar;
  /** Por qué se conserva. */
  motivo?: string;
}

export interface DatosPersona {
  /** El correo o el teléfono con que se buscó, normalizado. */
  id: string;
  registros: RegistroPersona[];
}

export interface ResultadoBorradoDatos {
  borrados: number;
  anonimizados: number;
  conservados: number;
}

/** Correo o teléfono de la persona. Un teléfono queda en sus últimos 9 dígitos, como en la lista de clientes. */
const idPersona = z
  .string({ error: 'Escribe un correo o un teléfono' })
  .trim()
  .toLowerCase()
  .max(160)
  .transform((v) => (v.includes('@') ? v : v.replace(/\D/g, '').slice(-9)))
  .refine((v) => (v.includes('@') ? z.string().email().safeParse(v).success : v.length >= 8), 'Escribe un correo o un teléfono completo');

export const buscarPersonaSchema = z.object({ id: idPersona }).strict();

/** Los registros que quien atiende confirmó que son de la persona. */
export const datosPersonaSchema = z
  .object({
    id: idPersona,
    claves: z.array(z.string().regex(/^(pedido|solicitud|testimonio):[a-f0-9]{24}$/, 'Registro no válido')).min(1, 'Elige al menos un registro').max(1000),
  })
  .strict();
export type SeleccionDatosPersona = z.infer<typeof datosPersonaSchema>;
