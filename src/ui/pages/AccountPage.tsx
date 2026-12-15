import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { Badge } from '../components/atoms/Badge';

export const AccountPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'profile' | 'orders' | 'telemetry'>('profile');

  // Load user from localStorage or fallback
  const savedUser = localStorage.getItem('motos360_user');
  const user = savedUser
    ? JSON.parse(savedUser)
    : {
        name: 'Marc Márquez #93',
        email: 'piloto@motos360.cl',
        role: 'Piloto Oficial / Escudería',
        team: 'Repsol Honda Racing',
        moto: 'Honda CBR1000RR-R SP',
      };

  const handleLogout = () => {
    localStorage.removeItem('motos360_user');
    navigate('/login');
  };

  const orders = [
    {
      id: 'ORD-2026-9421',
      date: '28 de Octubre, 2026',
      total: '€284.50',
      status: 'Entregado en Circuito',
      items: 'Batería Quick Starter YTX7A + Filtro Ultra-Flow',
    },
    {
      id: 'ORD-2026-8812',
      date: '14 de Octubre, 2026',
      total: '€145.00',
      status: 'En tránsito (24h)',
      items: 'Cadena de Transmisión X-Ring Gold Alloy',
    },
  ];

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-white flex flex-col">
      {/* Top Header Bar */}
      <div className="bg-[#140B06] border-b border-white/10 py-4">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src="/brand/motos360-logo-dark.svg" alt="Motos 360" className="h-8 object-contain" />
          </Link>
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/')}
              className="text-xs font-mono"
            >
              Ir a la Tienda
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="text-xs font-mono text-red-400 hover:text-red-300"
            >
              Cerrar Sesión
            </Button>
          </div>
        </div>
      </div>

      {/* Main Account Dashboard */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex-1 w-full">
        <div className="flex flex-col md:flex-row gap-8">
          {/* Sidebar Info */}
          <div className="w-full md:w-80 shrink-0 space-y-6">
            <div className="bg-[#140B06] border border-[#f05212]/40 p-6 rounded-sm shadow-[0_0_20px_rgba(240,82,18,0.15)] text-center">
              <div className="w-20 h-20 rounded-full bg-[#f05212]/20 border-2 border-[#f05212] flex items-center justify-center mx-auto mb-4 text-2xl font-bold font-racing text-[#ff6900]">
                MM
              </div>
              <h3 className="text-xl font-bold font-racing uppercase tracking-wide text-white">
                {user.name}
              </h3>
              <p className="text-xs text-[#ff6900] font-mono mt-0.5">{user.role}</p>
              <p className="text-xs text-[#8a8aa3] font-mono mt-2">{user.email}</p>

              <div className="mt-6 pt-6 border-t border-white/10 text-left space-y-2 text-xs font-mono">
                <div className="flex justify-between">
                  <span className="text-[#8a8aa3]">Escudería:</span>
                  <span className="text-white font-semibold">{user.team}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8a8aa3]">Moto Principal:</span>
                  <span className="text-emerald-400 font-semibold">{user.moto}</span>
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="bg-[#140B06] border border-white/10 p-2 rounded-sm space-y-1">
              <button
                onClick={() => setActiveTab('profile')}
                className={`w-full text-left px-4 py-3 text-xs font-racing uppercase tracking-wider rounded-xs transition-all ${
                  activeTab === 'profile'
                    ? 'bg-[#f05212] text-white font-bold shadow-[0_0_10px_rgba(240,82,18,0.4)]'
                    : 'text-[#8a8aa3] hover:text-white hover:bg-white/5'
                }`}
              >
                Perfil y Motos Registradas
              </button>
              <button
                onClick={() => setActiveTab('orders')}
                className={`w-full text-left px-4 py-3 text-xs font-racing uppercase tracking-wider rounded-xs transition-all ${
                  activeTab === 'orders'
                    ? 'bg-[#f05212] text-white font-bold shadow-[0_0_10px_rgba(240,82,18,0.4)]'
                    : 'text-[#8a8aa3] hover:text-white hover:bg-white/5'
                }`}
              >
                Historial de Pedidos / Boxes
              </button>
              <button
                onClick={() => setActiveTab('telemetry')}
                className={`w-full text-left px-4 py-3 text-xs font-racing uppercase tracking-wider rounded-xs transition-all ${
                  activeTab === 'telemetry'
                    ? 'bg-[#f05212] text-white font-bold shadow-[0_0_10px_rgba(240,82,18,0.4)]'
                    : 'text-[#8a8aa3] hover:text-white hover:bg-white/5'
                }`}
              >
                Telemetría & Banco Dyno
              </button>
            </div>
          </div>

          {/* Main Content Area */}
          <div className="flex-1">
            {activeTab === 'profile' && (
              <div className="bg-[#140B06] border border-white/10 p-6 rounded-sm space-y-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <h4 className="text-lg font-bold font-racing uppercase text-white">
                    Configuración de Piloto y Moto Homologada
                  </h4>
                  <Badge variant="competition">VERIFICADO</Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8a8aa3] mb-2">
                      Nombre del Piloto
                    </label>
                    <input
                      type="text"
                      defaultValue={user.name}
                      className="w-full bg-[#1d1d22] border border-white/15 px-3 py-2 text-xs text-white rounded-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8a8aa3] mb-2">
                      Correo Electrónico
                    </label>
                    <input
                      type="email"
                      defaultValue={user.email}
                      className="w-full bg-[#1d1d22] border border-white/15 px-3 py-2 text-xs text-white rounded-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8a8aa3] mb-2">
                      Escudería / Club
                    </label>
                    <input
                      type="text"
                      defaultValue={user.team}
                      className="w-full bg-[#1d1d22] border border-white/15 px-3 py-2 text-xs text-white rounded-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8a8aa3] mb-2">
                      Modelo de Moto para Filtros y Repuestos
                    </label>
                    <input
                      type="text"
                      defaultValue={user.moto}
                      className="w-full bg-[#1d1d22] border border-white/15 px-3 py-2 text-xs text-white rounded-xs font-mono"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-white/15 flex justify-end">
                  <Button variant="primary" size="sm" neonGlow className="font-racing uppercase tracking-wider text-xs font-bold">
                    Guardar Cambios
                  </Button>
                </div>
              </div>
            )}

            {activeTab === 'orders' && (
              <div className="bg-[#140B06] border border-white/10 p-6 rounded-sm space-y-6">
                <div className="border-b border-white/10 pb-4">
                  <h4 className="text-lg font-bold font-racing uppercase text-white">
                    Historial de Pedidos en Boxes
                  </h4>
                  <p className="text-xs text-[#8a8aa3] font-mono mt-1">
                    Seguimiento de envíos rápidos a circuito y taller
                  </p>
                </div>

                <div className="space-y-4">
                  {orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-4 bg-[#1d1d22] border border-white/10 rounded-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs text-[#ff6900] font-bold">{ord.id}</span>
                          <span className="text-[11px] px-2 py-0.5 bg-emerald-950/80 text-emerald-400 border border-emerald-500/30 rounded-xs font-mono">
                            {ord.status}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-white">{ord.items}</p>
                        <span className="text-xs text-[#8a8aa3] font-mono block">{ord.date}</span>
                      </div>
                      <div className="text-right sm:shrink-0">
                        <span className="text-xl font-bold font-racing text-white">{ord.total}</span>
                        <button className="block text-xs text-[#ff6900] hover:underline mt-1 font-mono">
                          Ver Factura PDF
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'telemetry' && (
              <div className="bg-[#140B06] border border-white/10 p-6 rounded-sm space-y-6">
                <div className="border-b border-white/10 pb-4">
                  <h4 className="text-lg font-bold font-racing uppercase text-white">
                    Telemetría & Banco Dyno Personalizado
                  </h4>
                  <p className="text-xs text-[#8a8aa3] font-mono mt-1">
                    Gráficos de potencia y par motor registrados en banco con componentes Motos 360
                  </p>
                </div>

                <div className="p-6 bg-[#1d1d22] border border-white/10 rounded-sm text-center space-y-4">
                  <Icon name="gauge" size={48} className="mx-auto text-[#f05212]" />
                  <h5 className="text-xl font-bold font-racing uppercase text-white">
                    Potencia Máxima Registrada: 212.4 HP a 14.200 RPM
                  </h5>
                  <p className="text-xs text-[#8a8aa3] max-w-lg mx-auto font-mono">
                    Ganancia de +4.8 HP tras la instalación de Bujías Sovkó Iridio y Filtro Ultra-Flow en tu {user.moto}.
                  </p>
                  <Button variant="outline" size="sm" onClick={() => navigate('/')}>
                    Comprar Nuevas Mejoras
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};