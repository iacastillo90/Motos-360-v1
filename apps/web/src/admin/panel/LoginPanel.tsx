import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { Logo } from '@/ui/components/atoms/Logo';
import { entrar, pedirRecuperacion } from './api';

/**
 * Entrada al panel: correo y clave. El primer dueño se crea con npm run crear-admin; los demás
 * usuarios los crea el dueño en Panel → Usuarios. "¿Olvidaste tu clave?" pide un enlace por correo.
 */
export function LoginPanel({ configurado, onEntrar }: { configurado: boolean; onEntrar: () => void }) {
  const [olvido, setOlvido] = useState(false);
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [ver, setVer] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    // El botón no se deshabilita mientras entra (si no, el foco se pierde al fallar): se ignora un segundo envío
    if (enviando || !email || !clave) return;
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
      <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Acceso al panel</p>
      <h1 className="mt-1 font-titulo text-3xl font-extrabold uppercase leading-none">
        Panel de <span className="text-marca-claro">productos</span>
      </h1>

      {!configurado ? (
        <p className="mt-5 rounded-lg border border-linea bg-tarjeta p-3 text-sm text-suave">
          El panel todavía no tiene usuarios. Créalo una vez en el servidor de la API con{' '}
          <code className="text-marca-claro">npm run crear-admin</code> (ver docs/DESPLIEGUE.md).
        </p>
      ) : olvido ? (
        <OlvideClave emailInicial={email} onVolver={() => setOlvido(false)} />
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
              className="w-full rounded-xl border borde-campo bg-fondo py-3 pl-10 pr-3 text-base text-texto focus:border-marca"
              autoFocus
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'error-entrar' : undefined}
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
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'error-entrar' : undefined}
              className="w-full rounded-xl border borde-campo bg-fondo py-3 pl-10 pr-11 text-base text-texto focus:border-marca"
              required
            />
            <button
              type="button"
              onClick={() => setVer((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-suave hover:text-texto"
              aria-label="Mostrar clave"
              aria-pressed={ver}
            >
              {ver ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            </button>
          </div>
          <p id="error-entrar" role="alert" className="mt-3 text-sm text-marca-claro empty:hidden">{error}</p>
          <button
            type="submit"
            aria-disabled={enviando}
            className="mt-5 w-full rounded-xl bg-marca py-3 font-titulo text-lg font-bold uppercase tracking-wide text-white transition hover:bg-marca-claro aria-disabled:opacity-50"
          >
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>
          <button type="button" onClick={() => setOlvido(true)} className="mt-4 w-full text-center text-sm text-suave underline hover:text-texto">
            ¿Olvidaste tu clave?
          </button>
        </form>
      )}
    </div>
  );
}

/** Pide el enlace para crear una clave nueva. La respuesta es la misma exista o no el correo. */
function OlvideClave({ emailInicial, onVolver }: { emailInicial: string; onVolver: () => void }) {
  const [email, setEmail] = useState(emailInicial);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando || mensaje) return;
    setEnviando(true);
    setError('');
    try {
      setMensaje((await pedirRecuperacion(email.trim())).mensaje);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el enlace');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="mt-6">
      <p className="mb-4 text-sm text-suave">Escribe tu correo y te enviamos un enlace para crear una clave nueva. El enlace dura una hora y sirve una sola vez.</p>
      <label htmlFor="email-recuperar" className="mb-1.5 block text-sm text-suave">Correo</label>
      <div className="relative">
        <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-suave" aria-hidden />
        <input
          id="email-recuperar"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-xl border borde-campo bg-fondo py-3 pl-10 pr-3 text-base text-texto focus:border-marca"
          autoFocus
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'error-recuperar' : undefined}
        />
      </div>
      <p role="status" className="mt-3 text-sm text-exito empty:hidden">{mensaje}</p>
      <p id="error-recuperar" role="alert" className="mt-3 text-sm text-marca-claro empty:hidden">{error}</p>
      <button
        type="submit"
        aria-disabled={enviando || !!mensaje}
        className="mt-5 w-full rounded-xl bg-marca py-3 font-titulo text-lg font-bold uppercase tracking-wide text-white transition hover:bg-marca-claro aria-disabled:opacity-50"
      >
        {enviando ? 'Enviando…' : 'Enviar enlace'}
      </button>
      <button type="button" onClick={onVolver} className="mt-4 w-full text-center text-sm text-suave underline hover:text-texto">
        Volver a la entrada
      </button>
    </form>
  );
}
