import type {
  AdminProducto,
  MovimientoStock,
  Venta,
  VentaItem,
  ProductoImagen,
  Cliente,
  Campana,
  AuditoriaRegistro,
  StoreConfig,
  DashboardMetrics,
  PeriodoFiltro,
  EstadoVenta,
} from '../types';
import type {
  DataService,
  ProductQueryParams,
  VentasQueryParams,
  ClientesQueryParams,
  PaginatedResult,
  CreateProductoInput,
  AjusteStockInput,
  CrearVentaInput,
} from './DataService';
import { generateSeedData } from './demoSeedGenerator';
import { CLAVE_INVENTARIO_ADMIN, CLAVE_INVENTARIO_VERSION, EVENTO_INVENTARIO } from '@/data/inventario-admin';
import { CLAVE_KARDEX_ADMIN, CLAVE_VENTAS_ADMIN, leerPedidosWeb, registrarPedidoEnPanel } from '@/data/pedidos-web';

const STORAGE_KEYS = {
  PRODUCTOS: CLAVE_INVENTARIO_ADMIN, // la tienda lee esta misma clave
  KARDEX: CLAVE_KARDEX_ADMIN,
  VENTAS: CLAVE_VENTAS_ADMIN,
  CLIENTES: 'motos360_admin_clientes',
  CAMPANAS: 'motos360_admin_campanas',
  AUDITORIA: 'motos360_admin_auditoria',
  CONFIG: 'motos360_admin_config',
  // v2: el inventario inicial sale del catálogo real (nombres, descripciones, stock y fotos)
  INITIALIZED: CLAVE_INVENTARIO_VERSION,
};

export class MockDataService implements DataService {
  constructor() {
    this.ensureInitialized();
  }

  private ensureInitialized() {
    if (typeof window === 'undefined') return;
    const initialized = localStorage.getItem(STORAGE_KEYS.INITIALIZED);
    if (!initialized) {
      this.resetDemoData();
    }
    this.importarPedidosWeb();
  }

  /** Trae al panel los pedidos hechos en la tienda de este navegador que todavía no están en Ventas. */
  private importarPedidosWeb() {
    [...leerPedidosWeb()].reverse().forEach((p) => registrarPedidoEnPanel(p));
  }

