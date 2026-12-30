/**
 * Panel → Mi cuenta: datos de la sesión, lo que el rol permite hacer y cambio de la clave propia.
 * Al cambiar la clave se cierran las otras sesiones abiertas (otros equipos); esta sigue abierta.
 */
import { useState, type FormEvent } from 'react';
import { MIN_LARGO_CLAVE, NOMBRE_ROL, PERMISOS } from '@motos360/shared';
import { cambiarClave, ErrorApi, type UsuarioSesion } from './api';
import { Bloque, Campo, Mensajes, Entrada, useErrorCampo } from './campos';

export function Cuenta({ usuario, onError }: { usuario: UsuarioSesion; onError: (e: unknown) => void }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const { fallar, limpiar, errorDe } = useErrorCampo();

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    // El botón no se deshabilita mientras guarda (el foco no se pierde): se ignora un segundo envío
    if (guardando) return;
    setError('');
    setAviso('');
    limpiar();
    if (!actual) return fallar('clave-actual', 'Escribe tu clave actual.');
    if (nueva.length < MIN_LARGO_CLAVE) return fallar('clave-nueva', `La clave nueva debe tener al menos ${MIN_LARGO_CLAVE} caracteres.`);
    if (nueva !== repetir) return fallar('clave-repetir', 'Las dos claves nuevas no son iguales.');
    setGuardando(true);
    try {
      await cambiarClave(actual, nueva);
      setActual('');
      setNueva('');
      setRepetir('');
      setAviso('Clave cambiada. Si tenías el panel abierto en otro equipo, ahí tendrás que volver a entrar.');
    } catch (err) {
      onError(err);
      // Si la API dice qué campo falló (clave actual incorrecta, clave nueva débil), el error va junto a ese campo
      const [campo, mensaje] = err instanceof ErrorApi ? (Object.entries(err.campos)[0] ?? []) : [];
      if (campo === 'actual' || campo === 'nueva') fallar(campo === 'actual' ? 'clave-actual' : 'clave-nueva', mensaje ?? 'Revisa este campo.');
      else setError(err instanceof ErrorApi ? err.message : 'No se pudo cambiar la clave.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">{usuario.email}</p>
        <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
          Mi <span className="text-marca-claro">cuenta</span>
        </h1>
        <p className="mt-2 text-sm text-suave">
          {usuario.nombre ? `${usuario.nombre} · ` : ''}Rol: <strong className="text-texto">{NOMBRE_ROL[usuario.rol]}</strong>
        </p>
      </div>

      <Bloque titulo="Lo que puedes hacer">
        <ul className="list-disc space-y-1 pl-5 text-sm text-suave">
          {usuario.permisos.map((p) => <li key={p}>{PERMISOS[p]}</li>)}
          <li>Cambiar tu propia clave</li>
        </ul>
      </Bloque>

      <Bloque titulo="Cambiar mi clave" descripcion={`Mínimo ${MIN_LARGO_CLAVE} caracteres. Una frase larga es más segura y más fácil de recordar.`}>
        <form onSubmit={guardar} className="grid gap-4 sm:max-w-md">
          {/* Campo oculto para que el gestor de claves sepa de qué cuenta es */}
          <input type="email" value={usuario.email} autoComplete="username" readOnly hidden />
          <Campo id="clave-actual" etiqueta="Clave actual" error={errorDe('clave-actual')}>
            <Entrada id="clave-actual" type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} required />
          </Campo>
          <Campo id="clave-nueva" etiqueta="Clave nueva" error={errorDe('clave-nueva')}>
            <Entrada id="clave-nueva" type="password" autoComplete="new-password" minLength={MIN_LARGO_CLAVE} value={nueva} onChange={(e) => setNueva(e.target.value)} required />
          </Campo>
          <Campo id="clave-repetir" etiqueta="Repite la clave nueva" error={errorDe('clave-repetir')}>
            <Entrada id="clave-repetir" type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} required />
          </Campo>
          <Mensajes error={error} aviso={aviso} />
          <button type="submit" aria-disabled={guardando} className="justify-self-start rounded-xl bg-marca px-6 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
            {guardando ? 'Guardando…' : 'Cambiar clave'}
          </button>
        </form>
      </Bloque>
    </div>
  );
}
