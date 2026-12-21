/** Subcategorías de cada familia: renombrar, agregar, ordenar y quitar las que no tienen productos. */
import { useCallback, useEffect, useState } from 'react';
import { slugDe } from '@motos360/shared';
import { guardarFamilia, listarFamilias, type FamiliaAdmin } from './api';
import { Bloque, Campo, ListaEditable, Mensajes, Texto } from './campos';

type Sub = { slug: string; nombre: string; nueva?: boolean };

function EditorFamilia({ familia, onGuardada, onError }: { familia: FamiliaAdmin; onGuardada: (f: FamiliaAdmin) => void; onError: (e: unknown) => void }) {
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
      <button type="button" onClick={guardar} aria-disabled={guardando} className="rounded-xl bg-marca px-6 py-2.5 font-titulo text-base font-bold uppercase tracking-wide text-white hover:bg-marca-claro aria-disabled:opacity-50">
        {guardando ? 'Guardando…' : `Guardar ${familia.nombre}`}
      </button>
    </Bloque>
  );
}

export function Categorias({ onError }: { onError: (e: unknown) => void }) {
  const [familias, setFamilias] = useState<FamiliaAdmin[] | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(async () => {
    try {
      setFamilias(await listarFamilias());
    } catch (e) {
      onError(e);
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las categorías.');
    }
  }, [onError]);
  useEffect(() => { cargar(); }, [cargar]);

  return (
    <div className="space-y-5">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Menú y catálogo</p>
        <h1 className="font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">Categorías</h1>
      </div>
      <Mensajes error={error} />
      {familias?.map((f) => (
        <EditorFamilia key={f.id} familia={f} onError={onError} onGuardada={(n) => setFamilias((l) => l && l.map((x) => (x.id === n.id ? n : x)))} />
      ))}
    </div>
  );
}
