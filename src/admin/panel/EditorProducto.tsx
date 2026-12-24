import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import imageCompression from 'browser-image-compression';
import { ArrowLeft, Check, ExternalLink, ImageUp, RotateCcw, Undo2 } from 'lucide-react';
import { formatCLP } from '@/config/site';
import type { CambiosCatalogo, CambiosItem, FotoSubida } from '@/data/cambios-servidor';
import { guardarCambios, MAX_FOTO_MB, restaurarOriginal, subirFoto } from './api';
import { buscarItem } from './items';
import { cambiosDe } from './ListaProductos';

const MAX_DESCRIPCION = 3000;
const MIN_TITULO = 3;
const MAX_TITULO = 120;
/** Quita espacios de más, como hace el servidor al guardar. */
const limpiarTitulo = (s: string) => s.replace(/\s+/g, ' ').trim();
const soloDigitos = (s: string) => s.replace(/\D/g, '').slice(0, 9);
const aNumero = (s: string) => (s === '' ? undefined : Number(s));

interface Props {
  cambios: CambiosCatalogo;
  onGuardado: (c: CambiosCatalogo) => void;
  onError: (e: unknown) => void;
}

/** Edita un producto o moto ya publicado: título, precio, oferta, descripción, foto y visibilidad. */
export function EditorProducto({ cambios, onGuardado, onError }: Props) {
  const { tipo, id } = useParams();
  const item = buscarItem(tipo, id);
  const actual = item ? cambiosDe(cambios, item) : undefined;

  const [titulo, setTitulo] = useState('');
  const [precio, setPrecio] = useState('');
  const [oferta, setOferta] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [foto, setFoto] = useState<FotoSubida | undefined>();
  const [oculto, setOculto] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const inputFoto = useRef<HTMLInputElement>(null);

  // Carga los valores vigentes (originales + lo ya editado) al abrir el producto.
  useEffect(() => {
    if (!item) return;
    const c = actual ?? {};
    setTitulo(c.nombre ?? item.nombre);
    setPrecio(String(c.precio ?? item.precio));
    const of = 'precioOferta' in c ? c.precioOferta : item.precioOferta;
    setOferta(of ? String(of) : '');
    setDescripcion(c.descripcion ?? item.descripcion);
    setFoto(c.foto);
    setOculto(c.oculto ?? !!item.oculto);
    setError('');
    setAviso('');
  }, [item?.tipo, item?.id]);

  if (!item) {
    return (
      <div className="py-10 text-center">
        <p className="text-suave">No encontramos ese producto.</p>
        <Link to="/admin" className="mt-4 inline-block text-marca-claro underline">Volver a la lista</Link>
      </div>
    );
  }

  const esProducto = item.tipo === 'producto';
  const nPrecio = aNumero(precio);
  const nOferta = aNumero(oferta);
  const errorOferta = esProducto && nOferta !== undefined && nPrecio !== undefined && nOferta >= nPrecio
    ? 'La oferta debe ser menor que el precio normal.' : '';

  /** Arma solo lo que difiere del catálogo original. */
  function armarCambios(): CambiosItem {
    const c: CambiosItem = {};
    const t = limpiarTitulo(titulo);
    if (t && t !== item!.nombre) c.nombre = t;
    if (nPrecio !== undefined && nPrecio !== item!.precio) c.precio = nPrecio;
    if (esProducto && (nOferta ?? null) !== (item!.precioOferta ?? null)) {
      c.precioOferta = nOferta ?? null;
      if (c.precio === undefined && nPrecio !== undefined) c.precio = nPrecio;
    }
    const d = descripcion.trim();
    if (d && d !== item!.descripcion.trim()) c.descripcion = d;
    if (foto) c.foto = foto;
    if (oculto !== !!item!.oculto) c.oculto = oculto;
    return c;
  }

  const elegirFoto = async (archivo?: File) => {
    if (!archivo) return;
    setError('');
    setAviso('');
    if (!/^image\/(jpeg|png|webp)$/.test(archivo.type)) {
      setError('Usa una foto JPG, PNG o WEBP.');
      return;
    }
    setSubiendo(true);
    try {
      // Las fotos del celular suelen ser pesadas: se achican en el navegador antes de subirlas.
      const liviana = archivo.size > 1.5 * 1024 * 1024
        ? await imageCompression(archivo, { maxSizeMB: 1.5, maxWidthOrHeight: 2000, useWebWorker: true })
        : archivo;
      if (liviana.size > MAX_FOTO_MB * 1024 * 1024) throw new Error(`La foto pesa más de ${MAX_FOTO_MB} MB.`);
      const subida = await subirFoto(new File([liviana], archivo.name, { type: liviana.type || archivo.type }));
      setFoto(subida);
      setAviso('Foto lista. Recuerda guardar los cambios.');
    } catch (e) {
      onError(e);
      setError(e instanceof Error ? e.message : 'No se pudo subir la foto.');
    } finally {
      setSubiendo(false);
      if (inputFoto.current) inputFoto.current.value = '';
    }
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setAviso('');
    const t = limpiarTitulo(titulo);
    if (t.length < MIN_TITULO || t.length > MAX_TITULO) return setError(`El título debe tener entre ${MIN_TITULO} y ${MAX_TITULO} caracteres.`);
    if (nPrecio === undefined) return setError('Escribe un precio (0 = precio a consultar).');
    if (errorOferta) return setError(errorOferta);
    if (descripcion.length > MAX_DESCRIPCION) return setError('La descripción es muy larga.');
    setGuardando(true);
    try {
      const datos = await guardarCambios(item.tipo, item.id, armarCambios());
      onGuardado(datos);
      setAviso(oculto ? 'Guardado. El producto está oculto del sitio.' : 'Guardado. El cambio ya se ve en el sitio.');
    } catch (err) {
      onError(err);
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  const restaurar = async () => {
    if (!window.confirm('¿Volver este producto a sus datos originales? Se pierden los cambios guardados.')) return;
    setGuardando(true);
    setError('');
    try {
      const datos = await restaurarOriginal(item.tipo, item.id);
      onGuardado(datos);
      setTitulo(item.nombre);
      setPrecio(String(item.precio));
      setOferta(item.precioOferta ? String(item.precioOferta) : '');
      setDescripcion(item.descripcion);
      setFoto(undefined);
      setOculto(!!item.oculto);
      setAviso('Listo: el producto volvió a sus datos originales.');
    } catch (err) {
      onError(err);
      setError(err instanceof Error ? err.message : 'No se pudo restaurar.');
    } finally {
      setGuardando(false);
    }
  };

  const fotoVista = foto?.grande ?? item.imagen;
  const tituloVisible = actual?.nombre || item.nombre;

  return (
    <form onSubmit={guardar} className="pb-28 sm:pb-0">
      <Link to="/admin" className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Productos
      </Link>
      <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.2em] text-suave">{item.grupo} · {item.subgrupo}{item.sku && ` · SKU ${item.sku}`}</p>
      <h1 className="font-titulo text-2xl font-extrabold uppercase leading-tight sm:text-4xl">{tituloVisible}</h1>
      <a href={item.href} target="_blank" rel="noopener" className="mt-1 inline-flex items-center gap-1 text-sm text-marca-claro hover:underline">
        Ver en el sitio <ExternalLink className="h-3.5 w-3.5" aria-hidden />
      </a>

      <div className="mt-6 grid gap-6 lg:grid-cols-[360px_1fr]">
        {/* Foto */}
        <section className="rounded-2xl border border-linea bg-superficie p-4">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Foto principal</h2>
          <div className="mt-3 aspect-square overflow-hidden rounded-xl bg-white">
            <img src={fotoVista} alt={`Foto de ${tituloVisible}`} className="h-full w-full object-contain" />
          </div>
          <input
            ref={inputFoto}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            id="foto"
            onChange={(e) => elegirFoto(e.target.files?.[0])}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <label
              htmlFor="foto"
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca ${subiendo ? 'pointer-events-none opacity-60' : ''}`}
            >
              <ImageUp className="h-4 w-4" aria-hidden /> {subiendo ? 'Subiendo…' : 'Cambiar foto'}
            </label>
            {foto && (
              <button type="button" onClick={() => setFoto(undefined)} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-suave hover:text-texto">
                <Undo2 className="h-4 w-4" aria-hidden /> Usar la original
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-suave">JPG, PNG o WEBP. Ideal: cuadrada y con fondo claro.</p>
        </section>

        {/* Datos */}
        <section className="space-y-5 rounded-2xl border border-linea bg-superficie p-4 sm:p-6">
          <Campo
            id="titulo"
            etiqueta="Título del producto"
            ayuda={limpiarTitulo(titulo) !== item.nombre ? `Original: ${item.nombre}` : 'Es el nombre que ve el cliente en el catálogo y en la ficha.'}
          >
            <input
              id="titulo"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={MAX_TITULO}
              autoComplete="off"
              className="w-full rounded-xl border border-linea bg-fondo px-3 py-3 text-base text-texto outline-none focus:border-marca"
            />
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="precio" etiqueta="Precio (CLP)" ayuda={item.tipo === 'moto' ? '0 = "Precio a consultar"' : `Original: ${formatCLP(item.precio)}`}>
              <PrecioInput id="precio" valor={precio} onCambio={setPrecio} />
            </Campo>
            {esProducto && (
              <Campo id="oferta" etiqueta="Precio de oferta (opcional)" ayuda="Déjalo vacío si no hay oferta" error={errorOferta}>
                <PrecioInput id="oferta" valor={oferta} onCambio={setOferta} />
              </Campo>
            )}
          </div>

          <Campo id="descripcion" etiqueta="Descripción" ayuda={`${descripcion.length} / ${MAX_DESCRIPCION}`}>
            <textarea
              id="descripcion"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              rows={6}
              maxLength={MAX_DESCRIPCION}
              className="w-full rounded-xl border border-linea bg-fondo p-3 text-base leading-relaxed text-texto outline-none focus:border-marca"
            />
          </Campo>

          <label className="flex items-start gap-3 rounded-xl border border-linea bg-fondo p-3">
            <input type="checkbox" checked={oculto} onChange={(e) => setOculto(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[var(--color-marca)]" />
            <span>
              <span className="block text-sm font-semibold">Ocultar del sitio</span>
              <span className="block text-xs text-suave">Por ejemplo, si se agotó. Puedes volver a mostrarlo cuando quieras.</span>
            </span>
          </label>

          <div role="status" aria-live="polite">
            {error && <p className="rounded-lg border border-marca/60 bg-marca/10 p-3 text-sm text-marca-claro">{error}</p>}
            {aviso && !error && (
              <p className="flex items-center gap-2 rounded-lg border border-exito/50 bg-exito/10 p-3 text-sm text-exito">
                <Check className="h-4 w-4" aria-hidden /> {aviso}
              </p>
            )}
          </div>

          <div className="fixed inset-x-0 bottom-0 z-10 flex gap-2 border-t border-linea bg-fondo/95 p-3 backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:p-0">
            <button
              type="submit"
              disabled={guardando || subiendo}
              className="flex-1 rounded-xl bg-marca py-3 font-titulo text-lg font-bold uppercase tracking-wide text-white transition hover:bg-marca-claro disabled:opacity-50 sm:flex-none sm:px-8"
            >
              {guardando ? 'Guardando…' : 'Guardar cambios'}
            </button>
            {actual && (
              <button
                type="button"
                onClick={restaurar}
                disabled={guardando}
                className="inline-flex items-center gap-2 rounded-xl border border-linea px-4 text-sm text-suave hover:text-texto disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" aria-hidden /> Restaurar original
              </button>
            )}
          </div>
        </section>
      </div>
    </form>
  );
}

function Campo({ id, etiqueta, ayuda, error, children }: { id: string; etiqueta: string; ayuda?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm text-suave">{etiqueta}</label>
      {children}
      {error ? <p className="mt-1 text-xs text-marca-claro">{error}</p> : ayuda && <p className="mt-1 font-mono text-[11px] text-suave">{ayuda}</p>}
    </div>
  );
}

/** Campo de precio: solo números, muestra el valor formateado al lado. */
function PrecioInput({ id, valor, onCambio }: { id: string; valor: string; onCambio: (v: string) => void }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-suave">$</span>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={valor ? Number(valor).toLocaleString('es-CL') : ''}
        onChange={(e) => onCambio(soloDigitos(e.target.value))}
        className="w-full rounded-xl border border-linea bg-fondo py-3 pl-7 pr-3 font-mono text-base text-texto outline-none focus:border-marca"
      />
    </div>
  );
}
