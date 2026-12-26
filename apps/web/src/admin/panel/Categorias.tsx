/** Familias del catálogo: crear, borrar las que no tienen productos y editar sus subcategorías. */
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { slugDe } from '@motos360/shared';
import { borrarFamilia, crearFamilia, guardarFamilia, listarFamilias, type FamiliaAdmin } from './api';
import { Bloque, Campo, ListaEditable, Mensajes, Texto, primerError, useErrorCampo } from './campos';

type Sub = { slug: string; nombre: string; nueva?: boolean };

function NuevaFamilia({ onCreada, onError }: { onCreada: (f: FamiliaAdmin) => void; onError: (e: unknown) => void }) {
  const [nombre, setNombre] = useState('');
  const [sub, setSub] = useState('');
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState('');
  const { fallar, limpiar, errorDe } = useErrorCampo();

  const crear = async (ev: FormEvent) => {
    ev.preventDefault();
    if (creando) return;
    limpiar();
    setError('');
    if (!nombre.trim()) return fallar('familia-nueva', 'Escribe el nombre de la familia.');
    if (!sub.trim()) return fallar('familia-nueva-sub', 'Escribe al menos una subcategoría.');
    setCreando(true);
    try {
      const f = await crearFamilia({ nombre: nombre.trim(), subcategorias: [{ slug: slugDe(sub), nombre: sub.trim() }] });
      setNombre('');
      setSub('');
      onCreada(f);
    } catch (e) {
      onError(e);
      setError(primerError(e, 'No se pudo crear la familia.'));
    } finally {
      setCreando(false);
    }
  };

  return (
    <Bloque titulo="Nueva familia" descripcion="Aparece en el menú de la tienda, dentro de «Más». La dirección se arma con el nombre y después no cambia.">
      <form onSubmit={crear} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="familia-nueva" etiqueta="Nombre" ayuda={`Dirección: /${slugDe(nombre || 'nombre')}`} error={errorDe('familia-nueva')}><Texto id="familia-nueva" valor={nombre} onCambio={setNombre} max={60} placeholder="Ropa y protección" /></Campo>
          <Campo id="familia-nueva-sub" etiqueta="Primera subcategoría" ayuda="Después puedes agregar más." error={errorDe('familia-nueva-sub')}><Texto id="familia-nueva-sub" valor={sub} onCambio={setSub} max={60} placeholder="Chaquetas" /></Campo>
        </div>
        <Mensajes error={error} />
        <button type="submit" aria-disabled={creando} className="rounded-xl bg-marca px-6 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
          {creando ? 'Creando…' : 'Crear familia'}
        </button>
      </form>
    </Bloque>
  );
}

