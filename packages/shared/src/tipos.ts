/**
 * Modelo de datos de Motos 360, el mismo para la tienda y para la API.
 * La API guarda estos objetos en MongoDB y los entrega tal cual a la tienda.
 */
import type { ResumenChat } from './asistente';

/** Id de una familia del catálogo: es su dirección en la tienda (/repuestos). El dueño crea familias en el panel (4.6). */
export type FamiliaId = string;
/** Familias de origen: el inicio, el pie de página y las redirecciones enlazan a ellas, así que no se borran. */
export const FAMILIAS_BASE: readonly FamiliaId[] = ['repuestos', 'lubricantes', 'accesorios'];
/** Direcciones de la tienda y del servidor que una familia nueva no puede ocupar. */
export const RUTAS_RESERVADAS: readonly string[] = [
  'motos', 'producto', 'productos', 'carro', 'checkout', 'pedido', 'admin', 'catalog', 'nosotros', 'quienes-somos', 'contacto', 'mayoristas',
  'terminos', 'privacidad', 'cambios-y-devoluciones', 'testimonio', 'about', 'about-us', 'contact', 'terms', 'terms-of-service', 'legal', 'privacy', 'privacy-policy',
  'api', 'v1', 'assets', 'img', 'brand', 'fonts', 'index', 'spa', '404', 'item',
];

export const TIPOS_MOTO = ['calle', 'deportiva', 'touring', 'enduro', 'custom', 'atv'] as const;
export type TipoMoto = (typeof TIPOS_MOTO)[number];

/** Una entrada de compatibilidad: marca, modelo, cilindrada y rango de años (sin años = todos). */
export interface Compatibilidad {
  marca: string;
  modelo: string;
  /** En cc. Opcional: muchos modelos ya la dicen en el nombre. */
  cilindrada?: number;
  anioDesde?: number;
  anioHasta?: number;
}

/** Todo lo que no es moto. */
export interface Producto {
  /** Slug único; es la URL /producto/<id> y nunca cambia. */
  id: string;
  nombre: string;
  categoria: FamiliaId;
  subcategoria: string;
  precio: number;
  precioOferta?: number;
  marca: string;
  compatibilidad: Compatibilidad[];
  stock: number;
  /**
   * El stock es el del catálogo de muestra y nadie lo ha contado: la tienda dice "Consultar disponibilidad",
   * `stock` llega en 0 y solo se puede cotizar.
   */
  stockPorConfirmar?: true;
  imagen: string;
  imagenSm: string;
  imagenLg: string;
  sku?: string;
  descripcion?: string;
  specs?: { nombre: string; valor: string }[];
  demo: boolean;
}

export interface Moto {
  /** Slug único; es la URL /motos/<id> y nunca cambia. */
  id: string;
  nombre: string;
  tipo: TipoMoto;
  marca: string;
  modelo: string;
  anio: number;
  cilindrada: number;
  potencia: string;
  peso: string;
  freno: string;
  /** Pesos chilenos. 0 = "Precio a consultar". */
  precio: number;
  descripcion: string;
  imagenes: string[];
  imagenPrincipal: string;
  imagenSm: string;
  imagenLg: string;
  demo: boolean;
}

export interface Subcategoria {
  slug: string;
  nombre: string;
}

export interface Familia {
  id: FamiliaId;
  nombre: string;
  /** Ruta de la familia, por ejemplo /repuestos */
  href: string;
  subcategorias: Subcategoria[];
}

/** Respuesta de GET /v1/catalogo: todo lo publicado, en una sola llamada. */
export interface CatalogoPublico {
  familias: Familia[];
  productos: Producto[];
  motos: Moto[];
  /** Fecha ISO del último cambio hecho desde el panel. */
  actualizado: string | null;
}

export type TipoItem = 'producto' | 'moto';

/** Un producto o moto tal como lo ve el panel /admin (incluye los ocultos). */
export interface ItemAdmin {
  tipo: TipoItem;
  id: string;
  nombre: string;
  marca: string;
  /** Repuestos, Lubricantes y fluidos, Accesorios o Motos. */
  grupo: string;
  subgrupo: string;
  precio: number;
  precioOferta?: number;
  descripcion: string;
  imagen: string;
  imagenSm: string;
  /** Ruta pública en la tienda. */
  href: string;
  oculto: boolean;
  /** true si el dueño cambió algo respecto del original. */
  editado: boolean;
  editadoEn: string | null;
  /** Datos de ficha (no se restauran con "Restaurar original"). */
  /** El stock es de muestra: la tienda dice "Consultar disponibilidad" hasta cambiarlo o poner el SKU. Solo lectura. */
  stockPorConfirmar?: true;
  ficha: FichaProducto | FichaMoto;
  /** Valores originales, para mostrar "antes" y poder restaurar. */
  original: {
    nombre: string;
    precio: number;
    precioOferta?: number;
    descripcion: string;
    imagen: string;
    imagenSm: string;
  };
}

/** Datos de catálogo de un producto que el panel edita directo (sin "original"). */
export interface FichaProducto {
  categoria: FamiliaId;
  subcategoria: string;
  marca: string;
  stock: number;
  /** Alerta de stock bajo cuando el stock llega a este número (0 = sin alerta). */
  stockMinimo: number;
  sku?: string;
  /**
   * true = "manual": la sincronización con el sistema de inventario del local (tarea 2.5) no toca
   * su precio ni su stock; se manejan solo desde el panel.
   */
  manual: boolean;
  compatibilidad: Compatibilidad[];
  specs: { nombre: string; valor: string }[];
}

/** Ficha técnica de una moto que el panel edita directo. */
export interface FichaMoto {
  tipo: TipoMoto;
  marca: string;
  modelo: string;
  anio: number;
  cilindrada: number;
  potencia: string;
  peso: string;
  freno: string;
  /** Fotos extra de la galería (la primera es la principal y se cambia con "foto"). */
  galeria: string[];
}

/** Foto subida desde el panel, en los dos tamaños que usa la tienda. */
export interface FotoSubida {
  /** 1200 px, para la ficha. */
  grande: string;
  /** 480 px, para las tarjetas. */
  chica: string;
}

/** Solicitudes que llegan desde los formularios del sitio y las conversaciones del asistente ("chat"). */
export const TIPOS_SOLICITUD = ['contacto', 'mayorista', 'reserva-moto', 'newsletter', 'chat'] as const;
export type TipoSolicitud = (typeof TIPOS_SOLICITUD)[number];

export const ESTADOS_SOLICITUD = ['nueva', 'en-proceso', 'cerrada'] as const;
export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[number];

export interface Solicitud {
  id: string;
  /** Número visible para el cliente, por ejemplo C-2612-0042. */
  numero: string;
  tipo: TipoSolicitud;
  estado: EstadoSolicitud;
  titulo: string;
  nombre: string;
  email: string;
  telefono?: string;
  /** Datos del formulario, como pares etiqueta → valor. */
  datos: Record<string, string>;
  creadaEn: string;
  /** Fecha en que se archivó: sale de la lista y de los conteos, pero no se borra. */
  archivadaEn?: string;
  nota?: string;
  /** Solo las de tipo "chat": puntaje, etiqueta y conversación. */
  chat?: ResumenChat;
}

/** Respuesta común de error de la API. */
export interface ErrorRespuesta {
  error: string;
  /** Detalle por campo cuando falla la validación. */
  campos?: Record<string, string>;
}
