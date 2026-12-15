import React, { useState, useEffect } from 'react';
import {
  Settings,
  Store,
  Truck,
  ShieldCheck,
  History,
  RotateCcw,
  Save,
  CheckCircle2,
  AlertTriangle,
  User,
  Lock,
  Phone,
  Mail,
  MapPin,
  Clock,
  Eye,
} from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useAdminToast } from '../context/AdminToastContext';
import { adminDataService } from '../services';
import type { AuditoriaRegistro, StoreConfig } from '../types';

export function ConfiguracionPage() {
  const { isAdmin, user } = useAdminAuth();
  const { showToast } = useAdminToast();

  const [activeTab, setActiveTab] = useState<'tienda' | 'despacho' | 'usuarios' | 'auditoria'>('tienda');
  const [config, setConfig] = useState<StoreConfig | null>(null);
  const [auditorias, setAuditorias] = useState<AuditoriaRegistro[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  // Form states
  const [nombreTienda, setNombreTienda] = useState('Motos 360 Importadora SpA');
  const [rut, setRut] = useState('76.543.210-K');
  const [direccion, setDireccion] = useState('Lira 683, Santiago Centro, Región Metropolitana');
  const [telefono, setTelefono] = useState('+56 2 2222 5555');
  const [whatsapp, setWhatsapp] = useState('+56 9 8765 4321');
  const [emailContacto, setEmailContacto] = useState('contacto@motos360.cl');
  const [horario, setHorario] = useState('Lunes a Viernes 09:30 - 19:00 hrs | Sábados 10:00 - 14:30 hrs');

  // Shipping rules
  const [costoDespacho, setCostoDespacho] = useState(3990);
  const [montoMinimoEnvioGratis, setMontoMinimoEnvioGratis] = useState(50000);
  const [retiroEnTiendaHabilitado, setRetiroEnTiendaHabilitado] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      const [conf, aud] = await Promise.all([
        adminDataService.getConfiguracion(),
        adminDataService.getAuditoria(),
      ]);
      setConfig(conf);
      setAuditorias(aud);

      setDireccion(conf.direccion);
      setTelefono(conf.telefono);
      setWhatsapp(conf.whatsapp);
      setEmailContacto(conf.email);
      setHorario(conf.horario);
      setCostoDespacho(conf.costoEnvioBase);
      setMontoMinimoEnvioGratis(conf.envioGratisMinimo);
    } catch (err: any) {
      showToast('error', 'Error al cargar configuración: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast('error', 'Solo el Administrador puede modificar la configuración del sistema.');
      return;
    }

    try {
      setSaving(true);
      const updated: Partial<StoreConfig> = {
        direccion,
        telefono,
        whatsapp,
        email: emailContacto,
        horario,
        costoEnvioBase: costoDespacho,
        envioGratisMinimo: montoMinimoEnvioGratis,
      };

      const result = await adminDataService.updateConfiguracion(updated);
      setConfig(result);
      showToast('success', 'Configuración de la tienda guardada.');
    } catch (err: any) {
      showToast('error', 'Error al guardar: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDemoData = async () => {
    if (
      !window.confirm(
        '¿Restablecer todos los datos de demostración? Se recargarán los productos originales de catalogo.json, stock fresco, kárdex y 6 meses de historial de ventas simulado.'
      )
    ) {
      return;
    }

    try {
      setResettingDemo(true);
      await adminDataService.resetDemoData();
      showToast('success', 'Datos de demostración restablecidos exitosamente.');
      await loadData();
    } catch (err: any) {
      showToast('error', 'Error al reiniciar datos: ' + err.message);
    } finally {
      setResettingDemo(false);
    }
  };

  if (loading && !config) {
    return (
      <div className="py-16 text-center text-xs text-[#5B5650] animate-pulse">
        Cargando opciones del sistema...
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-titulo text-2xl md:text-3xl font-black text-[#141414] uppercase tracking-tight">
            Configuración & Auditoría del Sistema
          </h1>
          <p className="text-xs md:text-sm text-[#5B5650] font-cuerpo">
            Parámetros del local en Lira 683, políticas de despacho, roles y registro de auditoría.
          </p>
        </div>

        {/* Demo reset button */}
        <button
          type="button"
          onClick={handleResetDemoData}
          disabled={resettingDemo}
          className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 px-3.5 py-2 text-xs font-bold text-[#C0392B] transition-colors shadow-sm disabled:opacity-50"
          title="Regenera el catálogo y ventas simuladas limpias"
        >
          <RotateCcw size={14} className={resettingDemo ? 'animate-spin' : ''} />
          {resettingDemo ? 'Reiniciando...' : 'Reiniciar Datos Demo'}
        </button>
      </div>

      {/* Tabs navigation */}
      <div className="flex items-center gap-2 border-b border-[#E4DDD6] pb-1 overflow-x-auto">
        {(
          [
            { id: 'tienda', label: 'Datos de la Tienda', icon: Store },
            { id: 'despacho', label: 'Reglas de Despacho', icon: Truck },
            { id: 'usuarios', label: 'Roles & Permisos', icon: ShieldCheck },
            { id: 'auditoria', label: 'Registro de Auditoría', icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                isActive
                  ? 'bg-[#151311] text-white shadow-sm'
                  : 'text-[#5B5650] hover:bg-white hover:text-[#141414]'
              }`}
            >
              <Icon size={15} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DATOS DE LA TIENDA */}
      {activeTab === 'tienda' && (
        <form onSubmit={handleSaveConfig} className="space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm space-y-4">
            <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
              Información Legal y Comercial de Motos 360
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Razón Social / Nombre Comercial
                </label>
                <input
                  type="text"
                  value={nombreTienda}
                  onChange={(e) => setNombreTienda(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold focus:bg-white focus:outline-none focus:border-[#F05212]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  RUT de la Empresa
                </label>
                <input
                  type="text"
                  value={rut}
                  onChange={(e) => setRut(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-mono font-bold focus:bg-white focus:outline-none focus:border-[#F05212]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                Dirección del Local Físico
              </label>
              <div className="relative">
                <MapPin size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B5650]" />
                <input
                  type="text"
                  value={direccion}
                  onChange={(e) => setDireccion(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs focus:bg-white focus:outline-none focus:border-[#F05212]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Teléfono Fijo
                </label>
                <input
                  type="text"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  WhatsApp de Ventas
                </label>
                <input
                  type="text"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Correo Electrónico
                </label>
                <input
                  type="email"
                  value={emailContacto}
                  onChange={(e) => setEmailContacto(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                Horario de Atención en Mesón Lira 683
              </label>
              <div className="relative">
                <Clock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B5650]" />
                <input
                  type="text"
                  value={horario}
                  onChange={(e) => setHorario(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs focus:bg-white focus:outline-none focus:border-[#F05212]"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !isAdmin}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F05212] px-6 py-2.5 text-xs font-bold text-white uppercase tracking-wider hover:bg-[#d8460c] transition-all shadow-md disabled:opacity-40"
            >
              <Save size={15} />
              {saving ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: REGLAS DE DESPACHO */}
      {activeTab === 'despacho' && (
        <form onSubmit={handleSaveConfig} className="space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm space-y-4">
            <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
              Políticas de Despacho y Retiro en Bodega
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Costo de Despacho Base RM ($ CLP)
                </label>
                <input
                  type="number"
                  step="500"
                  value={costoDespacho}
                  onChange={(e) => setCostoDespacho(parseInt(e.target.value) || 0)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-mono font-bold"
                />
                <p className="text-[11px] text-[#5B5650] mt-1">
                  Tarifa estándar para comunas de Santiago.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                  Envío Gratis Sobre Compras de ($ CLP)
                </label>
                <input
                  type="number"
                  step="5000"
                  value={montoMinimoEnvioGratis}
                  onChange={(e) => setMontoMinimoEnvioGratis(parseInt(e.target.value) || 0)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-mono font-bold text-[#1E8E4F]"
                />
                <p className="text-[11px] text-[#5B5650] mt-1">
                  Pedidos superiores a este monto tienen costo de flete \$0.
                </p>
              </div>
            </div>

            <div className="pt-2">
              <label className="flex items-center gap-3 cursor-pointer p-4 rounded-2xl bg-[#F7F4F0] border border-[#E4DDD6]">
                <input
                  type="checkbox"
                  checked={retiroEnTiendaHabilitado}
                  onChange={(e) => setRetiroEnTiendaHabilitado(e.target.checked)}
                  className="rounded text-[#F05212] focus:ring-[#F05212] h-4 w-4"
                />
                <div>
                  <span className="text-xs font-bold text-[#141414] block">
                    Permitir Retiro Inmediato en Tienda Lira 683
                  </span>
                  <span className="text-[11px] text-[#5B5650]">
                    Los clientes pueden comprar por web o WhatsApp y retirar sin costo en mesón.
                  </span>
                </div>
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !isAdmin}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F05212] px-6 py-2.5 text-xs font-bold text-white uppercase tracking-wider hover:bg-[#d8460c] transition-all shadow-md disabled:opacity-40"
            >
              <Save size={15} />
              {saving ? 'Guardando...' : 'Guardar Reglas de Despacho'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: ROLES Y USUARIOS */}
      {activeTab === 'usuarios' && (
        <div className="bg-white rounded-3xl p-6 border border-[#E4DDD6] shadow-sm space-y-6">
          <div>
            <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
              Matriz de Permisos & Perfiles
            </h2>
            <p className="text-xs text-[#5B5650]">
              El sistema Motos 360 opera con dos roles diferenciados por seguridad comercial.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Rol Administrador */}
            <div className="p-5 rounded-2xl bg-orange-50/60 border border-orange-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={20} className="text-[#F05212]" />
                  <span className="font-titulo text-sm font-bold text-[#141414] uppercase">
                    Administrador (Dueño / Gerencia)
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded bg-orange-200 text-[#F05212] font-mono text-[10px] font-bold">
                  TOTAL
                </span>
              </div>
              <ul className="text-xs text-[#5B5650] space-y-1.5 list-disc list-inside">
                <li>Acceso a costos de importación y márgenes brutos.</li>
                <li>Eliminación permanente de productos y categorías.</li>
                <li>Envío y configuración de campañas masivas por correo.</li>
                <li>Auditoría completa de movimientos de kárdex y accesos.</li>
                <li>Ajuste de parámetros y reseteo de datos.</li>
              </ul>
            </div>

            {/* Rol Vendedor */}
            <div className="p-5 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <User size={20} className="text-[#2563EB]" />
                  <span className="font-titulo text-sm font-bold text-[#141414] uppercase">
                    Vendedor (Mostrador Lira 683)
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded bg-blue-200 text-[#2563EB] font-mono text-[10px] font-bold">
                  OPERATIVO
                </span>
              </div>
              <ul className="text-xs text-[#5B5650] space-y-1.5 list-disc list-inside">
                <li>Terminal POS de ventas rápido en mesón.</li>
                <li>Consulta y ajuste de stock físico en bodega.</li>
                <li>Historial de pedidos y cambio de estados (pagado/despachado).</li>
                <li>Registro y consulta de motos de clientes.</li>
                <li><strong className="text-[#C0392B]">Sin acceso</strong> a costos de proveedores ni margen.</li>
              </ul>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#F7F4F0] border border-[#E4DDD6] text-xs text-[#5B5650]">
            <p>
              💡 Puedes alternar entre ambos perfiles en cualquier momento desde el selector en la esquina inferior izquierda de la barra lateral.
            </p>
          </div>
        </div>
      )}

      {/* TAB 4: AUDITORÍA (AUDIT LOG) */}
      {activeTab === 'auditoria' && (
        <div className="bg-white rounded-3xl border border-[#E4DDD6] shadow-sm overflow-hidden">
          <div className="p-5 border-b border-[#E4DDD6]">
            <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
              Registro Histórico de Auditoría
            </h2>
            <p className="text-xs text-[#5B5650]">
              Trazabilidad de modificaciones de precios, stock, ventas y usuarios.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-cuerpo">
              <thead className="bg-[#F7F4F0] border-b border-[#E4DDD6] text-[#5B5650] font-bold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Fecha & Hora</th>
                  <th className="py-3 px-3">Usuario Responsable</th>
                  <th className="py-3 px-3">Acción Realizada</th>
                  <th className="py-3 px-3">Entidad / Módulo</th>
                  <th className="py-3 px-3">Valor Anterior</th>
                  <th className="py-3 px-4">Valor Nuevo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DDD6]/60">
                {auditorias.map((aud) => (
                  <tr key={aud.id} className="hover:bg-[#F7F4F0]/60 transition-colors">
                    <td className="py-3 px-4 font-mono text-[#5B5650]">
                      {format(new Date(aud.createdAt), 'dd-MM-yyyy HH:mm', { locale: es })}
                    </td>
                    <td className="py-3 px-3 font-semibold text-[#141414]">
                      {aud.usuarioNombre || 'Sistema'}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-mono text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-stone-100 text-[#141414]">
                        {aud.accion}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-medium text-[#5B5650]">
                      {aud.tabla}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-stone-500">
                      {aud.datosAnteriores ? JSON.stringify(aud.datosAnteriores) : '-'}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#F05212] font-semibold">
                      {aud.datosNuevos ? JSON.stringify(aud.datosNuevos) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
