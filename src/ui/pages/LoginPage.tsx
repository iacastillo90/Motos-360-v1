import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { Badge } from '../components/atoms/Badge';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('piloto@todomoto.com');
  const [password, setPassword] = useState('********');
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Simulate login and store in localStorage
    localStorage.setItem(
      'todo_moto_user',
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
    <div className="min-h-screen bg-[#0f0f0f] text-white flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#f05212]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center mb-6">
        <Link to="/" className="inline-block mb-4">
          <img
            src="/assets/Logo_Blanco2.png"
            alt="Todo Moto Logo"
            className="h-12 w-auto mx-auto object-contain"
          />
        </Link>
        <Badge variant="competition" className="mb-2">ACCESO DE ESCUDERÍA Y PILOTOS</Badge>
        <h2 className="text-3xl font-extrabold uppercase font-racing tracking-tight text-white">
          {isRegister ? 'Registro de Nuevo Piloto' : 'Acceso a Boxes & Cuenta'}
        </h2>
        <p className="text-xs text-[#8a8aa3] mt-1 font-mono">
          {isRegister
            ? 'Crea tu cuenta para gestionar pedidos y telemetría de pista'
            : 'Introduce tus credenciales para acceder al panel privado'}
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-[#140B06] border border-[#f05212]/40 py-8 px-6 shadow-[0_0_30px_rgba(240,82,18,0.2)] rounded-sm sm:px-10">
          <form className="space-y-6" onSubmit={handleSubmit}>
            {isRegister && (
              <div>
                <label className="block text-xs font-mono uppercase text-[#8a8aa3] mb-2">
                  Nombre Completo / Escudería
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Marc Márquez"
                  className="w-full bg-[#1d1d22] border border-white/15 focus:border-[#f05212] px-3 py-2 text-xs text-white rounded-xs focus:outline-none font-mono"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-mono uppercase text-[#8a8aa3] mb-2">
                Correo Electrónico (ID Pista)
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#1d1d22] border border-white/15 focus:border-[#f05212] px-3 py-2 text-xs text-white rounded-xs focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-mono uppercase text-[#8a8aa3] mb-2">
                Contraseña de Acceso
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#1d1d22] border border-white/15 focus:border-[#f05212] px-3 py-2 text-xs text-white rounded-xs focus:outline-none font-mono"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center text-[#8a8aa3] cursor-pointer">
                <input type="checkbox" className="mr-2 accent-[#f05212]" />
                Recordar credenciales
              </label>
              <a href="#" className="text-[#ff6900] hover:underline font-mono">
                ¿Olvidaste tu clave?
              </a>
            </div>

            <div>
              <Button
                type="submit"
                variant="primary"
                size="md"
                fullWidth
                neonGlow
                className="font-racing uppercase tracking-wider text-sm font-bold py-3"
              >
                {isRegister ? 'Registrarme en Boxes' : 'Iniciar Sesión en Boxes'}
              </Button>
            </div>
          </form>

          <div className="mt-6 pt-6 border-t border-white/10 text-center">
            <button
              type="button"
              onClick={() => setIsRegister(!isRegister)}
              className="text-xs text-[#8a8aa3] hover:text-white font-mono"
            >
              {isRegister ? '¿Ya tienes cuenta? Inicia sesión' : '¿Nuevo en el equipo? Regístrate aquí'}
            </button>
          </div>

          <div className="mt-4 text-center">
            <Link to="/" className="text-xs text-[#ff6900] hover:underline font-mono">
              ← Volver a la Tienda Principal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};