import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CreditCard, Landmark, Minus, Plus, Store, Trash2, Truck } from 'lucide-react';
import { PageLayout } from '../components/templates/PageLayout';
import { useProducts } from '../../core/application/useProducts';
import { guardarPedido, nuevoNumero, useUsuario, type Entrega, type Pedido } from '../../core/application/cuenta';
import { CONTACTO, SITE, formatCLP, whatsappLink } from '../../config/site';
import { WhatsAppIcon } from '../components/atoms/WhatsAppIcon';
import { ProductImage } from '../components/atoms/ProductImage';

const PASOS = ['Carrito', 'Tus datos', 'Entrega', 'Pago'] as const;

const input =
  'w-full rounded-md border border-white/15 bg-[#1d1d22] px-3 py-2.5 text-sm text-white placeholder:text-[#8a8aa3] focus:border-[#f05212] focus:outline-none';
const label = 'block font-mono text-[11px] uppercase tracking-wider text-[#8a8aa3] mb-1.5';
const btnPrimario =
  'inline-flex items-center justify-center gap-2 rounded-md bg-[#f05212] px-6 py-3 font-racing text-sm font-bold uppercase tracking-wider text-white hover:bg-[#ff6900] disabled:opacity-40 disabled:cursor-not-allowed';
const btnSecundario =
  'inline-flex items-center justify-center rounded-md border border-white/20 px-5 py-3 font-mono text-xs uppercase tracking-wider text-neutral-300 hover:border-white/50 hover:text-white';

