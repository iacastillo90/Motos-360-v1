/**
 * Estadísticas del panel (tarea 4.13, docs/ESTADISTICAS.md): lo que la tienda mide por su cuenta y lo que
 * responden las rutas /v1/admin/estadisticas. Sin zod: la validación del envío está en la API.
 */

/** Cómo se agrupan los periodos, con cuántos se muestran. */
export const AGRUPACIONES = {
  dia: { texto: 'Por día', rango: 'últimos 30 días', cantidad: 30 },
  semana: { texto: 'Por semana', rango: 'últimas 12 semanas', cantidad: 12 },
  mes: { texto: 'Por mes', rango: 'últimos 12 meses', cantidad: 12 },
} as const;
export type Agrupacion = keyof typeof AGRUPACIONES;

export const SECCIONES_ESTADISTICAS = ['visitas', 'productos', 'ventas', 'asistente', 'zonas'] as const;
export type SeccionEstadisticas = (typeof SECCIONES_ESTADISTICAS)[number];

/**
 * Zonas de la tienda donde se cuentan los clics y toques. En la página, el bloque lleva `data-zona` con este id.
 * Una zona que no esté aquí, la API la descarta.
 */
export const ZONAS_TIENDA = {
  'barra-superior': { nombre: 'Barra de contacto', pagina: 'Todas las páginas' },
  menu: { nombre: 'Menú superior', pagina: 'Todas las páginas' },
  pie: { nombre: 'Pie de página', pagina: 'Todas las páginas' },
  'whatsapp-flotante': { nombre: 'Botón flotante de WhatsApp', pagina: 'Todas las páginas' },
  asistente: { nombre: 'Asistente', pagina: 'Todas las páginas' },
  'inicio-portada': { nombre: 'Portada', pagina: 'Inicio' },
  'inicio-beneficios': { nombre: 'Beneficios', pagina: 'Inicio' },
  'inicio-familias': { nombre: 'Familias', pagina: 'Inicio' },
  'inicio-ofertas': { nombre: 'Ofertas de la semana', pagina: 'Inicio' },
  'inicio-motos': { nombre: 'Motos', pagina: 'Inicio' },
  'inicio-testimonios': { nombre: 'Testimonios', pagina: 'Inicio' },
  'inicio-por-que': { nombre: 'Por qué Motos 360 y marcas', pagina: 'Inicio' },
  'inicio-local': { nombre: 'Local y repuesto en mano', pagina: 'Inicio' },
  'catalogo-filtros': { nombre: 'Buscador y filtros', pagina: 'Catálogo' },
  'catalogo-productos': { nombre: 'Lista de productos', pagina: 'Catálogo' },
  'motos-lista': { nombre: 'Lista de motos', pagina: 'Motos' },
  'ficha-producto': { nombre: 'Ficha del producto', pagina: 'Producto' },
  'ficha-parecidos': { nombre: 'Productos parecidos', pagina: 'Producto' },
  'ficha-moto': { nombre: 'Ficha de la moto', pagina: 'Motos' },
  carro: { nombre: 'Carro', pagina: 'Compra' },
  checkout: { nombre: 'Datos y pago', pagina: 'Compra' },
} as const;
export type ZonaTienda = keyof typeof ZONAS_TIENDA;

/** Desde cuándo hay mediciones de la tienda (AAAA-MM-DD), o null si todavía no llega ninguna. */
interface ConMedicion {
  medidoDesde: string | null;
}

/** Un día, una semana (parte el lunes) o un mes. Fechas AAAA-MM-DD de Chile, las dos incluidas. */
export interface Periodo {
  desde: string;
  hasta: string;
}

export interface EstadisticasVisitas extends ConMedicion {
  /** Visitas con la tienda abierta en los últimos minutos. */
  enLinea: number;
  hoy: number;
  semana: number;
  mes: number;
  periodos: (Periodo & { visitas: number; paginas: number })[];
  paginas: { ruta: string; vistas: number }[];
}

export interface ProductoContado {
  id: string;
  tipo: 'producto' | 'moto';
  nombre: string;
  sku?: string;
  n: number;
}

export interface EstadisticasProductos extends ConMedicion {
  vistos: ProductoContado[];
  busquedas: { texto: string; n: number; sinResultados: number }[];
  /** `n` = cotizaciones por WhatsApp + fichas abiertas conversando con el asistente. */
  preguntados: (ProductoContado & { whatsapp: number; asistente: number })[];
  alCarro: ProductoContado[];
  /** Lo que la gente le pide al asistente ("batería", "pastillas de freno"). */
  temasAsistente: { texto: string; n: number }[];
}

/** Pedidos con el pago aprobado. `monto` en pesos, solo para quien puede ver montos. */
export interface TotalVentas {
  pedidos: number;
  unidades: number;
  monto?: number;
}

export interface EstadisticasVentas {
  verMontos: boolean;
  hoy: TotalVentas;
  semana: TotalVentas;
  mes: TotalVentas;
  total: TotalVentas;
  periodos: (Periodo & TotalVentas)[];
  productos: (ProductoContado & { monto?: number })[];
}

export interface PasosAsistente {
  /** Conversaciones nuevas. */
  iniciadas: number;
  /** Llegaron al puntaje "lista para comprar". */
  listas: number;
  /** Pasaron a WhatsApp con un vendedor. */
  vendedor: number;
  /** Pedidos pagados de clientes que habían conversado con el asistente. */
  compras: number;
}

export interface EstadisticasAsistente {
  verMontos: boolean;
  total: PasosAsistente & { montoCompras?: number };
  periodos: (Periodo & PasosAsistente)[];
}

export interface EstadisticasZonas extends ConMedicion {
  total: number;
  zonas: { id: ZonaTienda; nombre: string; pagina: string; toques: number }[];
}
