/** Controles de formulario del panel (mismo estilo en todas las pantallas). */
import { createContext, useCallback, useContext, useId, useRef, useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';

/**
 * Estilo común de los campos. El borde `borde-campo` llega a ~3,8:1 contra el fondo (WCAG 1.4.11) y con foco
 * se ve el anillo plateado global de :focus-visible (index.css) además del borde rojo (WCAG 2.4.7).
 */
export const claseInput =
  'w-full rounded-xl border borde-campo bg-fondo p-3 text-base text-texto focus:border-marca disabled:opacity-60';

/** Lo que un `Campo` le pasa a su control: ids de la ayuda o el error, y si el valor es inválido. */
const CampoContexto = createContext<{ id?: string; describedBy?: string; invalido: boolean }>({ invalido: false });

/**
 * Atributos de accesibilidad para el control de un `Campo` (aria-describedby con la ayuda o el error, aria-invalid).
 * Los controles de este archivo los usan solos; un `<input>` propio dentro de un `Campo` los recibe con `{...useAriaCampo(id)}`.
 */
export function useAriaCampo(id?: string): { 'aria-describedby'?: string; 'aria-invalid'?: true } {
  const c = useContext(CampoContexto);
  if (!id || c.id !== id) return {};
  return { 'aria-describedby': c.describedBy, 'aria-invalid': c.invalido || undefined };
}

/**
 * Etiqueta, control y ayuda o error. Con `id`, la etiqueta es un <label> del control y la ayuda o el error quedan
 * unidos a él (aria-describedby); el error se anuncia (role=alert) y marca el control con aria-invalid (WCAG 3.3.1).
 * Sin `id` (varios controles, como las filas de una lista) es un grupo con nombre.
 */
export function Campo({ id, etiqueta, ayuda, error, children }: { id?: string; etiqueta: string; ayuda?: string; error?: string; children: ReactNode }) {
  const propio = useId();
  const base = id ?? propio;
  const idNota = error ? `${base}-error` : ayuda ? `${base}-ayuda` : undefined;
  const nota = error ? (
    <p id={idNota} role="alert" className="mt-1 text-xs text-marca-claro">{error}</p>
  ) : (
    ayuda && <p id={idNota} className="mt-1 font-mono text-[11px] text-suave">{ayuda}</p>
  );
  if (!id) {
    return (
      <div role="group" aria-labelledby={`${base}-etiqueta`} aria-describedby={idNota}>
        <p id={`${base}-etiqueta`} className="mb-1.5 block text-sm text-suave">{etiqueta}</p>
        {children}
        {nota}
      </div>
    );
  }
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm text-suave">{etiqueta}</label>
      <CampoContexto.Provider value={{ id, describedBy: idNota, invalido: !!error }}>{children}</CampoContexto.Provider>
      {nota}
    </div>
  );
}

/** `etiqueta`: nombre accesible cuando el control no tiene un `Campo` con <label> (filas de una lista editable). */
export function Texto({ id, valor, onCambio, max, placeholder, multilinea, filas = 4, etiqueta }: {
  id?: string; valor: string; onCambio: (v: string) => void; max?: number; placeholder?: string; multilinea?: boolean; filas?: number; etiqueta?: string;
}) {
  const aria = useAriaCampo(id);
  return multilinea ? (
    <textarea id={id} value={valor} onChange={(e) => onCambio(e.target.value)} maxLength={max} rows={filas} placeholder={placeholder} aria-label={etiqueta} {...aria} className={`${claseInput} leading-relaxed`} />
  ) : (
    <input id={id} value={valor} onChange={(e) => onCambio(e.target.value)} maxLength={max} placeholder={placeholder} aria-label={etiqueta} {...aria} autoComplete="off" className={claseInput} />
  );
}

/** `<input>` cualquiera (fecha, archivo...) dentro de un `Campo`, con su ayuda o error unidos. */
export function Entrada({ id, className = claseInput, ref, ...props }: InputHTMLAttributes<HTMLInputElement> & { id: string; ref?: Ref<HTMLInputElement> }) {
  const aria = useAriaCampo(id);
  return <input ref={ref} id={id} {...props} {...aria} className={className} />;
}

