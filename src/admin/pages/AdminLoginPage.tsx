import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  UserCheck,
  Store,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';

export function AdminLoginPage() {
  const { user, login, demoLogin, loading } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // If already logged in, redirect
  React.useEffect(() => {
    if (user) {
      const from = (location.state as any)?.from?.pathname || '/admin';
      navigate(from, { replace: true });
    }
  }, [user, navigate, location]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Por favor ingresa correo y contraseña.');
      return;
    }

    try {
      setError(null);
      setSubmitting(true);
      await login(email, password);
      const from = (location.state as any)?.from?.pathname || '/admin';
      navigate(from, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Credenciales incorrectas.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (role: 'admin' | 'vendedor') => {
    try {
      setError(null);
      setSubmitting(true);
      await demoLogin(role);
      const from = (location.state as any)?.from?.pathname || '/admin';
      navigate(from, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Error al iniciar sesión de demostración.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#151311] flex flex-col justify-center items-center p-4 selection:bg-[#F05212] selection:text-white relative overflow-hidden">
      {/* Decorative gradient glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-[#F05212]/15 blur-[120px] rounded-full pointer-events-none" />

      <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-2xl border border-[#E4DDD6] relative z-10">
        {/* Brand header */}
        <div className="text-center mb-8">
          <Link to="/" className="inline-block mb-3">
            <img
              src="/img/brand/logo.png"
              alt="Motos 360"
              className="h-10 mx-auto object-contain"
            />
          </Link>
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#151311] text-white text-[11px] font-titulo font-bold tracking-widest uppercase rounded-full">
            <span className="w-2 h-2 rounded-full bg-[#F05212] animate-pulse" />
            Panel Administrativo
          </div>
          <p className="mt-2 text-xs text-[#5B5650] font-cuerpo">
            Lira 683, Santiago Centro · Gestión de Inventario y Ventas
          </p>
        </div>

        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl bg-red-50 border border-red-200 p-4 text-xs text-[#C0392B]">
            <AlertCircle size={18} className="shrink-0 text-[#C0392B] mt-0.5" />
            <div>
              <p className="font-bold">Error de autenticación</p>
              <p>{error}</p>
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#141414] mb-1.5">
              Correo Electrónico
            </label>
            <div className="relative">
              <Mail
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B5650]"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ejemplo@motos360.cl"
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-sm text-[#141414] placeholder-[#5B5650]/60 focus:bg-white focus:outline-none focus:border-[#F05212] transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#141414] mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <Lock
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B5650]"
              />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#E4DDD6] bg-[#F7F4F0] text-sm text-[#141414] placeholder-[#5B5650]/60 focus:bg-white focus:outline-none focus:border-[#F05212] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5B5650] hover:text-[#141414]"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || loading}
            className="w-full mt-2 flex items-center justify-center gap-2 rounded-xl bg-[#F05212] py-3 text-sm font-titulo font-bold uppercase tracking-wider text-white shadow-lg hover:bg-[#d8460c] active:scale-[0.99] transition-all disabled:opacity-50"
          >
            {submitting ? 'Verificando...' : 'Iniciar Sesión'}
            <ArrowRight size={16} />
          </button>
        </form>

        {/* Demo Fast Login Buttons */}
        <div className="mt-8 pt-6 border-t border-[#E4DDD6]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B5650] text-center mb-3">
            Acceso Rápido Demo (1 Clic)
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleQuickDemo('admin')}
              disabled={submitting}
              className="flex flex-col items-center justify-center p-3 rounded-2xl border border-naranja/40 bg-orange-50/50 hover:bg-orange-100/70 text-[#141414] transition-all group"
            >
              <ShieldCheck
                size={20}
                className="text-[#F05212] mb-1 group-hover:scale-110 transition-transform"
              />
              <span className="text-xs font-titulo font-bold uppercase">
                Administrador
              </span>
              <span className="text-[10px] text-[#5B5650]">Control total & costos</span>
            </button>

            <button
              type="button"
              onClick={() => handleQuickDemo('vendedor')}
              disabled={submitting}
              className="flex flex-col items-center justify-center p-3 rounded-2xl border border-blue-200 bg-blue-50/50 hover:bg-blue-100/70 text-[#141414] transition-all group"
            >
              <UserCheck
                size={20}
                className="text-[#2563EB] mb-1 group-hover:scale-110 transition-transform"
              />
              <span className="text-xs font-titulo font-bold uppercase">Vendedor</span>
              <span className="text-[10px] text-[#5B5650]">Ventas, stock y POS</span>
            </button>
          </div>
        </div>

        {/* Footer link to public store */}
        <div className="mt-6 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-[#5B5650] hover:text-[#141414] transition-colors"
          >
            <Store size={14} />
            Volver a la tienda pública de Motos 360
          </Link>
        </div>
      </div>
    </div>
  );
}

