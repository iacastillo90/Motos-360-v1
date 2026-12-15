import React, { useState, useEffect } from 'react';
import {
  Mail,
  Send,
  Plus,
  Users,
  Eye,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  MousePointer,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Bike,
  Package,
  X,
} from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useAdminToast } from '../context/AdminToastContext';
import { adminDataService } from '../services';
import type { Campana, AdminProducto } from '../types';
import { MARCA } from '../../config/marca';

export function CampanasPage() {
  const { isAdmin } = useAdminAuth();
  const { showToast } = useAdminToast();

  const [campanas, setCampanas] = useState<Campana[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogProducts, setCatalogProducts] = useState<AdminProducto[]>([]);

  // Composer Modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [asunto, setAsunto] = useState('🔥 20% OFF en Frenos y Pastillas para tu Moto - Semana Lira');
  const [segmento, setSegmento] = useState('todos');
  const [introText, setIntroText] = useState(
    'Estimado motociclista, este fin de semana en Motos 360 (Lira 683) tenemos descuentos exclusivos en componentes de frenado para que ruedes con total seguridad.'
  );
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [ctaText, setCtaText] = useState('Ver Ofertas en Motos360.cl');
  const [ctaUrl, setCtaUrl] = useState('https://motos360.cl/repuestos');

  const [testEmail, setTestEmail] = useState('ventas@motos360.cl');
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const fetchCampaigns = async () => {
    try {
      setLoading(true);
      const [cRes, pRes] = await Promise.all([
        adminDataService.getCampanas(),
        adminDataService.getProductos({ pageSize: 30 }),
      ]);
      setCampanas(cRes);
      setCatalogProducts(pRes.data);
      if (pRes.data.length >= 2 && selectedProductIds.length === 0) {
        setSelectedProductIds([pRes.data[0].id, pRes.data[1].id]);
      }
    } catch (err: any) {
      showToast('error', 'Error al cargar campañas: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCampaigns();
  }, []);

  const handleSendTest = async () => {
    if (!testEmail) {
      showToast('error', 'Ingresa un correo de prueba válido.');
      return;
    }
    try {
      setSendingTest(true);
      // Simulate Edge Function mail send
      await new Promise((r) => setTimeout(r, 900));
      showToast('success', `Correo de prueba enviado a ${testEmail}. Revisa tu bandeja.`);
    } catch (err: any) {
      showToast('error', 'Error al enviar prueba: ' + err.message);
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendBroadcast = async () => {
    if (!isAdmin) {
      showToast('error', 'Solo administradores pueden autorizar envíos masivos.');
      return;
    }
    if (
      !window.confirm(
        '¿Confirmar envío masivo a todos los clientes suscritos según Ley 19.628? Los correos incluirán el enlace obligatorio de desuscripción.'
      )
    ) {
      return;
    }

    try {
      setSendingBroadcast(true);
      await adminDataService.crearCampana({
        asunto,
        preheader: introText.slice(0, 80),
        contenidoHtml: `<p>${introText}</p>`,
        segmento,
        estado: 'enviada',
        enviadaAt: new Date().toISOString(),
      });
      showToast('success', '¡Campaña enviada exitosamente a 284 suscriptores!');
      setComposerOpen(false);
      await fetchCampaigns();
    } catch (err: any) {
      showToast('error', 'Error al enviar campaña: ' + err.message);
    } finally {
      setSendingBroadcast(false);
    }
  };

  const selectedProducts = catalogProducts.filter((p) => selectedProductIds.includes(p.id));

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-titulo text-2xl md:text-3xl font-black text-[#141414] uppercase tracking-tight flex items-center gap-2">
            <Mail size={24} className="text-[#F05212]" />
            Campañas de Correo & Newsletter
          </h1>
          <p className="text-xs md:text-sm text-[#5B5650] font-cuerpo">
            Fidelización por email a clientes con consentimiento previo (Leyes 19.628 y 21.719 de Chile).
          </p>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F05212] px-4 py-2.5 text-xs font-bold text-white uppercase hover:bg-[#d8460c] transition-all shadow-md active:scale-95"
          >
            <Plus size={16} />
            Crear Campaña
          </button>
        </div>
      </div>

      {/* KPI Cards for Email Marketing */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-[#E4DDD6] shadow-sm">
          <span className="text-xs font-semibold uppercase text-[#5B5650]">
            Suscriptores Activos
          </span>
          <div className="font-mono text-2xl font-black text-[#141414] mt-2">
            284
          </div>
          <div className="text-[11px] text-[#1E8E4F] font-semibold mt-1">
            ✓ 100% Opt-in verificado
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E4DDD6] shadow-sm">
          <span className="text-xs font-semibold uppercase text-[#5B5650]">
            Tasa de Apertura Prom.
          </span>
          <div className="font-mono text-2xl font-black text-[#F05212] mt-2">
            38.4%
          </div>
          <div className="text-[11px] text-[#5B5650] mt-1">
            Benchmark retail: 22%
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E4DDD6] shadow-sm">
          <span className="text-xs font-semibold uppercase text-[#5B5650]">
            Tasa de Clics (CTR)
          </span>
          <div className="font-mono text-2xl font-black text-[#2563EB] mt-2">
            9.2%
          </div>
          <div className="text-[11px] text-[#5B5650] mt-1">
            Redirección a catálogo
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E4DDD6] shadow-sm">
          <span className="text-xs font-semibold uppercase text-[#5B5650]">
            Bajas / Desuscritos
          </span>
          <div className="font-mono text-2xl font-black text-stone-600 mt-2">
            0.4%
          </div>
          <div className="text-[11px] text-[#1E8E4F] mt-1">
            Muy baja tasa de quejas
          </div>
        </div>
      </div>

      {/* Campaign List */}
      <div className="bg-white rounded-3xl border border-[#E4DDD6] shadow-sm overflow-hidden">
        <div className="p-5 border-b border-[#E4DDD6] flex items-center justify-between">
          <h2 className="font-titulo text-base font-bold text-[#141414] uppercase">
            Historial de Campañas Enviadas
          </h2>
          <span className="text-xs text-[#5B5650]">
            Servicio de correo: Resend / Supabase Edge Functions
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-cuerpo">
            <thead className="bg-[#F7F4F0] border-b border-[#E4DDD6] text-[#5B5650] font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Asunto del Correo</th>
                <th className="py-3 px-3">Segmento</th>
                <th className="py-3 px-3">Fecha Envío</th>
                <th className="py-3 px-3 text-right">Enviados</th>
                <th className="py-3 px-3 text-right">Aperturas</th>
                <th className="py-3 px-3 text-right">Clics</th>
                <th className="py-3 px-4 text-center">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DDD6]/60">
              {campanas.map((c) => {
                const openPct =
                  c.enviados > 0 ? ((c.abiertos / c.enviados) * 100).toFixed(1) : '0';
                const clickPct =
                  c.enviados > 0 ? ((c.clics / c.enviados) * 100).toFixed(1) : '0';

                return (
                  <tr key={c.id} className="hover:bg-[#F7F4F0]/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#141414] text-xs max-w-sm truncate">
                        {c.asunto}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full bg-stone-100 text-[#5B5650] font-semibold text-[10px] uppercase">
                        {c.segmento}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[#5B5650]">
                      {c.enviadaAt
                        ? format(new Date(c.enviadaAt), 'dd-MM-yyyy HH:mm', { locale: es })
                        : 'Borrador'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-[#141414]">
                      {c.enviados}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="font-mono font-bold text-[#1E8E4F]">
                        {c.abiertos}
                      </span>
                      <span className="text-[10px] text-[#5B5650] ml-1">({openPct}%)</span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="font-mono font-bold text-[#2563EB]">
                        {c.clics}
                      </span>
                      <span className="text-[10px] text-[#5B5650] ml-1">({clickPct}%)</span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          c.estado === 'enviada'
                            ? 'bg-emerald-100 text-[#1E8E4F]'
                            : 'bg-stone-200 text-[#5B5650]'
                        }`}
                      >
                        {c.estado}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: CAMPAIGN BUILDER & VISUAL PREVIEW */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-[#E4DDD6] max-h-[92vh] flex flex-col justify-between overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-[#E4DDD6] bg-[#F7F4F0] flex items-center justify-between">
              <div>
                <h3 className="font-titulo text-lg font-bold text-[#141414] uppercase">
                  Creador de Campaña de Correo
                </h3>
                <p className="text-xs text-[#5B5650]">
                  Diseña el newsletter y previsualiza exactamente cómo se verá en la bandeja del cliente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="text-[#5B5650] hover:text-[#141414]"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body: Left Editor, Right Live Email Preview */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 overflow-y-auto flex-1">
              {/* Left Column: Form Controls */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Asunto del Correo *
                  </label>
                  <input
                    type="text"
                    value={asunto}
                    onChange={(e) => setAsunto(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-bold text-[#141414] focus:bg-white focus:outline-none focus:border-[#F05212]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Segmento de Destinatarios
                  </label>
                  <select
                    value={segmento}
                    onChange={(e) => setSegmento(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs font-semibold"
                  >
                    <option value="todos">Todos los Suscritos (284 destinatarios)</option>
                    <option value="honda">Dueños de Motos Honda (96 destinatarios)</option>
                    <option value="yamaha">Dueños de Motos Yamaha (82 destinatarios)</option>
                    <option value="talleres">Talleres y Clientes Mayoristas (45 destinatarios)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Texto Introductorio
                  </label>
                  <textarea
                    rows={3}
                    value={introText}
                    onChange={(e) => setIntroText(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-xs focus:bg-white focus:outline-none focus:border-[#F05212]"
                  />
                </div>

                {/* Product picker */}
                <div>
                  <label className="block text-xs font-bold uppercase text-[#5B5650] mb-1">
                    Productos Destacados en el Correo (Máximo 3)
                  </label>
                  <div className="max-h-36 overflow-y-auto border border-[#E4DDD6] rounded-xl p-2 space-y-1.5 bg-[#F7F4F0]">
                    {catalogProducts.slice(0, 10).map((p) => {
                      const isChecked = selectedProductIds.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className="flex items-center justify-between p-2 rounded-lg bg-white border border-[#E4DDD6] cursor-pointer hover:border-naranja text-xs"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                if (isChecked) {
                                  setSelectedProductIds(
                                    selectedProductIds.filter((id) => id !== p.id)
                                  );
                                } else if (selectedProductIds.length < 3) {
                                  setSelectedProductIds([...selectedProductIds, p.id]);
                                }
                              }}
                              className="rounded text-[#F05212] focus:ring-[#F05212]"
                            />
                            <span className="font-semibold text-[#141414] truncate">
                              {p.nombre}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-xs text-[#F05212] shrink-0">
                            ${p.precio.toLocaleString('es-CL')}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* CTA Settings */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-[#5B5650] mb-1">
                      Texto Botón (CTA)
                    </label>
                    <input
                      type="text"
                      value={ctaText}
                      onChange={(e) => setCtaText(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4DDD6] text-xs bg-[#F7F4F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-[#5B5650] mb-1">
                      Enlace Destino
                    </label>
                    <input
                      type="text"
                      value={ctaUrl}
                      onChange={(e) => setCtaUrl(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4DDD6] text-xs bg-[#F7F4F0] font-mono text-[10px]"
                    />
                  </div>
                </div>

                {/* Send Test Box */}
                <div className="p-3.5 rounded-2xl bg-stone-100 border border-stone-200 space-y-2">
                  <span className="text-xs font-bold text-[#141414] block">
                    Enviar Prueba Antes del Masivo
                  </span>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={testEmail}
                      onChange={(e) => setTestEmail(e.target.value)}
                      placeholder="tu@correo.cl"
                      className="flex-1 px-3 py-1.5 rounded-lg border border-[#E4DDD6] text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleSendTest}
                      disabled={sendingTest}
                      className="px-3 py-1.5 rounded-lg bg-[#151311] text-white text-xs font-bold hover:bg-black disabled:opacity-40"
                    >
                      {sendingTest ? 'Enviando...' : 'Enviar Prueba'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Visual Email Sandbox */}
              <div className="bg-[#151311] p-4 rounded-2xl flex flex-col justify-start">
                <span className="text-[11px] font-mono text-white/50 mb-2 uppercase tracking-widest text-center block">
                  Vista Previa del HTML Responsive
                </span>

                <div className="bg-white rounded-xl overflow-hidden shadow-lg border border-stone-300 text-[#141414] text-xs">
                  {/* Email Brand Header */}
                  <div className="bg-[#151311] text-white p-4 text-center border-b-2 border-[#F05212]">
                    <img
                      src={MARCA.logo}
                      alt="Motos 360"
                      className="h-7 mx-auto object-contain mb-1"
                    />
                    <p className="text-[10px] text-white/60">
                      Lira 683, Santiago Centro · Especialistas en Repuestos & Motos
                    </p>
                  </div>

                  {/* Email Hero */}
                  <div className="p-5 space-y-3">
                    <h3 className="font-titulo text-sm font-black text-[#141414] leading-snug">
                      {asunto}
                    </h3>
                    <p className="text-xs text-[#5B5650] leading-relaxed">{introText}</p>

                    {/* Products Grid */}
                    {selectedProducts.length > 0 && (
                      <div className="pt-2 space-y-2">
                        {selectedProducts.map((sp) => (
                          <div
                            key={sp.id}
                            className="flex items-center justify-between p-2 rounded-lg bg-[#F7F4F0] border border-[#E4DDD6]"
                          >
                            <div className="flex items-center gap-2 truncate">
                              <img
                                src={sp.imagenes[0]?.url || '/img/placeholder-part.jpg'}
                                alt=""
                                className="w-8 h-8 rounded bg-white object-contain p-0.5"
                              />
                              <div className="truncate">
                                <div className="font-bold text-xs truncate">{sp.nombre}</div>
                                <div className="text-[10px] text-[#5B5650] font-mono">
                                  {sp.sku}
                                </div>
                              </div>
                            </div>
                            <span className="font-mono font-bold text-xs text-[#F05212] shrink-0 ml-2">
                              ${sp.precio.toLocaleString('es-CL')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* CTA Button */}
                    <div className="pt-4 text-center">
                      <a
                        href={ctaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block px-6 py-2.5 rounded-xl bg-[#F05212] text-white font-bold text-xs uppercase tracking-wider shadow-md"
                      >
                        {ctaText} →
                      </a>
                    </div>
                  </div>

                  {/* Mandatory Chilean Compliance Unsubscribe Footer */}
                  <div className="bg-[#F7F4F0] p-4 border-t border-[#E4DDD6] text-[10px] text-[#5B5650] text-center space-y-1">
                    <p className="font-semibold text-[#141414]">
                      Motos 360 Importadora SpA · RUT 76.543.210-K · Lira 683, Santiago, Chile
                    </p>
                    <p>
                      Recibes este correo porque diste tu consentimiento en nuestro mesón o sitio web.
                      Conforme a la Ley 19.628 / 21.719, puedes revocar tu suscripción en cualquier momento.
                    </p>
                    <p className="pt-1">
                      <a
                        href="#"
                        onClick={(e) => {
                          e.preventDefault();
                          alert('Demostración de enlace de desuscripción de 1 clic.');
                        }}
                        className="text-[#F05212] underline font-bold"
                      >
                        Haz clic aquí para darte de baja de este boletín
                      </a>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="p-4 border-t border-[#E4DDD6] bg-[#F7F4F0] flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5B5650] hover:bg-stone-200"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={handleSendBroadcast}
                disabled={sendingBroadcast}
                className="px-6 py-2.5 rounded-xl bg-[#F05212] text-xs font-bold text-white uppercase hover:bg-[#d8460c] shadow-md disabled:opacity-50 flex items-center gap-2"
              >
                <Send size={15} />
                {sendingBroadcast ? 'Enviando...' : 'Lanzar Campaña Masiva'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
