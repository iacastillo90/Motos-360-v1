/** Familias de producto que se venden en el catálogo (las motos van aparte). */
export type FamiliaId = 'repuestos' | 'lubricantes' | 'accesorios';

/**
 * Una entrada de compatibilidad: marca, modelo y rango de años.
 * Sin años, se entiende que sirve para todos los años del modelo.
 */
export interface Compatibilidad {
  marca: string;
  modelo: string;
  anioDesde?: number;
  anioHasta?: number;
}

/** Modelo único de producto (todo lo que no es moto). Fuente: src/data/catalogo.json */
export interface Producto {
  id: string;
  nombre: string;
  categoria: FamiliaId;
  subcategoria: string;
  precio: number;
  precioOferta?: number;
  marca: string;
  /**
   * Motos con las que el producto es compatible.
   * Lista vacía = sin datos de compatibilidad todavía. // CONFIRMAR: la entrega el dueño.
   */
  compatibilidad: Compatibilidad[];
  stock: number;
  /** Sin stock conocido: la tienda dice "Consultar disponibilidad" en vez de "Agotado". */
  stockPorConfirmar?: boolean;
  imagen: string;
  imagenSm: string;
  imagenLg: string;
  sku?: string;
  descripcion?: string;
  specs?: { nombre: string; valor: string }[];
  /** Cargado pero sin publicar: solo se ve en el panel hasta que el dueño lo muestre. */
  oculto?: boolean;
  demo: boolean;
}

export interface Moto {
  id: string;
  nombre: string;
  tipo: 'calle' | 'deportiva' | 'touring' | 'enduro' | 'custom' | 'atv';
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

/** Lo que guarda el carrito: solo la referencia. Precio y stock se leen de la fuente. */
export interface CarritoItem {
  id: string;
  tipo: 'producto' | 'moto';
  cantidad: number;
}

export interface GarageEntry {
  marca: string;
  modelo: string;
  anio: number;
  label: string;
}

export type Categoria = {
  id: string;
  nombre: string;
  slug: string;
  icono: string;
  subcategorias: { id: string; nombre: string; slug: string }[];
  count: number;
};
