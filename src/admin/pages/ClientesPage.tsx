import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Search,
  Filter,
  Download,
  Plus,
  Mail,
  Phone,
  MapPin,
  Bike,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Eye,
  Calendar,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import * as XLSX from 'xlsx';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useAdminToast } from '../context/AdminToastContext';
import { adminDataService } from '../services';
import type { Cliente } from '../types';

export function ClientesPage() {
  const { isAdmin } = useAdminAuth();
  const { showToast } = useAdminToast();

  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSuscrito, setSelectedSuscrito] = useState<string>('todos');
  const [selectedComuna, setSelectedComuna] = useState<string>('todos');

  // Customer modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Cliente | null>(null);

  // Form state
  const [formNombre, setFormNombre] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formTelefono, setFormTelefono] = useState('+56 9 ');
  const [formComuna, setFormComuna] = useState('Santiago Centro');
  const [formMotoMarca, setFormMotoMarca] = useState('Honda');
  const [formMotoModelo, setFormMotoModelo] = useState('CB190R');
  const [formMotoAno, setFormMotoAno] = useState('2022');
  const [formSuscrito, setFormSuscrito] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const fetchClientes = async () => {
    try {
      setLoading(true);
      const res = await adminDataService.getClientes({ pageSize: 500 });
      setClientes(res.data);
    } catch (err: any) {
      showToast('error', 'Error al cargar clientes: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClientes();
  }, []);

  const filteredClientes = useMemo(() => {
    return clientes.filter((c) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = c.nombre.toLowerCase().includes(q);
        const matchEmail = c.email.toLowerCase().includes(q);
        const matchTel = c.telefono.includes(q);
        const matchMoto = c.motoModelo
          ? `${c.motoMarca || ''} ${c.motoModelo}`.toLowerCase().includes(q)
          : false;
        if (!matchName && !matchEmail && !matchTel && !matchMoto) return false;
      }

      if (selectedSuscrito !== 'todos') {
        const isS = selectedSuscrito === 'si';
        if (c.suscrito !== isS) return false;
      }

      if (selectedComuna !== 'todos' && c.comuna !== selectedComuna) {
        return false;
      }

      return true;
    });
  }, [clientes, searchQuery, selectedSuscrito, selectedComuna]);

  const openCreateModal = () => {
    setEditingClient(null);
    setFormNombre('');
    setFormEmail('');
    setFormTelefono('+56 9 ');
    setFormComuna('Santiago Centro');
    setFormMotoMarca('Honda');
    setFormMotoModelo('');
    setFormMotoAno('2023');
    setFormSuscrito(true);
    setModalOpen(true);
  };

  const openEditModal = (c: Cliente) => {
    setEditingClient(c);
    setFormNombre(c.nombre);
    setFormEmail(c.email);
    setFormTelefono(c.telefono);
    setFormComuna(c.comuna);
    setFormMotoMarca(c.motoMarca || 'Honda');
    setFormMotoModelo(c.motoModelo || '');
    setFormMotoAno(c.motoAnio ? String(c.motoAnio) : '2023');
    setFormSuscrito(c.suscrito);
    setModalOpen(true);
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNombre.trim() || !formEmail.trim()) {
      showToast('error', 'El nombre y el correo electrónico son obligatorios.');
      return;
    }

    try {
      setIsSaving(true);
      const payload: Partial<Cliente> = {
        nombre: formNombre.trim(),
        email: formEmail.trim().toLowerCase(),
        telefono: formTelefono.trim(),
        comuna: formComuna,
        suscrito: formSuscrito,
        origenConsentimiento: 'registro_local',
        motoMarca: formMotoMarca,
        motoModelo: formMotoModelo.trim() || undefined,
        motoAnio: parseInt(formMotoAno, 10) || 2023,
      };

      if (editingClient) {
        await adminDataService.updateCliente(editingClient.id, payload);
        showToast('success', 'Cliente actualizado correctamente.');
      } else {
        await adminDataService.createCliente(payload as any);
        showToast('success', 'Cliente registrado exitosamente.');
      }

      setModalOpen(false);
      await fetchClientes();
    } catch (err: any) {
      showToast('error', 'Error al guardar cliente: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportExcel = () => {
    try {
      const rows = filteredClientes.map((c) => ({
        Nombre: c.nombre,
        Email: c.email,
        Teléfono: c.telefono,
        Comuna: c.comuna,
        'Marca Moto': c.motoMarca || 'Sin registro',
        'Modelo Moto': c.motoModelo || '',
        'Año Moto': c.motoAnio || '',
        'Suscrito Newsletter (Ley 19.628)': c.suscrito ? 'SÍ' : 'NO',
        'Fecha Consentimiento': c.fechaConsentimiento
          ? format(new Date(c.fechaConsentimiento), 'dd-MM-yyyy HH:mm', { locale: es })
          : '',
        'Origen Consentimiento': c.origenConsentimiento || '',
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, 'Clientes');
      XLSX.writeFile(
        wb,
        `Motos360_Clientes_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`
      );
      showToast('success', 'Base de clientes exportada a Excel.');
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
            Gestión de Clientes & CRM
          </h1>
          <p className="text-xs md:text-sm text-[#5B5650] font-cuerpo">
            Fidelización, historial de motos registradas y consentimiento según Leyes 19.628 / 21.719.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E4DDD6] bg-white px-3.5 py-2 text-xs font-bold text-[#141414] hover:border-naranja transition-colors shadow-sm"
          >
            <Download size={14} className="text-[#F05212]" />
            Exportar Clientes
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F05212] px-4 py-2 text-xs font-bold text-white uppercase hover:bg-[#d8460c] transition-all shadow-md active:scale-95"
          >
            <Plus size={16} />
            Nuevo Cliente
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
              placeholder="Buscar por nombre, email, teléfono, moto..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs focus:bg-white focus:outline-none focus:border-[#F05212]"
            />
          </div>

          {/* Suscrito Filter */}
          <select
            value={selectedSuscrito}
            onChange={(e) => setSelectedSuscrito(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F05212]"
          >
            <option value="todos">Todos los Estados Newsletter</option>
            <option value="si">Suscritos (Consentimiento Ley 19.628)</option>
            <option value="no">No Suscritos / Desuscritos</option>
          </select>

          {/* Comuna Filter */}
          <select
            value={selectedComuna}
            onChange={(e) => setSelectedComuna(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F05212]"
          >
            <option value="todos">Todas las Comunas</option>
            <option value="Santiago Centro">Santiago Centro</option>
            <option value="Providencia">Providencia</option>
            <option value="Ñuñoa">Ñuñoa</option>
            <option value="Las Condes">Las Condes</option>
            <option value="La Florida">La Florida</option>
            <option value="Maipú">Maipú</option>
            <option value="San Miguel">San Miguel</option>
          </select>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-3xl border border-[#E4DDD6] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-cuerpo">
            <thead className="bg-[#F7F4F0] border-b border-[#E4DDD6] text-[#5B5650] font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-3">Contacto</th>
                <th className="py-3 px-3">Comuna</th>
                <th className="py-3 px-3">Motocicleta en Garage</th>
                <th className="py-3 px-3 text-center">Newsletter (Ley 19.628)</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DDD6]/60">
              {filteredClientes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#5B5650]">
                    No se encontraron clientes registrados con los filtros aplicados.
                  </td>
                </tr>
              ) : (
                filteredClientes.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F7F4F0]/60 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-[#141414] text-sm">{c.nombre}</div>
                      <div className="text-[11px] text-[#5B5650]">
                        Registrado: {format(new Date(c.createdAt), 'dd-MM-yyyy', { locale: es })}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 text-[#141414] font-medium">
                        <Mail size={12} className="text-[#5B5650]" />
                        <span>{c.email}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[#5B5650] text-[11px] font-mono mt-0.5">
                        <Phone size={12} className="text-[#5B5650]" />
                        <span>{c.telefono}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[#5B5650] font-medium">
                      <span className="flex items-center gap-1">
                        <MapPin size={12} className="text-[#F05212]" />
                        {c.comuna}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      {c.motoModelo ? (
                        <div className="flex items-center gap-1.5">
                          <Bike size={14} className="text-[#F05212] shrink-0" />
                          <span className="font-semibold text-[#141414]">
                            {c.motoMarca} {c.motoModelo}{' '}
                            <span className="font-mono text-[11px] text-[#5B5650]">
                              ({c.motoAnio})
                            </span>
                          </span>
                        </div>
                      ) : (
                        <span className="text-[#5B5650] italic">Sin moto asociada</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {c.suscrito ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#1E8E4F] font-bold text-[10px] uppercase">
                          <CheckCircle2 size={11} /> Suscrito
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stone-200 text-[#5B5650] font-bold text-[10px] uppercase">
                          <XCircle size={11} /> No suscrito
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(c)}
                        className="px-3 py-1.5 rounded-lg border border-[#E4DDD6] text-xs font-bold text-[#141414] hover:border-naranja hover:bg-white transition-colors"
                      >
                        Editar
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-[#E4DDD6] text-xs text-[#5B5650] flex justify-between">
          <span>Total: {filteredClientes.length} clientes en CRM</span>
          <span>Motos 360 Lira 683</span>
        </div>
      </div>

      {/* CREATE / EDIT CLIENT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-[#E4DDD6]">
            <div className="flex items-center justify-between border-b border-[#E4DDD6] pb-3">
              <h3 className="font-titulo text-lg font-bold text-[#141414] uppercase">
                {editingClient ? 'Editar Ficha de Cliente' : 'Registrar Nuevo Cliente'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#5B5650] hover:text-[#141414]"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveClient} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Nombre Completo *
                </label>
                <input
                  type="text"
                  value={formNombre}
                  onChange={(e) => setFormNombre(e.target.value)}
                  placeholder="Ej: Claudio Valenzuela"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold focus:bg-white focus:outline-none focus:border-[#F05212]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Correo Electrónico *
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="claudio@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs focus:bg-white focus:outline-none focus:border-[#F05212]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Teléfono Celular
                  </label>
                  <input
                    type="text"
                    value={formTelefono}
                    onChange={(e) => setFormTelefono(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-mono focus:bg-white focus:outline-none focus:border-[#F05212]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Comuna (Región Metropolitana o Regiones)
                </label>
                <select
                  value={formComuna}
                  onChange={(e) => setFormComuna(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold"
                >
                  <option value="Santiago Centro">Santiago Centro</option>
                  <option value="Providencia">Providencia</option>
                  <option value="Ñuñoa">Ñuñoa</option>
                  <option value="Las Condes">Las Condes</option>
                  <option value="La Florida">La Florida</option>
                  <option value="Maipú">Maipú</option>
                  <option value="San Miguel">San Miguel</option>
                  <option value="Macul">Macul</option>
                  <option value="Puente Alto">Puente Alto</option>
                  <option value="Viña del Mar">Viña del Mar</option>
                  <option value="Valparaíso">Valparaíso</option>
                  <option value="Rancagua">Rancagua</option>
                  <option value="Concepción">Concepción</option>
                </select>
              </div>

              {/* Motorcycle Details */}
              <div className="p-3.5 rounded-2xl bg-[#F7F4F0] border border-[#E4DDD6] space-y-2.5">
                <span className="text-xs font-bold uppercase text-[#141414] block">
                  Motocicleta Principal (Garage)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#5B5650] uppercase font-bold">
                      Marca
                    </label>
                    <select
                      value={formMotoMarca}
                      onChange={(e) => setFormMotoMarca(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#E4DDD6] text-xs bg-white"
                    >
                      <option value="Honda">Honda</option>
                      <option value="Yamaha">Yamaha</option>
                      <option value="Suzuki">Suzuki</option>
                      <option value="Kawasaki">Kawasaki</option>
                      <option value="Bajaj">Bajaj</option>
                      <option value="KTM">KTM</option>
                      <option value="Haojue">Haojue</option>
                      <option value="Otra">Otra</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#5B5650] uppercase font-bold">
                      Modelo
                    </label>
                    <input
                      type="text"
                      value={formMotoModelo}
                      onChange={(e) => setFormMotoModelo(e.target.value)}
                      placeholder="Ej: CB190R"
                      className="w-full px-2 py-1.5 rounded-lg border border-[#E4DDD6] text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#5B5650] uppercase font-bold">
                      Año
                    </label>
                    <input
                      type="number"
                      value={formMotoAno}
                      onChange={(e) => setFormMotoAno(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#E4DDD6] text-xs bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Consent Ley 19.628 / 21.719 */}
              <div className="pt-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formSuscrito}
                    onChange={(e) => setFormSuscrito(e.target.checked)}
                    className="rounded text-[#F05212] focus:ring-[#F05212] mt-0.5"
                  />
                  <div className="text-[11px] text-[#5B5650]">
                    <strong className="text-[#141414]">Consentimiento Explícito de Comunicaciones</strong>
                    <p>
                      El cliente autoriza el envío de ofertas y promociones técnicas por correo electrónico
                      (Cumple Leyes 19.628 y 21.719 de Protección de Datos Personales en Chile).
                    </p>
                  </div>
                </label>
              </div>

              <div className="pt-3 border-t border-[#E4DDD6] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5B5650] hover:bg-[#F7F4F0]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-[#F05212] text-xs font-bold text-white uppercase hover:bg-[#d8460c] disabled:opacity-50"
                >
                  {isSaving ? 'Guardando...' : 'Guardar Cliente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
