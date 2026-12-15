import { ETIQUETA_ESTADO, estadoPedido, type EstadoPedido } from '../../data/pedidos-web';
import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bike, ClipboardList, Package, Plus, Search, Trash2 } from 'lucide-react';
import { PageLayout } from '../components/templates/PageLayout';
import { useProducts } from '../../core/application/useProducts';
import {
  cerrarSesion, getCotizaciones, getGarage, getPedidos, guardarGarage, guardarPerfil,
  useCuentaVersion, useUsuario, type MotoGarage, type Pedido,
} from '../../core/application/cuenta';
import { MARCAS_MODELOS } from '../../data/marcas-modelos';
import { motoParam } from '../../data/catalogo';
import { CONTACTO, formatCLP } from '../../config/site';

type Tab = 'pedidos' | 'garage' | 'cotizaciones';
const TABS: { id: Tab; label: string; icon: typeof Package }[] = [
  { id: 'pedidos', label: 'Mis pedidos', icon: Package },
  { id: 'garage', label: 'Mi garage', icon: Bike },
  { id: 'cotizaciones', label: 'Cotizaciones', icon: ClipboardList },
];

const input =
  'w-full rounded-md border border-white/15 bg-tarjeta px-3 py-2 text-sm text-texto placeholder:text-suave focus:border-marca focus:outline-none';
const label = 'block font-mono text-[11px] uppercase tracking-wider text-suave mb-1';
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
const iniciales = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');

/** Mi cuenta (ruta protegida). Demostración: los datos viven en este navegador. */
export const AccountPage: React.FC = () => {
  const usuario = useUsuario()!; // la ruta ya exige sesión
  const { showToast } = useProducts();
  const [params, setParams] = useSearchParams();
  const tab: Tab = (['pedidos', 'garage', 'cotizaciones'] as const).find((t) => t === params.get('tab')) ?? 'pedidos';
  const version = useCuentaVersion();

  const [nombre, setNombre] = useState(usuario.nombre);
  const [telefono, setTelefono] = useState(usuario.telefono ?? '');

  const pedidos = useMemo(() => getPedidos(usuario.email), [usuario.email, version]);
  const cotizaciones = useMemo(() => getCotizaciones(usuario.email), [usuario.email, version]);
  const garage = useMemo(() => getGarage(usuario.email), [usuario.email, version]);

  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    guardarPerfil({ ...usuario, nombre: nombre.trim() || usuario.nombre, telefono: telefono.trim() });
    showToast('Tus datos se guardaron', 'Mi cuenta');
  };

  const salir = () => cerrarSesion(); // la ruta protegida lleva al inicio

  return (
    <PageLayout title="Mi cuenta" noindex>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-marca">Mi cuenta</p>
            <h1 className="font-racing text-4xl font-extrabold uppercase text-texto sm:text-5xl">Hola, {usuario.nombre.split(' ')[0]}</h1>
          </div>
          <button type="button" onClick={salir} className="font-mono text-xs uppercase tracking-wider text-suave hover:text-red-400">Cerrar sesión</button>
        </div>
        <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-marca-claro">Demostración: tus datos y pedidos quedan solo en este navegador</p>

        <div className="mt-8 grid gap-8 lg:grid-cols-[300px_1fr]">
          {/* Mis datos */}
          <form onSubmit={guardar} className="order-2 lg:order-1 h-fit space-y-4 rounded-lg border border-white/10 bg-superficie p-5" aria-label="Mis datos">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-marca bg-marca/15 font-racing text-lg font-bold text-marca-claro">
                {iniciales(usuario.nombre) || '?'}
              </span>
              <div className="min-w-0">
                <p className="truncate font-racing text-lg font-bold uppercase text-texto">{usuario.nombre}</p>
                <p className="truncate font-mono text-xs text-suave">{usuario.email}</p>
              </div>
            </div>
            <div>
              <label htmlFor="cu-nombre" className={label}>Nombre</label>
              <input id="cu-nombre" required value={nombre} onChange={(e) => setNombre(e.target.value)} className={input} />
            </div>
            <div>
              <label htmlFor="cu-email" className={label}>Correo</label>
              <input id="cu-email" value={usuario.email} readOnly className={`${input} opacity-60`} />
            </div>
            <div>
              <label htmlFor="cu-tel" className={label}>Teléfono</label>
              <input id="cu-tel" type="tel" placeholder="+56 9 ..." value={telefono} onChange={(e) => setTelefono(e.target.value)} className={input} />
            </div>
            <button type="submit" className="w-full rounded-md bg-marca py-2.5 font-racing text-sm font-bold uppercase tracking-wider text-texto hover:bg-marca-claro">
              Guardar cambios
            </button>
          </form>

          <section className="order-1 lg:order-2 min-w-0">
            <div role="tablist" aria-label="Secciones de mi cuenta" className="flex gap-1 overflow-x-auto border-b border-white/10">
              {TABS.map(({ id, label: l, icon: I }) => (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={tab === id}
                  onClick={() => setParams({ tab: id }, { replace: true })}
                  className={`flex shrink-0 items-center gap-1.5 sm:gap-2 border-b-2 px-2.5 sm:px-4 py-3 font-racing text-xs sm:text-sm font-bold uppercase tracking-wider ${tab === id ? 'border-marca text-texto' : 'border-transparent text-suave hover:text-texto'}`}
                >
                  <I size={15} className="hidden sm:block" /> {l}
                  <span className="font-mono text-[10px] opacity-70">
                    {id === 'pedidos' ? pedidos.length : id === 'garage' ? garage.length : cotizaciones.length}
                  </span>
                </button>
              ))}
            </div>

            <div role="tabpanel" className="pt-6">
              {tab === 'pedidos' && <MisPedidos pedidos={pedidos} />}
              {tab === 'garage' && <MiGarage email={usuario.email} garage={garage} onAviso={showToast} />}
              {tab === 'cotizaciones' && (
                cotizaciones.length === 0 ? (
                  <Vacio texto="Aún no tienes cotizaciones. Aquí verás tus reservas de motos y solicitudes de venta por mayor.">
                    <Link to="/motos" className="text-marca-claro hover:underline">Ver motos</Link>
                    <Link to="/mayoristas" className="text-marca-claro hover:underline">Venta por mayor</Link>
                  </Vacio>
                ) : (
                  <ul className="space-y-3">
                    {cotizaciones.map((c) => (
                      <li key={c.numero} className="rounded-lg border border-white/10 bg-superficie p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-marca-claro">{c.numero}</span>
                          <span className="rounded-sm border border-white/15 px-2 py-0.5 font-mono text-[10px] uppercase text-neutral-300">
                            {c.tipo === 'reserva-moto' ? 'Reserva de moto' : 'Venta por mayor'}
                          </span>
                          <span className="font-mono text-[11px] text-suave">{fecha(c.fecha)}</span>
                        </div>
                        <p className="mt-1 font-racing text-lg font-bold uppercase text-texto">{c.titulo}</p>
                        <dl className="mt-1 grid gap-x-4 text-xs text-neutral-300 sm:grid-cols-2">
                          {Object.entries(c.datos).filter(([, v]) => v).map(([k, v]) => (
                            <div key={k} className="flex gap-1"><dt className="text-suave">{k}:</dt><dd>{v}</dd></div>
                          ))}
                        </dl>
                        <p className="mt-2 font-mono text-[10px] uppercase text-suave">Estado: enviada · te contactamos al {c.datos['Teléfono'] || 'teléfono indicado'}</p>
                      </li>
                    ))}
                  </ul>
                )
              )}
            </div>
          </section>
        </div>
      </div>
    </PageLayout>
  );
};

