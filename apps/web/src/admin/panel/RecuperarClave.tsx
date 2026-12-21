/**
 * /admin/recuperar#t=… — se abre desde el correo de recuperación y crea una clave nueva.
 * El enlace va después de # para que no quede en los registros del servidor ni se envíe a otros sitios.
 */
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MIN_LARGO_CLAVE } from '@motos360/shared';
import { Logo } from '@/ui/components/atoms/Logo';
import { ErrorApi, restablecerClave } from './api';
import { Campo, Entrada, useErrorCampo } from './campos';

const tokenDelEnlace = () => new URLSearchParams(window.location.hash.replace(/^#/, '')).get('t') ?? '';

export function RecuperarClave() {
  const [token] = useState(tokenDelEnlace);
  const [clave, setClave] = useState('');
  const [repetir, setRepetir] = useState('');
  const [error, setError] = useState('');
  const [listo, setListo] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const { fallar, limpiar, errorDe } = useErrorCampo();

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    setError('');
    limpiar();
    if (clave.length < MIN_LARGO_CLAVE) return fallar('clave-nueva', `La clave debe tener al menos ${MIN_LARGO_CLAVE} caracteres.`);
    if (clave !== repetir) return fallar('clave-repetir', 'Las dos claves no son iguales.');
    setEnviando(true);
    try {
      await restablecerClave(token, clave);
      setListo(true);
      // El enlace ya no sirve: se saca de la barra de direcciones
      window.history.replaceState(null, '', window.location.pathname);
    } catch (err) {
      if (err instanceof ErrorApi && err.campos.clave && !err.campos.token) fallar('clave-nueva', err.campos.clave);
      else setError(err instanceof ErrorApi ? (err.campos.token ?? err.message) : 'No se pudo guardar la clave.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="rounded-2xl border border-linea bg-superficie p-6 text-left shadow-card sm:p-8">
      <Logo className="mx-auto h-14 w-auto" />
      <h1 className="mt-6 font-titulo text-3xl font-extrabold uppercase leading-none">
        Clave <span className="text-marca-claro">nueva</span>
      </h1>
      {listo ? (
        <>
          <p role="status" className="mt-5 text-sm text-suave">Listo: tu clave nueva quedó guardada. Las sesiones que tenías abiertas se cerraron.</p>
          <Link to="/admin" className="mt-5 inline-block w-full rounded-xl bg-marca py-3 text-center font-titulo text-lg font-bold uppercase tracking-wide text-white hover:bg-marca-claro">
            Entrar al panel
          </Link>
        </>
      ) : !token ? (
        <p className="mt-5 text-sm text-suave">
          El enlace está incompleto. Ábrelo tal como llegó en el correo, o pide uno nuevo desde <Link to="/admin" className="text-marca-claro underline">la entrada del panel</Link>.
        </p>
      ) : (
        <form onSubmit={enviar} className="mt-6 space-y-4">
          <Campo id="clave-nueva" etiqueta={`Clave nueva (mínimo ${MIN_LARGO_CLAVE} caracteres)`} error={errorDe('clave-nueva')}>
            <Entrada id="clave-nueva" type="password" autoComplete="new-password" minLength={MIN_LARGO_CLAVE} value={clave} onChange={(e) => setClave(e.target.value)} autoFocus required />
          </Campo>
          <Campo id="clave-repetir" etiqueta="Repite la clave nueva" error={errorDe('clave-repetir')}>
            <Entrada id="clave-repetir" type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} required />
          </Campo>
          <div role="alert">
            {error && (
              <p className="text-sm text-marca-claro">
                {error} {/venció|no es válido/.test(error) && <Link to="/admin" className="underline">Pedir otro enlace</Link>}
              </p>
            )}
          </div>
          <button type="submit" aria-disabled={enviando} className="w-full rounded-xl bg-marca py-3 font-titulo text-lg font-bold uppercase tracking-wide text-white transition hover:bg-marca-claro aria-disabled:opacity-50">
            {enviando ? 'Guardando…' : 'Guardar clave'}
          </button>
        </form>
      )}
    </div>
  );
}
