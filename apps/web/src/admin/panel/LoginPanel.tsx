import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { Logo } from '@/ui/components/atoms/Logo';
import { entrar } from './api';

/** Entrada al panel: correo y clave del dueño (usuarios creados con npm run crear-admin). */
export function LoginPanel({ configurado, onEntrar }: { configurado: boolean; onEntrar: () => void }) {
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [ver, setVer] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !clave) return;
    setEnviando(true);
    setError('');
    try {
      await entrar(email.trim(), clave);
      setClave('');
      onEntrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo entrar');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="rounded-2xl border border-linea bg-superficie p-6 text-left shadow-card sm:p-8">
      <Logo className="mx-auto h-14 w-auto" />
      <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Acceso dueño</p>
      <h1 className="mt-1 font-titulo text-3xl font-extrabold uppercase leading-none">
        Panel de <span className="text-marca-claro">productos</span>
      </h1>

      {!configurado ? (
        <p className="mt-5 rounded-lg border border-linea bg-tarjeta p-3 text-sm text-suave">
          El panel todavía no tiene usuarios. Créalo una vez en el servidor de la API con{' '}
          <code className="text-marca-claro">npm run crear-admin</code> (ver docs/DESPLIEGUE.md).
        </p>
      ) : (
        <form onSubmit={enviar} className="mt-6">
          <label htmlFor="email" className="mb-1.5 block text-sm text-suave">Correo</label>
          <div className="relative mb-4">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-suave" aria-hidden />
            <input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-linea bg-fondo py-3 pl-10 pr-3 text-base text-texto outline-none focus:border-marca"
              autoFocus
              required
            />
          </div>
          <label htmlFor="clave" className="mb-1.5 block text-sm text-suave">Clave</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-suave" aria-hidden />
            <input
              id="clave"
              type={ver ? 'text' : 'password'}
              autoComplete="current-password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              className="w-full rounded-xl border border-linea bg-fondo py-3 pl-10 pr-11 text-base text-texto outline-none focus:border-marca"
              required
            />
            <button
              type="button"
              onClick={() => setVer((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-suave hover:text-texto"
              aria-label={ver ? 'Ocultar clave' : 'Mostrar clave'}
            >
              {ver ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-marca-claro">{error}</p>}
          <button
            type="submit"
            disabled={enviando || !clave || !email}
            className="mt-5 w-full rounded-xl bg-marca py-3 font-titulo text-lg font-bold uppercase tracking-wide text-white transition hover:bg-marca-claro disabled:opacity-50"
          >
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      )}
    </div>
  );
}
