/**
 * Roles y permisos del panel /admin, en un solo lugar.
 *
 * La API revisa estos permisos en cada ruta del panel (exigirPermiso) y el panel los usa para
 * ocultar lo que la persona no puede hacer. Para cambiar qué puede hacer un rol se edita solo
 * PERMISOS_POR_ROL: las rutas piden un permiso, nunca un rol. Ver docs/PANEL.md.
 */
import { z } from 'zod';

export const ROLES = ['dueno', 'vendedor'] as const;
export type Rol = (typeof ROLES)[number];

export const NOMBRE_ROL: Record<Rol, string> = {
  dueno: 'Dueño',
  vendedor: 'Vendedor',
};

/** Cada permiso, con lo que deja hacer (se muestra en el panel y en la documentación). */
export const PERMISOS = {
  'catalogo.ver': 'Ver productos, motos, precios, stock, historial de inventario y stock bajo',
  'catalogo.editar': 'Crear, editar, ocultar y borrar productos y motos (precios, ofertas, fotos, ficha y stock) y editar categorías',
  'fotos.limpiar': 'Ver las fotos subidas que nada usa y borrarlas definitivamente',
  'sitio.editar': 'Editar el contenido del sitio (textos, contacto, despacho, venta en línea, legales)',
  'testimonios.gestionar': 'Revisar los testimonios que dejan los clientes: aprobarlos para la portada, rechazarlos o borrarlos',
  'pedidos.ver': 'Ver los pedidos',
  'pedidos.gestionar': 'Preparar, despachar con seguimiento, marcar como entregado, anotar pedidos y registrar su boleta o factura',
  'pedidos.cotizar': 'Cotizar el despacho de los pedidos por cotizar (costo, forma de envío y nota) y copiar el enlace de pago',
  'pedidos.anular': 'Anular pedidos (devuelve el stock; si estaba pagado, con su nota de crédito; el pago se devuelve en Mercado Pago)',
  'solicitudes.gestionar': 'Ver y atender las solicitudes de los formularios y las conversaciones del asistente, y marcar las preguntas que el asistente no supo responder',
  'solicitudes.borrar': 'Borrar definitivamente una solicitud de los formularios (spam o a pedido de la persona)',
  'inventario.movimientos': 'Registrar entradas, mermas y ajustes de inventario',
  'inventario.sincronizar': 'Ver y lanzar la sincronización con el sistema de inventario del local',
  'usuarios.gestionar': 'Crear usuarios, cambiar su rol y desactivarlos',
  'auditoria.ver': 'Ver el registro de cambios',
  'estadisticas.ver': 'Ver las estadísticas de la tienda (visitas, productos, ventas, asistente y zonas) y descargarlas a Excel; los montos en pesos los ve solo quien puede anular pedidos',
  'clientes.ver': 'Ver la lista de clientes con sus datos de contacto y sus compras, y descargarla a Excel',
  'clientes.datos': 'Entregar a una persona los datos que la tienda guarda de ella, y borrarlos o anonimizarlos cuando lo pide',
  'asistente.configurar': 'Encender o apagar el asistente de la tienda, editar sus preguntas frecuentes, sinónimos, puntaje y aviso de privacidad, y convertir las preguntas sin respuesta',
} as const satisfies Record<string, string>;

export type Permiso = keyof typeof PERMISOS;
export const LISTA_PERMISOS = Object.keys(PERMISOS) as Permiso[];

/**
 * Qué puede hacer cada rol. Es la única lista que hay que tocar para cambiar un permiso.
 * Decisiones del dueño (ver docs/PANEL.md): anular pedidos, borrar solicitudes, entregar o borrar los datos de una persona, borrar fotos sin uso, aprobar testimonios, los movimientos de
 * inventario, la sincronización con el sistema del local y la configuración del asistente quedan
 * solo para el dueño. Las conversaciones del asistente son solicitudes de tipo "chat": las ven
 * ambos roles con solicitudes.gestionar.
 */
