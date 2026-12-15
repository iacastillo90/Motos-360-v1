import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { Badge } from '../components/atoms/Badge';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('piloto@motos360.cl');
  const [password, setPassword] = useState('********');
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  // Recuperación de clave simulada: no se envía ningún correo (sitio sin backend)
  const [recovery, setRecovery] = useState<'off' | 'form' | 'sent'>('off');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Simulate login and store in localStorage
    localStorage.setItem(
      'motos360_user',
      JSON.stringify({
        name: isRegister ? name || 'Nuevo Piloto' : 'Marc Márquez #93',
        email,
        role: 'Piloto Oficial / Escudería',
        team: 'Repsol Honda Racing',
        moto: 'Honda CBR1000RR-R SP',
      })
    );
    navigate('/cuenta');
  };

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
        <Badge variant="competition" className="mb-2">ACCESO DE PILOTOS</Badge>
        <h2 className="text-2xl sm:text-3xl font-extrabold uppercase font-racing tracking-tight text-white">
          {isRegister ? 'Registro de Nuevo Piloto' : 'Acceso a Boxes'}
        </h2>
        <p className="text-[10px] sm:text-xs text-[#8a8aa3] mt-1 font-mono">
          {isRegister
            ? 'Crea tu cuenta para gestionar pedidos y telemetría de pista'
            : 'Introduce tus credenciales para acceder al panel privado'}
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
                  Nombre Completo / Escudería
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Marc Márquez"
                  className="w-full bg-[#1d1d22] border border-white/15 focus:border-[#f05212] px-2.5 py-1.5 text-xs text-white rounded-xs focus:outline-none font-mono"
                />
              </div>
            )}

            <div>
              <label className="block text-[10px] sm:text-xs font-mono uppercase text-[#8a8aa3] mb-1.5">
                Correo Electrónico (ID Pista)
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
                Contraseña de Acceso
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
              <label className="flex items-center text-[#8a8aa3] cursor-pointer">
                <input type="checkbox" className="mr-1.5 accent-[#f05212]" />
                Recordar credenciales
              </label>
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
                {isRegister ? 'Registrarme en Boxes' : 'Iniciar Sesión en Boxes'}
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
              {isRegister ? '¿Ya tienes cuenta? Inicia sesión' : '¿Nuevo en el equipo? Regístrate aquí'}
            </button>
          </div>

          <div className="mt-3 text-center">
            <Link to="/" className="text-[10px] sm:text-xs text-[#ff6900] hover:underline font-mono">
              ← Volver a la Tienda Principal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};