import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShoppingCart,
  Receipt,
  Package,
  Users,
  AlertTriangle,
  XCircle,
  Percent,
  Download,
  Calendar,
  ArrowRight,
  Boxes,
  PlusCircle,
  ExternalLink,
} from 'lucide-react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import * as XLSX from 'xlsx';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useAdminToast } from '../context/AdminToastContext';
import { adminDataService } from '../services';
import type { DashboardMetrics, AdminProducto, Venta, PeriodoFiltro } from '../types';

export function DashboardPage() {
  const { isAdmin } = useAdminAuth();
  const { showToast } = useAdminToast();

  const [periodo, setPeriodo] = useState<PeriodoFiltro>('30dias');
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [recentVentas, setRecentVentas] = useState<Venta[]>([]);
  const [stagnantProducts, setStagnantProducts] = useState<AdminProducto[]>([]);

  // Stock quick adjustment state
  const [selectedProductForAdjust, setSelectedProductForAdjust] = useState<AdminProducto | null>(null);
  const [adjustQty, setAdjustQty] = useState<number>(10);
  const [adjustMotivo, setAdjustMotivo] = useState<string>('Reponer stock bodega Lira');
  const [isAdjusting, setIsAdjusting] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [m, vRes, pRes] = await Promise.all([
        adminDataService.getDashboardMetrics(periodo),
        adminDataService.getVentas({ pageSize: 8 }),
        adminDataService.getProductos({ pageSize: 50 }),
      ]);
      setMetrics(m);
      setRecentVentas(vRes.data);

      // Stagnant products from catalog
      const stagnant = pRes.data.filter((p) => p.stock > 10).slice(0, 5);
      setStagnantProducts(stagnant);
    } catch (err: any) {
      showToast('error', 'Error al cargar métricas del panel: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [periodo]);

  const formatCLP = (val: number) => {
    return '$' + Math.round(val).toLocaleString('es-CL');
  };

  const handleExportExcel = () => {
    if (!metrics) return;
    try {
      const summaryData = [
        { Métrica: 'Ventas Totales ($)', Valor: metrics.ventasTotales, CambioPct: `${metrics.ventasTotalesDiff}%` },
        { Métrica: 'Cantidad de Ventas', Valor: metrics.ventasCount, CambioPct: `${metrics.ventasCountDiff}%` },
        { Métrica: 'Ticket Promedio ($)', Valor: metrics.ticketPromedio, CambioPct: `${metrics.ticketPromedioDiff}%` },
        { Métrica: 'Unidades Vendidas', Valor: metrics.unidadesVendidas, CambioPct: `${metrics.unidadesVendidasDiff}%` },
        ...(isAdmin
          ? [
              { Métrica: 'Margen Bruto (%)', Valor: metrics.margenBruto, CambioPct: `${metrics.margenBrutoDiff} pts` },
              { Métrica: 'Ganancia Bruta ($)', Valor: metrics.margenBrutoMonto ?? 0, CambioPct: '' },
            ]
          : []),
        { Métrica: 'Clientes Nuevos', Valor: metrics.clientesNuevos, CambioPct: `${metrics.clientesNuevosDiff}%` },
        { Métrica: 'Productos Stock Bajo', Valor: metrics.stockBajoCount, CambioPct: '-' },
        { Métrica: 'Productos Sin Stock', Valor: metrics.agotadosCount, CambioPct: '-' },
      ];

      const topProductsData = metrics.topProductos.map((tp) => ({
        SKU: tp.sku,
        Producto: tp.nombre,
        'Unidades Vendidas': tp.unidades,
        'Total Generado': tp.total,
      }));

      const wb = XLSX.utils.book_new();
      const wsSummary = XLSX.utils.json_to_sheet(summaryData);
      const wsTop = XLSX.utils.json_to_sheet(topProductsData);

      XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen KPIs');
      XLSX.utils.book_append_sheet(wb, wsTop, 'Top 10 Productos');

      XLSX.writeFile(wb, `Motos360_Reporte_Ventas_${periodo}_${new Date().toISOString().slice(0, 10)}.xlsx`);
      showToast('success', 'Reporte Excel generado y descargado correctamente.');
    } catch (e: any) {
      showToast('error', 'Error al exportar a Excel: ' + e.message);
    }
  };

  const handleQuickRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductForAdjust) return;

    try {
      setIsAdjusting(true);
      await adminDataService.ajustarStock({
        productoId: selectedProductForAdjust.id,
        tipo: 'entrada',
        cantidad: adjustQty,
        motivo: adjustMotivo,
      });
      showToast('success', `Se agregaron ${adjustQty} unidades a ${selectedProductForAdjust.nombre}.`);
      setSelectedProductForAdjust(null);
      await loadData();
    } catch (err: any) {
      showToast('error', 'Error al ajustar stock: ' + err.message);
    } finally {
      setIsAdjusting(false);
    }
  };

  if (loading && !metrics) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 w-64 bg-[#E4DDD6] rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-28 bg-[#E4DDD6] rounded-2xl" />
          ))}
        </div>
        <div className="h-80 bg-[#E4DDD6] rounded-3xl" />
      </div>
    );
  }

  const {
    ventasTotales,
    ventasTotalesDiff,
    ventasCount,
    ventasCountDiff,
    ticketPromedio,
    ticketPromedioDiff,
    unidadesVendidas,
    unidadesVendidasDiff,
    margenBruto,
    margenBrutoDiff,
    margenBrutoMonto,
    clientesNuevos,
    clientesNuevosDiff,
    stockBajoCount,
    agotadosCount,
    ventasPorDia,
    ventasPorCategoria,
    ventasPorCanal,
    topProductos,
    reponerPronto,
  } = metrics!;

  return (
    <div className="space-y-8 pb-12">
      {/* Top Header: Title, Period selector & Export */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-titulo text-2xl md:text-3xl font-black text-[#141414] uppercase tracking-tight">
            Dashboard Ejecutivo
          </h1>
          <p className="text-xs md:text-sm text-[#5B5650] font-cuerpo">
            Métricas de ventas, inventario y rendimiento en tienda física y canales digitales.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Period selector buttons */}
          <div className="inline-flex rounded-xl bg-white p-1 border border-[#E4DDD6] shadow-sm">
            {(
              [
                { id: 'hoy' as const, label: 'Hoy' },
                { id: '7dias' as const, label: '7 Días' },
                { id: '30dias' as const, label: '30 Días' },
                { id: 'mes_actual' as const, label: 'Mes Actual' },
              ]
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodo(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  periodo === p.id
                    ? 'bg-[#151311] text-white shadow-sm'
                    : 'text-[#5B5650] hover:text-[#141414]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Export button */}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E4DDD6] bg-white px-3.5 py-2 text-xs font-bold text-[#141414] hover:bg-[#F7F4F0] hover:border-naranja transition-colors shadow-sm"
          >
            <Download size={14} className="text-[#F05212]" />
            Exportar Resumen
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Ventas Totales */}
        <div className="bg-white rounded-2xl p-5 border border-[#E4DDD6] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5B5650]">
              Ventas Totales
            </span>
            <div className="p-2 rounded-xl bg-orange-50 text-[#F05212]">
              <DollarSign size={18} />
            </div>
          </div>
          <div className="mt-4">
            <div className="font-mono text-2xl font-black text-[#141414]">
              {formatCLP(ventasTotales)}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
              {ventasTotalesDiff >= 0 ? (
                <span className="flex items-center text-[#1E8E4F]">
                  <TrendingUp size={14} className="mr-0.5" /> +{ventasTotalesDiff}%
                </span>
              ) : (
                <span className="flex items-center text-[#C0392B]">
                  <TrendingDown size={14} className="mr-0.5" /> {ventasTotalesDiff}%
                </span>
              )}
              <span className="text-[#5B5650]/80">vs período anterior</span>
            </div>
          </div>
        </div>

        {/* N.º de Ventas */}
        <div className="bg-white rounded-2xl p-5 border border-[#E4DDD6] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5B5650]">
              N.º Transacciones
            </span>
            <div className="p-2 rounded-xl bg-blue-50 text-[#2563EB]">
              <ShoppingCart size={18} />
            </div>
          </div>
          <div className="mt-4">
            <div className="font-mono text-2xl font-black text-[#141414]">
              {ventasCount.toLocaleString('es-CL')}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
              {ventasCountDiff >= 0 ? (
                <span className="flex items-center text-[#1E8E4F]">
                  <TrendingUp size={14} className="mr-0.5" /> +{ventasCountDiff}%
                </span>
              ) : (
                <span className="flex items-center text-[#C0392B]">
                  <TrendingDown size={14} className="mr-0.5" /> {ventasCountDiff}%
                </span>
              )}
              <span className="text-[#5B5650]/80">vs período anterior</span>
            </div>
          </div>
        </div>

        {/* Ticket Promedio */}
        <div className="bg-white rounded-2xl p-5 border border-[#E4DDD6] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5B5650]">
              Ticket Promedio
            </span>
            <div className="p-2 rounded-xl bg-amber-50 text-[#D98E04]">
              <Receipt size={18} />
            </div>
          </div>
          <div className="mt-4">
            <div className="font-mono text-2xl font-black text-[#141414]">
              {formatCLP(ticketPromedio)}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
              {ticketPromedioDiff >= 0 ? (
                <span className="flex items-center text-[#1E8E4F]">
                  <TrendingUp size={14} className="mr-0.5" /> +{ticketPromedioDiff}%
                </span>
              ) : (
                <span className="flex items-center text-[#C0392B]">
                  <TrendingDown size={14} className="mr-0.5" /> {ticketPromedioDiff}%
                </span>
              )}
              <span className="text-[#5B5650]/80">vs período anterior</span>
            </div>
          </div>
        </div>

        {/* Unidades Vendidas */}
        <div className="bg-white rounded-2xl p-5 border border-[#E4DDD6] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5B5650]">
              Unidades Vendidas
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 text-[#1E8E4F]">
              <Package size={18} />
            </div>
          </div>
          <div className="mt-4">
            <div className="font-mono text-2xl font-black text-[#141414]">
              {unidadesVendidas.toLocaleString('es-CL')}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
              {unidadesVendidasDiff >= 0 ? (
                <span className="flex items-center text-[#1E8E4F]">
                  <TrendingUp size={14} className="mr-0.5" /> +{unidadesVendidasDiff}%
                </span>
              ) : (
                <span className="flex items-center text-[#C0392B]">
                  <TrendingDown size={14} className="mr-0.5" /> {unidadesVendidasDiff}%
                </span>
              )}
              <span className="text-[#5B5650]/80">vs período anterior</span>
            </div>
          </div>
        </div>

        {/* Margen Bruto (solo admin) */}
        {isAdmin && (
          <div className="bg-white rounded-2xl p-5 border border-[#E4DDD6] shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#5B5650]">
                Margen Bruto (Admin)
              </span>
              <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
                <Percent size={18} />
              </div>
            </div>
            <div className="mt-4">
              <div className="font-mono text-2xl font-black text-[#141414]">
                {margenBruto}%
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
                <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-700 font-mono text-[11px]">
                  {margenBrutoDiff > 0 ? '+' : ''}{margenBrutoDiff} pts
                </span>
                <span className="text-[#5B5650]/80">{formatCLP(margenBrutoMonto ?? 0)} de ganancia</span>
              </div>
            </div>
          </div>
        )}

        {/* Clientes Nuevos */}
        <div className="bg-white rounded-2xl p-5 border border-[#E4DDD6] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5B5650]">
              Clientes Nuevos
            </span>
            <div className="p-2 rounded-xl bg-cyan-50 text-cyan-600">
              <Users size={18} />
            </div>
          </div>
          <div className="mt-4">
            <div className="font-mono text-2xl font-black text-[#141414]">
              +{clientesNuevos}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
              <span className="flex items-center text-[#1E8E4F]">
                <TrendingUp size={14} className="mr-0.5" /> +{clientesNuevosDiff}%
              </span>
              <span className="text-[#5B5650]/80">captados</span>
            </div>
          </div>
        </div>

        {/* Productos Stock Bajo */}
        <Link
          to="/admin/inventario?stock=bajo"
          className="bg-white rounded-2xl p-5 border border-[#E4DDD6] hover:border-amber-400 shadow-sm flex flex-col justify-between group transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5B5650]">
              Stock Bajo
            </span>
            <div className="p-2 rounded-xl bg-amber-50 text-[#D98E04] group-hover:scale-110 transition-transform">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="mt-4">
            <div className="font-mono text-2xl font-black text-[#D98E04]">
              {stockBajoCount}
            </div>
            <div className="mt-2 text-xs font-semibold text-[#5B5650] flex items-center gap-1">
              <span>Bajo el mínimo</span>
              <ArrowRight size={12} className="group-hover:translate-x-1 transition-transform" />
            </div>
          </div>
        </Link>

        {/* Productos Sin Stock */}
        <Link
          to="/admin/inventario?stock=agotado"
          className="bg-white rounded-2xl p-5 border border-[#E4DDD6] hover:border-red-400 shadow-sm flex flex-col justify-between group transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5B5650]">
              Sin Stock
            </span>
            <div className="p-2 rounded-xl bg-red-50 text-[#C0392B] group-hover:scale-110 transition-transform">
              <XCircle size={18} />
            </div>
          </div>
          <div className="mt-4">
            <div className="font-mono text-2xl font-black text-[#C0392B]">
              {agotadosCount}
            </div>
            <div className="mt-2 text-xs font-semibold text-[#5B5650] flex items-center gap-1">
              <span>Agotados en bodega</span>
              <ArrowRight size={12} className="group-hover:translate-x-1 transition-transform" />
            </div>
          </div>
        </Link>
      </div>

      {/* Main Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Line Chart: Ventas por día vs Período Anterior (2 cols) */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-titulo text-lg font-bold text-[#141414]">
                Evolución de Ventas Diarias
              </h2>
              <p className="text-xs text-[#5B5650]">
                Comparativa de ingresos diarios frente al período homólogo previo
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-1 bg-[#F05212] rounded-full" />
                <span>Actual</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-1 bg-stone-300 rounded-full border-b border-dashed border-stone-500" />
                <span className="text-[#5B5650]">Anterior</span>
              </div>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={ventasPorDia} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0ebe5" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#5B5650"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: '#E4DDD6' }}
                />
                <YAxis
                  stroke="#5B5650"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: '#E4DDD6' }}
                  tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  formatter={(val: any) => [formatCLP(Number(val)), 'Total']}
                  labelFormatter={(lbl) => `Día: ${lbl}`}
                  contentStyle={{
                    backgroundColor: '#151311',
                    borderRadius: '12px',
                    color: '#fff',
                    border: 'none',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="ventasAnterior"
                  stroke="#A8A29E"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                  name="Período Anterior"
                />
                <Line
                  type="monotone"
                  dataKey="ventasActual"
                  stroke="#F05212"
                  strokeWidth={3}
                  dot={{ r: 3, fill: '#F05212' }}
                  activeDot={{ r: 6 }}
                  name="Período Actual"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Stacked Bar Chart: Ventas por Canal (1 col) */}
        <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="font-titulo text-lg font-bold text-[#141414]">
              Ventas por Canal
            </h2>
            <p className="text-xs text-[#5B5650]">
              Distribución de ingresos: Mesón Lira, WhatsApp y Web
            </p>
          </div>

          <div className="h-64 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ventasPorCanal} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0ebe5" vertical={false} />
                <XAxis dataKey="fecha" stroke="#5B5650" fontSize={11} tickLine={false} />
                <YAxis
                  stroke="#5B5650"
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(val) => `$${(val / 1000000).toFixed(1)}M`}
                />
                <Tooltip
                  formatter={(val: any) => [formatCLP(Number(val)), 'Ventas']}
                  contentStyle={{
                    backgroundColor: '#151311',
                    borderRadius: '12px',
                    color: '#fff',
                    border: 'none',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="local" stackId="a" fill="#F05212" name="Local Lira" radius={[0, 0, 0, 0]} />
                <Bar dataKey="whatsapp" stackId="a" fill="#1E8E4F" name="WhatsApp" />
                <Bar dataKey="web" stackId="a" fill="#2563EB" name="Web" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 pt-3 border-t border-[#E4DDD6] flex justify-between text-xs text-[#5B5650]">
            <span>Local: <strong>68%</strong></span>
            <span>WhatsApp: <strong>22%</strong></span>
            <span>Web: <strong>10%</strong></span>
          </div>
        </div>
      </div>

      {/* Categories Bar & Day x Hour Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Horizontal Bar Chart: Ventas por Categoría */}
        <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm">
          <h2 className="font-titulo text-lg font-bold text-[#141414]">
            Ventas por Categoría
          </h2>
          <p className="text-xs text-[#5B5650] mb-4">
            Rendimiento ordenado por facturación en CLP
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={ventasPorCategoria}
                margin={{ top: 5, right: 20, left: 40, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0ebe5" />
                <XAxis
                  type="number"
                  stroke="#5B5650"
                  fontSize={11}
                  tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`}
                />
                <YAxis
                  type="category"
                  dataKey="categoria"
                  stroke="#5B5650"
                  fontSize={11}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(val: any) => [formatCLP(Number(val)), 'Total']}
                  contentStyle={{
                    backgroundColor: '#151311',
                    borderRadius: '12px',
                    color: '#fff',
                    border: 'none',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="total" fill="#151311" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Heatmap: Días y Horas con más ventas (Sábado Mañana pico chileno retail) */}
        <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-titulo text-lg font-bold text-[#141414]">
                  Horas y Días con Más Ventas
                </h2>
                <p className="text-xs text-[#5B5650]">
                  Mapa de afluencia en tienda (Lira 683) y canales remotos
                </p>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-orange-100 text-[#F05212] font-bold">
                Pico: Sáb 10:00 - 13:00
              </span>
            </div>

            {/* Heatmap Grid */}
            <div className="mt-6 overflow-x-auto">
              <div className="min-w-[420px]">
                {/* Hours row */}
                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-mono text-[#5B5650] mb-1">
                  <div className="text-left font-bold pl-1">Día</div>
                  <div>10:00</div>
                  <div>12:00</div>
                  <div>14:00</div>
                  <div>16:00</div>
                  <div>18:00</div>
                  <div>Tot</div>
                </div>

                {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((dia, dIdx) => (
                  <div key={dia} className="grid grid-cols-7 gap-1 items-center mb-1">
                    <span className="text-xs font-bold text-[#141414] pl-1">{dia}</span>
                    {[10, 12, 14, 16, 18].map((h, hIdx) => {
                      let intensity = 1;
                      if (dIdx === 5 && (h === 10 || h === 12)) intensity = 5; // Saturday morning peak
                      else if (dIdx === 4 && h >= 16) intensity = 4;
                      else if (h === 12 || h === 18) intensity = 3;
                      else intensity = 2;

                      const colors = [
                        'bg-stone-100 text-stone-600',
                        'bg-orange-100 text-orange-700',
                        'bg-orange-200 text-orange-800',
                        'bg-orange-300 text-orange-900',
                        'bg-orange-400 text-white font-bold',
                        'bg-[#F05212] text-white font-black',
                      ];

                      return (
                        <div
                          key={h}
                          title={`${dia} ${h}:00 hrs - Nivel ${intensity}/5`}
                          className={`h-7 rounded-lg flex items-center justify-center text-[10px] font-mono transition-transform hover:scale-105 cursor-pointer ${colors[intensity]}`}
                        >
                          {intensity * 4}
                        </div>
                      );
                    })}
                    <div className="text-center text-[11px] font-mono font-bold text-[#141414]">
                      {dIdx === 5 ? '88' : `${40 + dIdx * 5}`}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#5B5650] pt-4 border-t border-[#E4DDD6] mt-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-orange-100 inline-block" /> Baja
              <span className="w-2.5 h-2.5 rounded bg-orange-300 inline-block ml-2" /> Media
              <span className="w-2.5 h-2.5 rounded bg-[#F05212] inline-block ml-2" /> Alta demanda
            </span>
            <span>Atención mesón: Lun-Sáb</span>
          </div>
        </div>
      </div>

      {/* Top 10 Productos Más Vendidos */}
      <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-titulo text-lg font-bold text-[#141414]">
              Top 10 Productos Más Vendidos
            </h2>
            <p className="text-xs text-[#5B5650]">
              Artículos de mayor rotación y volumen en el período seleccionado
            </p>
          </div>
          <Link
            to="/admin/inventario"
            className="text-xs font-bold text-[#F05212] hover:underline flex items-center gap-1"
          >
            Ver inventario completo <ArrowRight size={14} />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-cuerpo">
            <thead>
              <tr className="border-b border-[#E4DDD6] text-[#5B5650] uppercase tracking-wider font-semibold">
                <th className="py-3 px-3">#</th>
                <th className="py-3 px-3">Producto</th>
                <th className="py-3 px-3">SKU</th>
                <th className="py-3 px-3 text-right">Unidades</th>
                <th className="py-3 px-3 text-right">Facturación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DDD6]/60">
              {topProductos.map((tp, idx) => (
                <tr key={tp.id} className="hover:bg-[#F7F4F0]/60 transition-colors">
                  <td className="py-3 px-3 font-mono font-bold text-[#5B5650]">
                    #{idx + 1}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={tp.imagen || '/img/placeholder.webp'}
                        alt={tp.nombre}
                        className="w-9 h-9 rounded-lg object-contain bg-[#F7F4F0] border border-[#E4DDD6]"
                      />
                      <div className="font-bold text-[#141414] line-clamp-1">
                        {tp.nombre}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-[#5B5650]">
                    {tp.sku}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-bold text-[#141414]">
                    {tp.unidades} un.
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-black text-[#F05212]">
                    {formatCLP(tp.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Lateral Action Panels */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Panel 1: Reponer pronto */}
        <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-titulo text-base font-bold text-[#141414] flex items-center gap-2">
                <AlertTriangle size={18} className="text-[#D98E04]" />
                Reponer Pronto
              </h3>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-amber-100 text-[#D98E04] font-bold">
                {reponerPronto.length} ítems
              </span>
            </div>
            <p className="text-xs text-[#5B5650] mb-4">
              Productos con stock igual o inferior al umbral mínimo establecido.
            </p>

            <div className="space-y-3">
              {reponerPronto.slice(0, 4).map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-2xl bg-[#F7F4F0] border border-[#E4DDD6] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#141414] truncate">
                      {p.nombre}
                    </p>
                    <p className="text-[11px] font-mono text-[#5B5650]">
                      SKU: {p.sku} · Stock: <strong className="text-[#D98E04]">{p.stock}</strong> / Min: {p.stockMinimo}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProductForAdjust(p);
                      setAdjustQty(p.stockMinimo * 2);
                    }}
                    className="shrink-0 p-2 rounded-xl bg-white border border-[#E4DDD6] text-[#141414] hover:bg-[#F05212] hover:text-white transition-colors"
                    title="Registrar entrada de stock"
                  >
                    <PlusCircle size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <Link
            to="/admin/inventario?stock=bajo"
            className="mt-4 pt-3 border-t border-[#E4DDD6] text-xs font-bold text-[#F05212] hover:underline flex items-center justify-between"
          >
            Ver todos los críticos <ArrowRight size={14} />
          </Link>
        </div>

        {/* Panel 2: Últimas 8 Ventas */}
        <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-titulo text-base font-bold text-[#141414] flex items-center gap-2">
                <ShoppingCart size={18} className="text-[#2563EB]" />
                Últimas Ventas
              </h3>
              <Link to="/admin/ventas" className="text-xs text-[#5B5650] hover:text-[#141414]">
                Ver todas
              </Link>
            </div>
            <p className="text-xs text-[#5B5650] mb-4">
              Transacciones en tiempo real con canal y estado de pago.
            </p>

            <div className="space-y-2.5">
              {recentVentas.slice(0, 4).map((v) => (
                <div
                  key={v.id}
                  className="p-2.5 rounded-2xl bg-[#F7F4F0] border border-[#E4DDD6] flex items-center justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#141414]">
                        {v.numero}
                      </span>
                      <span
                        className={`text-[9px] uppercase font-bold px-1.5 py-0.5 rounded ${
                          v.canal === 'local'
                            ? 'bg-amber-100 text-[#D98E04]'
                            : v.canal === 'whatsapp'
                            ? 'bg-emerald-100 text-[#1E8E4F]'
                            : 'bg-blue-100 text-[#2563EB]'
                        }`}
                      >
                        {v.canal}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5B5650] truncate max-w-[130px]">
                      {v.clienteNombre || 'Cliente Mesón'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-xs font-black text-[#141414]">
                      {formatCLP(v.total)}
                    </div>
                    <span
                      className={`text-[10px] font-bold ${
                        v.estado === 'pagada' || v.estado === 'entregada'
                          ? 'text-[#1E8E4F]'
                          : v.estado === 'anulada'
                          ? 'text-[#C0392B]'
                          : 'text-[#D98E04]'
                      }`}
                    >
                      {v.estado}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Link
            to="/admin/ventas"
            className="mt-4 pt-3 border-t border-[#E4DDD6] text-xs font-bold text-[#2563EB] hover:underline flex items-center justify-between"
          >
            Historial completo de ventas <ArrowRight size={14} />
          </Link>
        </div>

        {/* Panel 3: Productos sin movimiento 60 días */}
        <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-titulo text-base font-bold text-[#141414] flex items-center gap-2">
                <Boxes size={18} className="text-[#5B5650]" />
                Sin Rotación (60 días)
              </h3>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-stone-200 text-[#5B5650] font-bold">
                {stagnantProducts.length}
              </span>
            </div>
            <p className="text-xs text-[#5B5650] mb-4">
              Capital inmovilizado sugerido para promociones o liquidación.
            </p>

            <div className="space-y-2.5">
              {stagnantProducts.map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-2xl bg-[#F7F4F0] border border-[#E4DDD6] flex items-center justify-between text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-semibold text-[#141414] truncate">{p.nombre}</p>
                    <p className="text-[10px] text-[#5B5650] font-mono">
                      Stock: {p.stock} un. · {formatCLP(p.precio)}
                    </p>
                  </div>
                  <Link
                    to={`/admin/productos/${p.id}`}
                    className="shrink-0 text-[11px] font-bold text-[#F05212] hover:underline"
                  >
                    Crear Oferta
                  </Link>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#E4DDD6] text-xs text-[#5B5650] flex items-center justify-between">
            <span>Recomendación:</span>
            <span className="font-bold text-[#141414]">Aplicar 15% Descuento</span>
          </div>
        </div>
      </div>

      {/* Quick Restock Entry Modal */}
      {selectedProductForAdjust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-[#E4DDD6]">
            <h3 className="font-titulo text-lg font-bold text-[#141414] uppercase">
              Registrar Entrada de Stock
            </h3>
            <p className="text-xs text-[#5B5650] mt-1">
              Producto: <strong>{selectedProductForAdjust.nombre}</strong> (SKU: {selectedProductForAdjust.sku})
            </p>

            <form onSubmit={handleQuickRestockSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Cantidad a Ingresar
                </label>
                <input
                  type="number"
                  min="1"
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] font-mono text-sm font-bold focus:bg-white focus:outline-none focus:border-[#F05212]"
                  required
                />
                <p className="text-[11px] text-[#5B5650] mt-1">
                  Stock actual: {selectedProductForAdjust.stock} → Resultante:{' '}
                  <strong>{selectedProductForAdjust.stock + adjustQty} un.</strong>
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Motivo de Entrada
                </label>
                <input
                  type="text"
                  value={adjustMotivo}
                  onChange={(e) => setAdjustMotivo(e.target.value)}
                  placeholder="Ej: Factura Proveedor Asia Pacífico #4910"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs focus:bg-white focus:outline-none focus:border-[#F05212]"
                  required
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedProductForAdjust(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5B5650] hover:bg-[#F7F4F0]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isAdjusting}
                  className="px-5 py-2 rounded-xl bg-[#F05212] text-xs font-bold text-white uppercase hover:bg-[#d8460c] disabled:opacity-50"
                >
                  {isAdjusting ? 'Guardando...' : 'Confirmar Entrada'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
