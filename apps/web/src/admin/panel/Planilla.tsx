/**
 * Panel → Productos → Excel (tarea 2.2): descargar todos los productos y subir una planilla para
 * cambiar SKU, precio, oferta, stock, visibilidad, familia y motos compatibles, y crear los SKU que no están en la tienda
 * (quedan ocultos, salvo que el archivo diga su familia y Visible = Sí). Subir solo muestra qué cambiaría: nada se guarda hasta tocar "Aplicar".
 * Pensado para el teléfono: listas en vez de tablas.
 */
import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Download, FileSearch, TriangleAlert } from 'lucide-react';
import {
  COLUMNAS_PLANILLA,
  MAX_PLANILLA_MB,
  NOMBRE_CAMPO_PLANILLA,
  formatearPesos,
  textoCompatibilidades,
  type CambioCampo,
  type CampoPlanilla,
  type ResultadoPlanilla,
  type RevisionPlanilla,
} from '@motos360/shared';
import { ErrorApi, aplicarPlanilla, descargarPlanilla, revisarPlanilla } from './api';
import { Bloque, Campo, Entrada, Mensajes, primerError } from './campos';

const cuantos = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-CL')} ${n === 1 ? uno : varios}`;

function valor(campo: CampoPlanilla, v: CambioCampo['antes']) {
  if (campo === 'visible') return v ? 'Sí' : 'No';
  if (campo === 'familia') return String(v);
  if (campo === 'compatibilidad') return v === null ? 'sin motos' : String(v);
  if (v === null) return campo === 'precioOferta' ? 'sin oferta' : 'sin SKU';
  return campo === 'precio' || campo === 'precioOferta' ? formatearPesos(Number(v)) : String(v);
}

/** Muestra los primeros 20 y un botón para ver el resto. */
function ListaCorta<T extends { fila: number }>({ items, children }: { items: T[]; children: (x: T) => ReactNode }) {
  const [todos, setTodos] = useState(false);
  const visibles = todos ? items : items.slice(0, 20);
  return (
    <>
      <ul className="divide-y divide-linea rounded-lg border border-linea text-sm">
        {visibles.map((x) => (
          <li key={x.fila} className="min-w-0 break-words p-3">
            <span className="font-mono text-[11px] text-suave">Fila {x.fila}</span>
            {children(x)}
          </li>
        ))}
      </ul>
      {items.length > visibles.length && (
        <button type="button" onClick={() => setTodos(true)} className="w-full rounded-lg border border-linea px-4 py-2 text-sm hover:border-marca sm:w-auto">
          Ver los {items.length}
        </button>
      )}
    </>
  );
}

