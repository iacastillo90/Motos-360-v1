export type UserRole = 'admin' | 'vendedor';

export interface AdminUser {
  id: string;
  email: string;
  nombre: string;
  rol: UserRole;
  activo: boolean;
  avatar?: string;
  createdAt: string;
}

export type EstadoProducto = 'borrador' | 'publicado' | 'archivado';

export interface CompatibilidadItem {
  marca: string;
  modelo: string;
  anios: number[];
}

export interface FichaTecnicaMoto {
  cilindrada?: number;
  potencia?: string;
  peso?: string;
  frenos?: string;
  transmision?: string;
  tipo?: string;
}

export interface ProductoImagen {
  id: string;
  productoId: string;
  url: string;
  orden: number;
  esPrincipal: boolean;
}

export interface AdminProducto {
  id: string;
  sku: string;
  nombre: string;
  slug: string;
  categoria: string;
  subcategoria: string;
  marca: string;
  descripcionCorta: string;
  descripcion: string;
  precio: number;
  precioOferta?: number | null;
  costo: number;
  stock: number;
  stockMinimo: number;
  ubicacionBodega?: string;
  compatibilidad: CompatibilidadItem[];
  esUniversal: boolean;
  fichaTecnica?: FichaTecnicaMoto;
  estado: EstadoProducto;
  destacado: boolean;
  imagenes: ProductoImagen[];
  demo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TipoMovimientoStock = 'entrada' | 'venta' | 'ajuste' | 'devolucion' | 'merma';

export interface MovimientoStock {
  id: string;
  productoId: string;
  productoSku: string;
  productoNombre: string;
  tipo: TipoMovimientoStock;
  cantidad: number;
  stockResultante: number;
  motivo: string;
  usuarioId?: string;
  usuarioNombre?: string;
  createdAt: string;
}

export type CanalVenta = 'web' | 'whatsapp' | 'local';
export type EstadoVenta = 'pendiente' | 'pagada' | 'despachada' | 'entregada' | 'anulada';
export type MetodoPago = 'webpay' | 'mercadopago' | 'debito' | 'credito' | 'transferencia' | 'efectivo';

export interface VentaItem {
  id: string;
  ventaId: string;
  productoId?: string;
  skuSnapshot: string;
  nombreSnapshot: string;
  precioUnitario: number;
  costoSnapshot: number;
  cantidad: number;
  total: number;
}

export interface Venta {
  id: string;
  numero: string; // Ej: TM-001248
  clienteId?: string;
  clienteNombre: string;
  clienteEmail?: string;
  clienteTelefono?: string;
  canal: CanalVenta;
  estado: EstadoVenta;
  metodoPago: MetodoPago;
  subtotal: number;
  descuento: number;
  costoEnvio: number;
  total: number;
  retiroEnTienda: boolean;
  notas?: string;
  usuarioId?: string;
  usuarioNombre?: string;
  motivoAnulacion?: string;
  items: VentaItem[];
  demo?: boolean;
  createdAt: string;
}

export interface Cliente {
  id: string;
  nombre: string;
  email: string;
  telefono: string;
  comuna: string;
  motoMarca?: string;
  motoModelo?: string;
  motoAnio?: number;
  suscrito: boolean;
  fechaConsentimiento?: string;
  origenConsentimiento?: 'checkout_web' | 'registro_local' | 'footer_newsletter';
  tokenBaja?: string;
  fechaBaja?: string;
  notasInternas?: string;
  comprasCount: number;
  totalGastado: number;
  ultimaCompra?: string;
  demo?: boolean;
  createdAt: string;
}

export type EstadoCampana = 'borrador' | 'programada' | 'enviando' | 'enviada' | 'cancelada';

export interface Campana {
  id: string;
  asunto: string;
  preheader: string;
  contenidoHtml: string;
  segmento: string; // 'todos_suscritos', 'honda', 'yamaha', 'nuevos', etc.
  estado: EstadoCampana;
  enviados: number;
  abiertos: number;
  clics: number;
  bajas: number;
  programadaPara?: string;
  enviadaAt?: string;
  createdAt: string;
}

export interface AuditoriaRegistro {
  id: string;
  tabla: string;
  registroId: string;
  accion: 'INSERT' | 'UPDATE' | 'DELETE' | 'ANULACION' | 'LOGIN' | 'AJUSTE_STOCK';
  usuarioId?: string;
  usuarioNombre?: string;
  datosAnteriores?: any;
  datosNuevos?: any;
  ipOrigen?: string;
  createdAt: string;
}

export interface StoreConfig {
  whatsapp: string;
  telefono: string;
  direccion: string;
  email: string;
  horario: string;
  envioGratisMinimo: number;
  costoEnvioBase: number;
  garantiaTexto: string;
  plazoEnvioTexto: string;
}

export type PeriodoFiltro = 'hoy' | '7dias' | '30dias' | 'mes_actual' | 'personalizado';

export interface VentasPorDiaMetric {
  fecha: string;
  label: string;
  ventasActual: number;
  ventasAnterior: number;
}

export interface VentasPorCategoriaMetric {
  categoria: string;
  total: number;
  unidades: number;
}

export interface VentasPorCanalMetric {
  fecha: string;
  web: number;
  whatsapp: number;
  local: number;
}

export interface HeatmapItem {
  dia: string; // Lunes, Martes, etc.
  hora: number; // 9 a 19
  ventas: number;
}

export interface DashboardMetrics {
  ventasTotales: number;
  ventasTotalesDiff: number; // % vs período anterior
  ventasCount: number;
  ventasCountDiff: number;
  ticketPromedio: number;
  ticketPromedioDiff: number;
  unidadesVendidas: number;
  unidadesVendidasDiff: number;
  /** Margen bruto en % de las ventas del período */
  margenBruto: number;
  /** Diferencia en puntos porcentuales frente al período anterior */
  margenBrutoDiff: number;
  /** Ganancia bruta en pesos (ventas menos costo) */
  margenBrutoMonto?: number;
  clientesNuevos: number;
  clientesNuevosDiff: number;
  stockBajoCount: number;
  agotadosCount: number;

  ventasPorDia: VentasPorDiaMetric[];
  ventasPorCategoria: VentasPorCategoriaMetric[];
  ventasPorCanal: VentasPorCanalMetric[];
  topProductos: {
    id: string;
    sku: string;
    nombre: string;
    imagen: string;
    unidades: number;
    total: number;
  }[];
  heatmap: HeatmapItem[];
  reponerPronto: AdminProducto[];
  ultimasVentas: Venta[];
  sinMovimiento60Dias: AdminProducto[];
}

