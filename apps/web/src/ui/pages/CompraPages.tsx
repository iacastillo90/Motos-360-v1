/**
 * Compra en línea: carro (/carro), datos y despacho (/checkout) y estado del pedido (/pedido/:numero?t=…).
 * El pago se hace en Mercado Pago; al volver, esta página confirma el pago con la API.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, CreditCard, Minus, Package, Plus, ShoppingCart, Trash2, Truck, XCircle } from 'lucide-react';
import {
  MAX_UNIDADES_POR_PRODUCTO,
  NOMBRE_ESTADO_PEDIDO,
  REGIONES_CHILE,
  costoDespacho,
  type PedidoPublico,
  type TipoDespacho,
} from '@motos360/shared';
import { PageLayout } from '../components/templates/PageLayout';
import { ProductImage } from '../components/atoms/ProductImage';
import { cambiarCantidad, quitarDelCarro, useCarro, vaciarCarro, ventaEnLinea } from '../../data/carro';
import { contenido, txt } from '../../data/sitio';
import { formatCLP, whatsappLink } from '../../config/site';
import { crearPedido, leerPedido, verificarPago } from '../../lib/pedidos';
import { CampoTrampa, leerTrampa, useEnvio } from '../../lib/solicitudes';
import { ErrorApi } from '../../lib/api';

const input =
  'w-full rounded-md border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-texto placeholder:text-neutral-500 focus:border-marca focus:outline-none';
const tituloPagina = 'font-racing text-4xl sm:text-5xl font-extrabold uppercase text-texto leading-none';

function SinVenta() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-24 text-center">
      <h1 className={tituloPagina}>Compra por WhatsApp</h1>
      <p className="mt-4 text-suave">Por ahora los pedidos se coordinan por WhatsApp. Escríbenos y te ayudamos con tu compra.</p>
      <a href={whatsappLink()} className="mt-8 inline-flex rounded-md bg-[#25D366] px-6 py-3 font-racing font-bold uppercase text-black">Escribir por WhatsApp</a>
    </div>
  );
}

/* ---------- Carro ---------- */

