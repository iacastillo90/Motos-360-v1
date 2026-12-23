/**
 * Panel → Productos → Motos compatibles (tarea 2.3): asignar una moto a muchos productos de una vez.
 * El nombre del producto sirve para proponer (FILTRO AIRE GN125 → Suzuki GN125), pero nada se guarda
 * ni se ve en la tienda hasta que la persona marca los productos y confirma.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, TriangleAlert, Undo2 } from 'lucide-react';
import { claveMoto, mismaMoto, textoCompatibilidad, textoCompatibilidades, type Compatibilidad, type SugerenciaMoto } from '@motos360/shared';
import { cambiarMotoEnGrupo, listarSugerenciasMoto } from './api';
import { Bloque, Campo, Mensajes, Numero, Texto, primerError } from './campos';
import { normalizar, type ItemAdmin } from './items';

const POR_TANDA = 100;
const productos = (n: number) => `${n.toLocaleString('es-CL')} ${n === 1 ? 'producto' : 'productos'}`;
const motosDe = (i: ItemAdmin) => ('compatibilidad' in i.ficha ? i.ficha.compatibilidad : []);
const claveDe = (m: Compatibilidad) => `${claveMoto(m.marca)}|${claveMoto(m.modelo)}`;
const SIN_MOTO: Compatibilidad = { marca: '', modelo: '' };

export function MotosCompatibles({ items, onAplicada, onError }: { items: ItemAdmin[]; onAplicada: () => Promise<unknown>; onError: (e: unknown) => void }) {
  const [sugerencias, setSugerencias] = useState<SugerenciaMoto[] | null>(null);
  const [grupo, setGrupo] = useState('');
  const [moto, setMoto] = useState<Compatibilidad>(SIN_MOTO);
  const [q, setQ] = useState('');
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [tanda, setTanda] = useState(POR_TANDA);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ultimo, setUltimo] = useState<{ moto: Compatibilidad; ids: string[] } | null>(null);

  const cargar = useCallback(() => listarSugerenciasMoto().then(setSugerencias), []);
  useEffect(() => {
    cargar().catch((e) => {
      onError(e);
      setSugerencias([]);
      setError(primerError(e, 'No se pudieron cargar las sugerencias.'));
    });
  }, [cargar, onError]);

  /** Motos propuestas, de la que tiene más productos a la que tiene menos. */
  const grupos = useMemo(() => {
    const m = new Map<string, { clave: string; moto: Compatibilidad; n: number }>();
    for (const s of sugerencias ?? []) {
      const g = m.get(claveDe(s.moto)) ?? { clave: claveDe(s.moto), moto: s.moto, n: 0 };
      g.n++;
      m.set(g.clave, g);
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [sugerencias]);

  const avisos = useMemo(() => new Map((sugerencias ?? []).filter((s) => claveDe(s.moto) === grupo).map((s) => [s.id, s.avisos])), [sugerencias, grupo]);

  const palabras = normalizar(q).split(/\s+/).filter(Boolean);
  const lista = items.filter((i) => {
    if (i.tipo !== 'producto') return false;
    if (grupo && !avisos.has(i.id)) return false;
    if (!grupo && !palabras.length) return false;
    const t = normalizar(`${i.nombre} ${i.subgrupo} ${'sku' in i.ficha ? (i.ficha.sku ?? '') : ''}`);
    return palabras.every((p) => t.includes(p));
  });
  const visibles = lista.slice(0, tanda);
  const conAviso = (i: ItemAdmin) => (avisos.get(i.id) ?? []).length > 0;
  /** Marcar todos deja fuera los que hay que mirar uno por uno. */
  const marcables = visibles.filter((i) => !conAviso(i));

  const limpiar = () => {
    setMarcados(new Set());
    setTanda(POR_TANDA);
    setError('');
  };
  const elegirGrupo = (clave: string) => {
    const g = grupos.find((x) => x.clave === clave);
    setGrupo(clave);
    setMoto(g ? { ...g.moto } : SIN_MOTO);
    setQ('');
    setAviso('');
    limpiar();
  };
  const marcar = (id: string, si: boolean) =>
    setMarcados((v) => {
      const n = new Set(v);
      if (si) n.add(id);
      else n.delete(id);
      return n;
    });

  const enviar = async (accion: 'agregar' | 'quitar', m: Compatibilidad, ids: string[]) => {
    if (ocupado) return;
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      const limpia: Compatibilidad = { ...m, marca: m.marca.trim(), modelo: m.modelo.trim() };
      if (!limpia.marca || !limpia.modelo) throw new Error('Escribe la marca y el modelo de la moto.');
      const { cambiados } = await cambiarMotoEnGrupo({ accion, moto: limpia, productos: ids });
      setMarcados(new Set());
      if (accion === 'agregar') {
        setUltimo(cambiados.length ? { moto: limpia, ids: cambiados } : null);
        setAviso(cambiados.length ? `Listo: ${textoCompatibilidad(limpia)} quedó confirmada en ${productos(cambiados.length)}.` : 'Esos productos ya tenían esa moto.');
      } else {
        setUltimo(null);
        setAviso(`Se quitó ${textoCompatibilidad(limpia)} de ${productos(cambiados.length)}.`);
      }
      // Ya quedó guardado: si falla la recarga, no es un error de la asignación
      await Promise.all([onAplicada(), cargar()]).catch(onError);
    } catch (e) {
      onError(e);
      setError(primerError(e, 'No se pudo guardar.'));
    } finally {
      setOcupado(false);
    }
  };

  const total = items.filter((i) => i.tipo === 'producto').length;
  const conMotos = items.filter((i) => motosDe(i).length > 0).length;
  const motoLista = moto.marca.trim() && moto.modelo.trim();

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <Link to="/admin/productos" className="inline-flex items-center gap-1.5 text-sm text-suave hover:text-texto">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Productos
        </Link>
        <h1 className="mt-3 font-titulo text-3xl font-extrabold uppercase leading-none sm:text-4xl">
          Motos <span className="text-marca-claro">compatibles</span>
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-suave">
          Indica qué moto usa cada repuesto, varios a la vez. {conMotos.toLocaleString('es-CL')} de {productos(total)} ya tienen motos confirmadas. También se puede hacer en el <Link to="/admin/planilla" className="underline hover:text-texto">Excel de productos</Link>.
        </p>
      </div>

      <Bloque titulo="1. Elige los productos" descripcion="Parte por una moto sugerida según el nombre del producto, o busca por tu cuenta.">
        <Campo id="moto-sugerida" etiqueta="Moto sugerida" ayuda="Son propuestas sin confirmar. La tienda no las muestra.">
          <select id="moto-sugerida" value={grupo} onChange={(e) => elegirGrupo(e.target.value)} className="w-full rounded-lg border borde-campo bg-fondo px-3 py-2.5 text-base text-texto focus:border-marca">
            <option value="">{sugerencias === null ? 'Cargando…' : grupos.length ? 'Ninguna: buscar por mi cuenta' : 'No hay sugerencias pendientes'}</option>
            {grupos.map((g) => <option key={g.clave} value={g.clave}>{g.moto.marca} {g.moto.modelo} ({g.n})</option>)}
          </select>
        </Campo>
        <Campo id="buscar-productos" etiqueta={grupo ? 'Buscar dentro de esta sugerencia' : 'Buscar productos'} ayuda="Por nombre, subcategoría o SKU">
          <Texto id="buscar-productos" valor={q} onCambio={(v) => { setQ(v); limpiar(); }} placeholder="GXT200, filtro, 5511…" max={80} />
        </Campo>

        {(grupo || palabras.length > 0) && (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p role="status" className="text-sm text-suave">{productos(lista.length)} · {marcados.size} marcados</p>
              {marcables.length > 0 && (
                <button type="button" onClick={() => setMarcados(marcados.size ? new Set() : new Set(marcables.map((i) => i.id)))} className="rounded-lg border border-linea px-3 py-1.5 text-sm hover:border-marca">
                  {marcados.size ? 'Desmarcar todos' : `Marcar ${marcables.length}${marcables.length < visibles.length ? ' (sin los que tienen aviso)' : ''}`}
                </button>
              )}
            </div>
            <ul className="divide-y divide-linea rounded-lg border border-linea text-sm">
              {visibles.map((i) => {
                const motos = motosDe(i);
                const yaLaTiene = !!motoLista && motos.some((c) => mismaMoto(c, moto));
                return (
                  <li key={i.id}>
                    <label className="flex cursor-pointer items-start gap-3 p-3">
                      <input type="checkbox" checked={marcados.has(i.id)} onChange={(e) => marcar(i.id, e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-marca)]" />
                      <span className="min-w-0 break-words">
                        <span className="block font-semibold">{i.nombre}</span>
                        <span className="block text-xs text-suave">{i.grupo} · {i.subgrupo}</span>
                        {motos.length > 0 && <span className="block text-xs text-suave">{yaLaTiene ? 'Ya la tiene: ' : 'Confirmadas: '}{textoCompatibilidades(motos)}</span>}
                        {(avisos.get(i.id) ?? []).map((a) => (
                          <span key={a} className="flex items-start gap-1.5 text-xs text-amber-300"><TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />{a}</span>
                        ))}
                      </span>
                    </label>
                  </li>
                );
              })}
              {lista.length === 0 && <li className="p-4 text-suave">{grupo && !palabras.length ? 'No queda nada por confirmar en esta moto.' : 'No hay productos con esa búsqueda.'}</li>}
            </ul>
            {lista.length > visibles.length && (
              <button type="button" onClick={() => setTanda((n) => n + POR_TANDA)} className="w-full rounded-lg border border-linea px-4 py-2 text-sm hover:border-marca sm:w-auto">
                Ver más ({(lista.length - visibles.length).toLocaleString('es-CL')})
              </button>
            )}
          </>
        )}
      </Bloque>

      <Bloque titulo="2. Confirma la moto" descripcion="Se agrega a los productos marcados, sin quitar las motos que ya tienen. Deja los años vacíos solo si sirve para todos.">
        <div className="grid gap-4 sm:grid-cols-5">
          <Campo id="moto-marca" etiqueta="Marca"><Texto id="moto-marca" valor={moto.marca} onCambio={(v) => setMoto({ ...moto, marca: v })} placeholder="Honda" max={40} /></Campo>
          <Campo id="moto-modelo" etiqueta="Modelo"><Texto id="moto-modelo" valor={moto.modelo} onCambio={(v) => setMoto({ ...moto, modelo: v })} placeholder="CB190R" max={60} /></Campo>
          <Campo id="moto-cc" etiqueta="Cilindrada (cc)"><Numero id="moto-cc" valor={moto.cilindrada} onCambio={(v) => setMoto({ ...moto, cilindrada: v })} max={3000} /></Campo>
          <Campo id="moto-desde" etiqueta="Desde (año)"><Numero id="moto-desde" valor={moto.anioDesde} onCambio={(v) => setMoto({ ...moto, anioDesde: v })} max={2100} /></Campo>
          <Campo id="moto-hasta" etiqueta="Hasta (año)"><Numero id="moto-hasta" valor={moto.anioHasta} onCambio={(v) => setMoto({ ...moto, anioHasta: v })} max={2100} /></Campo>
        </div>
        <Mensajes error={error} aviso={aviso} />
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => (marcados.size ? enviar('agregar', moto, [...marcados]) : setError('Marca al menos un producto.'))}
            aria-disabled={ocupado || !marcados.size}
            className="w-full rounded-lg bg-marca px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-claro aria-disabled:opacity-60 sm:w-auto"
          >
            {ocupado ? 'Guardando…' : `Confirmar ${motoLista ? `${textoCompatibilidad(moto)} ` : ''}en ${productos(marcados.size)}`}
          </button>
          {ultimo && !ocupado && (
            <button type="button" onClick={() => enviar('quitar', ultimo.moto, ultimo.ids)} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-linea px-4 py-2.5 text-sm hover:border-marca sm:w-auto">
              <Undo2 className="h-4 w-4" aria-hidden /> Deshacer
            </button>
          )}
        </div>
      </Bloque>
    </div>
  );
}