/** Checkout SIMULADO: carrito → datos → retiro o despacho → pago (demostración) → confirmación. */
export const CheckoutPage: React.FC = () => {
  const { cartLines, cartTotal, updateQuantity, removeFromCart, clearCart } = useProducts();
  const usuario = useUsuario();
  const [paso, setPaso] = useState(0);
  const [pedido, setPedido] = useState<Pedido | null>(null);

  const [nombre, setNombre] = useState(usuario?.nombre ?? '');
  const [email, setEmail] = useState(usuario?.email ?? '');
  const [telefono, setTelefono] = useState(usuario?.telefono ?? '');
  const [tipoEntrega, setTipoEntrega] = useState<Entrega['tipo']>('retiro');
  const [direccion, setDireccion] = useState('');
  const [comuna, setComuna] = useState('');
  const [region, setRegion] = useState('Región Metropolitana');
  const [pago, setPago] = useState<Pedido['pago']>('webpay');

  const enRM = region === 'Región Metropolitana';
  // Envío: retiro gratis; despacho gratis en la RM sobre el umbral; si no, lo cotiza la tienda (no inventamos tarifas)
  const envio: number | null =
    tipoEntrega === 'retiro' ? 0 : enRM && cartTotal >= SITE.envioGratisMinimo ? 0 : null;
  const total = cartTotal + (envio ?? 0);

  const confirmar = () => {
    const p: Pedido = {
      numero: nuevoNumero('P'),
      fecha: new Date().toISOString(),
      cliente: { nombre: nombre.trim(), email: email.trim(), telefono: telefono.trim() },
      entrega: tipoEntrega === 'retiro' ? { tipo: 'retiro' } : { tipo: 'despacho', direccion, comuna, region },
      pago,
      lineas: cartLines.map((l) => ({ id: l.item.id, nombre: l.nombre, cantidad: l.item.cantidad, precioUnitario: l.precioUnitario })),
      subtotal: cartTotal,
      envio,
      total,
    };
    guardarPedido(p);
    clearCart();
    setPedido(p);
    window.scrollTo(0, 0);
  };

  const ir = (n: number) => { setPaso(n); window.scrollTo(0, 0); };

  if (pedido) return <PageLayout title="Carrito y pago" noindex><Confirmacion pedido={pedido} conSesion={!!usuario} /></PageLayout>;

  if (cartLines.length === 0) {
    return (
      <PageLayout title="Carrito y pago" noindex>
        <div className="mx-auto max-w-xl px-4 py-24 text-center">
          <h1 className="font-racing text-4xl font-extrabold uppercase text-white">Tu carrito está vacío</h1>
          <p className="mt-3 text-sm text-[#8a8aa3]">Agrega repuestos, lubricantes o accesorios para comprar.</p>
          <Link to="/repuestos" className={`${btnPrimario} mt-6`}>Ver catálogo</Link>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout title="Carrito y pago" noindex>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
        <p className="mb-4 rounded-md border border-[#f05212]/40 bg-[#f05212]/10 px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider text-[#ff6900]">
          Demostración: compra simulada. No se cobra ni se despacha nada.
        </p>
        <h1 className="font-racing text-4xl font-extrabold uppercase text-white sm:text-5xl">Finalizar compra</h1>

        {/* Pasos */}
        <ol className="mt-6 grid grid-cols-4 gap-2" aria-label="Pasos de la compra">
          {PASOS.map((p, i) => (
            <li key={p}>
              <button
                type="button"
                disabled={i > paso}
                onClick={() => ir(i)}
                aria-current={i === paso ? 'step' : undefined}
                className="w-full text-left disabled:cursor-default"
              >
                <span className={`block h-1 rounded-full ${i <= paso ? 'bg-[#f05212]' : 'bg-white/10'}`} />
                <span className={`mt-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider sm:text-xs ${i === paso ? 'text-white' : 'text-[#8a8aa3]'}`}>
                  {i < paso ? <Check size={12} className="text-[#f05212]" /> : <span>{i + 1}.</span>} {p}
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
          <section className="min-w-0">
            {paso === 0 && (
              <div className="space-y-3">
                <h2 className="font-racing text-2xl font-bold uppercase text-white">Revisa tu carrito</h2>
                {cartLines.map((l) => (
                  <div key={l.item.id} className="flex gap-3 rounded-lg border border-white/10 bg-[#140B06] p-3">
                    <Link to={l.href} className="w-20 shrink-0 overflow-hidden rounded-md">
                      <ProductImage src={l.imagen} alt={l.nombre} pad="sm" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link to={l.href} className="font-racing text-base font-bold uppercase leading-tight text-white hover:text-[#ff6900]">{l.nombre}</Link>
                      <p className="font-mono text-[11px] text-[#8a8aa3]">{l.detalle} · {formatCLP(l.precioUnitario)} c/u</p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex items-center rounded-md border border-white/15">
                          <button type="button" aria-label={`Quitar una unidad de ${l.nombre}`} onClick={() => updateQuantity(l.item.id, l.item.cantidad - 1)} className="p-2 text-neutral-300 hover:text-white"><Minus size={14} /></button>
                          <span className="w-8 text-center font-mono text-sm text-white">{l.item.cantidad}</span>
                          <button type="button" aria-label={`Agregar una unidad de ${l.nombre}`} disabled={l.item.cantidad >= l.stock} onClick={() => updateQuantity(l.item.id, l.item.cantidad + 1)} className="p-2 text-neutral-300 hover:text-white disabled:opacity-30"><Plus size={14} /></button>
                        </div>
                        <span className="font-racing text-lg font-bold text-white tabular-nums">{formatCLP(l.subtotal)}</span>
                        <button type="button" aria-label={`Eliminar ${l.nombre}`} onClick={() => removeFromCart(l.item.id)} className="p-2 text-[#8a8aa3] hover:text-red-400"><Trash2 size={15} /></button>
                      </div>
                    </div>
                  </div>
                ))}
                <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-between">
                  <Link to="/repuestos" className={btnSecundario}>Seguir comprando</Link>
                  <button type="button" onClick={() => ir(1)} className={btnPrimario}>Continuar</button>
                </div>
              </div>
            )}

            {paso === 1 && (
              <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); ir(2); }}>
                <h2 className="font-racing text-2xl font-bold uppercase text-white">Tus datos</h2>
                {!usuario && (
                  <p className="text-sm text-[#8a8aa3]">
                    ¿Ya tienes cuenta? <Link to="/login?next=/checkout" className="text-[#ff6900] hover:underline">Inicia sesión</Link> y verás este pedido en Mis pedidos.
                  </p>
                )}
                <div>
                  <label htmlFor="co-nombre" className={label}>Nombre y apellido</label>
                  <input id="co-nombre" required autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} className={input} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="co-email" className={label}>Correo</label>
                    <input id="co-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
                  </div>
                  <div>
                    <label htmlFor="co-tel" className={label}>Teléfono</label>
                    <input id="co-tel" type="tel" required autoComplete="tel" placeholder="+56 9 ..." value={telefono} onChange={(e) => setTelefono(e.target.value)} className={input} />
                  </div>
                </div>
                <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-between">
                  <button type="button" onClick={() => ir(0)} className={btnSecundario}>Volver</button>
                  <button type="submit" className={btnPrimario}>Continuar</button>
                </div>
              </form>
            )}

            {paso === 2 && (
              <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); ir(3); }}>
                <h2 className="font-racing text-2xl font-bold uppercase text-white">Retiro o despacho</h2>
                <fieldset className="grid gap-3 sm:grid-cols-2">
                  <legend className="sr-only">Forma de entrega</legend>
                  {([
                    { v: 'retiro', icon: Store, t: 'Retiro en tienda', d: `${CONTACTO.direccion} · ${CONTACTO.horarioSemana}` },
                    { v: 'despacho', icon: Truck, t: 'Despacho a domicilio', d: SITE.despacho },
                  ] as const).map(({ v, icon: I, t, d }) => (
                    <label key={v} className={`flex cursor-pointer gap-3 rounded-lg border p-4 ${tipoEntrega === v ? 'border-[#f05212] bg-[#f05212]/10' : 'border-white/15 bg-[#140B06] hover:border-white/40'}`}>
                      <input type="radio" name="entrega" value={v} checked={tipoEntrega === v} onChange={() => setTipoEntrega(v)} className="mt-1 accent-[#f05212]" />
                      <span>
                        <span className="flex items-center gap-2 font-racing text-base font-bold uppercase text-white"><I size={16} className="text-[#f05212]" /> {t}</span>
                        <span className="mt-0.5 block text-xs text-[#8a8aa3]">{d}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                {tipoEntrega === 'despacho' && (
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="co-dir" className={label}>Dirección</label>
                      <input id="co-dir" required autoComplete="street-address" placeholder="Calle, número, depto." value={direccion} onChange={(e) => setDireccion(e.target.value)} className={input} />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="co-comuna" className={label}>Comuna</label>
                        <input id="co-comuna" required value={comuna} onChange={(e) => setComuna(e.target.value)} className={input} />
                      </div>
                      <div>
                        <label htmlFor="co-region" className={label}>Región</label>
                        <select id="co-region" value={region} onChange={(e) => setRegion(e.target.value)} className={input}>
                          <option>Región Metropolitana</option>
                          <option>Otra región</option>
                        </select>
                      </div>
                    </div>
                    <p className="text-xs text-[#8a8aa3]">
                      {envio === 0
                        ? 'Tu despacho es gratis.'
                        : enRM
                          ? `Despacho gratis en la RM sobre ${formatCLP(SITE.envioGratisMinimo)}. Bajo ese monto, te confirmamos el costo antes de despachar.`
                          : 'Para regiones te confirmamos el costo del despacho antes de enviarlo.'}
                    </p>
                  </div>
                )}
                <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-between">
                  <button type="button" onClick={() => ir(1)} className={btnSecundario}>Volver</button>
                  <button type="submit" className={btnPrimario}>Continuar</button>
                </div>
              </form>
            )}

            {paso === 3 && (
              <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); confirmar(); }}>
                <h2 className="font-racing text-2xl font-bold uppercase text-white">Pago</h2>
                <p className="rounded-md border border-white/15 bg-[#140B06] px-4 py-3 text-sm text-neutral-300">
                  <strong className="text-[#ff6900]">Pago simulado.</strong> Este sitio es una demostración: al confirmar no se cobra nada y no se pide ningún dato de tarjeta.
                </p>
                <fieldset className="grid gap-3 sm:grid-cols-2">
                  <legend className="sr-only">Medio de pago</legend>
                  {([
                    { v: 'webpay', icon: CreditCard, t: 'Tarjeta (Webpay)', d: 'Débito o crédito, simulado' },
                    { v: 'transferencia', icon: Landmark, t: 'Transferencia', d: 'Te enviaríamos los datos, simulado' },
                  ] as const).map(({ v, icon: I, t, d }) => (
                    <label key={v} className={`flex cursor-pointer gap-3 rounded-lg border p-4 ${pago === v ? 'border-[#f05212] bg-[#f05212]/10' : 'border-white/15 bg-[#140B06] hover:border-white/40'}`}>
                      <input type="radio" name="pago" value={v} checked={pago === v} onChange={() => setPago(v)} className="mt-1 accent-[#f05212]" />
                      <span>
                        <span className="flex items-center gap-2 font-racing text-base font-bold uppercase text-white"><I size={16} className="text-[#f05212]" /> {t}</span>
                        <span className="mt-0.5 block text-xs text-[#8a8aa3]">{d}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-between">
                  <button type="button" onClick={() => ir(2)} className={btnSecundario}>Volver</button>
                  <button type="submit" className={btnPrimario}>Confirmar pedido simulado · {formatCLP(total)}</button>
                </div>
              </form>
            )}
          </section>

          {/* Resumen */}
          <aside className="h-fit rounded-lg border border-white/10 bg-[#140B06] p-5 lg:sticky lg:top-24" aria-label="Resumen del pedido">
            <h2 className="font-racing text-lg font-bold uppercase text-white">Resumen</h2>
            <ul className="mt-3 space-y-2 border-b border-white/10 pb-3 text-sm">
              {cartLines.map((l) => (
                <li key={l.item.id} className="flex justify-between gap-3 text-neutral-300">
                  <span className="min-w-0 truncate">{l.item.cantidad} × {l.nombre}</span>
                  <span className="shrink-0 font-mono tabular-nums">{formatCLP(l.subtotal)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1.5 font-mono text-xs">
              <div className="flex justify-between text-[#8a8aa3]"><dt>Subtotal</dt><dd className="tabular-nums">{formatCLP(cartTotal)}</dd></div>
              <div className="flex justify-between text-[#8a8aa3]">
                <dt>{tipoEntrega === 'retiro' ? 'Retiro en tienda' : 'Despacho'}</dt>
                <dd className={envio === 0 ? 'text-emerald-400' : ''}>{envio === 0 ? 'Gratis' : 'Por confirmar'}</dd>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2 font-racing text-lg font-bold text-white">
                <dt className="uppercase">Total</dt><dd className="tabular-nums text-[#ff6900]">{formatCLP(total)}</dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </PageLayout>
  );
};

const Confirmacion: React.FC<{ pedido: Pedido; conSesion: boolean }> = ({ pedido, conSesion }) => {
  const entrega = pedido.entrega.tipo === 'retiro'
    ? `Retiro en ${CONTACTO.direccion}`
    : `Despacho a ${pedido.entrega.direccion}, ${pedido.entrega.comuna}`;
  const msg = `Hola Motos 360, hice el pedido ${pedido.numero} por ${formatCLP(pedido.total)} (${entrega}). Mi nombre es ${pedido.cliente.nombre}.`;
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center" role="status">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/60 bg-emerald-950/60 text-emerald-400">
        <Check size={26} />
      </span>
      <h1 className="mt-4 font-racing text-4xl font-extrabold uppercase text-white">Pedido recibido</h1>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-[#ff6900]">Demostración: pedido simulado, no se cobró nada</p>
      <p className="mt-6 font-mono text-xs uppercase tracking-wider text-[#8a8aa3]">Número de pedido</p>
      <p className="font-racing text-3xl font-bold text-white">{pedido.numero}</p>
      <p className="mt-4 text-sm text-neutral-300">{pedido.lineas.reduce((a, l) => a + l.cantidad, 0)} productos · {formatCLP(pedido.total)} · {entrega}</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Link
          to={conSesion ? '/cuenta?tab=pedidos' : `/login?next=${encodeURIComponent('/cuenta?tab=pedidos')}&email=${encodeURIComponent(pedido.cliente.email)}`}
          className={btnPrimario}
        >
          Ver en Mis pedidos
        </Link>
        <a href={whatsappLink(msg)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-md bg-[#25D366] px-6 py-3 font-racing text-sm font-bold uppercase tracking-wider text-black hover:brightness-110">
          <WhatsAppIcon size={16} /> Avisar por WhatsApp
        </a>
      </div>
      {!conSesion && <p className="mt-4 text-xs text-[#8a8aa3]">Inicia sesión con {pedido.cliente.email} para ver este pedido en tu cuenta.</p>}
    </div>
  );
};