function EditorFamilia({ familia, onGuardada, onBorrada, onError }: { familia: FamiliaAdmin; onGuardada: (f: FamiliaAdmin) => void; onBorrada: (f: FamiliaAdmin) => void; onError: (e: unknown) => void }) {
  const [nombre, setNombre] = useState(familia.nombre);
  const [subs, setSubs] = useState<Sub[]>(familia.subcategorias);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const guardar = async () => {
    if (guardando) return;
    setGuardando(true);
    setError('');
    setAviso('');
    try {
      // La dirección (slug) de una subcategoría nueva se arma con su nombre; las existentes no cambian.
      const lista = subs.map((s) => ({ slug: s.nueva ? slugDe(s.nombre) : s.slug, nombre: s.nombre.trim() }));
      const f = await guardarFamilia(familia.id, { nombre: nombre.trim(), subcategorias: lista });
      setSubs(f.subcategorias);
      onGuardada(f);
      setAviso('Guardado. El menú y el catálogo ya muestran el cambio.');
    } catch (e) {
      onError(e);
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  const productos = Object.values(familia.conteo).reduce((a, b) => a + b, 0);
  const borrar = async () => {
    if (guardando || !window.confirm(`¿Borrar la familia ${familia.nombre}? Sale del menú y del catálogo. No se puede deshacer.`)) return;
    setGuardando(true);
    setError('');
    setAviso('');
    try {
      await borrarFamilia(familia.id);
      onBorrada(familia);
    } catch (e) {
      onError(e);
      setError(primerError(e, 'No se pudo borrar la familia.'));
      setGuardando(false);
    }
  };

  return (
    <Bloque titulo={familia.nombre} descripcion={`Dirección: ${familia.href}. Una subcategoría con productos no se puede quitar: primero mueve esos productos a otra.`}>
      <Campo id={`nombre-${familia.id}`} etiqueta="Nombre de la familia"><Texto id={`nombre-${familia.id}`} valor={nombre} onCambio={setNombre} max={60} /></Campo>
      <ListaEditable<Sub>
        items={subs}
        onCambio={setSubs}
        nuevo={() => ({ slug: '', nombre: '', nueva: true })}
        etiquetaAgregar={`Agregar subcategoría a ${familia.nombre}`}
        nombreFila={(s) => s.nombre}
        fila={(s, cambiar, i) => (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[12rem] flex-1"><Texto valor={s.nombre} onCambio={(v) => cambiar({ ...s, nombre: v })} max={60} placeholder="Nombre" etiqueta={`Subcategoría ${i + 1} de ${familia.nombre}`} /></div>
            <span className="font-mono text-[11px] text-suave">
              {s.nueva ? `${familia.href}/${slugDe(s.nombre || 'nueva')}` : `${familia.href}/${s.slug} · ${familia.conteo[s.slug] ?? 0} productos`}
            </span>
          </div>
        )}
      />
      <Mensajes error={error} aviso={aviso} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={guardar} aria-disabled={guardando} className="rounded-xl bg-marca px-6 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
          {guardando ? 'Guardando…' : `Guardar ${familia.nombre}`}
        </button>
        {!familia.base &&
          (productos ? (
            <p className="text-sm text-suave">Para borrar esta familia, primero mueve o borra sus productos ({productos}).</p>
          ) : (
            <button type="button" onClick={borrar} aria-disabled={guardando} className="inline-flex items-center gap-1.5 rounded-xl border border-linea px-4 py-2.5 text-sm text-suave hover:border-marca hover:text-marca-claro aria-disabled:opacity-50">
              <Trash2 className="h-4 w-4" aria-hidden /> Borrar familia<span className="sr-only"> {familia.nombre}</span>
            </button>
          ))}
      </div>
    </Bloque>
  );
}

export function Categorias({ onError }: { onError: (e: unknown) => void }) {
  const [familias, setFamilias] = useState<FamiliaAdmin[] | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const titulo = useRef<HTMLHeadingElement>(null);
  const cargar = useCallback(async () => {
    try {
      setFamilias(await listarFamilias());
    } catch (e) {
      onError(e);
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las categorías.');
    }
  }, [onError]);
  useEffect(() => { cargar(); }, [cargar]);

  // El aviso está arriba: el foco va al título para que se vea y se lea
  const avisar = (texto: string) => {
    setAviso(texto);
    titulo.current?.focus();
  };
  const alCrear = (f: FamiliaAdmin) => {
    setFamilias((l) => l && [...l, f]);
    avisar(`Familia ${f.nombre} creada. Ya está en el menú de la tienda.`);
  };
  const alBorrar = (f: FamiliaAdmin) => {
    setFamilias((l) => l && l.filter((x) => x.id !== f.id));
    avisar(`Familia ${f.nombre} borrada.`);
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Menú y catálogo</p>
        <h1 ref={titulo} tabIndex={-1} className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">Categorías</h1>
      </div>
      <Mensajes error={error} aviso={aviso} />
      {familias?.map((f) => (
        <EditorFamilia key={f.id} familia={f} onError={onError} onGuardada={(n) => setFamilias((l) => l && l.map((x) => (x.id === n.id ? n : x)))} onBorrada={alBorrar} />
      ))}
      {familias && <NuevaFamilia onError={onError} onCreada={alCrear} />}
    </div>
  );
}