/**
 * Lleva el foco al primer campo con error de un formulario validado con zod (WCAG 3.3.1): `orden` lista las claves
 * del error en el orden del formulario con el id de su campo, por ejemplo [['costo', 'cot-costo'], ['forma', 'cot-forma']].
 */
export function enfocarPrimerError(errores: Record<string, string>, orden: [string, string][]) {
  const id = orden.find(([clave]) => Object.keys(errores).some((k) => k === clave || k.startsWith(`${clave}.`)))?.[1];
  if (id) document.getElementById(id)?.focus();
}

/** Número entero (stock, año, cilindrada...). Vacío = undefined. */
export function Numero({ id, valor, onCambio, min = 0, max, etiqueta, placeholder }: {
  id?: string; valor: number | undefined; onCambio: (v: number | undefined) => void; min?: number; max?: number; etiqueta?: string; placeholder?: string;
}) {
  const aria = useAriaCampo(id);
  return (
    <input
      id={id}
      inputMode="numeric"
      autoComplete="off"
      aria-label={etiqueta}
      placeholder={placeholder}
      {...aria}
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
  const aria = useAriaCampo(id);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-suave" aria-hidden>$</span>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={valor ? Number(valor).toLocaleString('es-CL') : ''}
        onChange={(e) => onCambio(e.target.value.replace(/\D/g, '').slice(0, 9))}
        {...aria}
        className="w-full rounded-xl border borde-campo bg-fondo py-3 pl-7 pr-3 font-mono text-base text-texto focus:border-marca"
      />
    </div>
  );
}