export const PERMISOS_POR_ROL: Record<Rol, readonly Permiso[]> = {
  dueno: LISTA_PERMISOS,
  vendedor: ['catalogo.ver', 'pedidos.ver', 'pedidos.gestionar', 'pedidos.cotizar', 'solicitudes.gestionar', 'estadisticas.ver'],
};

export const tienePermiso = (rol: Rol, permiso: Permiso) => PERMISOS_POR_ROL[rol].includes(permiso);
export const permisosDe = (rol: Rol): Permiso[] => [...PERMISOS_POR_ROL[rol]];

/**
 * Rol guardado en la base → rol del panel. Los usuarios creados antes de los roles tienen
 * rol "admin" (o ninguno) y son el dueño. Cualquier otro valor queda con el rol más acotado.
 */
export function rolDe(valor: unknown): Rol {
  if (valor === 'dueno' || valor === 'admin' || valor === undefined || valor === null) return 'dueno';
  return 'vendedor';
}

/* ---------- Validación (cuenta, recuperación de clave y usuarios) ---------- */

export const MIN_LARGO_CLAVE = 10;
export const claveSchema = z
  .string()
  .min(MIN_LARGO_CLAVE, `La clave debe tener al menos ${MIN_LARGO_CLAVE} caracteres`)
  .max(200, 'La clave es demasiado larga');

const emailUsuario = z.string().trim().toLowerCase().email('Escribe un correo válido').max(160);
const nombreUsuario = z.string().trim().max(80, 'El nombre es demasiado largo');

export const cambioClaveSchema = z
  .object({
    actual: z.string().min(1, 'Escribe tu clave actual').max(200),
    nueva: claveSchema,
  })
  .strict()
  .refine((c) => c.actual !== c.nueva, { path: ['nueva'], message: 'La clave nueva debe ser distinta de la actual' });
export type CambioClave = z.infer<typeof cambioClaveSchema>;

export const recuperarClaveSchema = z.object({ email: emailUsuario }).strict();

export const restablecerClaveSchema = z
  .object({
    token: z.string().trim().regex(/^[A-Za-z0-9_-]{20,200}$/, 'El enlace no es válido o ya venció'),
    clave: claveSchema,
  })
  .strict();

export const nuevoUsuarioSchema = z
  .object({
    email: emailUsuario,
    nombre: nombreUsuario.default(''),
    rol: z.enum(ROLES, 'Elige un rol'),
    clave: claveSchema,
  })
  .strict();
export type NuevoUsuario = z.infer<typeof nuevoUsuarioSchema>;

export const cambioUsuarioSchema = z
  .object({
    nombre: nombreUsuario.optional(),
    rol: z.enum(ROLES, 'Elige un rol').optional(),
    activo: z.boolean().optional(),
  })
  .strict()
  .refine((c) => c.nombre !== undefined || c.rol !== undefined || c.activo !== undefined, 'No hay cambios');
export type CambioUsuario = z.infer<typeof cambioUsuarioSchema>;

/** Usuario del panel tal como lo ve la gestión de usuarios (nunca lleva la clave). */
export interface UsuarioPanel {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
  activo: boolean;
  ultimoIngreso: string | null;
  creadoEn: string | null;
}

/* ---------- Registro de cambios ---------- */

export const ENTIDADES_AUDITORIA = ['producto', 'moto', 'familia', 'foto', 'sitio', 'pedido', 'solicitud', 'usuario', 'asistente', 'cliente', 'testimonio'] as const;
export type EntidadAuditoria = (typeof ENTIDADES_AUDITORIA)[number];

export interface CambioRegistrado {
  id: string;
  /** Correo de quien hizo el cambio. */
  quien: string;
  accion: string;
  entidad: EntidadAuditoria;
  entidadId: string;
  detalle?: Record<string, string | number | boolean | null>;
  en: string;
}