  public async resetDemoData(): Promise<void> {
    const seed = generateSeedData();
    localStorage.setItem(STORAGE_KEYS.PRODUCTOS, JSON.stringify(seed.productos));
    localStorage.setItem(STORAGE_KEYS.KARDEX, JSON.stringify(seed.kardex));
    localStorage.setItem(STORAGE_KEYS.VENTAS, JSON.stringify(seed.ventas));
    localStorage.setItem(STORAGE_KEYS.CLIENTES, JSON.stringify(seed.clientes));
    localStorage.setItem(STORAGE_KEYS.CAMPANAS, JSON.stringify(seed.campanas));
    localStorage.setItem(STORAGE_KEYS.AUDITORIA, JSON.stringify(seed.auditoria));
    localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(seed.config));
    localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
    window.dispatchEvent(new Event(EVENTO_INVENTARIO));
    this.importarPedidosWeb();
  }

  private getItem<T>(key: string, fallback: T): T {
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : fallback;
    } catch {
      return fallback;
    }
  }

  private setItem<T>(key: string, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      if (err instanceof DOMException && (err.name === 'QuotaExceededError' || err.code === 22)) {
        throw new Error(
          'el navegador se quedó sin espacio para guardar fotos en esta demo. Usa fotos más livianas o borra algunas imágenes antiguas.'
        );
      }
      throw err;
    }
    // Avisa a la tienda que el inventario cambió
    if (key === STORAGE_KEYS.PRODUCTOS && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(EVENTO_INVENTARIO));
    }
  }

  // ==========================================
  // PRODUCTOS & INVENTARIO
  // ==========================================

  public async getProductos(params?: ProductQueryParams): Promise<PaginatedResult<AdminProducto>> {
    let list = this.getItem<AdminProducto[]>(STORAGE_KEYS.PRODUCTOS, []);

    if (params) {
      if (params.categoria) {
        list = list.filter((p) => p.categoria.toLowerCase() === params.categoria!.toLowerCase());
      }
      if (params.subcategoria) {
        list = list.filter((p) => p.subcategoria.toLowerCase() === params.subcategoria!.toLowerCase());
      }
      if (params.marca) {
        list = list.filter((p) => p.marca.toLowerCase() === params.marca!.toLowerCase());
      }
      if (params.estado) {
        list = list.filter((p) => p.estado === params.estado);
      }
      if (params.stockStatus) {
        if (params.stockStatus === 'agotado') {
          list = list.filter((p) => p.stock <= 0);
        } else if (params.stockStatus === 'bajo') {
          list = list.filter((p) => p.stock > 0 && p.stock <= p.stockMinimo);
        } else if (params.stockStatus === 'ok') {
          list = list.filter((p) => p.stock > p.stockMinimo);
        }
      }
      if (params.search) {
        const q = params.search.toLowerCase().trim();
        list = list.filter(
          (p) =>
            p.nombre.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.marca.toLowerCase().includes(q)
        );
      }
    }

    const page = params?.page || 1;
    const pageSize = params?.pageSize || 20;
    const total = list.length;
    const totalPages = Math.ceil(total / pageSize);
    const start = (page - 1) * pageSize;
    const data = list.slice(start, start + pageSize);

    return { data, total, page, pageSize, totalPages };
  }

  public async getProductoById(id: string): Promise<AdminProducto | null> {
    const list = this.getItem<AdminProducto[]>(STORAGE_KEYS.PRODUCTOS, []);
    return list.find((p) => p.id === id) || null;
  }

  public async createProducto(data: CreateProductoInput): Promise<AdminProducto> {
    const list = this.getItem<AdminProducto[]>(STORAGE_KEYS.PRODUCTOS, []);

    // Validar SKU único
    if (list.some((p) => p.sku.toLowerCase() === data.sku.toLowerCase().trim())) {
      throw new Error(`El SKU "${data.sku}" ya está registrado en el sistema`);
    }

    const newProd: AdminProducto = {
      id: `prod-${Date.now()}`,
      sku: data.sku.trim().toUpperCase(),
      nombre: data.nombre.trim(),
      slug: data.nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
      categoria: data.categoria,
      subcategoria: data.subcategoria,
      marca: data.marca,
      descripcionCorta: data.descripcionCorta,
      descripcion: data.descripcion,
      precio: data.precio,
      precioOferta: data.precioOferta || null,
      costo: data.costo,
      stock: data.stock,
      stockMinimo: data.stockMinimo || 3,
      ubicacionBodega: data.ubicacionBodega || 'Bodega Central',
      compatibilidad: data.compatibilidad || [],
      esUniversal: data.esUniversal,
      fichaTecnica: data.fichaTecnica,
      estado: data.estado || 'publicado',
      destacado: data.destacado || false,
      imagenes: data.imagenes.map((img, i) => ({
        id: `img-${Date.now()}-${i}`,
        productoId: `prod-${Date.now()}`,
        url: img.url,
        orden: img.orden,
        esPrincipal: img.esPrincipal,
      })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    list.unshift(newProd);
    this.setItem(STORAGE_KEYS.PRODUCTOS, list);

    // Kárdex de entrada inicial
    if (data.stock > 0) {
      await this.ajustarStock({
        productoId: newProd.id,
        tipo: 'entrada',
        cantidad: data.stock,
        motivo: 'Stock inicial de alta de producto',
        usuarioNombre: 'Administrador Motos 360',
      });
    }

    this.logAuditoria('productos', newProd.id, 'INSERT', null, newProd);

    return newProd;
  }

  public async updateProducto(id: string, data: Partial<CreateProductoInput>): Promise<AdminProducto> {
    const list = this.getItem<AdminProducto[]>(STORAGE_KEYS.PRODUCTOS, []);
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Producto no encontrado');

    const anterior = { ...list[idx] };
    const { imagenes, ...restData } = data;
    const updated: AdminProducto = {
      ...list[idx],
      ...restData,
      ...(imagenes
        ? {
            imagenes: imagenes.map((img, i) => ({
              id: (img as any).id || `img-${id}-${i}`,
              productoId: id,
              url: img.url,
              orden: img.orden,
              esPrincipal: img.esPrincipal,
            })),
          }
        : {}),
      updatedAt: new Date().toISOString(),
    };

    list[idx] = updated;
    this.setItem(STORAGE_KEYS.PRODUCTOS, list);

    this.logAuditoria('productos', id, 'UPDATE', anterior, updated);

    return updated;
  }

  public async deleteProducto(id: string): Promise<void> {
    let list = this.getItem<AdminProducto[]>(STORAGE_KEYS.PRODUCTOS, []);
    const prod = list.find((p) => p.id === id);
    if (!prod) return;

    list = list.filter((p) => p.id !== id);
    this.setItem(STORAGE_KEYS.PRODUCTOS, list);

    this.logAuditoria('productos', id, 'DELETE', prod, null);
  }

  public async ajustarStock(data: AjusteStockInput): Promise<MovimientoStock> {
    const list = this.getItem<AdminProducto[]>(STORAGE_KEYS.PRODUCTOS, []);
    const prod = list.find((p) => p.id === data.productoId);
    if (!prod) throw new Error('Producto no encontrado');

    let delta = data.cantidad;
    if (data.tipo === 'merma' || data.tipo === 'venta') {
      delta = -Math.abs(data.cantidad);
    } else if (data.tipo === 'entrada' || data.tipo === 'devolucion') {
      delta = Math.abs(data.cantidad);
    }

    const nuevoStock = Math.max(0, prod.stock + delta);
    prod.stock = nuevoStock;
    prod.updatedAt = new Date().toISOString();
    this.setItem(STORAGE_KEYS.PRODUCTOS, list);

    const kardexList = this.getItem<MovimientoStock[]>(STORAGE_KEYS.KARDEX, []);
    const mov: MovimientoStock = {
      id: `mov-${Date.now()}`,
      productoId: prod.id,
      productoSku: prod.sku,
      productoNombre: prod.nombre,
      tipo: data.tipo,
      cantidad: delta,
      stockResultante: nuevoStock,
      motivo: data.motivo,
      usuarioId: data.usuarioId,
      usuarioNombre: data.usuarioNombre || 'Administrador Motos 360',
      createdAt: new Date().toISOString(),
    };

    kardexList.unshift(mov);
    this.setItem(STORAGE_KEYS.KARDEX, kardexList);

    this.logAuditoria('movimientos_stock', mov.id, 'AJUSTE_STOCK', null, mov);

    return mov;
  }

  public async getKardexByProducto(productoId: string): Promise<MovimientoStock[]> {
    const list = this.getItem<MovimientoStock[]>(STORAGE_KEYS.KARDEX, []);
    return list.filter((m) => m.productoId === productoId).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public async bulkUpdateStock(items: { sku: string; cantidad: number; motivo: string }[]): Promise<{
    actualizados: number;
    errores: { sku: string; error: string }[];
  }> {
    const prods = this.getItem<AdminProducto[]>(STORAGE_KEYS.PRODUCTOS, []);
    let actualizados = 0;
    const errores: { sku: string; error: string }[] = [];

    for (const item of items) {
      const prod = prods.find((p) => p.sku.toLowerCase() === item.sku.toLowerCase().trim());
      if (!prod) {
        errores.push({ sku: item.sku, error: 'SKU no encontrado en catálogo' });
        continue;
      }
      await this.ajustarStock({
        productoId: prod.id,
        tipo: 'entrada',
        cantidad: item.cantidad,
        motivo: item.motivo || 'Carga masiva Excel/CSV',
      });
      actualizados++;
    }

    return { actualizados, errores };
  }

  // ==========================================
  // VENTAS & POS
  // ==========================================

  public async getVentas(params?: VentasQueryParams): Promise<PaginatedResult<Venta>> {
    this.importarPedidosWeb();
    let list = this.getItem<Venta[]>(STORAGE_KEYS.VENTAS, []);

    if (params) {
      if (params.canal) {
        list = list.filter((v) => v.canal === params.canal);
      }
      if (params.estado) {
        list = list.filter((v) => v.estado === params.estado);
      }
      if (params.metodoPago) {
        list = list.filter((v) => v.metodoPago === params.metodoPago);
      }
      if (params.fechaDesde) {
        const d = new Date(params.fechaDesde).getTime();
        list = list.filter((v) => new Date(v.createdAt).getTime() >= d);
      }
      if (params.fechaHasta) {
        const d = new Date(params.fechaHasta).getTime() + 86400000;
        list = list.filter((v) => new Date(v.createdAt).getTime() <= d);
      }
      if (params.search) {
        const q = params.search.toLowerCase().trim();
        list = list.filter(
          (v) =>
            v.numero.toLowerCase().includes(q) ||
            v.clienteNombre.toLowerCase().includes(q) ||
            (v.clienteTelefono && v.clienteTelefono.includes(q))
        );
      }
    }

    // Orden más reciente primero
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const page = params?.page || 1;
    const pageSize = params?.pageSize || 20;
    const total = list.length;
    const totalPages = Math.ceil(total / pageSize);
    const start = (page - 1) * pageSize;
    const data = list.slice(start, start + pageSize);

    return { data, total, page, pageSize, totalPages };
  }

  public async getVentaById(id: string): Promise<Venta | null> {
    const list = this.getItem<Venta[]>(STORAGE_KEYS.VENTAS, []);
    return list.find((v) => v.id === id) || null;
  }

  public async crearVentaPOS(data: CrearVentaInput): Promise<Venta> {
    const prods = this.getItem<AdminProducto[]>(STORAGE_KEYS.PRODUCTOS, []);
    const ventas = this.getItem<Venta[]>(STORAGE_KEYS.VENTAS, []);
    const clientes = this.getItem<Cliente[]>(STORAGE_KEYS.CLIENTES, []);

    // 1. Validar stock
    for (const item of data.items) {
      const p = prods.find((x) => x.id === item.productoId);
      if (!p) throw new Error(`Producto ${item.productoId} no existe`);
      if (p.stock < item.cantidad) {
        throw new Error(`Stock insuficiente para "${p.nombre}". Disponible: ${p.stock}`);
      }
    }

    const correlativo = ventas.length + 1001;
    const numero = `TM-${String(correlativo).padStart(6, '0')}`;
    const ventaId = `vta-${Date.now()}`;

    let subtotal = 0;
    const itemsSnapshot: VentaItem[] = [];

    // 2. Descontar stock y armar items
    for (const item of data.items) {
      const p = prods.find((x) => x.id === item.productoId)!;
      p.stock -= item.cantidad;
      p.updatedAt = new Date().toISOString();

      const itemTotal = item.precioUnitario * item.cantidad;
      subtotal += itemTotal;

      itemsSnapshot.push({
        id: `item-${ventaId}-${item.productoId}`,
        ventaId,
        productoId: p.id,
        skuSnapshot: p.sku,
        nombreSnapshot: p.nombre,
        precioUnitario: item.precioUnitario,
        costoSnapshot: p.costo,
        cantidad: item.cantidad,
        total: itemTotal,
      });

      // Kárdex
      await this.ajustarStock({
        productoId: p.id,
        tipo: 'venta',
        cantidad: item.cantidad,
        motivo: `Venta POS en mesón ${numero}`,
        usuarioNombre: data.usuarioNombre || 'Vendedor Mesón Lira 683',
      });
    }

    this.setItem(STORAGE_KEYS.PRODUCTOS, prods);

    const total = subtotal - (data.descuento || 0) + (data.costoEnvio || 0);

    const nuevaVenta: Venta = {
      id: ventaId,
      numero,
      clienteId: data.clienteId,
      clienteNombre: data.clienteNombre,
      clienteEmail: data.clienteEmail,
      clienteTelefono: data.clienteTelefono,
      canal: data.canal,
      estado: 'pagada',
      metodoPago: data.metodoPago,
      subtotal,
      descuento: data.descuento || 0,
      costoEnvio: data.costoEnvio || 0,
      total,
      retiroEnTienda: data.retiroEnTienda,
      notas: data.notas,
      usuarioNombre: data.usuarioNombre || 'Vendedor Mesón Lira 683',
      items: itemsSnapshot,
      createdAt: new Date().toISOString(),
    };

    ventas.unshift(nuevaVenta);
    this.setItem(STORAGE_KEYS.VENTAS, ventas);

    // 3. Actualizar cliente si existe
    if (data.clienteId) {
      const cli = clientes.find((c) => c.id === data.clienteId);
      if (cli) {
        cli.comprasCount += 1;
        cli.totalGastado += total;
        cli.ultimaCompra = nuevaVenta.createdAt;
        this.setItem(STORAGE_KEYS.CLIENTES, clientes);
      }
    }

    this.logAuditoria('ventas', nuevaVenta.id, 'INSERT', null, nuevaVenta);

    return nuevaVenta;
  }

  public async cambiarEstadoVenta(id: string, estado: EstadoVenta, motivo?: string): Promise<Venta> {
    const list = this.getItem<Venta[]>(STORAGE_KEYS.VENTAS, []);
    const venta = list.find((v) => v.id === id);
    if (!venta) throw new Error('Venta no encontrada');

    if (estado === 'anulada') {
      return this.anularVenta(id, motivo || 'Anulación de orden');
    }

    const anterior = { ...venta };
    venta.estado = estado;
    this.setItem(STORAGE_KEYS.VENTAS, list);

    this.logAuditoria('ventas', id, 'UPDATE', anterior, venta);

    return venta;
  }

  public async anularVenta(id: string, motivo: string, usuarioId?: string): Promise<Venta> {
    const list = this.getItem<Venta[]>(STORAGE_KEYS.VENTAS, []);
    const venta = list.find((v) => v.id === id);
    if (!venta) throw new Error('Venta no encontrada');
    if (venta.estado === 'anulada') throw new Error('La venta ya fue anulada');

    // Reincorporar stock ítem por ítem
    for (const item of venta.items) {
      if (item.productoId) {
        await this.ajustarStock({
          productoId: item.productoId,
          tipo: 'devolucion',
          cantidad: item.cantidad,
          motivo: `Devolución por anulación de ${venta.numero}: ${motivo}`,
          usuarioId,
          usuarioNombre: 'Administrador Motos 360',
        });
      }
    }

    const anterior = { ...venta };
    venta.estado = 'anulada';
    venta.motivoAnulacion = motivo;
    this.setItem(STORAGE_KEYS.VENTAS, list);

    this.logAuditoria('ventas', id, 'ANULACION', anterior, venta);

    return venta;
  }

  // ==========================================
  // CLIENTES & CRM
  // ==========================================

  public async getClientes(params?: ClientesQueryParams): Promise<PaginatedResult<Cliente>> {
    let list = this.getItem<Cliente[]>(STORAGE_KEYS.CLIENTES, []);

    if (params) {
      if (params.suscrito !== undefined) {
        list = list.filter((c) => c.suscrito === params.suscrito);
      }
      if (params.segmento) {
        const ahora = Date.now();
        if (params.segmento === 'nuevos') {
          list = list.filter((c) => ahora - new Date(c.createdAt).getTime() <= 30 * 86400000);
        } else if (params.segmento === 'frecuentes') {
          list = list.filter((c) => c.comprasCount >= 3);
        } else if (params.segmento === 'inactivos') {
          list = list.filter((c) => {
            if (!c.ultimaCompra) return true;
            return ahora - new Date(c.ultimaCompra).getTime() > 90 * 86400000;
          });
        } else if (params.segmento.startsWith('marca_')) {
          const marca = params.segmento.replace('marca_', '').toLowerCase();
          list = list.filter((c) => c.motoMarca && c.motoMarca.toLowerCase() === marca);
        }
      }
      if (params.search) {
        const q = params.search.toLowerCase().trim();
        list = list.filter(
          (c) =>
            c.nombre.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q) ||
            c.telefono.includes(q) ||
            (c.motoModelo && c.motoModelo.toLowerCase().includes(q))
        );
      }
    }

    list.sort((a, b) => b.totalGastado - a.totalGastado);

    const page = params?.page || 1;
    const pageSize = params?.pageSize || 20;
    const total = list.length;
    const totalPages = Math.ceil(total / pageSize);
    const start = (page - 1) * pageSize;
    const data = list.slice(start, start + pageSize);

    return { data, total, page, pageSize, totalPages };
  }

  public async getClienteById(id: string): Promise<Cliente | null> {
    const list = this.getItem<Cliente[]>(STORAGE_KEYS.CLIENTES, []);
    return list.find((c) => c.id === id) || null;
  }

  public async createCliente(data: Omit<Cliente, 'id' | 'createdAt' | 'comprasCount' | 'totalGastado'>): Promise<Cliente> {
    const list = this.getItem<Cliente[]>(STORAGE_KEYS.CLIENTES, []);

    if (list.some((c) => c.email.toLowerCase() === data.email.toLowerCase().trim())) {
      throw new Error(`Ya existe un cliente registrado con el email "${data.email}"`);
    }

    const nuevo: Cliente = {
      ...data,
      id: `cli-${Date.now()}`,
      comprasCount: 0,
      totalGastado: 0,
      tokenBaja: `token-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };

    list.unshift(nuevo);
    this.setItem(STORAGE_KEYS.CLIENTES, list);

    this.logAuditoria('clientes', nuevo.id, 'INSERT', null, nuevo);

    return nuevo;
  }

  public async updateCliente(id: string, data: Partial<Cliente>): Promise<Cliente> {
    const list = this.getItem<Cliente[]>(STORAGE_KEYS.CLIENTES, []);
    const idx = list.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Cliente no encontrado');

    const anterior = { ...list[idx] };
    const updated: Cliente = {
      ...list[idx],
      ...data,
    };

    list[idx] = updated;
    this.setItem(STORAGE_KEYS.CLIENTES, list);

    this.logAuditoria('clientes', id, 'UPDATE', anterior, updated);

    return updated;
  }

  // ==========================================
  // DASHBOARD & ANALYTICS
  // ==========================================

  public async getDashboardMetrics(periodo: PeriodoFiltro, fechaDesde?: string, fechaHasta?: string): Promise<DashboardMetrics> {
    const ventas = this.getItem<Venta[]>(STORAGE_KEYS.VENTAS, []);
    const prods = this.getItem<AdminProducto[]>(STORAGE_KEYS.PRODUCTOS, []);
    const clientes = this.getItem<Cliente[]>(STORAGE_KEYS.CLIENTES, []);

    const ahora = Date.now();
    let diasPeriodo = 30;

    if (periodo === 'hoy') diasPeriodo = 1;
    else if (periodo === '7dias') diasPeriodo = 7;
    else if (periodo === '30dias') diasPeriodo = 30;
    else if (periodo === 'mes_actual') diasPeriodo = new Date().getDate();
    else if (periodo === 'personalizado' && fechaDesde && fechaHasta) {
      diasPeriodo = Math.max(1, Math.round((new Date(fechaHasta).getTime() - new Date(fechaDesde).getTime()) / 86400000));
    }

    const msPeriodo = diasPeriodo * 86400000;
    const finActual = ahora;
    const inicioActual = ahora - msPeriodo;
    const finAnterior = inicioActual;
    const inicioAnterior = finAnterior - msPeriodo;

    const ventasActual = ventas.filter((v) => {
      if (v.estado === 'anulada') return false;
      const t = new Date(v.createdAt).getTime();
      return t >= inicioActual && t <= finActual;
    });

    const ventasAnterior = ventas.filter((v) => {
      if (v.estado === 'anulada') return false;
      const t = new Date(v.createdAt).getTime();
      return t >= inicioAnterior && t <= finAnterior;
    });

    // Totales
    const totalActual = ventasActual.reduce((acc, v) => acc + v.total, 0);
    const totalAnterior = ventasAnterior.reduce((acc, v) => acc + v.total, 0);
    const ventasTotalesDiff = totalAnterior > 0 ? Math.round(((totalActual - totalAnterior) / totalAnterior) * 100) : 100;

    const countActual = ventasActual.length;
    const countAnterior = ventasAnterior.length;
    const ventasCountDiff = countAnterior > 0 ? Math.round(((countActual - countAnterior) / countAnterior) * 100) : 100;

    const ticketActual = countActual > 0 ? Math.round(totalActual / countActual) : 0;
    const ticketAnterior = countAnterior > 0 ? Math.round(totalAnterior / countAnterior) : 0;
    const ticketPromedioDiff = ticketAnterior > 0 ? Math.round(((ticketActual - ticketAnterior) / ticketAnterior) * 100) : 0;

    // Unidades vendidas & Margen
    let unidadesActual = 0;
    let costoTotalActual = 0;
    ventasActual.forEach((v) => {
      v.items.forEach((it) => {
        unidadesActual += it.cantidad;
        costoTotalActual += it.costoSnapshot * it.cantidad;
      });
    });

    let unidadesAnterior = 0;
    let costoTotalAnterior = 0;
    ventasAnterior.forEach((v) => {
      v.items.forEach((it) => {
        unidadesAnterior += it.cantidad;
        costoTotalAnterior += it.costoSnapshot * it.cantidad;
      });
    });
    const unidadesVendidasDiff = unidadesAnterior > 0 ? Math.round(((unidadesActual - unidadesAnterior) / unidadesAnterior) * 100) : 0;

    const margenBrutoVal = totalActual - costoTotalActual;
    const margenBrutoPorc = totalActual > 0 ? Math.round((margenBrutoVal / totalActual) * 100) : 0;
    const margenAnteriorPorc = totalAnterior > 0 ? Math.round(((totalAnterior - costoTotalAnterior) / totalAnterior) * 100) : 0;

    // Clientes nuevos
    const clientesNuevos = clientes.filter((c) => {
      const t = new Date(c.createdAt).getTime();
      return t >= inicioActual && t <= finActual;
    }).length;

    // Stock Bajo & Agotados
    const stockBajoCount = prods.filter((p) => p.stock > 0 && p.stock <= p.stockMinimo).length;
    const agotadosCount = prods.filter((p) => p.stock <= 0).length;

    // Ventas por día para Recharts
    const agrupadoDias: Record<string, { actual: number; anterior: number; label: string }> = {};
    for (let i = diasPeriodo - 1; i >= 0; i--) {
      const d = new Date(ahora - i * 86400000);
      const key = `${d.getDate()}/${d.getMonth() + 1}`;
      agrupadoDias[key] = { actual: 0, anterior: 0, label: key };
    }

    ventasActual.forEach((v) => {
      const d = new Date(v.createdAt);
      const key = `${d.getDate()}/${d.getMonth() + 1}`;
      if (agrupadoDias[key]) {
        agrupadoDias[key].actual += v.total;
      }
    });

    ventasAnterior.forEach((v) => {
      // Mapear al mismo slot relativo
      const index = Math.floor((new Date(v.createdAt).getTime() - inicioAnterior) / 86400000);
      const keys = Object.keys(agrupadoDias);
      if (keys[index]) {
        agrupadoDias[keys[index]].anterior += v.total;
      }
    });

    const ventasPorDia = Object.values(agrupadoDias).map((x) => ({
      fecha: x.label,
      label: x.label,
      ventasActual: x.actual,
      ventasAnterior: x.anterior,
    }));

    // Categorías
    const catMap: Record<string, { total: number; unidades: number }> = {
      repuestos: { total: 0, unidades: 0 },
      lubricantes: { total: 0, unidades: 0 },
      accesorios: { total: 0, unidades: 0 },
      motos: { total: 0, unidades: 0 },
    };

    ventasActual.forEach((v) => {
      v.items.forEach((it) => {
        const prod = prods.find((p) => p.id === it.productoId);
        const cat = prod?.categoria || 'repuestos';
        if (catMap[cat]) {
          catMap[cat].total += it.total;
          catMap[cat].unidades += it.cantidad;
        }
      });
    });

    const ventasPorCategoria = [
      { categoria: 'Repuestos', total: catMap.repuestos.total, unidades: catMap.repuestos.unidades },
      { categoria: 'Lubricantes', total: catMap.lubricantes.total, unidades: catMap.lubricantes.unidades },
      { categoria: 'Accesorios', total: catMap.accesorios.total, unidades: catMap.accesorios.unidades },
      { categoria: 'Motos', total: catMap.motos.total, unidades: catMap.motos.unidades },
    ].sort((a, b) => b.total - a.total);

    // Canales
    const canalDias: Record<string, { web: number; whatsapp: number; local: number; label: string }> = {};
    const stepDias = Math.max(1, Math.floor(diasPeriodo / 7));
    for (let i = diasPeriodo - 1; i >= 0; i -= stepDias) {
      const d = new Date(ahora - i * 86400000);
      const key = `${d.getDate()}/${d.getMonth() + 1}`;
      canalDias[key] = { web: 0, whatsapp: 0, local: 0, label: key };
    }

    ventasActual.forEach((v) => {
      const d = new Date(v.createdAt);
      const key = `${d.getDate()}/${d.getMonth() + 1}`;
      if (canalDias[key]) {
        canalDias[key][v.canal] += v.total;
      }
    });

    const ventasPorCanal = Object.values(canalDias).map((c) => ({
      fecha: c.label,
      web: c.web,
      whatsapp: c.whatsapp,
      local: c.local,
    }));

    // Top 10 Productos
    const prodSalesMap: Record<string, { unidades: number; total: number }> = {};
    ventasActual.forEach((v) => {
      v.items.forEach((it) => {
        if (!it.productoId) return;
        if (!prodSalesMap[it.productoId]) {
          prodSalesMap[it.productoId] = { unidades: 0, total: 0 };
        }
        prodSalesMap[it.productoId].unidades += it.cantidad;
        prodSalesMap[it.productoId].total += it.total;
      });
    });

    const topProductos = Object.entries(prodSalesMap)
      .map(([id, val]) => {
        const p = prods.find((x) => x.id === id);
        return {
          id,
          sku: p?.sku || 'N/A',
          nombre: p?.nombre || 'Producto',
          imagen: p?.imagenes?.[0]?.url || '/img/placeholder.webp',
          unidades: val.unidades,
          total: val.total,
        };
      })
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    // Heatmap día x hora
    const diasNombres = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const heatmapMap: Record<string, number> = {};
    for (let d = 1; d <= 6; d++) {
      for (let h = 9; h <= 18; h++) {
        heatmapMap[`${diasNombres[d]}-${h}`] = 0;
      }
    }

    ventasActual.forEach((v) => {
      const d = new Date(v.createdAt);
      const diaNom = diasNombres[d.getDay()];
      const hora = d.getHours();
      const k = `${diaNom}-${hora}`;
      if (heatmapMap[k] !== undefined) {
        heatmapMap[k]++;
      }
    });

    const heatmap = Object.entries(heatmapMap).map(([k, val]) => {
      const [dia, hStr] = k.split('-');
      return { dia, hora: Number(hStr), ventas: val };
    });

    // Paneles laterales
    const reponerPronto = prods
      .filter((p) => p.stock <= p.stockMinimo)
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 8);

    const ultimasVentas = [...ventas]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8);

    // Sin movimiento en 60 días
    const vendidosIds = new Set(
      ventas
        .filter((v) => ahora - new Date(v.createdAt).getTime() <= 60 * 86400000)
        .flatMap((v) => v.items.map((it) => it.productoId))
    );
    const sinMovimiento60Dias = prods.filter((p) => !vendidosIds.has(p.id) && p.stock > 0).slice(0, 8);

    return {
      ventasTotales: totalActual,
      ventasTotalesDiff,
      ventasCount: countActual,
      ventasCountDiff,
      ticketPromedio: ticketActual,
      ticketPromedioDiff,
      unidadesVendidas: unidadesActual,
      unidadesVendidasDiff,
      margenBruto: margenBrutoPorc,
      margenBrutoDiff: totalAnterior > 0 ? margenBrutoPorc - margenAnteriorPorc : 0,
      margenBrutoMonto: margenBrutoVal,
      clientesNuevos,
      clientesNuevosDiff: 0,
      stockBajoCount,
      agotadosCount,
      ventasPorDia,
      ventasPorCategoria,
      ventasPorCanal,
      topProductos,
      heatmap,
      reponerPronto,
      ultimasVentas,
      sinMovimiento60Dias,
    };
  }

  // ==========================================
  // CAMPAÑAS DE CORREO
  // ==========================================

  public async getCampanas(): Promise<Campana[]> {
    return this.getItem<Campana[]>(STORAGE_KEYS.CAMPANAS, []);
  }

  public async crearCampana(data: Omit<Campana, 'id' | 'createdAt' | 'enviados' | 'abiertos' | 'clics' | 'bajas'>): Promise<Campana> {
    const list = this.getItem<Campana[]>(STORAGE_KEYS.CAMPANAS, []);
    const nueva: Campana = {
      ...data,
      id: `camp-${Date.now()}`,
      enviados: 0,
      abiertos: 0,
      clics: 0,
      bajas: 0,
      createdAt: new Date().toISOString(),
    };

    list.unshift(nueva);
    this.setItem(STORAGE_KEYS.CAMPANAS, list);

    this.logAuditoria('campanas', nueva.id, 'INSERT', null, nueva);

    return nueva;
  }

  public async enviarCampana(id: string, esPrueba = false, emailPrueba?: string): Promise<{ success: boolean; enviados: number }> {
    const list = this.getItem<Campana[]>(STORAGE_KEYS.CAMPANAS, []);
    const camp = list.find((c) => c.id === id);
    if (!camp) throw new Error('Campaña no encontrada');

    if (esPrueba) {
      return { success: true, enviados: 1 };
    }

    const clientes = this.getItem<Cliente[]>(STORAGE_KEYS.CLIENTES, []);
    // Solo enviar a clientes suscritos con consentimiento
    const destinatarios = clientes.filter((c) => c.suscrito && !c.fechaBaja);

    camp.estado = 'enviada';
    camp.enviados = destinatarios.length;
    camp.enviadaAt = new Date().toISOString();
    this.setItem(STORAGE_KEYS.CAMPANAS, list);

    this.logAuditoria('campanas', id, 'UPDATE', null, { estado: 'enviada', enviados: camp.enviados });

    return { success: true, enviados: camp.enviados };
  }

  public async procesarBajaSuscripcion(token: string): Promise<{ success: boolean }> {
    const list = this.getItem<Cliente[]>(STORAGE_KEYS.CLIENTES, []);
    const cli = list.find((c) => c.tokenBaja === token);
    if (!cli) return { success: false };

    cli.suscrito = false;
    cli.fechaBaja = new Date().toISOString();
    this.setItem(STORAGE_KEYS.CLIENTES, list);

    return { success: true };
  }

  // ==========================================
  // CONFIGURACIÓN & AUDITORÍA
  // ==========================================

  public async getConfiguracion(): Promise<StoreConfig> {
    return this.getItem<StoreConfig>(STORAGE_KEYS.CONFIG, {
      whatsapp: '+56 9 8765 4987 / +56 9 6602 8916',
      telefono: '+56 9 8765 4987',
      direccion: 'Lira 683, Santiago Centro',
      email: 'ventas@motos360.cl',
      horario: 'Lunes a Viernes 09:30 a 18:30 hrs — Sábado 10:00 a 14:30 hrs',
      envioGratisMinimo: 50000,
      costoEnvioBase: 3990,
      garantiaTexto: '6 meses legal ante fallas de fábrica',
      plazoEnvioTexto: '24 a 48 hrs hábiles en RM / 72 hrs en Regiones',
    });
  }

  public async updateConfiguracion(data: Partial<StoreConfig>): Promise<StoreConfig> {
    const config = await this.getConfiguracion();
    const updated = { ...config, ...data };
    this.setItem(STORAGE_KEYS.CONFIG, updated);
    this.logAuditoria('configuracion', '1', 'UPDATE', config, updated);
    return updated;
  }

  public async getAuditoria(): Promise<AuditoriaRegistro[]> {
    return this.getItem<AuditoriaRegistro[]>(STORAGE_KEYS.AUDITORIA, []);
  }

  private logAuditoria(tabla: string, registroId: string, accion: any, anterior: any, nuevo: any) {
    try {
      const list = this.getItem<AuditoriaRegistro[]>(STORAGE_KEYS.AUDITORIA, []);
      list.unshift({
        id: `aud-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        tabla,
        registroId,
        accion,
        usuarioNombre: 'Administrador Motos 360',
        datosAnteriores: sinFotos(anterior),
        datosNuevos: sinFotos(nuevo),
        ipOrigen: '190.161.42.18',
        createdAt: new Date().toISOString(),
      });
      // Mantener max 200 registros de auditoría en memoria
      if (list.length > 200) list.pop();
      this.setItem(STORAGE_KEYS.AUDITORIA, list);
    } catch {
      // Ignorar errores de auditoría
    }
  }
}

/** La auditoría guarda los datos sin las fotos subidas, para no llenar el almacenamiento del navegador. */
function sinFotos(registro: any) {
  if (!registro || !Array.isArray(registro.imagenes)) return registro;
  return {
    ...registro,
    imagenes: registro.imagenes.map((img: any) =>
      typeof img?.url === 'string' && img.url.startsWith('data:') ? { ...img, url: '(foto subida)' } : img
    ),
  };
}