export function Seleccion({ id, valor, onCambio, opciones }: { id?: string; valor: string; onCambio: (v: string) => void; opciones: { valor: string; etiqueta: string }[] }) {
  const aria = useAriaCampo(id);
  return (
    <select id={id} value={valor} onChange={(e) => onCambio(e.target.value)} {...aria} className={claseInput}>
      {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
    </select>
  );
}

/**
 * Lista editable de filas (testimonios, compatibilidad, marcas...): agregar, quitar y ordenar.
 * `fila` dibuja los campos de cada elemento. Cada fila es un grupo con nombre ("fila 3", o "fila 3: Webpay Plus"
 * con `nombreFila`), y los botones Subir, Bajar y Quitar dicen de qué fila son (WCAG 2.4.6).
 */
export function ListaEditable<T>({ items, onCambio, nuevo, fila, etiquetaAgregar = 'Agregar', max = 100, fija = false, vacio, nombreFila }: {
  items: T[];
  onCambio: (l: T[]) => void;
  nuevo?: () => T;
  fila: (item: T, cambiar: (x: T) => void, i: number) => ReactNode;
  etiquetaAgregar?: string;
  max?: number;
  /** Lista de largo fijo: no se agregan ni quitan filas. */
  fija?: boolean;
  vacio?: string;
  /** Texto que identifica la fila (su título, nombre o valor), para los botones y el grupo. */
  nombreFila?: (item: T, i: number) => string | undefined;
}) {
  const nombre = (it: T, i: number) => {
    const extra = nombreFila?.(it, i)?.trim();
    return `fila ${i + 1}${extra ? `: ${extra}` : ''}`;
  };
  // Al mover o quitar una fila, el foco sigue a la fila (o pasa a la siguiente) en vez de perderse (WCAG 2.4.3)
  const caja = useRef<HTMLDivElement>(null);
  // (Las consultas usan :scope > para no tomar los botones de una lista anidada, como los modelos del buscador por moto.)
  const enfocarDespues = (fila: number, preferido: 'subir' | 'bajar' | 'quitar' | 'campo') =>
    requestAnimationFrame(() => {
      const filas = caja.current?.querySelectorAll<HTMLElement>(':scope > [data-fila]');
      const destino = filas?.length ? filas[Math.min(fila, filas.length - 1)] : undefined;
      if (preferido === 'campo') {
        destino?.querySelector<HTMLElement>('input, textarea, select')?.focus();
        return;
      }
      const botones = ['subir', 'bajar', 'quitar'].map((b) => destino?.querySelector<HTMLButtonElement>(`:scope > div > [data-botones] > [data-accion="${b}"]:not(:disabled)`));
      const elegido = botones[['subir', 'bajar', 'quitar'].indexOf(preferido)] ?? botones.find(Boolean) ?? caja.current?.querySelector<HTMLElement>(':scope > [data-accion="agregar"]');
      elegido?.focus();
    });
  const mover = (i: number, d: -1 | 1) => {
    const l = [...items];
    [l[i], l[i + d]] = [l[i + d], l[i]];
    onCambio(l);
    enfocarDespues(i + d, d < 0 ? 'subir' : 'bajar');
  };
  const quitar = (i: number) => {
    onCambio(items.filter((_, j) => j !== i));
    enfocarDespues(i, 'quitar');
  };
  return (
    <div ref={caja} className="space-y-3">
      {items.length === 0 && vacio && <p className="text-sm text-suave">{vacio}</p>}
      {items.map((it, i) => (
        <div key={i} data-fila={i} role="group" aria-label={nombre(it, i)} className="rounded-xl border border-linea bg-fondo/60 p-3">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">{fila(it, (x) => onCambio(items.map((y, j) => (j === i ? x : y))), i)}</div>
            <div data-botones className="flex shrink-0 flex-col gap-1">
              <button type="button" data-accion="subir" aria-label={`Subir ${nombre(it, i)}`} disabled={i === 0} onClick={() => mover(i, -1)} className="rounded-lg p-1.5 text-suave hover:text-texto disabled:opacity-30"><ArrowUp className="h-4 w-4" aria-hidden /></button>
              <button type="button" data-accion="bajar" aria-label={`Bajar ${nombre(it, i)}`} disabled={i === items.length - 1} onClick={() => mover(i, 1)} className="rounded-lg p-1.5 text-suave hover:text-texto disabled:opacity-30"><ArrowDown className="h-4 w-4" aria-hidden /></button>
              {!fija && (
                <button type="button" data-accion="quitar" aria-label={`Quitar ${nombre(it, i)}`} onClick={() => quitar(i)} className="rounded-lg p-1.5 text-suave hover:text-marca-claro"><Trash2 className="h-4 w-4" aria-hidden /></button>
              )}
            </div>
          </div>
        </div>
      ))}
      {!fija && nuevo && items.length < max && (
        <button type="button" data-accion="agregar" onClick={() => {
          onCambio([...items, nuevo()]);
          enfocarDespues(items.length, 'campo');
        }} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-linea px-3 py-2 text-sm text-suave hover:border-marca hover:text-texto">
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

/**
 * "Guardado" / error, con regiones vivas para lectores de pantalla: el aviso se anuncia con cortesía (status) y el
 * error de inmediato (alert, WCAG 4.1.3). Las dos regiones están siempre en la página para que el anuncio no se pierda.
 */
export function Mensajes({ error, aviso }: { error?: string; aviso?: string }) {
  return (
    <div>
      <div role="alert">
        {error && <p className="rounded-lg border border-marca/60 bg-marca/10 p-3 text-sm text-marca-claro">{error}</p>}
      </div>
      <div role="status" aria-live="polite">
        {aviso && !error && <p className="rounded-lg border border-exito/50 bg-exito/10 p-3 text-sm text-exito">{aviso}</p>}
      </div>
    </div>
  );
}

/**
 * Error de validación de un campo antes de enviar: `fallar('mov-motivo', 'Escribe el motivo.')` deja el mensaje junto
 * al campo (pásalo con `error={errorDe('mov-motivo')}` a su `Campo`) y lleva el foco a él (WCAG 3.3.1 y 2.4.3).
 * `fallar` devuelve undefined, para usarlo como `return fallar(...)` en el envío.
 */
export function useErrorCampo() {
  const [e, setE] = useState<{ campo: string; mensaje: string } | null>(null);
  const fallar = useCallback((campo: string, mensaje: string): undefined => {
    setE({ campo, mensaje });
    document.getElementById(campo)?.focus();
    return undefined;
  }, []);
  const limpiar = useCallback(() => setE(null), []);
  const errorDe = (campo: string) => (e?.campo === campo ? e.mensaje : undefined);
  return { fallar, limpiar, errorDe };
}

/** Primer error por campo que manda la API, en palabras. */
export const primerError = (e: unknown, porDefecto = 'No se pudo guardar.') => (e instanceof Error ? e.message : porDefecto);
