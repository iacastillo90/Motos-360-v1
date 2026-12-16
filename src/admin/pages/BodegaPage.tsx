import { CATEGORIAS_ADMIN, nombreCategoria, nombreSubcategoria, urlEnTienda } from '../catalogoAdmin';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Boxes,
  Search,
  Filter,
  Download,
  Upload,
  Warehouse,
  PackageX,
  TrendingDown,
  Tag,
  ArrowUpDown,
  History,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  FileSpreadsheet,
  Edit,
  SlidersHorizontal,
  X,
  FileCheck,
  AlertCircle,
} from 'lucide-react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  createColumnHelper,
  flexRender,
  SortingState,
} from '@tanstack/react-table';
import * as XLSX from 'xlsx';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useAdminToast } from '../context/AdminToastContext';
import { adminDataService } from '../services';
import type { AdminProducto, MovimientoStock } from '../types';

const columnHelper = createColumnHelper<AdminProducto>();

export function BodegaPage() {
  const { isAdmin, user } = useAdminAuth();
  const { showToast } = useAdminToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [productos, setProductos] = useState<AdminProducto[]>([]);
  const [loading, setLoading] = useState(true);
  const [sorting, setSorting] = useState<SortingState>([]);

  // Filters state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoria, setSelectedCategoria] = useState<string>('todos');
  const [selectedStockStatus, setSelectedStockStatus] = useState<string>(
    searchParams.get('stock') || 'todos'
  );
  const [selectedEstado, setSelectedEstado] = useState<string>('todos');

  // Quick adjust stock modal
  const [adjustTarget, setAdjustTarget] = useState<AdminProducto | null>(null);
  const [adjustTipo, setAdjustTipo] = useState<'entrada' | 'ajuste' | 'merma' | 'devolucion'>('entrada');
  const [adjustCantidad, setAdjustCantidad] = useState<number>(5);
  const [adjustMotivo, setAdjustMotivo] = useState<string>('');
  const [isSubmittingAdjust, setIsSubmittingAdjust] = useState(false);

  // Kárdex drawer
  const [kardexProduct, setKardexProduct] = useState<AdminProducto | null>(null);
  const [kardexHistory, setKardexHistory] = useState<MovimientoStock[]>([]);
  const [loadingKardex, setLoadingKardex] = useState(false);

  // Bulk import modal
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkParsedRows, setBulkParsedRows] = useState<
    { sku: string; cantidad: number; isValid: boolean; errorMsg?: string; producto?: AdminProducto }[]
  >([]);
  const [bulkMotivo, setBulkMotivo] = useState('Recepción masiva de bodega');
  const [isProcessingBulk, setIsProcessingBulk] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchInventory = async () => {
    try {
      setLoading(true);
      const res = await adminDataService.getProductos({ pageSize: 500 });
      setProductos(res.data);
    } catch (err: any) {
      showToast('error', 'Error al cargar productos: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInventory();
  }, []);

  // Update filter from searchParams if navigated with ?stock=bajo
  useEffect(() => {
    const st = searchParams.get('stock');
    if (st) {
      setSelectedStockStatus(st);
    }
  }, [searchParams]);

  // Resumen de bodega (sobre todos los productos, no sobre el filtro)
  const resumen = useMemo(() => {
    let unidades = 0, valor = 0, bajo = 0, agotados = 0, ok = 0;
    for (const p of productos) {
      unidades += p.stock;
      valor += p.stock * (p.costo || 0);
      if (p.stock === 0) agotados++;
      else if (p.stock <= p.stockMinimo) bajo++;
      else ok++;
    }
    return { unidades, valor, bajo, agotados, ok, productos: productos.length };
  }, [productos]);

  // Filtered dataset
  const filteredData = useMemo(() => {
    return productos.filter((p) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchSku = p.sku.toLowerCase().includes(q);
        const matchName = p.nombre.toLowerCase().includes(q);
        const matchBrand = p.marca.toLowerCase().includes(q);
        if (!matchSku && !matchName && !matchBrand) return false;
      }

      // Category
      if (selectedCategoria !== 'todos' && p.categoria !== selectedCategoria) {
        return false;
      }

      // Stock status
      if (selectedStockStatus !== 'todos') {
        if (selectedStockStatus === 'ok' && (p.stock <= p.stockMinimo || p.stock === 0)) return false;
        if (selectedStockStatus === 'bajo' && (p.stock > p.stockMinimo || p.stock === 0)) return false;
        if (selectedStockStatus === 'agotado' && p.stock > 0) return false;
      }

      // Estado de publicación
      if (selectedEstado !== 'todos' && p.estado !== selectedEstado) {
        return false;
      }

      return true;
    });
  }, [productos, searchQuery, selectedCategoria, selectedStockStatus, selectedEstado]);

  // Load kardex drawer
  const openKardex = async (p: AdminProducto) => {
    setKardexProduct(p);
    setLoadingKardex(true);
    try {
      const history = await adminDataService.getKardexByProducto(p.id);
      setKardexHistory(history);
    } catch (e: any) {
      showToast('error', 'Error al obtener kárdex: ' + e.message);
    } finally {
      setLoadingKardex(false);
    }
  };

  // Submit quick adjust
  const handleConfirmAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    if (!adjustMotivo.trim()) {
      showToast('error', 'El motivo del ajuste es obligatorio.');
      return;
    }

    try {
      setIsSubmittingAdjust(true);
      await adminDataService.ajustarStock({
        productoId: adjustTarget.id,
        tipo: adjustTipo,
        cantidad: adjustCantidad,
        motivo: adjustMotivo.trim(),
      });
      showToast('success', `Stock actualizado para ${adjustTarget.sku}.`);
      setAdjustTarget(null);
      setAdjustMotivo('');
      await fetchInventory();
    } catch (err: any) {
      showToast('error', err.message || 'Error al ajustar stock');
    } finally {
      setIsSubmittingAdjust(false);
    }
  };

  // Export to Excel
  const handleExportExcel = () => {
    try {
      const rows = filteredData.map((p) => {
        const item: any = {
          SKU: p.sku,
          Nombre: p.nombre,
          Categoría: p.categoria,
          Subcategoría: p.subcategoria,
          Marca: p.marca,
          'Stock Actual': p.stock,
          'Stock Mínimo': p.stockMinimo,
          EstadoStock: p.stock === 0 ? 'Agotado' : p.stock <= p.stockMinimo ? 'Bajo' : 'OK',
          Publicación: p.estado,
          'Ubicación Bodega': p.ubicacionBodega || 'Lira 683',
        };
        if (isAdmin) {
          item['Costo Unitario'] = p.costo;
          item['Valorización Bodega'] = p.stock * p.costo;
        }
        return item;
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, 'Bodega');
      XLSX.writeFile(
        wb,
        `Motos360_Bodega_${format(new Date(), 'yyyy-MM-dd_HHmm')}.xlsx`
      );
      showToast('success', 'Bodega exportada a Excel.');
    } catch (err: any) {
      showToast('error', 'Error al exportar: ' + err.message);
    }
  };

  // Bulk File Upload handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws) as any[];

        const parsed = data.map((row) => {
          const sku = String(row.SKU || row.sku || '').trim();
          const cantidad = parseInt(row.Cantidad || row.cantidad || row.Stock || row.stock, 10);
          const found = productos.find((p) => p.sku.toLowerCase() === sku.toLowerCase());

          let isValid = true;
          let errorMsg = '';
          if (!sku) {
            isValid = false;
            errorMsg = 'SKU vacío';
          } else if (!found) {
            isValid = false;
            errorMsg = 'SKU no existe en catálogo';
          } else if (isNaN(cantidad) || cantidad <= 0) {
            isValid = false;
            errorMsg = 'Cantidad inválida';
          }

          return {
            sku,
            cantidad: isNaN(cantidad) ? 0 : cantidad,
            isValid,
            errorMsg,
            producto: found,
          };
        });

        setBulkParsedRows(parsed);
      } catch (err: any) {
        showToast('error', 'Error al leer archivo: ' + err.message);
      }
    };
    reader.readAsBinaryString(file);
  };

  // Confirm bulk import
  const handleConfirmBulk = async () => {
    const validRows = bulkParsedRows.filter((r) => r.isValid && r.producto);
    if (validRows.length === 0) {
      showToast('error', 'No hay filas válidas para procesar.');
      return;
    }

    try {
      setIsProcessingBulk(true);
      for (const row of validRows) {
        await adminDataService.ajustarStock({
          productoId: row.producto!.id,
          tipo: 'entrada',
          cantidad: row.cantidad,
          motivo: bulkMotivo,
        });
      }
      showToast('success', `Se procesaron exitosamente ${validRows.length} ítems.`);
      setBulkModalOpen(false);
      setBulkParsedRows([]);
      await fetchInventory();
    } catch (err: any) {
      showToast('error', 'Error en la carga masiva: ' + err.message);
    } finally {
      setIsProcessingBulk(false);
    }
  };

  // TanStack Table columns definition
  const columns = useMemo(
    () => [
      columnHelper.accessor('imagenes', {
        header: 'Foto',
        cell: (info) => {
          const imgs = info.getValue();
          const url = imgs?.[0]?.url || '/img/placeholder.webp';
          return (
            <img
              src={url}
              alt=""
              className="w-10 h-10 rounded-xl object-contain bg-[#F7F4F0] border border-[#E4DDD6]"
            />
          );
        },
      }),
      columnHelper.accessor('sku', {
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
            className="flex items-center gap-1 font-mono uppercase text-xs hover:text-[#141414]"
          >
            SKU
            <ArrowUpDown size={12} />
          </button>
        ),
        cell: (info) => (
          <span className="font-mono font-bold text-xs text-[#141414]">
            {info.getValue()}
          </span>
        ),
      }),
      columnHelper.accessor('nombre', {
        header: 'Producto',
        cell: (info) => {
          const p = info.row.original;
          return (
            <div className="max-w-[280px]">
              <Link
                to={`/admin/productos/${p.id}`}
                className="font-bold text-xs text-[#141414] hover:text-[#F05212] line-clamp-1 transition-colors"
              >
                {p.nombre}
              </Link>
              <div className="text-[11px] text-[#5B5650] flex items-center gap-1.5 mt-0.5">
                <span className="font-medium">{p.marca}</span>
                <span>•</span>
                <span>{nombreSubcategoria(p.categoria, p.subcategoria)}</span>
                {p.ubicacionBodega && (
                  <>
                    <span>•</span>
                    <span className="font-mono text-[10px] text-stone-500">
                      {p.ubicacionBodega}
                    </span>
                  </>
                )}
              </div>
            </div>
          );
        },
      }),
      columnHelper.accessor('stock', {
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
            className="flex items-center gap-1 uppercase text-xs hover:text-[#141414]"
          >
            Stock
            <ArrowUpDown size={12} />
          </button>
        ),
        cell: (info) => {
          const p = info.row.original;
          const isAgotado = p.stock === 0;
          const isBajo = p.stock <= p.stockMinimo && !isAgotado;

          return (
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono text-sm font-bold ${
                    isAgotado
                      ? 'text-[#C0392B]'
                      : isBajo
                      ? 'text-[#D98E04]'
                      : 'text-[#141414]'
                  }`}
                >
                  {p.stock}
                </span>
                <span className="text-[11px] text-[#5B5650] font-mono">
                  / min {p.stockMinimo}
                </span>
              </div>
              <div className="mt-1">
                {isAgotado && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-bold text-[#C0392B]">
                    <XCircle size={10} /> Agotado
                  </span>
                )}
                {isBajo && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-[#D98E04]">
                    <AlertTriangle size={10} /> Bajo
                  </span>
                )}
                {!isAgotado && !isBajo && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#1E8E4F]">
                    <CheckCircle2 size={10} /> Óptimo
                  </span>
                )}
              </div>
            </div>
          );
        },
      }),
      ...(isAdmin
        ? [
            columnHelper.accessor('costo', {
              id: 'valorizacion',
              header: 'Valor Bodega',
              cell: (info: any) => {
                const p = info.row.original;
                const totalValor = p.stock * p.costo;
                return (
                  <div>
                    <div className="font-mono text-xs font-bold text-stone-700">
                      ${totalValor.toLocaleString('es-CL')}
                    </div>
                    <div className="font-mono text-[10px] text-[#5B5650]">
                      Costo: ${p.costo.toLocaleString('es-CL')}
                    </div>
                  </div>
                );
              },
            }),
          ]
        : []),
      columnHelper.display({
        id: 'acciones',
        header: 'Acciones',
        cell: (info) => {
          const p = info.row.original;
          return (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setAdjustTarget(p);
                  setAdjustCantidad(5);
                  setAdjustMotivo('');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-orange-50 text-[#F05212] hover:bg-[#F05212] hover:text-white transition-colors text-xs font-bold"
                title="Ajuste rápido de stock"
              >
                Ajustar
              </button>
              <button
                type="button"
                onClick={() => openKardex(p)}
                className="p-1.5 rounded-lg text-[#5B5650] hover:bg-[#F7F4F0] hover:text-[#141414] transition-colors"
                title="Ver kárdex de movimientos"
              >
                <History size={16} />
              </button>
              <Link
                to={`/admin/productos/${p.id}`}
                className="p-1.5 rounded-lg text-[#5B5650] hover:bg-[#F7F4F0] hover:text-[#141414] transition-colors"
                title="Editar producto"
              >
                <Edit size={16} />
              </Link>
            </div>
          );
        },
      }),
    ],
    [isAdmin]
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: {
        pageSize: 15,
      },
    },
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-titulo text-2xl md:text-3xl font-black text-[#141414] uppercase tracking-tight flex items-center gap-2">
            Bodega
          </h1>
          <p className="text-xs md:text-sm text-[#5B5650] font-cuerpo">
            Unidades físicas en Lira 683: cuánto hay, dónde está, ingresos, ajustes y su historial.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setBulkModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E4DDD6] bg-white px-3.5 py-2 text-xs font-bold text-[#141414] hover:border-naranja transition-colors shadow-sm"
          >
            <Upload size={14} className="text-[#F05212]" />
            Carga Masiva Excel
          </button>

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

      {/* Resumen de bodega */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-[#E4DDD6] shadow-sm">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-[#5B5650]">
            <Warehouse size={14} className="text-[#F05212]" /> Unidades en bodega
          </div>
          <div className="mt-1 font-titulo text-2xl font-black text-[#141414]">
            {resumen.unidades.toLocaleString('es-CL')}
          </div>
          <div className="text-[11px] text-[#5B5650]">{resumen.productos} productos distintos</div>
        </div>
        {isAdmin ? (
          <div className="bg-white rounded-2xl p-4 border border-[#E4DDD6] shadow-sm">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-[#5B5650]">
              <Boxes size={14} className="text-[#F05212]" /> Valor en bodega
            </div>
            <div className="mt-1 font-titulo text-2xl font-black text-[#141414]">
              ${resumen.valor.toLocaleString('es-CL')}
            </div>
            <div className="text-[11px] text-[#5B5650]">A precio de costo</div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-4 border border-[#E4DDD6] shadow-sm">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-[#5B5650]">
              <CheckCircle2 size={14} className="text-emerald-600" /> Stock óptimo
            </div>
            <div className="mt-1 font-titulo text-2xl font-black text-[#141414]">{resumen.ok}</div>
            <div className="text-[11px] text-[#5B5650]">productos sobre el mínimo</div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setSelectedStockStatus('bajo')}
          className={`text-left bg-white rounded-2xl p-4 border shadow-sm transition-colors hover:border-amber-400 ${
            selectedStockStatus === 'bajo' ? 'border-amber-400 ring-2 ring-amber-100' : 'border-[#E4DDD6]'
          }`}
        >
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-[#5B5650]">
            <TrendingDown size={14} className="text-amber-500" /> Bajo el mínimo
          </div>
          <div className="mt-1 font-titulo text-2xl font-black text-amber-600">{resumen.bajo}</div>
          <div className="text-[11px] text-[#5B5650]">Toca para ver cuáles reponer</div>
        </button>
        <button
          type="button"
          onClick={() => setSelectedStockStatus('agotado')}
          className={`text-left bg-white rounded-2xl p-4 border shadow-sm transition-colors hover:border-red-400 ${
            selectedStockStatus === 'agotado' ? 'border-red-400 ring-2 ring-red-100' : 'border-[#E4DDD6]'
          }`}
        >
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-[#5B5650]">
            <PackageX size={14} className="text-red-500" /> Agotados
          </div>
          <div className="mt-1 font-titulo text-2xl font-black text-red-600">{resumen.agotados}</div>
          <div className="text-[11px] text-[#5B5650]">Toca para verlos</div>
        </button>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-dashed border-[#E4DDD6] bg-[#F7F4F0] px-4 py-2.5 text-xs text-[#5B5650]">
        <Tag size={14} className="mt-0.5 shrink-0 text-[#F05212]" />
        <span>
          Bodega solo cuenta unidades. Para cambiar fotos, textos o precios, o crear un producto nuevo, entra a{' '}
          <Link to="/admin/productos" className="font-bold text-[#F05212] hover:underline">
            Productos
          </Link>
          .
        </span>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-white rounded-2xl p-4 border border-[#E4DDD6] shadow-sm flex flex-col md:flex-row items-stretch md:items-center gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B5650]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por SKU, nombre, marca..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs text-[#141414] focus:bg-white focus:outline-none focus:border-[#F05212] transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Categoría Filter */}
        <select
          value={selectedCategoria}
          onChange={(e) => setSelectedCategoria(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F05212]"
        >
          <option value="todos">Todas las Categorías</option>
          {CATEGORIAS_ADMIN.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>

        {/* Stock status filter */}
        <select
          value={selectedStockStatus}
          onChange={(e) => setSelectedStockStatus(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F05212]"
        >
          <option value="todos">Todo el Stock</option>
          <option value="ok">Stock Óptimo</option>
          <option value="bajo">Stock Bajo (Crítico)</option>
          <option value="agotado">Sin Stock (Agotado)</option>
        </select>

        {/* Estado publicación */}
        <select
          value={selectedEstado}
          onChange={(e) => setSelectedEstado(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F05212]"
        >
          <option value="todos">Todos los Estados</option>
          <option value="publicado">Publicado</option>
          <option value="borrador">Borrador</option>
          <option value="archivado">Archivado</option>
        </select>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-3xl border border-[#E4DDD6] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-cuerpo">
            <thead className="bg-[#F7F4F0] border-b border-[#E4DDD6]">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <th
                      key={header.id}
                      className="py-3 px-4 font-titulo text-xs uppercase font-bold text-[#5B5650] tracking-wider"
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-[#E4DDD6]/60">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="py-12 text-center text-[#5B5650]">
                    No se encontraron productos con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F7F4F0]/60 transition-colors">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="py-3 px-4 align-middle">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Toolbar */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-[#E4DDD6] bg-white text-xs">
          <span className="text-[#5B5650]">
            Mostrando {table.getRowModel().rows.length} de {filteredData.length} productos
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="px-3 py-1.5 rounded-lg border border-[#E4DDD6] text-xs font-semibold hover:bg-[#F7F4F0] disabled:opacity-40"
            >
              Anterior
            </button>
            <span className="font-mono text-xs font-bold px-2">
              Página {table.getState().pagination.pageIndex + 1} de {table.getPageCount() || 1}
            </span>
            <button
              type="button"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="px-3 py-1.5 rounded-lg border border-[#E4DDD6] text-xs font-semibold hover:bg-[#F7F4F0] disabled:opacity-40"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>

      {/* MODAL 1: Quick Adjust Stock */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-[#E4DDD6]">
            <div className="flex items-center justify-between border-b border-[#E4DDD6] pb-3">
              <div>
                <h3 className="font-titulo text-lg font-bold text-[#141414] uppercase">
                  Ajuste Rápido de Stock
                </h3>
                <p className="text-xs text-[#5B5650]">
                  {adjustTarget.nombre} · SKU: <strong>{adjustTarget.sku}</strong>
                </p>
              </div>
              <button
                onClick={() => setAdjustTarget(null)}
                className="text-[#5B5650] hover:text-[#141414]"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmAdjust} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Tipo de Operación
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'entrada', label: 'Entrada (+)', desc: 'Recepción proveedor' },
                      { id: 'devolucion', label: 'Devolución (+)', desc: 'Reintegro de cliente' },
                      { id: 'merma', label: 'Merma (-)', desc: 'Dañado / Pérdida' },
                      { id: 'ajuste', label: 'Ajuste Kárdex', desc: 'Conteo físico' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAdjustTipo(t.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        adjustTipo === t.id
                          ? 'border-[#F05212] bg-orange-50/70 text-[#141414]'
                          : 'border-[#E4DDD6] text-[#5B5650] hover:bg-[#F7F4F0]'
                      }`}
                    >
                      <div className="font-bold text-xs">{t.label}</div>
                      <div className="text-[10px] text-[#5B5650]">{t.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Cantidad ({adjustTipo === 'ajuste' ? 'Nuevo Stock Total' : 'Unidades a Modificar'})
                </label>
                <input
                  type="number"
                  min={adjustTipo === 'ajuste' ? '0' : '1'}
                  value={adjustCantidad}
                  onChange={(e) => setAdjustCantidad(parseInt(e.target.value) || 0)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] font-mono text-sm font-bold focus:bg-white focus:outline-none focus:border-[#F05212]"
                  required
                />
                <div className="text-[11px] text-[#5B5650] mt-1 font-mono">
                  Stock actual: {adjustTarget.stock} → Resultante estimada:{' '}
                  <strong>
                    {adjustTipo === 'entrada'
                      ? adjustTarget.stock + adjustCantidad
                      : adjustTipo === 'ajuste'
                      ? adjustCantidad
                      : Math.max(0, adjustTarget.stock - adjustCantidad)}{' '}
                    unidades
                  </strong>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Motivo Obligatorio (Auditoría)
                </label>
                <textarea
                  value={adjustMotivo}
                  onChange={(e) => setAdjustMotivo(e.target.value)}
                  placeholder="Ej: Conteo físico bodega Lira, reposición de proveedor..."
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs focus:bg-white focus:outline-none focus:border-[#F05212]"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5B5650] hover:bg-[#F7F4F0]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAdjust}
                  className="px-5 py-2 rounded-xl bg-[#F05212] text-xs font-bold text-white uppercase hover:bg-[#d8460c] disabled:opacity-50"
                >
                  {isSubmittingAdjust ? 'Registrando...' : 'Confirmar Ajuste'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DRAWER 2: Kárdex Slide-over */}
      {kardexProduct && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col justify-between overflow-hidden">
            {/* Header */}
            <div className="p-6 border-b border-[#E4DDD6] flex items-center justify-between bg-[#F7F4F0]">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#151311] text-white font-bold">
                    {kardexProduct.sku}
                  </span>
                  <span className="text-xs text-[#5B5650]">Kárdex de Movimientos</span>
                </div>
                <h3 className="font-titulo text-lg font-bold text-[#141414] mt-1 line-clamp-1">
                  {kardexProduct.nombre}
                </h3>
              </div>
              <button
                onClick={() => setKardexProduct(null)}
                className="p-2 rounded-xl hover:bg-stone-200 text-[#141414]"
              >
                <X size={20} />
              </button>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-orange-50 border border-orange-200">
                <div>
                  <span className="text-xs text-[#5B5650] font-semibold">Stock Actual Disponible</span>
                  <div className="font-mono text-2xl font-black text-[#F05212]">
                    {kardexProduct.stock} unidades
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-[#5B5650]">Ubicación</span>
                  <div className="font-mono text-xs font-bold text-[#141414]">
                    {kardexProduct.ubicacionBodega || 'Lira 683'}
                  </div>
                </div>
              </div>

              {loadingKardex ? (
                <div className="py-12 text-center text-xs text-[#5B5650] animate-pulse">
                  Cargando trazabilidad de kárdex...
                </div>
              ) : kardexHistory.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#5B5650]">
                  No hay movimientos registrados para este artículo.
                </div>
              ) : (
                <div className="relative border-l-2 border-[#E4DDD6] ml-3 pl-5 space-y-6">
                  {kardexHistory.map((mov) => {
                    const isPositive = mov.tipo === 'entrada' || mov.tipo === 'devolucion';
                    return (
                      <div key={mov.id} className="relative group">
                        {/* Dot indicator */}
                        <div
                          className={`absolute -left-[27px] top-1.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                            isPositive ? 'bg-[#1E8E4F]' : 'bg-[#C0392B]'
                          }`}
                        />

                        <div className="bg-[#F7F4F0] p-4 rounded-2xl border border-[#E4DDD6]">
                          <div className="flex items-center justify-between">
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                                isPositive
                                  ? 'bg-emerald-100 text-[#1E8E4F]'
                                  : 'bg-red-100 text-[#C0392B]'
                              }`}
                            >
                              {mov.tipo}
                            </span>
                            <span className="font-mono text-[11px] text-[#5B5650]">
                              {format(new Date(mov.createdAt), 'dd-MM-yyyy HH:mm', { locale: es })}
                            </span>
                          </div>

                          <div className="mt-2 flex items-center justify-between">
                            <div>
                              <div className="font-mono text-sm font-bold text-[#141414]">
                                {isPositive ? `+${mov.cantidad}` : `-${mov.cantidad}`} un.
                              </div>
                              <p className="text-xs text-[#5B5650] mt-0.5">
                                Motivo: <em>{mov.motivo}</em>
                              </p>
                            </div>
                            <div className="text-right">
                              <span className="text-[10px] text-[#5B5650]">Stock Resultante</span>
                              <div className="font-mono text-sm font-black text-[#141414]">
                                {mov.stockResultante} un.
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-[#E4DDD6] bg-[#F7F4F0] text-center">
              <button
                type="button"
                onClick={() => setKardexProduct(null)}
                className="w-full py-2.5 rounded-xl bg-[#151311] text-white text-xs font-bold uppercase tracking-wider"
              >
                Cerrar Kárdex
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Bulk Import Excel */}
      {bulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl border border-[#E4DDD6] max-h-[90vh] flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-[#E4DDD6] pb-3">
              <div>
                <h3 className="font-titulo text-lg font-bold text-[#141414] uppercase">
                  Carga Masiva de Stock por Excel / CSV
                </h3>
                <p className="text-xs text-[#5B5650]">
                  Sube una planilla con columnas <code>SKU</code> y <code>Cantidad</code>.
                </p>
              </div>
              <button
                onClick={() => setBulkModalOpen(false)}
                className="text-[#5B5650] hover:text-[#141414]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="py-4 space-y-4 overflow-y-auto flex-1">
              {/* File input drag/drop box */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[#E4DDD6] hover:border-[#F05212] rounded-2xl p-6 text-center cursor-pointer bg-[#F7F4F0] transition-colors"
              >
                <FileSpreadsheet size={36} className="mx-auto text-[#F05212] mb-2" />
                <p className="text-xs font-bold text-[#141414]">
                  Haz clic aquí o arrastra tu archivo Excel / CSV
                </p>
                <p className="text-[11px] text-[#5B5650] mt-1">
                  Formatos admitidos: .xlsx, .xls, .csv
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </div>

              {/* Preview table of parsed rows */}
              {bulkParsedRows.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-[#141414]">
                      Vista Previa ({bulkParsedRows.length} filas detectadas)
                    </span>
                    <span className="text-[11px] text-[#1E8E4F] font-bold">
                      {bulkParsedRows.filter((r) => r.isValid).length} válidas /{' '}
                      {bulkParsedRows.filter((r) => !r.isValid).length} con error
                    </span>
                  </div>

                  <div className="max-h-48 overflow-y-auto border border-[#E4DDD6] rounded-xl text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-[#F7F4F0] border-b border-[#E4DDD6] text-[#5B5650]">
                        <tr>
                          <th className="p-2">Estado</th>
                          <th className="p-2">SKU</th>
                          <th className="p-2">Producto Encontrado</th>
                          <th className="p-2 text-right">Cantidad</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4DDD6]/60">
                        {bulkParsedRows.map((row, i) => (
                          <tr
                            key={i}
                            className={row.isValid ? 'bg-white' : 'bg-red-50 text-red-700'}
                          >
                            <td className="p-2">
                              {row.isValid ? (
                                <CheckCircle2 size={14} className="text-[#1E8E4F]" />
                              ) : (
                                <span title={row.errorMsg}>
                                  <AlertCircle size={14} className="text-[#C0392B]" />
                                </span>
                              )}
                            </td>
                            <td className="p-2 font-mono font-bold">{row.sku}</td>
                            <td className="p-2 truncate max-w-[200px]">
                              {row.producto?.nombre || (
                                <span className="italic">{row.errorMsg}</span>
                              )}
                            </td>
                            <td className="p-2 text-right font-mono font-bold">
                              +{row.cantidad}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Motivo input */}
                  <div className="mt-3">
                    <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                      Motivo de la Carga Masiva
                    </label>
                    <input
                      type="text"
                      value={bulkMotivo}
                      onChange={(e) => setBulkMotivo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E4DDD6] text-xs bg-[#F7F4F0] focus:bg-white focus:outline-none focus:border-[#F05212]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#E4DDD6] flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5B5650] hover:bg-[#F7F4F0]"
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={
                  isProcessingBulk ||
                  bulkParsedRows.filter((r) => r.isValid).length === 0
                }
                onClick={handleConfirmBulk}
                className="px-5 py-2 rounded-xl bg-[#F05212] text-xs font-bold text-white uppercase hover:bg-[#d8460c] disabled:opacity-40"
              >
                {isProcessingBulk ? 'Procesando...' : 'Aplicar Carga Masiva'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
