import React, { useState } from 'react';
import { useNavigate, Link, Navigate, useSearchParams } from 'react-router-dom';
import { iniciarSesion, useUsuario } from '../../core/application/cuenta';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { Badge } from '../components/atoms/Badge';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Solo rutas internas como destino de vuelta
  const next = (() => { const n = params.get('next') ?? ''; return n.startsWith('/') && !n.startsWith('//') ? n : '/cuenta'; })();
  const usuario = useUsuario();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [telefono, setTelefono] = useState('');
  // Recuperación de clave simulada: no se envía ningún correo (sitio sin backend)
  const [recovery, setRecovery] = useState<'off' | 'form' | 'sent'>('off');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Sesión simulada: los datos quedan solo en este navegador
    iniciarSesion(email, isRegister ? { nombre: name, telefono } : undefined);
    navigate(next, { replace: true });
  };

  if (usuario) return <Navigate to={next} replace />;

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-white flex flex-col justify-center py-8 sm:py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] sm:w-[450px] sm:h-[450px] lg:w-[600px] lg:h-[600px] bg-[#f05212]/10 rounded-full blur-2xl lg:blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center mb-4 sm:mb-6">
        <Link to="/" className="inline-block mb-3">
          <img
            src="/brand/motos360-logo-dark.svg"
            alt="Motos 360 Logo"
            className="h-10 w-auto sm:h-12 mx-auto object-contain"
          />
        </Link>
        <Badge variant="competition" className="mb-2">MI CUENTA</Badge>
        <h2 className="text-2xl sm:text-3xl font-extrabold uppercase font-racing tracking-tight text-white">
          {isRegister ? 'Crear cuenta' : 'Iniciar sesión'}
        </h2>
        <p className="text-[10px] sm:text-xs text-[#8a8aa3] mt-1 font-mono">
          {isRegister
            ? 'Guarda tus pedidos, tus motos y tus cotizaciones'
            : 'Revisa tus pedidos, tu garage y tus cotizaciones'}
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-[#140B06] border border-[#f05212]/40 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 shadow-[0_0_30px_rgba(240,82,18,0.2)] rounded-sm">
          {recovery !== 'off' ? (
            <div className="space-y-4" role="region" aria-label="Recuperar clave">
              {recovery === 'form' ? (
                <form
                  className="space-y-4"
                  onSubmit={(e) => { e.preventDefault(); setRecovery('sent'); }}
                >
                  <h3 className="font-racing text-lg font-bold uppercase text-white">Recuperar clave</h3>
                  <p className="text-xs text-[#8a8aa3]">Ingresa el correo de tu cuenta y te enviaremos un enlace para crear una clave nueva.</p>
                  <div>
                    <label htmlFor="recuperar-email" className="block text-[10px] sm:text-xs font-mono uppercase text-[#8a8aa3] mb-1.5">Correo electrónico</label>
                    <input
                      id="recuperar-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-[#1d1d22] border border-white/15 focus:border-[#f05212] px-2.5 py-1.5 text-xs text-white rounded-xs focus:outline-none font-mono"
                    />
                  </div>
                  <Button type="submit" variant="primary" size="sm" fullWidth className="font-racing uppercase tracking-wider text-xs sm:text-sm font-bold py-2.5">
                    Enviar enlace
                  </Button>
                </form>
              ) : (
                <div className="text-center py-4" role="status" aria-live="polite">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/60 bg-emerald-950/60 text-emerald-400">
                    <Icon name="check" size={22} />
                  </span>
                  <h3 className="mt-3 font-racing text-lg font-bold uppercase text-white">Revisa tu correo</h3>
                  <p className="mt-1 text-xs text-[#8a8aa3]">Si {email} tiene una cuenta, recibirás un enlace para crear una clave nueva.</p>
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-[#ff6900]">Demostración: no se envía ningún correo</p>
                </div>
              )}
              <button type="button" onClick={() => setRecovery('off')} className="w-full text-[10px] sm:text-xs text-[#8a8aa3] hover:text-white font-mono">
                ← Volver a iniciar sesión
              </button>
            </div>
          ) : (
          <form className="space-y-4" onSubmit={handleSubmit}>
            {isRegister && (
              <div>
                <label className="block text-[10px] sm:text-xs font-mono uppercase text-[#8a8aa3] mb-1.5">
                  Nombre y apellido
                </label>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#1d1d22] border border-white/15 focus:border-[#f05212] px-2.5 py-1.5 text-xs text-white rounded-xs focus:outline-none font-mono"
                />
              </div>
            )}
            {isRegister && (
              <div>
                <label className="block text-[10px] sm:text-xs font-mono uppercase text-[#8a8aa3] mb-1.5">
                  Teléfono
                </label>
                <input
                  type="tel"
                  autoComplete="tel"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="+56 9 ..."
                  className="w-full bg-[#1d1d22] border border-white/15 focus:border-[#f05212] px-2.5 py-1.5 text-xs text-white rounded-xs focus:outline-none font-mono"
                />
              </div>
            )}

            <div>
              <label className="block text-[10px] sm:text-xs font-mono uppercase text-[#8a8aa3] mb-1.5">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#1d1d22] border border-white/15 focus:border-[#f05212] px-2.5 py-1.5 text-xs text-white rounded-xs focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-[10px] sm:text-xs font-mono uppercase text-[#8a8aa3] mb-1.5">
                Contraseña
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#1d1d22] border border-white/15 focus:border-[#f05212] px-2.5 py-1.5 text-xs text-white rounded-xs focus:outline-none font-mono"
              />
            </div>

            <div className="flex items-center justify-between text-[10px] sm:text-xs">
              <span className="text-[#8a8aa3]">Demostración: tus datos quedan solo en este navegador</span>
              <button type="button" onClick={() => setRecovery('form')} className="text-[#ff6900] hover:underline font-mono">
                ¿Olvidaste tu clave?
              </button>
            </div>

            <div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                fullWidth
                neonGlow
                className="font-racing uppercase tracking-wider text-xs sm:text-sm font-bold py-2.5"
              >
                {isRegister ? 'Crear cuenta' : 'Iniciar sesión'}
              </Button>
            </div>
          </form>
          )}

          <div className="mt-4 pt-4 border-t border-white/10 text-center">
            <button
              type="button"
              onClick={() => setIsRegister(!isRegister)}
              className="text-[10px] sm:text-xs text-[#8a8aa3] hover:text-white font-mono"
            >
              {isRegister ? '¿Ya tienes cuenta? Inicia sesión' : '¿No tienes cuenta? Regístrate aquí'}
            </button>
          </div>

          <div className="mt-3 text-center">
            <Link to="/" className="text-[10px] sm:text-xs text-[#ff6900] hover:underline font-mono">
              ← Volver a la tienda
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};