import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import imageCompression from 'browser-image-compression';
import { ArrowLeft, ExternalLink, ImageUp, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { formatCLP } from '@/config/site';
import { MAX_DESCRIPCION, MAX_NOMBRE, MIN_NOMBRE, type EdicionItem, type FichaMoto, type FichaProducto, type FotoSubida } from '@motos360/shared';
import { urlImagen } from '@/lib/api';
import { eliminarItem, guardarFicha, guardarItem, MAX_FOTO_MB, restaurarItem, subirFoto } from './api';
import { Bloque, Campo, Mensajes, useAriaCampo } from './campos';
import { FichaMotoForm, FichaProductoForm } from './Ficha';
import { Inventario } from './Inventario';
import { buscarItem, type ItemAdmin } from './items';

const soloDigitos = (s: string) => s.replace(/\D/g, '').slice(0, 9);
const aNumero = (s: string) => (s === '' ? undefined : Number(s));

interface Props {
  items: ItemAdmin[];
  onGuardado: (item: ItemAdmin) => void;
  onEliminado: (item: ItemAdmin) => void;
  onError: (e: unknown) => void;
}

/** Las fotos del celular suelen ser pesadas: se achican en el navegador antes de subirlas. */
export async function prepararYSubir(archivo: File): Promise<FotoSubida> {
  if (!/^image\/(jpeg|png|webp)$/.test(archivo.type)) throw new Error('Usa una foto JPG, PNG o WEBP.');
  const liviana = archivo.size > 1.5 * 1024 * 1024
    ? await imageCompression(archivo, { maxSizeMB: 1.5, maxWidthOrHeight: 2000, useWebWorker: true })
    : archivo;
  if (liviana.size > MAX_FOTO_MB * 1024 * 1024) throw new Error(`La foto pesa más de ${MAX_FOTO_MB} MB.`);
  return subirFoto(new File([liviana], archivo.name, { type: liviana.type || archivo.type }));
}

/** La foto vigente, si es una subida desde el panel (distinta de la original). */
const fotoSubida = (i: ItemAdmin): FotoSubida | undefined =>
  i.imagen !== i.original.imagen ? { grande: i.imagen, chica: i.imagenSm } : undefined;

/** Edita un producto o moto ya publicado: precio, oferta, descripción, foto y visibilidad. */
export function EditorProducto({ items, onGuardado, onEliminado, onError }: Props) {
  const navigate = useNavigate();
  const { tipo, id } = useParams();
  const item = buscarItem(items, tipo, id);

  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [oferta, setOferta] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [foto, setFoto] = useState<FotoSubida | undefined>();
  const [oculto, setOculto] = useState(false);
  const [ficha, setFicha] = useState<FichaProducto | FichaMoto | null>(null);
  // Con stock por confirmar el campo parte vacío: escribirlo lo confirma, aunque sea el mismo número de muestra
  const [stockEscrito, setStockEscrito] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  /** Error de un campo al guardar: se muestra junto al campo y el foco va a él (WCAG 3.3.1). */
  const [errorCampo, setErrorCampo] = useState<{ campo: 'nombre' | 'precio' | 'descripcion' | 'sku'; mensaje: string } | null>(null);
  // Al corregir el campo, el error se va
  const skuFicha = ficha && 'sku' in ficha ? ficha.sku : undefined;
  useEffect(() => setErrorCampo(null), [nombre, precio, descripcion, skuFicha]);
  const inputFoto = useRef<HTMLInputElement>(null);

  // Carga los valores vigentes (lo que hoy se ve en la tienda) al abrir el producto.
  useEffect(() => {
    if (!item) return;
    setNombre(item.nombre);
    setPrecio(String(item.precio));
    setOferta(item.precioOferta ? String(item.precioOferta) : '');
    setDescripcion(item.descripcion);
    setFoto(fotoSubida(item));
    setOculto(item.oculto);
    setFicha(structuredClone(item.ficha));
    setStockEscrito(false);
    setError('');
    setAviso('');
  }, [item?.tipo, item?.id]);

  if (!item) {
    return (
      <div className="py-10 text-center">
        <p className="text-suave">No encontramos ese producto.</p>
        <Link to="/admin/productos" className="mt-4 inline-block text-marca-claro underline">Volver a la lista</Link>
      </div>
    );
  }

  const esProducto = item.tipo === 'producto';
  const nPrecio = aNumero(precio);
  const nOferta = aNumero(oferta);
  const errorOferta = esProducto && nOferta !== undefined && nPrecio !== undefined && nOferta >= nPrecio
    ? 'La oferta debe ser menor que el precio normal.' : '';

  const original = item.original;

  /** Arma solo lo que difiere del catálogo original (lo que no va, vuelve al original). */
  function armarEdicion(): EdicionItem {
    const c: EdicionItem = {};
    const n = nombre.trim().replace(/\s+/g, ' ');
    if (n && n !== original.nombre) c.nombre = n;
    if (nPrecio !== undefined && nPrecio !== original.precio) c.precio = nPrecio;
    if (esProducto && (nOferta ?? null) !== (original.precioOferta ?? null)) {
      c.precioOferta = nOferta ?? null;
      if (c.precio === undefined && nPrecio !== undefined) c.precio = nPrecio;
    }
    const d = descripcion.trim();
    if (d && d !== original.descripcion.trim()) c.descripcion = d;
    if (foto) c.foto = foto;
    if (oculto) c.oculto = true;
    return c;
  }

  const elegirFoto = async (archivo?: File) => {
    if (!archivo) return;
    setError('');
    setAviso('');
    setSubiendo(true);
    try {
      setFoto(await prepararYSubir(archivo));
      setAviso('Foto lista. Recuerda guardar los cambios.');
    } catch (e) {
      onError(e);
      setError(e instanceof Error ? e.message : 'No se pudo subir la foto.');
    } finally {
      setSubiendo(false);
      if (inputFoto.current) inputFoto.current.value = '';
    }
  };

  /** Para la galería de las motos: sube y devuelve la ruta grande. */
  const subirAGaleria = async (archivo: File) => {
    setError('');
    setSubiendo(true);
    try {
      return (await prepararYSubir(archivo)).grande;
    } catch (e) {
      onError(e);
      setError(e instanceof Error ? e.message : 'No se pudo subir la foto.');
      return null;
    } finally {
      setSubiendo(false);
    }
  };

  const confirmaStock = !!item.stockPorConfirmar && stockEscrito;
  const fichaCambio = ficha !== null && (confirmaStock || JSON.stringify(ficha) !== JSON.stringify(item.ficha));

  /** `escrito`: lo que quedó en el campo de stock (null = lo borraron). Sin confirmar, borrarlo lo deja como estaba. */
  const cambiarFichaProducto = (f: FichaProducto, escrito?: number | null) => {
    if (escrito === undefined || !item.stockPorConfirmar) return setFicha(f);
    setStockEscrito(escrito !== null);
    setFicha(escrito === null ? { ...f, stock: (item.ficha as FichaProducto).stock } : f);
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    // El botón no se deshabilita mientras guarda (si no, el foco se pierde): se ignora un segundo envío
    if (guardando || subiendo) return;
    setError('');
    setAviso('');
    setErrorCampo(null);
    const fallar = (campo: 'nombre' | 'precio' | 'oferta' | 'descripcion', mensaje: string) => {
      if (campo !== 'oferta') setErrorCampo({ campo, mensaje });
      document.getElementById(campo)?.focus();
    };
    if (nombre.trim().length < MIN_NOMBRE) return fallar('nombre', `El nombre debe tener al menos ${MIN_NOMBRE} caracteres.`);
    if (nPrecio === undefined) return fallar('precio', 'Escribe un precio (0 = precio a consultar).');
    if (errorOferta) return fallar('oferta', errorOferta);
    // Vacía, volvería la original sin decirlo. Los productos del Excel parten sin descripción y pueden seguir así
    if (!descripcion.trim() && original.descripcion.trim()) return fallar('descripcion', 'La descripción no puede quedar vacía: escribe una o usa "Restaurar original".');
    if (descripcion.length > MAX_DESCRIPCION) return fallar('descripcion', 'La descripción es muy larga.');
    setGuardando(true);
    try {
      // La ficha va primero: un producto creado desde el Excel necesita su familia para mostrarse, y un
      // SKU repetido se avisa antes de guardar lo demás
      if (fichaCambio && ficha) await guardarFicha(item.tipo, item.id, confirmaStock ? ficha : sinStockIgual(ficha, item.ficha));
      onGuardado(await guardarItem(item.tipo, item.id, armarEdicion()));
      setAviso('Guardado. El cambio ya se ve en el sitio.');
    } catch (err) {
      onError(err);
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
      const errorSku = (err as { campos?: Record<string, string> }).campos?.sku;
      if (errorSku) {
        setErrorCampo({ campo: 'sku', mensaje: errorSku });
        document.getElementById('sku')?.focus();
      }
    } finally {
      setGuardando(false);
    }
  };

  const restaurar = async () => {
    if (guardando) return;
    if (!window.confirm('¿Volver este producto a sus datos originales? Se pierden los cambios guardados.')) return;
    setGuardando(true);
    setError('');
    try {
      const nuevo = await restaurarItem(item.tipo, item.id);
      onGuardado(nuevo);
      setNombre(nuevo.nombre);
      setPrecio(String(nuevo.precio));
      setOferta(nuevo.precioOferta ? String(nuevo.precioOferta) : '');
      setDescripcion(nuevo.descripcion);
      setFoto(undefined);
      setOculto(false);
      setAviso('Listo: el producto volvió a sus datos originales.');
    } catch (err) {
      onError(err);
      setError(err instanceof Error ? err.message : 'No se pudo restaurar.');
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async () => {
    if (guardando) return;
    if (!window.confirm(`¿Borrar "${item.nombre}"? Deja de verse en la tienda y en el panel. Si solo se agotó, mejor márcalo como oculto.`)) return;
    setGuardando(true);
    setError('');
    try {
      await eliminarItem(item.tipo, item.id);
      onEliminado(item);
      navigate('/admin/productos', { replace: true });
    } catch (err) {
      onError(err);
      setError(err instanceof Error ? err.message : 'No se pudo borrar.');
      setGuardando(false);
    }
  };

  const fotoVista = urlImagen(foto?.grande ?? original.imagen);

  return (
    <div className="pb-28 sm:pb-0">
      <form onSubmit={guardar}>
        <Link to="/admin/productos" className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-suave hover:text-texto">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Productos
        </Link>
        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.2em] text-suave">{item.grupo} · {item.subgrupo}</p>
        <h1 className="font-titulo text-2xl font-extrabold uppercase leading-tight sm:text-4xl">{item.nombre}</h1>
        {esProducto && <p className="mt-1 font-mono text-xs text-suave">{'sku' in item.ficha && item.ficha.sku ? `SKU ${item.ficha.sku}` : 'Sin SKU'}</p>}
        <a href={item.href} target="_blank" rel="noopener" className="mt-1 inline-flex items-center gap-1 text-sm text-marca-claro hover:underline">
          Ver en el sitio <ExternalLink className="h-3.5 w-3.5" aria-hidden /><span className="sr-only"> (abre en otra pestaña)</span>
        </a>

        <div className="mt-6 grid gap-6 lg:grid-cols-[360px_1fr]">
          {/* Foto */}
          <section className="rounded-2xl border border-linea bg-superficie p-4">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-suave">Foto principal</h2>
            <div className="mt-3 aspect-square overflow-hidden rounded-xl bg-white">
              <img src={fotoVista} alt={`Foto de ${item.nombre}`} className="h-full w-full object-contain" />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {/* El input de archivo va oculto dentro de su etiqueta, que hace de botón y muestra el foco (WCAG 2.4.7) */}
              <label
                htmlFor="foto"
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-linea px-3 py-2 text-sm hover:border-marca has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-acento ${subiendo ? 'pointer-events-none opacity-60' : ''}`}
              >
                <input
                  ref={inputFoto}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  id="foto"
                  aria-describedby="foto-ayuda"
                  onChange={(e) => elegirFoto(e.target.files?.[0])}
                />
                <ImageUp className="h-4 w-4" aria-hidden /> {subiendo ? 'Subiendo…' : 'Cambiar foto'}
              </label>
              {foto && (
                <button type="button" onClick={() => setFoto(undefined)} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-suave hover:text-texto">
                  <Undo2 className="h-4 w-4" aria-hidden /> Usar la original
                </button>
              )}
            </div>
            <p id="foto-ayuda" className="mt-2 text-xs text-suave">JPG, PNG o WEBP. Ideal: cuadrada y con fondo claro.</p>
          </section>

          {/* Datos */}
          <section className="space-y-5 rounded-2xl border border-linea bg-superficie p-4 sm:p-6">
            <Campo
              id="nombre"
              etiqueta="Nombre"
              ayuda={nombre.trim() !== original.nombre ? `Original: ${original.nombre}` : 'La dirección de la página no cambia'}
              error={errorCampo?.campo === 'nombre' ? errorCampo.mensaje : undefined}
            >
              <EntradaTexto id="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={MAX_NOMBRE} autoComplete="off" />
            </Campo>

            <div className="grid gap-4 sm:grid-cols-2">
              <Campo
                id="precio"
                etiqueta="Precio (CLP)"
                ayuda={item.tipo === 'moto' ? '0 = "Precio a consultar"' : `Original: ${formatCLP(original.precio)}`}
                error={errorCampo?.campo === 'precio' ? errorCampo.mensaje : undefined}
              >
                <PrecioInput id="precio" valor={precio} onCambio={setPrecio} />
              </Campo>
              {esProducto && (
                <Campo id="oferta" etiqueta="Precio de oferta (opcional)" ayuda="Déjalo vacío si no hay oferta" error={errorOferta}>
                  <PrecioInput id="oferta" valor={oferta} onCambio={setOferta} />
                </Campo>
              )}
            </div>

            <Campo
              id="descripcion"
              etiqueta="Descripción"
              ayuda={`${descripcion.length} / ${MAX_DESCRIPCION}`}
              error={errorCampo?.campo === 'descripcion' ? errorCampo.mensaje : undefined}
            >
              <EntradaTexto multilinea id="descripcion" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} rows={6} maxLength={MAX_DESCRIPCION} />
            </Campo>

            <label className="flex items-start gap-3 rounded-xl border border-linea bg-fondo p-3">
              <input type="checkbox" checked={oculto} onChange={(e) => setOculto(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[var(--color-marca)]" />
              <span>
                <span className="block text-sm font-semibold">Ocultar del sitio</span>
                <span className="block text-xs text-suave">Por ejemplo, si se agotó. Puedes volver a mostrarlo cuando quieras.</span>
              </span>
            </label>

            <Mensajes error={error} aviso={aviso} />

            <div className="fixed inset-x-0 bottom-0 z-10 flex gap-2 border-t border-linea bg-fondo/95 p-3 backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:p-0">
              <button
                type="submit"
                aria-disabled={guardando || subiendo}
                className="flex-1 rounded-xl bg-marca py-3 font-titulo text-lg font-bold uppercase tracking-wide text-white transition hover:bg-marca-claro aria-disabled:opacity-50 sm:flex-none sm:px-8"
              >
                {guardando ? 'Guardando…' : 'Guardar cambios'}
              </button>
              {item.editado && (
                <button
                  type="button"
                  onClick={restaurar}
                  aria-disabled={guardando}
                  className="inline-flex items-center gap-2 rounded-xl border border-linea px-4 text-sm text-suave hover:text-texto aria-disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden /> Restaurar original
                </button>
              )}
            </div>
          </section>
        </div>

        {ficha && (
          <div className="mt-6">
            <Bloque titulo={esProducto ? 'Ficha del producto' : 'Ficha técnica'} descripcion={esProducto ? 'Familia, marca, stock, SKU, motos compatibles y especificaciones. "Restaurar original" no cambia estos datos.' : 'Datos técnicos y galería de fotos. "Restaurar original" no cambia estos datos.'}>
              {esProducto
                ? <FichaProductoForm ficha={ficha as FichaProducto} stockSinEscribir={!!item.stockPorConfirmar && !stockEscrito} onCambio={cambiarFichaProducto} errorSku={errorCampo?.campo === 'sku' ? errorCampo.mensaje : undefined} />
                : <FichaMotoForm ficha={ficha as FichaMoto} onCambio={setFicha} onSubirFoto={subirAGaleria} />}
            </Bloque>
          </div>
        )}
      </form>

      {esProducto && (
        <div className="mt-6">
          <Inventario
            item={item}
            onError={onError}
            onItem={(nuevo) => {
              onGuardado(nuevo);
              // El stock que muestra la ficha pasa a ser el nuevo (si no, guardar la ficha lo pisaría)
              setStockEscrito(false);
              setFicha((f) => (f && 'stock' in f ? { ...f, stock: (nuevo.ficha as FichaProducto).stock } : f));
            }}
          />
        </div>
      )}

      <div className="mt-6 flex justify-end">
        <button type="button" onClick={eliminar} aria-disabled={guardando} className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm text-suave hover:text-marca-claro aria-disabled:opacity-50">
          <Trash2 className="h-4 w-4" aria-hidden /> Borrar {esProducto ? 'producto' : 'moto'}
        </button>
      </div>
    </div>
  );
}

/**
 * La ficha va sin el stock si nadie lo cambió en el formulario: así guardar la ficha no pisa una
 * venta o un movimiento hecho mientras estaba abierta (ni anota un ajuste que nadie hizo).
 */
function sinStockIgual(ficha: FichaProducto | FichaMoto, antes: ItemAdmin['ficha']) {
  if (!('stock' in ficha) || !('stock' in antes) || ficha.stock !== antes.stock) return ficha;
  const { stock: _, ...resto } = ficha;
  return resto;
}

/** Campo de texto del editor, con la ayuda o el error de su `Campo` unidos (aria-describedby, aria-invalid). */
function EntradaTexto({ multilinea, id, ...props }: { multilinea?: boolean; id: string } & React.InputHTMLAttributes<HTMLInputElement> & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const aria = useAriaCampo(id);
  const clase = 'w-full rounded-xl border borde-campo bg-fondo p-3 text-base text-texto focus:border-marca';
  return multilinea
    ? <textarea id={id} {...props} {...aria} className={`${clase} leading-relaxed`} />
    : <input id={id} {...props} {...aria} className={clase} />;
}

/** Campo de precio: solo números, muestra el valor formateado al lado. */
function PrecioInput({ id, valor, onCambio }: { id: string; valor: string; onCambio: (v: string) => void }) {
  const aria = useAriaCampo(id);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-suave" aria-hidden>$</span>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={valor ? Number(valor).toLocaleString('es-CL') : ''}
        onChange={(e) => onCambio(soloDigitos(e.target.value))}
        {...aria}
        className="w-full rounded-xl border borde-campo bg-fondo py-3 pl-7 pr-3 font-mono text-base text-texto focus:border-marca"
      />
    </div>
  );
}