export function Planilla({ editable, onAplicada, onError }: { editable: boolean; onAplicada: () => Promise<unknown>; onError: (e: unknown) => void }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [revision, setRevision] = useState<RevisionPlanilla | null>(null);
  const [campos, setCampos] = useState<CampoPlanilla[]>([]);
  const [crear, setCrear] = useState(false);
  const [resultado, setResultado] = useState<ResultadoPlanilla | null>(null);
  const [ocupado, setOcupado] = useState<'' | 'descargar' | 'revisar' | 'aplicar'>('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const entrada = useRef<HTMLInputElement>(null);

  const hacer = async (que: 'descargar' | 'revisar' | 'aplicar', tarea: () => Promise<void>, falla: string) => {
    // Los botones no se deshabilitan (el foco no se pierde): se ignoran mientras hay algo en curso
    if (ocupado) return;
    setOcupado(que);
    setError('');
    setAviso('');
    try {
      await tarea();
    } catch (e) {
      onError(e);
      setError(primerError(e, falla));
      // La tienda cambió desde la revisión: esa vista previa ya no sirve
      if (e instanceof ErrorApi && e.status === 409) setRevision(null);
    } finally {
      setOcupado('');
    }
  };

  const descargar = () => hacer('descargar', descargarPlanilla, 'No se pudo descargar el Excel.');

  const elegir = (f: File | null) => {
    setArchivo(f);
    setRevision(null);
    setResultado(null);
    setError('');
    setAviso('');
  };

  /** Al marcar o desmarcar "Crear las que faltan" se revisa otra vez: la vista previa queda en pantalla y conserva lo elegido. */
  const revisar = (crearSubs = false, previa: RevisionPlanilla | null = null) =>
    hacer(
      'revisar',
      async () => {
        if (!previa) setRevision(null);
        setResultado(null);
        if (!archivo) throw new Error('Elige primero el archivo.');
        if (archivo.size > MAX_PLANILLA_MB * 1024 * 1024) throw new Error(`El archivo pesa más de ${MAX_PLANILLA_MB} MB.`);
        const r = await revisarPlanilla(archivo, crearSubs);
        setRevision(r);
        setCampos(r.campos.filter((c) => !previa?.campos.includes(c) || campos.includes(c)));
        if (!previa) setCrear(false);
        const partes = [
          ...(r.cambios.length ? [cuantos(r.cambios.length, 'producto cambiaría', 'productos cambiarían')] : []),
          ...(r.totalNuevos ? [cuantos(r.totalNuevos, 'producto nuevo se puede crear', 'productos nuevos se pueden crear')] : []),
        ];
        setAviso(partes.length ? `Revisión lista: ${partes.join(' y ')}. Todavía no se guarda nada.` : 'Revisión lista: no hay cambios para aplicar.');
      },
      'No se pudo revisar el archivo.',
    );

  const elegidos = revision?.cambios.map((f) => ({ ...f, cambios: f.cambios.filter((c) => campos.includes(c.campo)) })).filter((f) => f.cambios.length) ?? [];

  const aplicar = () =>
    hacer(
      'aplicar',
      async () => {
        const r = await aplicarPlanilla(archivo!, revision!.huella, campos, crear, revision!.crearSubcategorias);
        setResultado(r);
        setRevision(null);
        setArchivo(null);
        if (entrada.current) entrada.current.value = '';
        const partes = [
          ...(r.aplicados || !r.creados ? [cuantos(r.aplicados, 'producto actualizado', 'productos actualizados')] : []),
          ...(r.creados ? [`${cuantos(r.creados, 'producto creado', 'productos creados')} (sin foto: complétalos en Productos)`] : []),
          ...(r.subcategoriasCreadas ? [cuantos(r.subcategoriasCreadas, 'subcategoría creada', 'subcategorías creadas')] : []),
        ];
        setAviso(`Listo: ${partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0]}.`);
        // Los cambios ya están guardados: si falla la recarga de la lista, no es un error de la importación
        await onAplicada().catch(onError);
      },
      'No se pudo aplicar el archivo.',
    );

  const conCambio = (c: CampoPlanilla) => revision?.cambios.filter((f) => f.cambios.some((x) => x.campo === c)).length ?? 0;
  const aCrear = crear ? (revision?.totalNuevos ?? 0) : 0;
  const textoAplicar = elegidos.length && aCrear
    ? `Aplicar a ${cuantos(elegidos.length, 'producto', 'productos')} y crear ${aCrear.toLocaleString('es-CL')}`
    : aCrear
      ? `Crear ${cuantos(aCrear, 'producto', 'productos')}`
      : `Aplicar a ${cuantos(elegidos.length, 'producto', 'productos')}`;

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <Link to="/admin/productos" className="inline-flex items-center gap-1.5 text-sm text-suave hover:text-texto">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Productos
        </Link>
        <h1 className="mt-3 font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
          Excel <span className="text-marca-claro">de productos</span>
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-suave">
          {editable ? 'Descarga todos los productos, cambia precios, stock, SKU, familia o motos compatibles en Excel y sube el archivo.' : 'Descarga todos los productos con su precio y stock.'} Las motos no van en la planilla.
        </p>
      </div>

      <Bloque titulo="Descargar">
        <button
          type="button"
          onClick={descargar}
          aria-disabled={!!ocupado}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-linea px-4 py-2.5 text-sm font-semibold hover:border-marca aria-disabled:opacity-60 sm:w-auto"
        >
          <Download className="h-4 w-4" aria-hidden /> {ocupado === 'descargar' ? 'Preparando…' : 'Descargar Excel'}
        </button>
      </Bloque>

      {editable && (
        <Bloque titulo="Subir" descripcion="Primero ves qué cambiaría. Nada se guarda hasta que lo apliques.">
          <ul className="list-disc space-y-1 pl-5 text-sm text-suave">
            <li>Cada fila se une a su producto por el SKU. Si trae el código web, se usa ese: así se le pone el SKU a un producto que no lo tiene.</li>
            <li>Una celda vacía no cambia nada. Para quitar una oferta, escribe 0.</li>
            <li>
              Solo se leen {COLUMNAS_PLANILLA.filter((c) => c.clave in NOMBRE_CAMPO_PLANILLA).map((c) => c.titulo).join(', ')} y Subcategoría. El nombre y la marca son para guiarte.
            </li>
            <li>
              Familia y Subcategoría van juntas, con el mismo nombre que tienen en Categorías. El Excel que descargas trae la lista en la hoja "Familias". Si falta una subcategoría, puedes crearla al revisar el archivo; una familia se crea en Categorías.
            </li>
            <li>
              Motos compatibles: escribe marca y modelo, y separa cada moto con punto y coma. Los años y la cilindrada van entre paréntesis: Honda CG125 (125 cc, 1990-2005); Yamaha FZ16. Reemplaza las que tenía el producto; escribe 0 para quitarlas.
            </li>
            <li>
              "Motos sugeridas" es una propuesta según el nombre y no se guarda. Copia a "Motos compatibles" solo las que hayas confirmado.
            </li>
            <li>
              Si el archivo trae nombre y precio, puedes crear los SKU que no están en la tienda. Quedan sin foto y ocultos, salvo que la fila traiga Familia, Subcategoría y Visible = Sí. El precio queda tal como viene en el archivo.
            </li>
            <li>Nunca borra productos.</li>
          </ul>
          <Campo id="planilla-archivo" etiqueta="Archivo de Excel o CSV" ayuda={`.xlsx o .csv, hasta ${MAX_PLANILLA_MB} MB`}>
            <Entrada
              ref={entrada}
              id="planilla-archivo"
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(e) => elegir(e.target.files?.[0] ?? null)}
              className="block w-full min-w-0 text-sm text-suave file:mr-3 file:rounded-lg file:border file:border-linea file:bg-fondo file:px-3 file:py-2 file:text-sm file:text-texto"
            />
          </Campo>
          <button
            type="button"
            onClick={() => revisar()}
            aria-disabled={!!ocupado}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold aria-disabled:opacity-60 sm:w-auto ${revision ? 'border border-linea hover:border-marca' : 'bg-marca text-white hover:bg-marca-claro'}`}
          >
            <FileSearch className="h-4 w-4" aria-hidden /> {ocupado === 'revisar' ? 'Revisando…' : revision ? 'Revisar de nuevo' : 'Revisar cambios'}
          </button>
        </Bloque>
      )}

      <Mensajes error={error} aviso={aviso} />

      {resultado && resultado.fallidos.length > 0 && (
        <Bloque titulo="No se pudieron actualizar" descripcion="Revisa estas filas y sube el archivo otra vez.">
          <ListaCorta items={resultado.fallidos}>
            {(f) => (
              <>
                <span className="block font-semibold">{f.referencia}</span>
                {f.errores.map((e) => <span key={e} className="block text-marca-claro">{e}</span>)}
              </>
            )}
          </ListaCorta>
        </Bloque>
      )}

      {revision && (
        <>
          <Bloque titulo="Resumen" descripcion={revision.archivo}>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {(
                [
                  ['Con cambios', revision.cambios.length],
                  ['Sin cambios', revision.sinCambios],
                  ['Con errores', revision.totalErrores],
                  ...(revision.totalNuevos ? ([['Nuevos para crear', revision.totalNuevos]] as const) : []),
                  ...(revision.totalSinProducto || !revision.totalNuevos ? ([['No están en la tienda', revision.totalSinProducto]] as const) : []),
                ] as const
              ).map(([t, n]) => (
                <div key={t} className="flex flex-col-reverse justify-end">
                  <dt className="text-suave">{t}</dt>
                  <dd className="font-mono text-2xl font-bold">{n.toLocaleString('es-CL')}</dd>
                </div>
              ))}
            </dl>
          </Bloque>

          {revision.subcategoriasNuevas.length > 0 && (
            <Bloque
              titulo="Subcategorías que faltan"
              descripcion="El archivo las usa, pero no existen en la tienda. Mira que no sea una mal escrita: si la creas, aparece en el menú."
            >
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={revision.crearSubcategorias}
                  onChange={(e) => revisar(e.target.checked, revision)}
                  className="h-4 w-4 accent-[var(--color-marca)]"
                />
                Crear {cuantos(revision.subcategoriasNuevas.length, 'subcategoría', 'subcategorías')}
              </label>
              <p className="text-sm text-suave">
                {ocupado === 'revisar'
                  ? 'Revisando…'
                  : revision.crearSubcategorias
                    ? 'Se crean al aplicar, solo las que usen los productos que guardes.'
                    : 'Si no la marcas, las filas que las usan quedan con error y no se aplican.'}
              </p>
              <ListaCorta items={revision.subcategoriasNuevas}>
                {(s) => (
                  <>
                    <span className="block font-semibold">{s.familia} / {s.nombre}</span>
                    <span className="block text-suave">{cuantos(s.productos, 'producto', 'productos')}</span>
                  </>
                )}
              </ListaCorta>
            </Bloque>
          )}

          {revision.totalErrores > 0 && (
            <Bloque titulo="Filas con errores" descripcion="Estas filas no se aplican. Corrígelas en el archivo y revísalo de nuevo.">
              <ListaCorta items={revision.errores}>
                {(f) => (
                  <>
                    <span className="block font-semibold">{f.referencia}</span>
                    {f.errores.map((e) => <span key={e} className="block text-marca-claro">{e}</span>)}
                  </>
                )}
              </ListaCorta>
              {revision.totalErrores > revision.errores.length && <p className="text-xs text-suave">Se muestran las primeras {revision.errores.length}.</p>}
            </Bloque>
          )}

          {revision.cambios.length > 0 && (
            <Bloque titulo="Cambios">
              <fieldset>
                <legend className="text-sm text-suave">Qué datos aplicar</legend>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                  {revision.campos.filter(conCambio).map((c) => (
                    <label key={c} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={campos.includes(c)}
                        onChange={(e) => setCampos((v) => (e.target.checked ? [...v, c] : v.filter((x) => x !== c)))}
                        className="h-4 w-4 accent-[var(--color-marca)]"
                      />
                      {NOMBRE_CAMPO_PLANILLA[c]} ({conCambio(c)})
                    </label>
                  ))}
                </div>
              </fieldset>
              {campos.includes('stock') && conCambio('stock') > 0 && (
                <p className="flex items-start gap-2 rounded-lg border border-amber-500/60 bg-amber-500/10 p-3 text-sm text-amber-300">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span className="min-w-0">El stock queda en el número del archivo. Si hubo ventas después de crearlo, desmarca Stock o usa uno más nuevo.</span>
                </p>
              )}
              {elegidos.length > 0 && (
                <ListaCorta items={elegidos}>
                  {(f) => (
                    <>
                      <span className="block font-semibold">{f.nombre}</span>
                      {f.sku && <span className="block font-mono text-[11px] text-suave">SKU {f.sku}</span>}
                      {f.cambios.map((c) => (
                        <span key={c.campo} className="block">
                          {NOMBRE_CAMPO_PLANILLA[c.campo]}: <span className="text-suave">{valor(c.campo, c.antes)}</span> <span aria-hidden>→</span>
                          <span className="sr-only"> pasa a </span> <strong>{valor(c.campo, c.despues)}</strong>
                        </span>
                      ))}
                      {f.avisos.map((a) => <span key={a} className="block text-amber-300">{a}</span>)}
                    </>
                  )}
                </ListaCorta>
              )}
              {elegidos.length === 0 && <p className="text-sm text-suave">Marca al menos un dato para aplicar.</p>}
            </Bloque>
          )}

          {revision.totalNuevos > 0 && (
            <Bloque
              titulo="Productos nuevos"
              descripcion="Estos SKU no están en la tienda. Si los creas, quedan sin foto y ocultos, salvo los que digan lo contrario en la lista. Para mostrar uno en la tienda, necesita familia."
            >
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={crear} onChange={(e) => setCrear(e.target.checked)} className="h-4 w-4 accent-[var(--color-marca)]" />
                Crear {cuantos(revision.totalNuevos, 'producto nuevo', 'productos nuevos')}
              </label>
              <p className="text-sm text-suave">El precio queda tal como viene en el archivo, con IVA. El stock queda como primera entrada del inventario.</p>
              <ListaCorta items={revision.nuevos}>
                {(f) => (
                  <>
                    <span className="block font-semibold">{f.nombre}</span>
                    <span className="block font-mono text-[11px] text-suave">SKU {f.sku}</span>
                    <span className="block">
                      {formatearPesos(f.precio)} · {cuantos(f.stock, 'unidad', 'unidades')}
                    </span>
                    <span className="block text-suave">
                      {f.familia ?? 'Sin familia'} · {f.visible ? 'Se muestra en la tienda' : 'Oculto'}
                    </span>
                    {f.compatibilidad && <span className="block text-suave">Motos: {textoCompatibilidades(f.compatibilidad)}</span>}
                    {f.avisos.map((a) => <span key={a} className="block text-amber-300">{a}</span>)}
                  </>
                )}
              </ListaCorta>
              {revision.totalNuevos > revision.nuevos.length && <p className="text-xs text-suave">Se muestran los primeros {revision.nuevos.length}.</p>}
            </Bloque>
          )}

          {(elegidos.length > 0 || aCrear > 0) && (
            <button
              type="button"
              onClick={aplicar}
              aria-disabled={!!ocupado}
              className="w-full rounded-lg bg-marca px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-claro aria-disabled:opacity-60 sm:w-auto"
            >
              {ocupado === 'aplicar' ? 'Aplicando…' : textoAplicar}
            </button>
          )}

          {revision.totalSinProducto > 0 && (
            <Bloque titulo="No están en la tienda" descripcion="Ningún producto tiene estos SKU. Si ya existe, ponle el SKU en su ficha; si no, créalo.">
              <ListaCorta items={revision.sinProducto}>
                {(f) => (
                  <>
                    <span className="block font-mono">{f.sku}</span>
                    {f.nombre && <span className="block text-suave">{f.nombre}</span>}
                  </>
                )}
              </ListaCorta>
              {revision.totalSinProducto > revision.sinProducto.length && <p className="text-xs text-suave">Se muestran los primeros {revision.sinProducto.length}.</p>}
            </Bloque>
          )}
        </>
      )}
    </div>
  );
}
