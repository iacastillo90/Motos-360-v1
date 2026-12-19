/** Controles de formulario del panel (mismo estilo en todas las pantallas). */
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';

export const claseInput =
  'w-full rounded-xl border border-linea bg-fondo p-3 text-base text-texto outline-none focus:border-marca disabled:opacity-60';

export function Campo({ id, etiqueta, ayuda, error, children }: { id?: string; etiqueta: string; ayuda?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm text-suave">{etiqueta}</label>
      {children}
      {error ? <p className="mt-1 text-xs text-marca-claro">{error}</p> : ayuda && <p className="mt-1 font-mono text-[11px] text-suave">{ayuda}</p>}
    </div>
  );
}

export function Texto({ id, valor, onCambio, max, placeholder, multilinea, filas = 4 }: {
  id?: string; valor: string; onCambio: (v: string) => void; max?: number; placeholder?: string; multilinea?: boolean; filas?: number;
}) {
  return multilinea ? (
    <textarea id={id} value={valor} onChange={(e) => onCambio(e.target.value)} maxLength={max} rows={filas} placeholder={placeholder} className={`${claseInput} leading-relaxed`} />
  ) : (
    <input id={id} value={valor} onChange={(e) => onCambio(e.target.value)} maxLength={max} placeholder={placeholder} autoComplete="off" className={claseInput} />
  );
}

/** Número entero (stock, año, cilindrada...). Vacío = undefined. */
export function Numero({ id, valor, onCambio, min = 0, max }: { id?: string; valor: number | undefined; onCambio: (v: number | undefined) => void; min?: number; max?: number }) {
  return (
    <input
      id={id}
      inputMode="numeric"
      autoComplete="off"
      value={valor ?? ''}
      onChange={(e) => {
        const d = e.target.value.replace(/\D/g, '').slice(0, 9);
        onCambio(d === '' ? undefined : Math.max(min, max != null ? Math.min(max, Number(d)) : Number(d)));
      }}
      className={`${claseInput} font-mono`}
    />
  );
}

/** Precio en pesos: solo números, se muestra con puntos. */
export function PrecioInput({ id, valor, onCambio }: { id: string; valor: string; onCambio: (v: string) => void }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-suave">$</span>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={valor ? Number(valor).toLocaleString('es-CL') : ''}
        onChange={(e) => onCambio(e.target.value.replace(/\D/g, '').slice(0, 9))}
        className="w-full rounded-xl border border-linea bg-fondo py-3 pl-7 pr-3 font-mono text-base text-texto outline-none focus:border-marca"
      />
    </div>
  );
}

export function Seleccion({ id, valor, onCambio, opciones }: { id?: string; valor: string; onCambio: (v: string) => void; opciones: { valor: string; etiqueta: string }[] }) {
  return (
    <select id={id} value={valor} onChange={(e) => onCambio(e.target.value)} className={claseInput}>
      {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
    </select>
  );
}

/**
 * Lista editable de filas (testimonios, compatibilidad, marcas...): agregar, quitar y ordenar.
 * `fila` dibuja los campos de cada elemento.
 */
export function ListaEditable<T>({ items, onCambio, nuevo, fila, etiquetaAgregar = 'Agregar', max = 100, fija = false, vacio }: {
  items: T[];
  onCambio: (l: T[]) => void;
  nuevo?: () => T;
  fila: (item: T, cambiar: (x: T) => void, i: number) => ReactNode;
  etiquetaAgregar?: string;
  max?: number;
  /** Lista de largo fijo: no se agregan ni quitan filas. */
  fija?: boolean;
  vacio?: string;
}) {
  const mover = (i: number, d: -1 | 1) => {
    const l = [...items];
    [l[i], l[i + d]] = [l[i + d], l[i]];
    onCambio(l);
  };
  return (
    <div className="space-y-3">
      {items.length === 0 && vacio && <p className="text-sm text-suave">{vacio}</p>}
      {items.map((it, i) => (
        <div key={i} className="rounded-xl border border-linea bg-fondo/60 p-3">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">{fila(it, (x) => onCambio(items.map((y, j) => (j === i ? x : y))), i)}</div>
            <div className="flex shrink-0 flex-col gap-1">
              <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)} className="rounded-lg p-1.5 text-suave hover:text-texto disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
              <button type="button" aria-label="Bajar" disabled={i === items.length - 1} onClick={() => mover(i, 1)} className="rounded-lg p-1.5 text-suave hover:text-texto disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
              {!fija && (
                <button type="button" aria-label="Quitar" onClick={() => onCambio(items.filter((_, j) => j !== i))} className="rounded-lg p-1.5 text-suave hover:text-marca-claro"><Trash2 className="h-4 w-4" /></button>
              )}
            </div>
          </div>
        </div>
      ))}
      {!fija && nuevo && items.length < max && (
        <button type="button" onClick={() => onCambio([...items, nuevo()])} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-linea px-3 py-2 text-sm text-suave hover:border-marca hover:text-texto">
          <Plus className="h-4 w-4" aria-hidden /> {etiquetaAgregar}
        </button>
      )}
    </div>
  );
}

export function Bloque({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-linea bg-superficie p-4 sm:p-6">
      <div>
        <h2 className="font-titulo text-xl font-bold uppercase">{titulo}</h2>
        {descripcion && <p className="mt-1 text-sm text-suave">{descripcion}</p>}
      </div>
      {children}
    </section>
  );
}

/** "Guardado" / error, con aria-live para lectores de pantalla. */
export function Mensajes({ error, aviso }: { error?: string; aviso?: string }) {
  return (
    <div role="status" aria-live="polite">
      {error && <p className="rounded-lg border border-marca/60 bg-marca/10 p-3 text-sm text-marca-claro">{error}</p>}
      {aviso && !error && <p className="rounded-lg border border-exito/50 bg-exito/10 p-3 text-sm text-exito">{aviso}</p>}
    </div>
  );
}

/** Primer error por campo que manda la API, en palabras. */
export const primerError = (e: unknown, porDefecto = 'No se pudo guardar.') => (e instanceof Error ? e.message : porDefecto);