const Vacio: React.FC<{ texto: string; children?: React.ReactNode }> = ({ texto, children }) => (
  <div className="rounded-lg border border-dashed border-white/15 p-8 text-center">
    <p className="text-sm text-suave">{texto}</p>
    {children && <div className="mt-3 flex justify-center gap-4 font-mono text-xs uppercase">{children}</div>}
  </div>
);

const TONO_ESTADO: Record<EstadoPedido, string> = {
  pendiente: 'border-amber-500/30 bg-amber-950/60 text-amber-300',
  pagada: 'border-acento/30 bg-acento/10 text-acento',
  despachada: 'border-acento/30 bg-acento/10 text-acento',
  entregada: 'border-emerald-500/30 bg-emerald-950/60 text-emerald-400',
  anulada: 'border-white/15 bg-white/5 text-suave',
};

/** Estado que marca la tienda desde su panel (demo: se lee en este mismo navegador). */
const EstadoPedidoBadge: React.FC<{ estado: EstadoPedido }> = ({ estado }) => (
  <span className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase ${TONO_ESTADO[estado]}`}>{ETIQUETA_ESTADO[estado]}</span>
);

const MisPedidos: React.FC<{ pedidos: Pedido[] }> = ({ pedidos }) => {
  if (pedidos.length === 0) {
    return (
      <Vacio texto="Aún no tienes pedidos con este correo.">
        <Link to="/repuestos" className="text-marca-claro hover:underline">Ir al catálogo</Link>
      </Vacio>
    );
  }
  return (
    <ul className="space-y-3">
      {pedidos.map((p) => (
        <li key={p.numero} className="rounded-lg border border-white/10 bg-superficie p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-marca-claro">{p.numero}</span>
                <EstadoPedidoBadge estado={estadoPedido(p)} />
              </div>
              <p className="mt-1 font-mono text-[11px] text-suave">
                {fecha(p.fecha)} · {p.entrega.tipo === 'retiro' ? `Retiro en ${CONTACTO.direccion}` : `Despacho a ${p.entrega.comuna}`} · {p.pago === 'webpay' ? 'Webpay' : p.pago === 'mercadopago' ? 'Mercado Pago' : 'Transferencia'}
              </p>
            </div>
            <div className="text-right">
              <p className="font-racing text-xl font-bold text-texto tabular-nums">{formatCLP(p.total)}</p>
              {p.envio === null && <p className="font-mono text-[10px] text-suave">+ despacho por confirmar</p>}
            </div>
          </div>
          <ul className="mt-3 space-y-1 border-t border-white/10 pt-3 text-sm text-neutral-300">
            {p.lineas.map((l) => (
              <li key={l.id} className="flex justify-between gap-3">
                <Link to={l.tipo === 'moto' ? `/motos/${l.id}` : `/producto/${l.id}`} className="min-w-0 truncate hover:text-texto">{l.cantidad} × {l.nombre}</Link>
                <span className="shrink-0 font-mono tabular-nums">{formatCLP(l.precioUnitario * l.cantidad)}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
};

const MiGarage: React.FC<{ email: string; garage: MotoGarage[]; onAviso: (m: string, t?: string) => void }> = ({ email, garage, onAviso }) => {
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [anio, setAnio] = useState('');
  const modelos = marca ? Object.keys(MARCAS_MODELOS[marca] || {}) : [];
  const anios = marca && modelo ? MARCAS_MODELOS[marca]?.[modelo] || [] : [];

  const agregar = (e: React.FormEvent) => {
    e.preventDefault();
    guardarGarage(email, [...garage, { id: `${Date.now()}`, marca, modelo, anio }]);
    onAviso(`${marca} ${modelo} ${anio} quedó en tu garage`, 'Mi garage');
    setMarca(''); setModelo(''); setAnio('');
  };

  return (
    <div className="space-y-5">
      {garage.length === 0 ? (
        <Vacio texto="Guarda tus motos para buscar repuestos más rápido." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {garage.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-superficie p-4">
              <div className="min-w-0">
                <p className="truncate font-racing text-lg font-bold uppercase text-texto">{m.marca} {m.modelo}</p>
                <p className="font-mono text-xs text-suave">{m.anio}</p>
                <Link
                  to={`/repuestos?moto=${encodeURIComponent(motoParam({ marca: m.marca, modelo: m.modelo, anio: Number(m.anio) || undefined }))}`}
                  className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] uppercase text-marca-claro hover:underline"
                >
                  <Search size={12} /> Buscar repuestos
                </Link>
              </div>
              <button
                type="button"
                aria-label={`Quitar ${m.marca} ${m.modelo} de mi garage`}
                onClick={() => guardarGarage(email, garage.filter((x) => x.id !== m.id))}
                className="p-2 text-suave hover:text-red-400"
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={agregar} className="grid gap-3 rounded-lg border border-white/10 bg-superficie p-4 sm:grid-cols-[1fr_1fr_120px_auto] sm:items-end" aria-label="Agregar moto al garage">
        <div>
          <label htmlFor="ga-marca" className={label}>Marca</label>
          <select id="ga-marca" required value={marca} onChange={(e) => { setMarca(e.target.value); setModelo(''); setAnio(''); }} className={input}>
            <option value="">Elige</option>
            {Object.keys(MARCAS_MODELOS).map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="ga-modelo" className={label}>Modelo</label>
          <select id="ga-modelo" required disabled={!marca} value={modelo} onChange={(e) => { setModelo(e.target.value); setAnio(''); }} className={input}>
            <option value="">Elige</option>
            {modelos.map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="ga-anio" className={label}>Año</label>
          <select id="ga-anio" required disabled={!modelo} value={anio} onChange={(e) => setAnio(e.target.value)} className={input}>
            <option value="">Elige</option>
            {anios.map((a) => <option key={a}>{a}</option>)}
          </select>
        </div>
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-md bg-marca px-4 py-2.5 font-racing text-sm font-bold uppercase text-texto hover:bg-marca-claro">
          <Plus size={15} /> Agregar
        </button>
      </form>
    </div>
  );
};