export const CarroPage: React.FC = () => {
  const { lineas, subtotal } = useCarro();
  const minimo = contenido().comercial.envioGratisMinimo;
  const faltaStock = lineas.some((l) => l.faltaStock);

  if (!ventaEnLinea()) return <PageLayout title="Carro" noindex><SinVenta /></PageLayout>;

  return (
    <PageLayout title="Carro de compras" noindex>
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h1 className={tituloPagina}>Tu carro</h1>
        {lineas.length === 0 ? (
          <div className="mt-10 rounded-xl border border-white/10 bg-superficie p-10 text-center">
            <ShoppingCart size={40} className="mx-auto text-suave" aria-hidden />
            <p className="mt-4 text-suave">Tu carro está vacío.</p>
            <Link to="/repuestos" className="mt-6 inline-flex rounded-md bg-marca px-6 py-3 font-racing font-bold uppercase text-texto">Ver repuestos</Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]">
            <ul className="divide-y divide-white/10 rounded-xl border border-white/10 bg-superficie">
              {lineas.map((l) => (
                <li key={l.productoId} className="flex gap-4 p-4">
                  <Link to={`/producto/${l.productoId}`} className="w-20 shrink-0"><ProductImage src={l.producto.imagenSm || l.producto.imagen} alt="" /></Link>
                  <div className="min-w-0 flex-1">
                    <Link to={`/producto/${l.productoId}`} className="font-racing text-lg font-bold uppercase leading-tight text-texto hover:text-marca-claro line-clamp-2">{l.producto.nombre}</Link>
                    <p className="mt-1 font-mono text-xs text-suave">{formatCLP(l.precio)} c/u</p>
                    {l.faltaStock && <p className="mt-1 text-xs text-amber-400">Quedan {l.producto.stock}: ajusta la cantidad.</p>}
                    <div className="mt-3 flex items-center gap-2">
                      <button type="button" aria-label={`Una unidad menos de ${l.producto.nombre}`} onClick={() => cambiarCantidad(l.productoId, l.cantidad - 1)} className="rounded-md border border-white/15 p-2 hover:border-marca"><Minus size={14} /></button>
                      <span className="w-8 text-center font-mono" aria-label="Cantidad">{l.cantidad}</span>
                      <button type="button" aria-label={`Una unidad más de ${l.producto.nombre}`} disabled={l.cantidad >= Math.min(MAX_UNIDADES_POR_PRODUCTO, l.producto.stock)} onClick={() => cambiarCantidad(l.productoId, l.cantidad + 1)} className="rounded-md border border-white/15 p-2 hover:border-marca disabled:opacity-40"><Plus size={14} /></button>
                      <button type="button" onClick={() => quitarDelCarro(l.productoId)} className="ml-auto inline-flex items-center gap-1 text-xs text-suave hover:text-marca-claro"><Trash2 size={14} /> Quitar</button>
                    </div>
                  </div>
                  <p className="shrink-0 font-mono font-bold text-texto">{formatCLP(l.subtotal)}</p>
                </li>
              ))}
            </ul>
            <aside className="h-fit rounded-xl border border-marca/40 bg-superficie p-5 neon-border">
              <p className="flex justify-between text-sm text-suave">Subtotal <span className="font-mono font-bold text-texto">{formatCLP(subtotal)}</span></p>
              {minimo > 0 && subtotal < minimo && (
                <p className="mt-3 text-xs text-suave">Te faltan {formatCLP(minimo - subtotal)} para el despacho gratis en la RM.</p>
              )}
              <p className="mt-3 text-xs text-suave">El despacho se calcula en el paso siguiente.</p>
              <Link
                to="/checkout"
                aria-disabled={faltaStock}
                onClick={(e) => faltaStock && e.preventDefault()}
                className={`mt-5 flex w-full items-center justify-center gap-2 rounded-md bg-marca py-3 font-racing font-bold uppercase text-texto hover:bg-marca-claro ${faltaStock ? 'pointer-events-none opacity-50' : ''}`}
              >
                Continuar compra
              </Link>
              <button type="button" onClick={vaciarCarro} className="mt-3 w-full text-center font-mono text-[11px] uppercase text-suave hover:text-texto">Vaciar carro</button>
            </aside>
          </div>
        )}
      </section>
    </PageLayout>
  );
};

/* ---------- Checkout ---------- */

