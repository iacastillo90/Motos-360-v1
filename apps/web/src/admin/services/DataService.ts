import type {
  AdminProducto,
  MovimientoStock,
  Venta,
  Cliente,
  Campana,
  AuditoriaRegistro,
  StoreConfig,
  DashboardMetrics,
  PeriodoFiltro,
  EstadoVenta,
  TipoMovimientoStock,
} from '../types';

export interface ProductQueryParams {
  categoria?: string;
  subcategoria?: string;
  marca?: string;
  estado?: string;
  stockStatus?: 'ok' | 'bajo' | 'agotado';
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface VentasQueryParams {
  canal?: string;
  estado?: string;
  metodoPago?: string;
  fechaDesde?: string;
  fechaHasta?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface ClientesQueryParams {
  segmento?: string;
  suscrito?: boolean;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CreateProductoInput {
  sku: string;
  nombre: string;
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
  compatibilidad: { marca: string; modelo: string; anios: number[] }[];
  esUniversal: boolean;
  fichaTecnica?: any;
  estado: 'borrador' | 'publicado' | 'archivado';
  destacado: boolean;
  imagenes: { url: string; orden: number; esPrincipal: boolean }[];
}

export interface AjusteStockInput {
  productoId: string;
  tipo: TipoMovimientoStock;
  cantidad: number;
  motivo: string;
  usuarioId?: string;
  usuarioNombre?: string;
}

export interface CrearVentaInput {
  clienteId?: string;
  clienteNombre: string;
  clienteEmail?: string;
  clienteTelefono?: string;
  canal: 'web' | 'whatsapp' | 'local';
  metodoPago: 'webpay' | 'mercadopago' | 'debito' | 'credito' | 'transferencia' | 'efectivo';
  descuento: number;
  costoEnvio: number;
  retiroEnTienda: boolean;
  notas?: string;
  items: {
    productoId: string;
    cantidad: number;
    precioUnitario: number;
  }[];
  usuarioId?: string;
  usuarioNombre?: string;
}

export interface DataService {
  // Productos & Stock
  getProductos(params?: ProductQueryParams): Promise<PaginatedResult<AdminProducto>>;
  getProductoById(id: string): Promise<AdminProducto | null>;
  createProducto(data: CreateProductoInput): Promise<AdminProducto>;
  updateProducto(id: string, data: Partial<CreateProductoInput>): Promise<AdminProducto>;
  deleteProducto(id: string): Promise<void>;
  ajustarStock(data: AjusteStockInput): Promise<MovimientoStock>;
  getKardexByProducto(productoId: string): Promise<MovimientoStock[]>;
  bulkUpdateStock(items: { sku: string; cantidad: number; motivo: string }[]): Promise<{
    actualizados: number;
    errores: { sku: string; error: string }[];
  }>;

  // Ventas & POS
  getVentas(params?: VentasQueryParams): Promise<PaginatedResult<Venta>>;
  getVentaById(id: string): Promise<Venta | null>;
  crearVentaPOS(data: CrearVentaInput): Promise<Venta>;
  cambiarEstadoVenta(id: string, estado: EstadoVenta, motivo?: string): Promise<Venta>;
  anularVenta(id: string, motivo: string, usuarioId?: string): Promise<Venta>;

  // Clientes & CRM
  getClientes(params?: ClientesQueryParams): Promise<PaginatedResult<Cliente>>;
  getClienteById(id: string): Promise<Cliente | null>;
  createCliente(data: Omit<Cliente, 'id' | 'createdAt' | 'comprasCount' | 'totalGastado'>): Promise<Cliente>;
  updateCliente(id: string, data: Partial<Cliente>): Promise<Cliente>;

  // Dashboard & Métricas
  getDashboardMetrics(periodo: PeriodoFiltro, fechaDesde?: string, fechaHasta?: string): Promise<DashboardMetrics>;

  // Campañas & Correos
  getCampanas(): Promise<Campana[]>;
  crearCampana(data: Omit<Campana, 'id' | 'createdAt' | 'enviados' | 'abiertos' | 'clics' | 'bajas'>): Promise<Campana>;
  enviarCampana(id: string, esPrueba?: boolean, emailPrueba?: string): Promise<{ success: boolean; enviados: number }>;
  procesarBajaSuscripcion(token: string): Promise<{ success: boolean }>;

  // Configuración & Auditoría
  getConfiguracion(): Promise<StoreConfig>;
  updateConfiguracion(data: Partial<StoreConfig>): Promise<StoreConfig>;
  getAuditoria(): Promise<AuditoriaRegistro[]>;
  resetDemoData(): Promise<void>;
}

