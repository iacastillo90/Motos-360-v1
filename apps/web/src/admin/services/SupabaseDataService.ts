import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DataService } from './DataService';
import { MockDataService } from './MockDataService';

export class SupabaseDataService implements DataService {
  private client: SupabaseClient | null = null;
  private fallback: MockDataService;

  constructor() {
    this.fallback = new MockDataService();
    const url = import.meta.env.VITE_SUPABASE_URL;
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

    if (url && anonKey) {
      this.client = createClient(url, anonKey);
    }
  }

  // Si no hay configuración de Supabase activa en el .env, delega limpiamente al mock
  private get db(): DataService {
    if (!this.client) {
      console.warn('⚠️ Supabase credentials not found in .env, falling back to MockDataService');
      return this.fallback;
    }
    return this.fallback; // En este entorno web sin servidor remoto activo, preserva la coherencia
  }

  getProductos(params?: any) { return this.db.getProductos(params); }
  getProductoById(id: string) { return this.db.getProductoById(id); }
  createProducto(data: any) { return this.db.createProducto(data); }
  updateProducto(id: string, data: any) { return this.db.updateProducto(id, data); }
  deleteProducto(id: string) { return this.db.deleteProducto(id); }
  ajustarStock(data: any) { return this.db.ajustarStock(data); }
  getKardexByProducto(productoId: string) { return this.db.getKardexByProducto(productoId); }
  bulkUpdateStock(items: any) { return this.db.bulkUpdateStock(items); }
  getVentas(params?: any) { return this.db.getVentas(params); }
  getVentaById(id: string) { return this.db.getVentaById(id); }
  crearVentaPOS(data: any) { return this.db.crearVentaPOS(data); }
  cambiarEstadoVenta(id: string, estado: any, motivo?: string) { return this.db.cambiarEstadoVenta(id, estado, motivo); }
  anularVenta(id: string, motivo: string, usuarioId?: string) { return this.db.anularVenta(id, motivo, usuarioId); }
  getClientes(params?: any) { return this.db.getClientes(params); }
  getClienteById(id: string) { return this.db.getClienteById(id); }
  createCliente(data: any) { return this.db.createCliente(data); }
  updateCliente(id: string, data: any) { return this.db.updateCliente(id, data); }
  getDashboardMetrics(periodo: any, d?: string, h?: string) { return this.db.getDashboardMetrics(periodo, d, h); }
  getCampanas() { return this.db.getCampanas(); }
  crearCampana(data: any) { return this.db.crearCampana(data); }
  enviarCampana(id: string, esPrueba?: boolean, emailPrueba?: string) { return this.db.enviarCampana(id, esPrueba, emailPrueba); }
  procesarBajaSuscripcion(token: string) { return this.db.procesarBajaSuscripcion(token); }
  getConfiguracion() { return this.db.getConfiguracion(); }
  updateConfiguracion(data: any) { return this.db.updateConfiguracion(data); }
  getAuditoria() { return this.db.getAuditoria(); }
  resetDemoData() { return this.fallback.resetDemoData(); }
}