export const CheckoutPage: React.FC = () => {
  const { lineas, subtotal } = useCarro();
  const navigate = useNavigate();
  const envio = useEnvio();
  const s = contenido();
  const opciones = useMemo(() => {
    const o: { tipo: TipoDespacho; nombre: string; detalle: string }[] = [];
    if (s.tienda.retiroEnLocal) o.push({ tipo: 'retiro', nombre: 'Retiro en el local', detalle: `${s.contacto.direccion} · sin costo` });
    o.push({ tipo: 'rm', nombre: 'Despacho en la RM', detalle: s.comercial.envioGratisMinimo > 0 ? `Gratis sobre ${formatCLP(s.comercial.envioGratisMinimo)}` : formatCLP(s.tienda.costoRM) });
    o.push({ tipo: 'regiones', nombre: 'Despacho a regiones', detalle: s.tienda.regionesPorPagar ? 'Por pagar al recibir' : formatCLP(s.tienda.costoRegiones) });
    return o;
  }, [s]);
  const [tipo, setTipo] = useState<TipoDespacho>(opciones[0].tipo);
  const envioCalculado = costoDespacho(tipo, subtotal, s.tienda, s.comercial.envioGratisMinimo);
  const total = subtotal + envioCalculado.costo;
  const err = (c: string) => envio.campos[c] && <span className="mt-1 block text-[11px] text-marca-claro">{envio.campos[c]}</span>;

  if (!ventaEnLinea()) return <PageLayout title="Checkout" noindex><SinVenta /></PageLayout>;
  if (lineas.length === 0) {
    return (
      <PageLayout title="Checkout" noindex>
        <div className="max-w-3xl mx-auto px-4 py-24 text-center">
          <h1 className={tituloPagina}>Tu carro está vacío</h1>
          <Link to="/repuestos" className="mt-8 inline-flex rounded-md bg-marca px-6 py-3 font-racing font-bold uppercase text-texto">Ver repuestos</Link>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout title="Datos de la compra" noindex>
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h1 className={tituloPagina}>Datos de la compra</h1>
        <form
          className="relative mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const v = (k: string) => String(f.get(k) ?? '').trim();
            const r = await envio.enviar(() =>
              crearPedido({
                items: lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad })),
                cliente: { nombre: v('nombre'), email: v('email'), telefono: v('telefono'), ...(v('rut') ? { rut: v('rut') } : {}) },
                despacho:
                  tipo === 'retiro'
                    ? { tipo, ...(v('notas') ? { notas: v('notas') } : {}) }
                    : { tipo, direccion: v('direccion'), comuna: v('comuna'), ...(tipo === 'regiones' ? { region: v('region') as (typeof REGIONES_CHILE)[number] } : {}), ...(v('notas') ? { notas: v('notas') } : {}) },
                aceptaTerminos: f.get('terminos') === 'on',
                sitioWeb: leerTrampa(e.currentTarget),
              } as Parameters<typeof crearPedido>[0]),
            );
            if (!r) return;
            vaciarCarro();
            if (r.urlPago) window.location.assign(r.urlPago);
            else navigate(`/pedido/${r.numero}?t=${r.token}`);
          }}
        >
          <CampoTrampa />
          <div className="space-y-6">
            <fieldset className="grid gap-4 rounded-xl border border-white/10 bg-superficie p-5 sm:grid-cols-2">
              <legend className="px-1 font-racing text-xl font-bold uppercase text-texto">Tus datos</legend>
              <label className="sm:col-span-2 text-xs text-neutral-400">Nombre y apellido<input name="nombre" required autoComplete="name" className={`${input} mt-1`} />{err('cliente.nombre')}</label>
              <label className="text-xs text-neutral-400">Correo<input name="email" type="email" required autoComplete="email" className={`${input} mt-1`} />{err('cliente.email')}</label>
              <label className="text-xs text-neutral-400">Teléfono<input name="telefono" type="tel" required autoComplete="tel" placeholder="+56 9 ..." className={`${input} mt-1`} />{err('cliente.telefono')}</label>
              <label className="text-xs text-neutral-400">RUT (opcional, para la boleta)<input name="rut" placeholder="12.345.678-5" className={`${input} mt-1`} />{err('cliente.rut')}</label>
            </fieldset>

            <fieldset className="rounded-xl border border-white/10 bg-superficie p-5">
              <legend className="px-1 font-racing text-xl font-bold uppercase text-texto">Entrega</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {opciones.map((o) => (
                  <label key={o.tipo} className={`cursor-pointer rounded-lg border p-3 text-sm ${tipo === o.tipo ? 'border-marca bg-marca/10' : 'border-white/15'}`}>
                    <input type="radio" name="tipo" value={o.tipo} checked={tipo === o.tipo} onChange={() => setTipo(o.tipo)} className="sr-only" />
                    <span className="block font-bold text-texto">{o.nombre}</span>
                    <span className="block text-xs text-suave">{o.detalle}</span>
                  </label>
                ))}
              </div>
              {tipo !== 'retiro' && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="sm:col-span-2 text-xs text-neutral-400">Dirección<input name="direccion" required autoComplete="street-address" placeholder="Calle, número, depto." className={`${input} mt-1`} />{err('despacho.direccion')}</label>
                  <label className="text-xs text-neutral-400">Comuna<input name="comuna" required className={`${input} mt-1`} />{err('despacho.comuna')}</label>
                  {tipo === 'regiones' && (
                    <label className="text-xs text-neutral-400">Región
                      <select name="region" required defaultValue="" className={`${input} mt-1`}>
                        <option value="" disabled>Elige la región</option>
                        {REGIONES_CHILE.filter((r) => r !== 'Metropolitana de Santiago').map((r) => <option key={r}>{r}</option>)}
                      </select>
                      {err('despacho.region')}
                    </label>
                  )}
                </div>
              )}
              <label className="mt-4 block text-xs text-neutral-400">Notas para la entrega (opcional)<textarea name="notas" rows={2} maxLength={300} className={`${input} mt-1`} /></label>
            </fieldset>
          </div>

          <aside className="h-fit space-y-3 rounded-xl border border-marca/40 bg-superficie p-5 neon-border">
            <ul className="space-y-2 text-sm">
              {lineas.map((l) => (
                <li key={l.productoId} className="flex justify-between gap-3"><span className="text-suave">{l.cantidad} × {l.producto.nombre}</span><span className="shrink-0 font-mono">{formatCLP(l.subtotal)}</span></li>
              ))}
            </ul>
            <p className="flex justify-between border-t border-white/10 pt-3 text-sm text-suave">Despacho <span className="font-mono text-texto">{tipo === 'retiro' ? 'Retiro' : envioCalculado.porPagar ? 'Por pagar' : envioCalculado.costo ? formatCLP(envioCalculado.costo) : 'Gratis'}</span></p>
            <p className="flex justify-between font-racing text-xl font-bold uppercase text-texto">Total <span className="font-mono">{formatCLP(total)}</span></p>
            <label className="flex items-start gap-2 text-xs text-neutral-300">
              <input type="checkbox" name="terminos" required className="mt-0.5 accent-[var(--color-marca)]" />
              <span>Acepto los <Link to="/terminos" target="_blank" className="underline">términos y condiciones</Link> y la <Link to="/cambios-y-devoluciones" target="_blank" className="underline">política de cambios</Link>.</span>
            </label>
            {err('aceptaTerminos')}
            {envio.error && <p role="alert" className="rounded-md border border-marca/50 bg-marca/10 px-3 py-2 text-sm text-marca-claro">{envio.error}</p>}
            <button type="submit" disabled={envio.enviando} className="flex w-full items-center justify-center gap-2 rounded-md bg-marca py-3.5 font-racing font-bold uppercase text-texto hover:bg-marca-claro disabled:opacity-50">
              <CreditCard size={16} aria-hidden /> {envio.enviando ? 'Preparando el pago…' : 'Pagar con Mercado Pago'}
            </button>
            <p className="text-center text-[11px] text-suave">Pagas en Mercado Pago con tarjeta o saldo. Guardamos tus productos por {s.tienda.horasParaPagar} {s.tienda.horasParaPagar === 1 ? 'hora' : 'horas'}.</p>
          </aside>
        </form>
      </section>
    </PageLayout>
  );
};

