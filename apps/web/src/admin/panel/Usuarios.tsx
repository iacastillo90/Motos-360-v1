/**
 * Panel → Usuarios (solo dueño): crear usuarios con su rol, cambiar el rol y desactivar o
 * reactivar. No se borran usuarios. La API no deja desactivarse a uno mismo ni dejar el panel sin dueño.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MIN_LARGO_CLAVE, NOMBRE_ROL, PERMISOS_POR_ROL, PERMISOS, ROLES, type Rol, type UsuarioPanel } from '@motos360/shared';
import { cambiarUsuario, crearUsuario, ErrorApi, listarUsuarios } from './api';
import { Bloque, Campo, Mensajes, Seleccion, Texto, Entrada, useErrorCampo } from './campos';

const opcionesRol = ROLES.map((r) => ({ valor: r, etiqueta: NOMBRE_ROL[r] }));
const fecha = (iso: string | null) => (iso ? new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'nunca');
const mensajeDe = (e: unknown, porDefecto: string) => (e instanceof ErrorApi ? (Object.values(e.campos)[0] ?? e.message) : porDefecto);

export function Usuarios({ yo, onError }: { yo: string; onError: (e: unknown) => void }) {
  const [usuarios, setUsuarios] = useState<UsuarioPanel[] | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(async () => {
    try {
      setUsuarios(await listarUsuarios());
    } catch (e) {
      onError(e);
      setError(mensajeDe(e, 'No se pudieron cargar los usuarios.'));
    }
  }, [onError]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const cambiar = async (u: UsuarioPanel, c: { rol?: Rol; activo?: boolean }) => {
    setError('');
    setAviso('');
    if (c.activo === false && !window.confirm(`¿Desactivar a ${u.email}? No podrá entrar al panel hasta que lo reactives.`)) return;
    try {
      const r = await cambiarUsuario(u.id, c);
      setUsuarios((prev) => prev && prev.map((x) => (x.id === r.id ? r : x)));
      setAviso(c.rol ? `${r.email} ahora es ${NOMBRE_ROL[r.rol].toLowerCase()}.` : r.activo ? `${r.email} puede volver a entrar.` : `${r.email} quedó desactivado.`);
    } catch (e) {
      onError(e);
      setError(mensajeDe(e, 'No se pudo guardar el cambio.'));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Acceso al panel</p>
        <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
          Usuarios <span className="text-marca-claro">y roles</span>
        </h1>
        <p className="mt-2 text-sm text-suave">El vendedor atiende pedidos y solicitudes; no edita precios, productos ni el sitio, y no anula pedidos.</p>
      </div>

      <Mensajes error={error} aviso={aviso} />

      <Bloque titulo="Usuarios">
        {!usuarios ? (
          <p className="text-sm text-suave">Cargando…</p>
        ) : (
          <ul className="divide-y divide-linea">
            {usuarios.map((u) => (
              <li key={u.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-semibold ${u.activo ? 'text-texto' : 'text-suave line-through'}`}>
                    {u.nombre || u.email} {u.email === yo && <span className="font-mono text-[10px] uppercase text-marca-claro">(tú)</span>}
                  </p>
                  <p className="truncate font-mono text-[11px] text-suave">
                    {u.email} · último ingreso {fecha(u.ultimoIngreso)}{u.activo ? '' : ' · desactivado'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor={`rol-${u.id}`}>Rol de {u.email}</label>
                  <select
                    id={`rol-${u.id}`}
                    value={u.rol}
                    disabled={!u.activo}
                    onChange={(e) => cambiar(u, { rol: e.target.value as Rol })}
                    className="rounded-lg border borde-campo bg-fondo px-2 py-2 text-sm text-texto disabled:opacity-50"
                  >
                    {opcionesRol.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
                  </select>
                  {u.email !== yo && (
                    <button
                      type="button"
                      onClick={() => cambiar(u, { activo: !u.activo })}
                      className="rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca"
                    >
                      {u.activo ? 'Desactivar' : 'Reactivar'}<span className="sr-only"> a {u.email}</span>
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Bloque>

      <NuevoUsuario
        onCreado={(u) => {
          setUsuarios((prev) => [...(prev ?? []), u]);
          setError('');
          setAviso(`Usuario ${u.email} creado. Pásale la clave en persona o por un canal seguro; puede cambiarla en "Mi cuenta".`);
        }}
        onError={onError}
      />

      <Bloque titulo="Qué puede hacer cada rol">
        <div className="grid gap-4 sm:grid-cols-2">
          {ROLES.map((r) => (
            <div key={r}>
              <h3 className="font-titulo text-lg font-bold uppercase">{NOMBRE_ROL[r]}</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-suave">
                {PERMISOS_POR_ROL[r].map((p) => <li key={p}>{PERMISOS[p]}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </Bloque>
    </div>
  );
}

function NuevoUsuario({ onCreado, onError }: { onCreado: (u: UsuarioPanel) => void; onError: (e: unknown) => void }) {
  const [email, setEmail] = useState('');
  const [nombre, setNombre] = useState('');
  const [rol, setRol] = useState<Rol>('vendedor');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const { fallar, limpiar, errorDe } = useErrorCampo();

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setError('');
    limpiar();
    if (!email.trim()) return fallar('nuevo-email', 'Escribe el correo.');
    if (clave.length < MIN_LARGO_CLAVE) return fallar('nuevo-clave', `La clave debe tener al menos ${MIN_LARGO_CLAVE} caracteres.`);
    setGuardando(true);
    try {
      const u = await crearUsuario({ email: email.trim(), nombre: nombre.trim(), rol, clave });
      setEmail('');
      setNombre('');
      setClave('');
      setRol('vendedor');
      onCreado(u);
    } catch (err) {
      onError(err);
      setError(mensajeDe(err, 'No se pudo crear el usuario.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Bloque titulo="Nuevo usuario" descripcion="Tú defines la clave inicial; la persona puede cambiarla después o pedir una nueva por correo.">
      <form onSubmit={guardar} className="grid gap-4 sm:grid-cols-2">
        <Campo id="nuevo-email" etiqueta="Correo" error={errorDe('nuevo-email')}>
          <Entrada id="nuevo-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} required />
        </Campo>
        <Campo id="nuevo-nombre" etiqueta="Nombre (opcional)">
          <Texto id="nuevo-nombre" valor={nombre} onCambio={setNombre} max={80} />
        </Campo>
        <Campo id="nuevo-rol" etiqueta="Rol">
          <Seleccion id="nuevo-rol" valor={rol} onCambio={(v) => setRol(v as Rol)} opciones={opcionesRol} />
        </Campo>
        <Campo id="nuevo-clave" etiqueta={`Clave inicial (mínimo ${MIN_LARGO_CLAVE} caracteres)`} error={errorDe('nuevo-clave')}>
          <Entrada id="nuevo-clave" type="password" autoComplete="new-password" minLength={MIN_LARGO_CLAVE} value={clave} onChange={(e) => setClave(e.target.value)} required />
        </Campo>
        <div className="sm:col-span-2">
          <Mensajes error={error} />
          <button type="submit" aria-disabled={guardando} className="mt-3 rounded-xl bg-marca px-6 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
            {guardando ? 'Creando…' : 'Crear usuario'}
          </button>
        </div>
      </form>
    </Bloque>
  );
}
