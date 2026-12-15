import React, { useState, useEffect, useMemo } from 'react';
import {
  ShoppingCart,
  Search,
  Filter,
  Download,
  Calendar,
  Eye,
  CheckCircle2,
  Clock,
  XCircle,
  Truck,
  Printer,
  Ban,
  ArrowRight,
  User,
  CreditCard,
  MapPin,
  Phone,
  Mail,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import * as XLSX from 'xlsx';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useAdminToast } from '../context/AdminToastContext';
import { adminDataService } from '../services';
import type { Venta } from '../types';

export function VentasPage() {
  const { isAdmin } = useAdminAuth();
  const { showToast } = useAdminToast();

  const [ventas, setVentas] = useState<Venta[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEstado, setSelectedEstado] = useState<string>('todos');
  const [selectedCanal, setSelectedCanal] = useState<string>('todos');
  const [selectedMetodo, setSelectedMetodo] = useState<string>('todos');

  // Slide-over detail state
  const [selectedVenta, setSelectedVenta] = useState<Venta | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isAnulando, setIsAnulando] = useState(false);

  const fetchVentas = async () => {
    try {
      setLoading(true);
      const res = await adminDataService.getVentas({ pageSize: 500 });
      setVentas(res.data);
    } catch (err: any) {
      showToast('error', 'Error al cargar ventas: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVentas();
  }, []);

  const filteredVentas = useMemo(() => {
    return ventas.filter((v) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchNum = v.numero.toLowerCase().includes(q);
        const matchClient =
          v.clienteNombre.toLowerCase().includes(q) ||
          (v.clienteEmail && v.clienteEmail.toLowerCase().includes(q));
        if (!matchNum && !matchClient) return false;
      }

      // Estado
      if (selectedEstado !== 'todos' && v.estado !== selectedEstado) {
        return false;
      }

      // Canal
      if (selectedCanal !== 'todos' && v.canal !== selectedCanal) {
        return false;
      }

      // Método
      if (selectedMetodo !== 'todos' && v.metodoPago !== selectedMetodo) {
        return false;
      }

      return true;
    });
  }, [ventas, searchQuery, selectedEstado, selectedCanal, selectedMetodo]);

  // Update status
  const handleChangeStatus = async (newStatus: Venta['estado']) => {
    if (!selectedVenta) return;
    try {
      setIsUpdatingStatus(true);
      const updated = await adminDataService.cambiarEstadoVenta(selectedVenta.id, newStatus);
      setSelectedVenta(updated);
      showToast('success', `Venta ${selectedVenta.numero} marcada como ${newStatus}.`);
      await fetchVentas();
    } catch (err: any) {
      showToast('error', 'Error al cambiar estado: ' + err.message);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Anular venta (devuelve el stock automáticamente en el kárdex)
  const handleAnularVenta = async () => {
    if (!selectedVenta) return;
    if (
      !window.confirm(
        `¿Seguro que deseas ANULAR la venta ${selectedVenta.numero}? El stock de los productos vendidos se reintegrará automáticamente al inventario.`
      )
    ) {
      return;
    }

    try {
      setIsAnulando(true);
      const updated = await adminDataService.anularVenta(
        selectedVenta.id,
        'Anulación manual desde panel administrativo'
      );
      setSelectedVenta(updated);
      showToast(
        'success',
        `Venta ${selectedVenta.numero} anulada. El stock fue devuelto al inventario.`
      );
      await fetchVentas();
    } catch (err: any) {
      showToast('error', 'Error al anular venta: ' + err.message);
    } finally {
      setIsAnulando(false);
    }
  };

  // Print thermal receipt / boleta
  const handlePrintReceipt = () => {
    window.print();
  };

  // Export to Excel
  const handleExportExcel = () => {
    try {
      const rows = filteredVentas.map((v) => ({
        Número: v.numero,
        Fecha: format(new Date(v.createdAt), 'dd-MM-yyyy HH:mm', { locale: es }),
        Cliente: v.clienteNombre || 'Cliente Mesón',
        Email: v.clienteEmail || '',
        Teléfono: v.clienteTelefono || '',
        Canal: v.canal,
        Estado: v.estado,
        'Método Pago': v.metodoPago,
        'Ítems (Total un.)': v.items.reduce((s, it) => s + it.cantidad, 0),
        Subtotal: v.subtotal,
        Descuento: v.descuento,
        Envío: v.costoEnvio,
        Total: v.total,
        'Retiro en Tienda': v.retiroEnTienda ? 'Sí' : 'No',
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, 'Ventas');
      XLSX.writeFile(wb, `Motos360_Historial_Ventas_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`);
      showToast('success', 'Historial de ventas exportado a Excel.');
    } catch (err: any) {
      showToast('error', 'Error al exportar: ' + err.message);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-titulo text-2xl md:text-3xl font-black text-[#141414] uppercase tracking-tight">
            Historial de Ventas & Pedidos
          </h1>
          <p className="text-xs md:text-sm text-[#5B5650] font-cuerpo">
            Auditoría de boletas, ventas en mesón Lira 683, WhatsApp y tienda web.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E4DDD6] bg-white px-3.5 py-2 text-xs font-bold text-[#141414] hover:border-naranja transition-colors shadow-sm"
          >
            <Download size={14} className="text-[#F05212]" />
            Exportar Excel
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white rounded-2xl p-4 border border-[#E4DDD6] shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 flex-wrap">
          {/* Search */}
          <div className="relative min-w-[240px] flex-1">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B5650]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por N.º venta (TM-...), cliente..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs focus:bg-white focus:outline-none focus:border-[#F05212]"
            />
          </div>

          {/* Estado Filter */}
          <select
            value={selectedEstado}
            onChange={(e) => setSelectedEstado(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F05212]"
          >
            <option value="todos">Todos los Estados</option>
            <option value="pendiente">Pendiente</option>
            <option value="pagada">Pagada</option>
            <option value="despachada">Despachada</option>
            <option value="entregada">Entregada</option>
            <option value="anulada">Anulada</option>
          </select>

          {/* Canal Filter */}
          <select
            value={selectedCanal}
            onChange={(e) => setSelectedCanal(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F05212]"
          >
            <option value="todos">Todos los Canales</option>
            <option value="local">Local (Mesón Lira)</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="web">Tienda Web</option>
          </select>

          {/* Método Pago Filter */}
          <select
            value={selectedMetodo}
            onChange={(e) => setSelectedMetodo(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F05212]"
          >
            <option value="todos">Todos los Métodos</option>
            <option value="efectivo">Efectivo</option>
            <option value="debito">Débito Redcompra</option>
            <option value="credito">Crédito</option>
            <option value="transferencia">Transferencia</option>
          </select>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-3xl border border-[#E4DDD6] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-cuerpo">
            <thead className="bg-[#F7F4F0] border-b border-[#E4DDD6] text-[#5B5650] font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">N.º Venta</th>
                <th className="py-3 px-3">Fecha & Hora</th>
                <th className="py-3 px-3">Cliente</th>
                <th className="py-3 px-3">Canal</th>
                <th className="py-3 px-3">Ítems</th>
                <th className="py-3 px-3">Método Pago</th>
                <th className="py-3 px-3 text-right">Total</th>
                <th className="py-3 px-3 text-center">Estado</th>
                <th className="py-3 px-4 text-right">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DDD6]/60">
              {filteredVentas.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[#5B5650]">
                    No se encontraron ventas con los criterios indicados.
                  </td>
                </tr>
              ) : (
                filteredVentas.map((v) => (
                  <tr
                    key={v.id}
                    onClick={() => setSelectedVenta(v)}
                    className="hover:bg-[#F7F4F0]/70 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-[#141414]">
                      {v.numero}
                    </td>
                    <td className="py-3 px-3 font-mono text-[#5B5650]">
                      {format(new Date(v.createdAt), 'dd-MM-yyyy HH:mm', { locale: es })}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#141414]">
                        {v.clienteNombre || 'Cliente Mesón'}
                      </div>
                      <div className="text-[11px] text-[#5B5650]">
                        Santiago Centro
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                          v.canal === 'local'
                            ? 'bg-amber-100 text-[#D98E04]'
                            : v.canal === 'whatsapp'
                            ? 'bg-emerald-100 text-[#1E8E4F]'
                            : 'bg-blue-100 text-[#2563EB]'
                        }`}
                      >
                        {v.canal}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[#5B5650]">
                      {v.items.length} producto{v.items.length > 1 ? 's' : ''} (
                      {v.items.reduce((s, it) => s + it.cantidad, 0)} un.)
                    </td>
                    <td className="py-3 px-3 font-medium capitalize text-[#5B5650]">
                      {v.metodoPago}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-black text-sm text-[#141414]">
                      ${v.total.toLocaleString('es-CL')}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          v.estado === 'pagada' || v.estado === 'entregada'
                            ? 'bg-emerald-100 text-[#1E8E4F]'
                            : v.estado === 'despachada'
                            ? 'bg-blue-100 text-[#2563EB]'
                            : v.estado === 'anulada'
                            ? 'bg-red-100 text-[#C0392B]'
                            : 'bg-amber-100 text-[#D98E04]'
                        }`}
                      >
                        {v.estado}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedVenta(v);
                        }}
                        className="p-1.5 rounded-lg text-[#5B5650] hover:text-[#141414] hover:bg-stone-200"
                        title="Ver detalle de venta"
                      >
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-[#E4DDD6] text-xs text-[#5B5650] flex justify-between">
          <span>Total: {filteredVentas.length} registros</span>
          <span>Boletas y Comprobantes Motos 360</span>
        </div>
      </div>

      {/* SLIDE-OVER DETAIL DRAWER */}
      {selectedVenta && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col justify-between overflow-hidden">
            {/* Drawer Header */}
            <div className="p-6 border-b border-[#E4DDD6] bg-[#F7F4F0] flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm px-2 py-0.5 rounded bg-[#151311] text-white font-bold">
                    {selectedVenta.numero}
                  </span>
                  <span
                    className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                      selectedVenta.estado === 'pagada' || selectedVenta.estado === 'entregada'
                        ? 'bg-emerald-100 text-[#1E8E4F]'
                        : selectedVenta.estado === 'anulada'
                        ? 'bg-red-100 text-[#C0392B]'
                        : 'bg-amber-100 text-[#D98E04]'
                    }`}
                  >
                    {selectedVenta.estado}
                  </span>
                </div>
                <p className="text-xs text-[#5B5650] mt-1 font-mono">
                  {format(new Date(selectedVenta.createdAt), 'EEEE dd MMMM yyyy · HH:mm', {
                    locale: es,
                  })}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  className="p-2 rounded-xl bg-white border border-[#E4DDD6] text-[#5B5650] hover:text-[#141414] hover:border-naranja shadow-sm"
                  title="Imprimir comprobante térmico"
                >
                  <Printer size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedVenta(null)}
                  className="p-2 rounded-xl hover:bg-stone-200 text-[#141414]"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Customer Box */}
              <div className="p-4 rounded-2xl bg-[#F7F4F0] border border-[#E4DDD6] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-[#5B5650] flex items-center gap-1.5">
                    <User size={14} className="text-[#F05212]" />
                    Datos del Cliente
                  </span>
                  <span className="text-[11px] font-semibold text-[#141414]">
                    Canal: <strong className="capitalize">{selectedVenta.canal}</strong>
                  </span>
                </div>
                <div className="text-xs space-y-1">
                  <p className="font-bold text-[#141414]">
                    {selectedVenta.clienteNombre || 'Cliente Mostrador / Anónimo'}
                  </p>
                  {selectedVenta.clienteEmail && (
                    <p className="text-[#5B5650] flex items-center gap-1">
                      <Mail size={12} /> {selectedVenta.clienteEmail}
                    </p>
                  )}
                  {selectedVenta.clienteTelefono && (
                    <p className="text-[#5B5650] flex items-center gap-1">
                      <Phone size={12} /> {selectedVenta.clienteTelefono}
                    </p>
                  )}
                </div>
              </div>

              {/* Items breakdown */}
              <div>
                <h4 className="font-titulo text-xs uppercase font-bold text-[#5B5650] mb-3">
                  Productos Vendidos ({selectedVenta.items.length})
                </h4>
                <div className="divide-y divide-[#E4DDD6] border border-[#E4DDD6] rounded-2xl overflow-hidden">
                  {selectedVenta.items.map((it) => (
                    <div
                      key={it.id}
                      className="p-3.5 bg-white flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-[#141414] truncate">
                          {it.nombreSnapshot}
                        </p>
                        <p className="text-[11px] text-[#5B5650] font-mono">
                          {it.cantidad} un. × ${it.precioUnitario.toLocaleString('es-CL')}
                        </p>
                      </div>
                      <div className="font-mono font-bold text-xs text-[#141414] text-right">
                        ${it.total.toLocaleString('es-CL')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial Totals */}
              <div className="p-4 rounded-2xl bg-[#F7F4F0] border border-[#E4DDD6] space-y-2 text-xs">
                <div className="flex justify-between text-[#5B5650]">
                  <span>Subtotal Neto</span>
                  <span className="font-mono">
                    ${selectedVenta.subtotal.toLocaleString('es-CL')}
                  </span>
                </div>
                {selectedVenta.descuento > 0 && (
                  <div className="flex justify-between text-[#1E8E4F]">
                    <span>Descuento aplicado</span>
                    <span className="font-mono">
                      -${selectedVenta.descuento.toLocaleString('es-CL')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#5B5650]">
                  <span>
                    Entrega:{' '}
                    {selectedVenta.retiroEnTienda ? 'Retiro en Lira 683' : 'Despacho'}
                  </span>
                  <span className="font-mono">
                    {selectedVenta.costoEnvio > 0
                      ? `$${selectedVenta.costoEnvio.toLocaleString('es-CL')}`
                      : 'Gratis'}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#E4DDD6] flex justify-between text-sm font-black text-[#141414]">
                  <span>Total Pagado</span>
                  <span className="font-mono text-[#F05212]">
                    ${selectedVenta.total.toLocaleString('es-CL')}
                  </span>
                </div>
                <div className="pt-1 text-[11px] text-[#5B5650] flex items-center gap-1">
                  <CreditCard size={12} />
                  <span>Método de pago:</span>
                  <strong className="capitalize text-[#141414]">
                    {selectedVenta.metodoPago}
                  </strong>
                </div>
              </div>

              {/* Status Update Actions */}
              {selectedVenta.estado !== 'anulada' && (
                <div className="space-y-3 pt-2">
                  <h4 className="font-titulo text-xs uppercase font-bold text-[#5B5650]">
                    Cambiar Estado de la Venta
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {selectedVenta.estado !== 'pagada' && (
                      <button
                        type="button"
                        onClick={() => handleChangeStatus('pagada')}
                        disabled={isUpdatingStatus}
                        className="p-2.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-bold hover:bg-emerald-100 flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 size={14} /> Marcar Pagada
                      </button>
                    )}
                    {selectedVenta.estado !== 'despachada' && (
                      <button
                        type="button"
                        onClick={() => handleChangeStatus('despachada')}
                        disabled={isUpdatingStatus}
                        className="p-2.5 rounded-xl border border-blue-300 bg-blue-50 text-blue-800 text-xs font-bold hover:bg-blue-100 flex items-center justify-center gap-1.5"
                      >
                        <Truck size={14} /> Despachar Pedido
                      </button>
                    )}
                    {selectedVenta.estado !== 'entregada' && (
                      <button
                        type="button"
                        onClick={() => handleChangeStatus('entregada')}
                        disabled={isUpdatingStatus}
                        className="p-2.5 rounded-xl border border-stone-300 bg-stone-100 text-stone-800 text-xs font-bold hover:bg-stone-200 flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 size={14} /> Marcar Entregada
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Anular Venta Box (Transactional Stock Recovery) */}
              {selectedVenta.estado !== 'anulada' && (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#C0392B]">
                    <Ban size={16} />
                    <span>Anulación y Devolución de Stock</span>
                  </div>
                  <p className="text-[11px] text-[#5B5650]">
                    Al anular, el sistema restituye automáticamente las cantidades vendidas
                    al stock de cada producto y crea el registro de devolución en el kárdex.
                  </p>
                  <button
                    type="button"
                    onClick={handleAnularVenta}
                    disabled={isAnulando}
                    className="w-full mt-1 py-2 rounded-xl bg-[#C0392B] text-white text-xs font-bold uppercase hover:bg-red-700 transition-colors disabled:opacity-40"
                  >
                    {isAnulando ? 'Procesando devolución...' : 'Anular Venta'}
                  </button>
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-[#E4DDD6] bg-[#F7F4F0] flex justify-between">
              <button
                type="button"
                onClick={() => setSelectedVenta(null)}
                className="w-full py-2.5 rounded-xl bg-[#151311] text-white text-xs font-bold uppercase tracking-wider"
              >
                Cerrar Detalle
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
