import { CATEGORIAS_ADMIN, nombreCategoria, nombreSubcategoria, urlEnTienda } from '../catalogoAdmin';
import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Package,
  Plus,
  Search,
  LayoutGrid,
  List,
  Filter,
  CheckCircle2,
  Archive,
  Trash2,
  Eye,
  Edit,
  ExternalLink,
  Star,
  MoreVertical,
  Layers,
  ArrowUpDown,
  Tag,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useAdminToast } from '../context/AdminToastContext';
import { adminDataService } from '../services';
import type { AdminProducto } from '../types';

export function ProductosPage() {
  const { isAdmin } = useAdminAuth();
  const { showToast } = useAdminToast();
  const navigate = useNavigate();

  const [productos, setProductos] = useState<AdminProducto[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoria, setSelectedCategoria] = useState('todos');
  const [selectedEstado, setSelectedEstado] = useState('todos');

  // Selected items for bulk operations
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<string>('');
  const [bulkPct, setBulkPct] = useState<string>('');

  // Edición rápida del precio desde la lista
  const [editPrecioId, setEditPrecioId] = useState<string | null>(null);
  const [precioDraft, setPrecioDraft] = useState('');

  const empezarEditarPrecio = (p: AdminProducto) => {
    setEditPrecioId(p.id);
    setPrecioDraft(String(p.precio));
  };

  const guardarPrecio = async (p: AdminProducto) => {
    const nuevo = Math.round(Number(precioDraft.replace(/[^0-9]/g, '')));
    setEditPrecioId(null);
    if (!nuevo || nuevo === p.precio) return;
    if (nuevo < 100) {
      showToast('error', 'El precio debe ser de al menos $100.');
      return;
    }
    try {
      // Si la oferta queda igual o más cara que el nuevo precio, se quita para no mostrar un descuento falso
      const quitarOferta = !!p.precioOferta && p.precioOferta >= nuevo;
      await adminDataService.updateProducto(p.id, { precio: nuevo, ...(quitarOferta ? { precioOferta: null } : {}) });
      showToast('success', `Precio de "${p.nombre}" actualizado a $${nuevo.toLocaleString('es-CL')}${quitarOferta ? ' (se quitó la oferta)' : ''}.`);
      await fetchProducts();
    } catch (err: any) {
      showToast('error', 'No se pudo guardar el precio: ' + err.message);
    }
  };

  const fetchProducts = async () => {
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
    fetchProducts();
  }, []);

  const filtered = useMemo(() => {
    return productos.filter((p) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchSku = p.sku.toLowerCase().includes(q);
        const matchName = p.nombre.toLowerCase().includes(q);
        const matchBrand = p.marca.toLowerCase().includes(q);
        if (!matchSku && !matchName && !matchBrand) return false;
      }
      if (selectedCategoria !== 'todos' && p.categoria !== selectedCategoria) {
        return false;
      }
      if (selectedEstado !== 'todos' && p.estado !== selectedEstado) {
        return false;
      }
      return true;
    });
  }, [productos, searchQuery, selectedCategoria, selectedEstado]);

  const toggleSelectAll = () => {
    if (selectedIds.length === filtered.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((p) => p.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleApplyBulk = async () => {
    if (selectedIds.length === 0 || !bulkAction) return;

    try {
      if (bulkAction === 'publicar') {
        for (const id of selectedIds) {
          await adminDataService.updateProducto(id, { estado: 'publicado' });
        }
        showToast('success', `${selectedIds.length} productos publicados.`);
      } else if (bulkAction === 'archivar') {
        for (const id of selectedIds) {
          await adminDataService.updateProducto(id, { estado: 'archivado' });
        }
        showToast('success', `${selectedIds.length} productos archivados.`);
      } else if (bulkAction === 'precio') {
        const pct = Number(bulkPct.replace(',', '.'));
        if (!pct || pct <= -90 || pct > 300) {
          showToast('error', 'Escribe un porcentaje válido, por ejemplo 5 para subir o -10 para bajar.');
          return;
        }
        const factor = 1 + pct / 100;
        const redondear = (v: number) => Math.max(100, Math.round((v * factor) / 100) * 100);
        const elegidos = productos.filter((p) => selectedIds.includes(p.id));
        const ejemplo = elegidos[0];
        const resumen = ejemplo
          ? `\nEjemplo: ${ejemplo.nombre}: $${ejemplo.precio.toLocaleString('es-CL')} → $${redondear(ejemplo.precio).toLocaleString('es-CL')}`
          : '';
        if (
          !window.confirm(
            `¿${pct > 0 ? 'Subir' : 'Bajar'} ${Math.abs(pct)}% el precio de ${elegidos.length} productos? Las ofertas cambian en la misma proporción y los precios se redondean a $100.${resumen}`
          )
        ) {
          return;
        }
        for (const p of elegidos) {
          await adminDataService.updateProducto(p.id, {
            precio: redondear(p.precio),
            ...(p.precioOferta ? { precioOferta: redondear(p.precioOferta) } : {}),
          });
        }
        showToast('success', `Precios de ${elegidos.length} productos ${pct > 0 ? 'subidos' : 'bajados'} ${Math.abs(pct)}%.`);
        setBulkPct('');
      } else if (bulkAction === 'eliminar') {
        if (!isAdmin) {
          showToast('error', 'Solo el Administrador puede eliminar productos.');
          return;
        }
        if (
          !window.confirm(
            `¿Estás seguro de eliminar permanentemente ${selectedIds.length} productos?`
          )
        ) {
          return;
        }
        for (const id of selectedIds) {
          await adminDataService.deleteProducto(id);
        }
        showToast('success', `${selectedIds.length} productos eliminados.`);
      }

      setSelectedIds([]);
      setBulkAction('');
      await fetchProducts();
    } catch (err: any) {
      showToast('error', 'Error en acción masiva: ' + err.message);
    }
  };

  const handleDeleteSingle = async (p: AdminProducto) => {
    if (!isAdmin) {
      showToast('error', 'Solo el Administrador puede eliminar productos.');
      return;
    }
    if (
      !window.confirm(`¿Eliminar producto "${p.nombre}"? Esta acción no se puede deshacer.`)
    ) {
      return;
    }

    try {
      await adminDataService.deleteProducto(p.id);
      showToast('success', `Producto ${p.sku} eliminado.`);
      await fetchProducts();
    } catch (err: any) {
      showToast('error', err.message);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-titulo text-2xl md:text-3xl font-black text-[#141414] uppercase tracking-tight">
            Catálogo de Productos
          </h1>
          <p className="text-xs md:text-sm text-[#5B5650] font-cuerpo">
            Lo que ve el cliente en la tienda: fotos, textos, precios y publicación. Las unidades se cuentan en Bodega.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* View Mode Toggle */}
          <div className="flex items-center bg-white border border-[#E4DDD6] rounded-xl p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'table'
                  ? 'bg-[#151311] text-white'
                  : 'text-[#5B5650] hover:text-[#141414]'
              }`}
              title="Vista de lista"
            >
              <List size={16} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#151311] text-white'
                  : 'text-[#5B5650] hover:text-[#141414]'
              }`}
              title="Vista de cuadrícula"
            >
              <LayoutGrid size={16} />
            </button>
          </div>

          <Link
            to="/admin/productos/nuevo"
            className="inline-flex items-center gap-2 rounded-xl bg-[#F05212] px-4 py-2.5 text-xs font-bold text-white uppercase hover:bg-[#d8460c] transition-all shadow-md active:scale-95"
          >
            <Plus size={16} />
            Nuevo Producto
          </Link>
        </div>
      </div>

      {/* Filter and Bulk Bar */}
      <div className="bg-white rounded-2xl p-4 border border-[#E4DDD6] shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 flex-wrap">
          {/* Search */}
          <div className="relative min-w-[240px] flex-1">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B5650]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por SKU, nombre, marca..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs focus:bg-white focus:outline-none focus:border-[#F05212]"
            />
          </div>

          {/* Categoría */}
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

          {/* Estado */}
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

        {/* Bulk Action Controls */}
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 bg-orange-50 px-3 py-1.5 rounded-xl border border-orange-200 animate-fade-in">
            <span className="text-xs font-bold text-[#F05212]">
              {selectedIds.length} seleccionados:
            </span>
            <select
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              className="px-2 py-1 rounded-lg border border-[#E4DDD6] bg-white text-xs font-semibold"
            >
              <option value="">Acción masiva...</option>
              <option value="publicar">Publicar</option>
              <option value="archivar">Archivar</option>
              <option value="precio">Cambiar precios en %</option>
              {isAdmin && <option value="eliminar">Eliminar</option>}
            </select>
            {bulkAction === 'precio' && (
              <label className="flex items-center gap-1 text-xs font-semibold text-[#5B5650]">
                <input
                  type="text"
                  inputMode="decimal"
                  value={bulkPct}
                  onChange={(e) => setBulkPct(e.target.value)}
                  placeholder="+5 o -10"
                  aria-label="Porcentaje de cambio de precio"
                  className="w-20 px-2 py-1 rounded-lg border border-[#E4DDD6] bg-white text-xs font-mono"
                />
                %
              </label>
            )}
            <button
              type="button"
              onClick={handleApplyBulk}
              disabled={!bulkAction}
              className="px-3 py-1 bg-[#151311] text-white rounded-lg text-xs font-bold uppercase hover:bg-black disabled:opacity-40"
            >
              Aplicar
            </button>
          </div>
        )}
      </div>

      {/* Grid or Table Presentation */}
      {viewMode === 'table' ? (
        <div className="bg-white rounded-3xl border border-[#E4DDD6] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-cuerpo">
              <thead className="bg-[#F7F4F0] border-b border-[#E4DDD6] text-[#5B5650] font-bold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={
                        filtered.length > 0 && selectedIds.length === filtered.length
                      }
                      onChange={toggleSelectAll}
                      className="rounded border-[#E4DDD6] text-[#F05212] focus:ring-[#F05212]"
                    />
                  </th>
                  <th className="py-3 px-3">Producto</th>
                  <th className="py-3 px-3">SKU</th>
                  <th className="py-3 px-3">Categoría</th>
                  <th className="py-3 px-3 text-right">Precio</th>
                  <th className="py-3 px-3 text-center">Stock</th>
                  <th className="py-3 px-3 text-center">Estado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DDD6]/60">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-[#5B5650]">
                      No se encontraron productos en el catálogo.
                    </td>
                  </tr>
                ) : (
                  filtered.map((p) => {
                    const isSelected = selectedIds.includes(p.id);
                    return (
                      <tr
                        key={p.id}
                        className={`hover:bg-[#F7F4F0]/60 transition-colors ${
                          isSelected ? 'bg-orange-50/40' : ''
                        }`}
                      >
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(p.id)}
                            className="rounded border-[#E4DDD6] text-[#F05212] focus:ring-[#F05212]"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-3">
                            <div className="relative">
                              <img
                                src={p.imagenes[0]?.url || '/img/placeholder.webp'}
                                alt={p.nombre}
                                className="w-11 h-11 rounded-xl object-contain bg-[#F7F4F0] border border-[#E4DDD6]"
                              />
                              {p.destacado && (
                                <span
                                  className="absolute -top-1 -right-1 p-0.5 rounded-full bg-[#F05212] text-white"
                                  title="Producto Destacado"
                                >
                                  <Star size={10} fill="white" />
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 max-w-[260px]">
                              <Link
                                to={`/admin/productos/${p.id}`}
                                className="font-bold text-[#141414] hover:text-[#F05212] truncate block"
                              >
                                {p.nombre}
                              </Link>
                              <span className="text-[11px] text-[#5B5650]">
                                {p.marca} · {nombreSubcategoria(p.categoria, p.subcategoria)}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-[#5B5650]">
                          {p.sku}
                        </td>
                        <td className="py-3 px-3 text-[#5B5650]">
                          {nombreCategoria(p.categoria)}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {editPrecioId === p.id ? (
                            <input
                              autoFocus
                              type="text"
                              inputMode="numeric"
                              value={precioDraft}
                              onChange={(e) => setPrecioDraft(e.target.value)}
                              onBlur={() => guardarPrecio(p)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                if (e.key === 'Escape') setEditPrecioId(null);
                              }}
                              aria-label={`Nuevo precio de ${p.nombre}`}
                              className="w-24 px-2 py-1 rounded-lg border border-[#F05212] bg-white text-right font-mono text-xs font-bold focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => empezarEditarPrecio(p)}
                              title="Clic para cambiar el precio"
                              aria-label={`Cambiar precio de ${p.nombre}`}
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono font-bold text-xs text-[#141414] hover:bg-orange-50 hover:text-[#F05212] group/precio"
                            >
                              ${p.precio.toLocaleString('es-CL')}
                              <Edit size={11} className="opacity-0 group-hover/precio:opacity-100 transition-opacity" />
                            </button>
                          )}
                          {p.precioOferta && (
                            <div className="font-mono text-[10px] text-[#F05212] font-semibold">
                              Oferta: ${p.precioOferta.toLocaleString('es-CL')}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`font-mono px-2 py-0.5 rounded text-[11px] font-bold ${
                              p.stock === 0
                                ? 'bg-red-100 text-[#C0392B]'
                                : p.stock <= p.stockMinimo
                                ? 'bg-amber-100 text-[#D98E04]'
                                : 'bg-emerald-100 text-[#1E8E4F]'
                            }`}
                          >
                            {p.stock} un.
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              p.estado === 'publicado'
                                ? 'bg-emerald-100 text-[#1E8E4F]'
                                : p.estado === 'borrador'
                                ? 'bg-stone-200 text-[#5B5650]'
                                : 'bg-amber-100 text-[#D98E04]'
                            }`}
                          >
                            {p.estado}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <a
                              href={urlEnTienda(p)}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg text-[#5B5650] hover:text-[#141414] hover:bg-[#F7F4F0]"
                              title="Ver en tienda pública"
                            >
                              <ExternalLink size={15} />
                            </a>
                            <Link
                              to={`/admin/productos/${p.id}`}
                              className="p-1.5 rounded-lg text-[#5B5650] hover:text-[#141414] hover:bg-[#F7F4F0]"
                              title="Editar producto"
                            >
                              <Edit size={15} />
                            </Link>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDeleteSingle(p)}
                                className="p-1.5 rounded-lg text-[#5B5650] hover:text-[#C0392B] hover:bg-red-50"
                                title="Eliminar producto (Solo admin)"
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="p-4 border-t border-[#E4DDD6] text-xs text-[#5B5650] flex justify-between">
            <span>Total: {filtered.length} productos</span>
            <span>Motos 360 Catálogo Activo</span>
          </div>
        </div>
      ) : (
        /* Grid Presentation */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="bg-white rounded-3xl p-4 border border-[#E4DDD6] shadow-sm flex flex-col justify-between hover:border-naranja transition-all group relative"
            >
              {p.destacado && (
                <span className="absolute top-6 left-6 z-10 px-2 py-0.5 rounded-full bg-[#F05212] text-white text-[10px] font-bold flex items-center gap-1 shadow-sm">
                  <Star size={10} fill="white" /> Destacado
                </span>
              )}

              <div className="relative aspect-square w-full rounded-2xl bg-[#F7F4F0] p-4 mb-3 flex items-center justify-center overflow-hidden border border-[#E4DDD6]">
                <img
                  src={p.imagenes[0]?.url || '/img/placeholder.webp'}
                  alt={p.nombre}
                  className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-[#5B5650] mb-1">
                  <span className="font-mono font-bold">{p.sku}</span>
                  <span className="uppercase font-semibold">{p.marca}</span>
                </div>
                <h3 className="font-bold text-xs text-[#141414] line-clamp-2 h-8">
                  {p.nombre}
                </h3>

                <div className="mt-3 flex items-baseline justify-between">
                  <div className="font-mono text-sm font-black text-[#141414]">
                    ${p.precio.toLocaleString('es-CL')}
                  </div>
                  <span
                    className={`font-mono px-2 py-0.5 rounded text-[10px] font-bold ${
                      p.stock === 0
                        ? 'bg-red-100 text-[#C0392B]'
                        : p.stock <= p.stockMinimo
                        ? 'bg-amber-100 text-[#D98E04]'
                        : 'bg-emerald-100 text-[#1E8E4F]'
                    }`}
                  >
                    {p.stock} un.
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#E4DDD6] flex items-center justify-between">
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                    p.estado === 'publicado'
                      ? 'bg-emerald-100 text-[#1E8E4F]'
                      : 'bg-stone-200 text-[#5B5650]'
                  }`}
                >
                  {p.estado}
                </span>

                <div className="flex items-center gap-1">
                  <Link
                    to={`/admin/productos/${p.id}`}
                    className="p-1.5 rounded-lg text-[#5B5650] hover:text-[#141414] hover:bg-[#F7F4F0]"
                  >
                    <Edit size={14} />
                  </Link>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSingle(p)}
                      className="p-1.5 rounded-lg text-[#5B5650] hover:text-[#C0392B] hover:bg-red-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