/* ---------- Estado del pedido ---------- */

const ICONO: Record<PedidoPublico['estado'], React.ElementType> = {
  'pendiente-pago': Clock,
  pagado: CheckCircle2,
  preparando: Package,
  despachado: Truck,
  entregado: CheckCircle2,
  cancelado: XCircle,
};

export const PedidoPage: React.FC = () => {
  const { numero = '' } = useParams();
  const [q] = useSearchParams();
  const token = q.get('t') ?? '';
  const idPago = q.get('payment_id') ?? q.get('collection_id');
  const volvioRechazado = ['rejected', 'failure', 'null'].includes(q.get('status') ?? q.get('collection_status') ?? '');
  const [pedido, setPedido] = useState<PedidoPublico | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    const cargar = idPago && /^[\w-]{1,40}$/.test(idPago) ? verificarPago(numero, token, idPago) : leerPedido(numero, token);
    cargar
      .then((p) => vivo && setPedido(p))
      .catch((e) => vivo && setError(e instanceof ErrorApi && e.status === 404 ? 'No encontramos ese pedido. Revisa el enlace que te llegó por correo.' : e instanceof Error ? e.message : 'No se pudo cargar el pedido.'));
    return () => {
      vivo = false;
    };
  }, [numero, token, idPago]);

  if (error || !pedido) {
    return (
      <PageLayout title="Tu pedido" noindex>
        <div className="max-w-3xl mx-auto px-4 py-24 text-center">
          <h1 className={tituloPagina}>Tu pedido</h1>
          <p role={error ? 'alert' : 'status'} className="mt-4 text-suave">{error || 'Cargando tu pedido…'}</p>
        </div>
      </PageLayout>
    );
  }

  const I = ICONO[pedido.estado];
  const d = pedido.despacho;
  return (
    <PageLayout title={`Pedido ${pedido.numero}`} noindex>
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <p className="font-mono text-xs uppercase tracking-widest text-suave">Pedido {pedido.numero}</p>
        <h1 className={`${tituloPagina} mt-2 flex items-center gap-3`}><I size={36} className={pedido.estado === 'cancelado' ? 'text-red-400' : 'text-marca'} aria-hidden />{NOMBRE_ESTADO_PEDIDO[pedido.estado]}</h1>

        {pedido.estado === 'pendiente-pago' && (
          <div className="mt-6 rounded-xl border border-marca/40 bg-superficie p-5">
            {volvioRechazado || pedido.pago.estado === 'rejected' ? (
              <p className="text-sm text-marca-claro">El pago no se completó. Puedes intentarlo de nuevo con otra tarjeta.</p>
            ) : (
              <p className="text-sm text-suave">Falta el pago. Si ya pagaste, puede tardar unos minutos en confirmarse.</p>
            )}
            {pedido.venceEn && <p className="mt-1 text-xs text-suave">Guardamos tus productos hasta las {new Date(pedido.venceEn).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}.</p>}
            {pedido.urlPago && (
              <a href={pedido.urlPago} className="mt-4 inline-flex items-center gap-2 rounded-md bg-marca px-6 py-3 font-racing font-bold uppercase text-texto hover:bg-marca-claro">
                <CreditCard size={16} aria-hidden /> Pagar con Mercado Pago
              </a>
            )}
          </div>
        )}
        {pedido.estado === 'pagado' && <p className="mt-4 text-suave">Recibimos tu pago. Te escribimos a {pedido.cliente.email} cuando el pedido salga.</p>}
        {pedido.seguimiento && (
          <p className="mt-4 text-sm text-suave">
            {pedido.seguimiento.empresa} · seguimiento <span className="font-mono text-texto">{pedido.seguimiento.codigo}</span>
            {pedido.seguimiento.url && <> · <a href={pedido.seguimiento.url} target="_blank" rel="noopener noreferrer" className="underline">ver envío</a></>}
          </p>
        )}

        <div className="mt-8 rounded-xl border border-white/10 bg-superficie p-5">
          <ul className="space-y-2 text-sm">
            {pedido.lineas.map((l) => (
              <li key={l.productoId} className="flex justify-between gap-3"><span className="text-suave">{l.cantidad} × {l.nombre}</span><span className="shrink-0 font-mono">{formatCLP(l.subtotal)}</span></li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between border-t border-white/10 pt-3 text-sm text-suave">Despacho <span className="font-mono text-texto">{d.tipo === 'retiro' ? 'Retiro en el local' : pedido.despachoPorPagar ? 'Por pagar al recibir' : pedido.costoDespacho ? formatCLP(pedido.costoDespacho) : 'Gratis'}</span></p>
          <p className="flex justify-between font-racing text-xl font-bold uppercase text-texto">Total <span className="font-mono">{formatCLP(pedido.total)}</span></p>
          <p className="mt-4 text-xs text-suave">Entrega: {d.tipo === 'retiro' ? `retiro en ${contenido().contacto.direccion} (${txt('{{horario}}')})` : `${d.direccion}, ${d.comuna}${d.region ? `, ${d.region}` : ''}`}</p>
        </div>
        <p className="mt-6 text-sm text-suave">¿Dudas con tu pedido? <a href={whatsappLink(`Hola, tengo una consulta por mi pedido ${pedido.numero}`)} className="underline">Escríbenos por WhatsApp</a>.</p>
      </section>
    </PageLayout>
  );
};
