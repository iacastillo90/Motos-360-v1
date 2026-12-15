import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CreditCard, Landmark, Loader2, Mail, Minus, Plus, Store, Trash2, Truck, Wallet } from 'lucide-react';
import { PageLayout } from '../components/templates/PageLayout';
import { useProducts } from '../../core/application/useProducts';
import { guardarPedido, nuevoNumero, useUsuario, type Entrega, type Pedido } from '../../core/application/cuenta';
import { CONTACTO, SITE, formatCLP, whatsappLink } from '../../config/site';
import { WhatsAppIcon } from '../components/atoms/WhatsAppIcon';
import { ProductImage } from '../components/atoms/ProductImage';
import { REGIONES, REGION_RM, costoDespacho, regionDespacho } from '../../config/envios';
import { registrarPedidoEnPanel } from '../../data/pedidos-web';
import { registrarEvento } from '../../lib/analytics';

const NOMBRE_PASARELA: Record<Pedido['pago'], string> = { webpay: 'Webpay Plus', mercadopago: 'Mercado Pago', transferencia: 'Transferencia' };

const PASOS = ['Carrito', 'Tus datos', 'Entrega', 'Pago'] as const;

const input =
  'w-full rounded-md border border-white/15 bg-tarjeta px-3 py-2.5 text-sm text-texto placeholder:text-suave focus:border-marca focus:outline-none';
const label = 'block font-mono text-[11px] uppercase tracking-wider text-suave mb-1.5';
const btnPrimario =
  'inline-flex items-center justify-center gap-2 rounded-md bg-marca px-6 py-3 font-racing text-sm font-bold uppercase tracking-wider text-texto hover:bg-marca-claro disabled:opacity-40 disabled:cursor-not-allowed';
const btnSecundario =
  'inline-flex items-center justify-center rounded-md border border-white/20 px-5 py-3 font-mono text-xs uppercase tracking-wider text-neutral-300 hover:border-white/50 hover:text-texto';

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
  const [region, setRegion] = useState(REGION_RM);
  const [pago, setPago] = useState<Pedido['pago']>('webpay');
  const [acepta, setAcepta] = useState(false);
  const [procesando, setProcesando] = useState(false);

  const enRM = region === REGION_RM;
  // Envío: retiro gratis; despacho con tarifa por región (demo, ver src/config/envios.ts)
  const envio: number = tipoEntrega === 'retiro' ? 0 : costoDespacho(region, cartTotal);
  const total = cartTotal + envio;

  const confirmar = () => {
    const p: Pedido = {
      numero: nuevoNumero('P'),
      fecha: new Date().toISOString(),
      cliente: { nombre: nombre.trim(), email: email.trim(), telefono: telefono.trim() },
      entrega: tipoEntrega === 'retiro' ? { tipo: 'retiro' } : { tipo: 'despacho', direccion, comuna, region },
      pago,
      lineas: cartLines.map((l) => ({ id: l.item.id, tipo: l.item.tipo, nombre: l.nombre, cantidad: l.item.cantidad, precioUnitario: l.precioUnitario })),
      subtotal: cartTotal,
      envio,
      total,
    };
    guardarPedido(p);
    registrarPedidoEnPanel(p);
    registrarEvento('compra', { numero: p.numero, total: p.total, pago: p.pago });
    clearCart();
    setProcesando(false);
    setPedido(p);
    window.scrollTo(0, 0);
  };

  const ir = (n: number) => { setPaso(n); window.scrollTo(0, 0); };

  // Con tarjeta se simula el paso por la pasarela; la transferencia se confirma de inmediato
  const pagar = () => {
    if (pago === 'transferencia') return confirmar();
    setProcesando(true);
    window.setTimeout(confirmar, 1600);
  };

  if (procesando) return <PageLayout title="Carrito y pago" noindex><Pasarela nombre={NOMBRE_PASARELA[pago]} total={total} /></PageLayout>;

  if (pedido) return <PageLayout title="Carrito y pago" noindex><Confirmacion pedido={pedido} conSesion={!!usuario} /></PageLayout>;

  if (cartLines.length === 0) {
    return (
      <PageLayout title="Carrito y pago" noindex>
        <div className="mx-auto max-w-xl px-4 py-24 text-center">
          <h1 className="font-racing text-4xl font-extrabold uppercase text-texto">Tu carrito está vacío</h1>
          <p className="mt-3 text-sm text-suave">Agrega repuestos, lubricantes o accesorios para comprar.</p>
          <Link to="/repuestos" className={`${btnPrimario} mt-6`}>Ver catálogo</Link>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout title="Carrito y pago" noindex>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
        <p className="mb-4 rounded-md border border-marca/40 bg-marca/10 px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider text-marca-claro">
          Demostración: compra simulada. No se cobra ni se despacha nada.
        </p>
        <h1 className="font-racing text-4xl font-extrabold uppercase text-texto sm:text-5xl">Finalizar compra</h1>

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
                <span className={`block h-1 rounded-full ${i <= paso ? 'bg-marca' : 'bg-white/10'}`} />
                <span className={`mt-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider sm:text-xs ${i === paso ? 'text-texto' : 'text-suave'}`}>
                  {i < paso ? <Check size={12} className="text-marca" /> : <span>{i + 1}.</span>} {p}
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
          <section className="min-w-0">
            {paso === 0 && (
              <div className="space-y-3">
                <h2 className="font-racing text-2xl font-bold uppercase text-texto">Revisa tu carrito</h2>
                {cartLines.map((l) => (
                  <div key={l.item.id} className="flex gap-3 rounded-lg border border-white/10 bg-superficie p-3">
                    <Link to={l.href} className="w-20 shrink-0 overflow-hidden rounded-md">
                      <ProductImage src={l.imagen} alt={l.nombre} pad="sm" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link to={l.href} className="font-racing text-base font-bold uppercase leading-tight text-texto hover:text-marca-claro">{l.nombre}</Link>
                      <p className="font-mono text-[11px] text-suave">{l.detalle} · {formatCLP(l.precioUnitario)} c/u</p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex items-center rounded-md border border-white/15">
                          <button type="button" aria-label={`Quitar una unidad de ${l.nombre}`} onClick={() => updateQuantity(l.item.id, l.item.cantidad - 1)} className="p-2 text-neutral-300 hover:text-texto"><Minus size={14} /></button>
                          <span className="w-8 text-center font-mono text-sm text-texto">{l.item.cantidad}</span>
                          <button type="button" aria-label={`Agregar una unidad de ${l.nombre}`} disabled={l.item.cantidad >= l.stock} onClick={() => updateQuantity(l.item.id, l.item.cantidad + 1)} className="p-2 text-neutral-300 hover:text-texto disabled:opacity-30"><Plus size={14} /></button>
                        </div>
                        <span className="font-racing text-lg font-bold text-texto tabular-nums">{formatCLP(l.subtotal)}</span>
                        <button type="button" aria-label={`Eliminar ${l.nombre}`} onClick={() => removeFromCart(l.item.id)} className="p-2 text-suave hover:text-red-400"><Trash2 size={15} /></button>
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
                <h2 className="font-racing text-2xl font-bold uppercase text-texto">Tus datos</h2>
                {!usuario && (
                  <p className="text-sm text-suave">
                    ¿Ya tienes cuenta? <Link to="/login?next=/checkout" className="text-marca-claro hover:underline">Inicia sesión</Link> y verás este pedido en Mis pedidos.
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
                <h2 className="font-racing text-2xl font-bold uppercase text-texto">Retiro o despacho</h2>
                <fieldset className="grid gap-3 sm:grid-cols-2">
                  <legend className="sr-only">Forma de entrega</legend>
                  {([
                    { v: 'retiro', icon: Store, t: 'Retiro en tienda', d: `${CONTACTO.direccion} · ${CONTACTO.horarioSemana}` },
                    { v: 'despacho', icon: Truck, t: 'Despacho a domicilio', d: SITE.despacho },
                  ] as const).map(({ v, icon: I, t, d }) => (
                    <label key={v} className={`flex cursor-pointer gap-3 rounded-lg border p-4 ${tipoEntrega === v ? 'border-marca bg-marca/10' : 'border-white/15 bg-superficie hover:border-white/40'}`}>
                      <input type="radio" name="entrega" value={v} checked={tipoEntrega === v} onChange={() => setTipoEntrega(v)} className="mt-1 accent-marca" />
                      <span>
                        <span className="flex items-center gap-2 font-racing text-base font-bold uppercase text-texto"><I size={16} className="text-marca" /> {t}</span>
                        <span className="mt-0.5 block text-xs text-suave">{d}</span>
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
                          {REGIONES.map((r) => <option key={r.nombre}>{r.nombre}</option>)}
                        </select>
                      </div>
                    </div>
                    <p className="text-xs text-suave">
                      {envio === 0 ? 'Tu despacho es gratis' : `Despacho a ${region}: ${formatCLP(envio)}`}
                      {`, llega en ${regionDespacho(region)?.dias ?? '2 a 5'} días hábiles.`}
                      {envio > 0 && enRM && ` Gratis sobre ${formatCLP(SITE.envioGratisMinimo)}.`}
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
              <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (acepta) pagar(); }}>
                <h2 className="font-racing text-2xl font-bold uppercase text-texto">Pago</h2>
                <p className="rounded-md border border-white/15 bg-superficie px-4 py-3 text-sm text-neutral-300">
                  <strong className="text-marca-claro">Pago simulado.</strong> Este sitio es una demostración: al confirmar no se cobra nada y no se pide ningún dato de tarjeta.
                </p>
                <fieldset className="grid gap-3 sm:grid-cols-2">
                  <legend className="sr-only">Medio de pago</legend>
                  {([
                    { v: 'webpay', icon: CreditCard, t: 'Webpay Plus', d: 'Débito o crédito, simulado' },
                    { v: 'mercadopago', icon: Wallet, t: 'Mercado Pago', d: 'Cuenta o tarjeta, simulado' },
                    { v: 'transferencia', icon: Landmark, t: 'Transferencia', d: 'Te enviaríamos los datos, simulado' },
                  ] as const).map(({ v, icon: I, t, d }) => (
                    <label key={v} className={`flex cursor-pointer gap-3 rounded-lg border p-4 ${pago === v ? 'border-marca bg-marca/10' : 'border-white/15 bg-superficie hover:border-white/40'}`}>
                      <input type="radio" name="pago" value={v} checked={pago === v} onChange={() => setPago(v)} className="mt-1 accent-marca" />
                      <span>
                        <span className="flex items-center gap-2 font-racing text-base font-bold uppercase text-texto"><I size={16} className="text-marca" /> {t}</span>
                        <span className="mt-0.5 block text-xs text-suave">{d}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <label className="flex items-start gap-3 text-sm text-neutral-300">
                  <input type="checkbox" name="acepta" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} required className="mt-1 accent-marca" />
                  <span>
                    Acepto los <Link to="/terminos" target="_blank" className="text-marca-claro hover:underline">términos y condiciones</Link> y la{' '}
                    <Link to="/privacidad" target="_blank" className="text-marca-claro hover:underline">política de privacidad</Link>.
                  </span>
                </label>
                <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-between">
                  <button type="button" onClick={() => ir(2)} className={btnSecundario}>Volver</button>
                  <button type="submit" disabled={!acepta} className={btnPrimario}>
                    {pago === 'transferencia' ? 'Confirmar pedido' : `Pagar con ${NOMBRE_PASARELA[pago]}`} · {formatCLP(total)}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Resumen */}
          <aside className="h-fit rounded-lg border border-white/10 bg-superficie p-5 lg:sticky lg:top-24" aria-label="Resumen del pedido">
            <h2 className="font-racing text-lg font-bold uppercase text-texto">Resumen</h2>
            <ul className="mt-3 space-y-2 border-b border-white/10 pb-3 text-sm">
              {cartLines.map((l) => (
                <li key={l.item.id} className="flex justify-between gap-3 text-neutral-300">
                  <span className="min-w-0 truncate">{l.item.cantidad} × {l.nombre}</span>
                  <span className="shrink-0 font-mono tabular-nums">{formatCLP(l.subtotal)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1.5 font-mono text-xs">
              <div className="flex justify-between text-suave"><dt>Subtotal</dt><dd className="tabular-nums">{formatCLP(cartTotal)}</dd></div>
              <div className="flex justify-between text-suave">
                <dt>{tipoEntrega === 'retiro' ? 'Retiro en tienda' : 'Despacho'}</dt>
                <dd className={envio === 0 ? 'text-emerald-400' : 'tabular-nums'}>{envio === 0 ? 'Gratis' : formatCLP(envio)}</dd>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2 font-racing text-lg font-bold text-texto">
                <dt className="uppercase">Total</dt><dd className="tabular-nums text-marca-claro">{formatCLP(total)}</dd>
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
      <h1 className="mt-4 font-racing text-4xl font-extrabold uppercase text-texto">Pedido recibido</h1>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-marca-claro">Demostración: pedido simulado, no se cobró nada</p>
      <p className="mt-6 font-mono text-xs uppercase tracking-wider text-suave">Número de pedido</p>
      <p className="font-racing text-3xl font-bold text-texto">{pedido.numero}</p>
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
      {!conSesion && <p className="mt-4 text-xs text-suave">Inicia sesión con {pedido.cliente.email} para ver este pedido en tu cuenta.</p>}
      <CorreoConfirmacion pedido={pedido} entrega={entrega} />
    </div>
  );
};

/** Pantalla de la pasarela de pago simulada (Webpay o Mercado Pago). */
const Pasarela: React.FC<{ nombre: string; total: number }> = ({ nombre, total }) => (
  <div className="mx-auto max-w-md px-4 py-24 text-center" role="status" aria-live="polite">
    <Loader2 size={36} className="mx-auto animate-spin text-marca" />
    <h1 className="mt-5 font-racing text-3xl font-extrabold uppercase text-texto">Pagando con {nombre}</h1>
    <p className="mt-2 text-sm text-neutral-300">Total {formatCLP(total)}</p>
    <p className="mt-4 font-mono text-[11px] uppercase tracking-wider text-suave">Pago simulado: no se cobra nada ni se piden datos de tarjeta</p>
  </div>
);

/** Vista previa del correo que recibiría el cliente (en la versión real lo envía el servidor). */
const CorreoConfirmacion: React.FC<{ pedido: Pedido; entrega: string }> = ({ pedido, entrega }) => (
  <section className="mt-10 rounded-lg border border-white/10 bg-superficie p-5 text-left" aria-label="Correo de confirmación">
    <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-suave">
      <Mail size={14} className="text-acento" /> Correo que recibiría {pedido.cliente.email}
    </p>
    <h2 className="mt-3 font-racing text-xl font-bold text-texto">Recibimos tu pedido {pedido.numero}</h2>
    <p className="mt-2 text-sm text-neutral-300">
      Hola {pedido.cliente.nombre.split(' ')[0]}, gracias por comprar en Motos 360.{' '}
      {pedido.pago === 'transferencia'
        ? 'Apenas recibamos tu transferencia, preparamos el pedido.'
        : `Tu pago con ${NOMBRE_PASARELA[pedido.pago]} fue aprobado y ya estamos preparando el pedido.`}
    </p>
    <ul className="mt-3 space-y-1 border-y border-white/10 py-3 text-sm text-neutral-300">
      {pedido.lineas.map((l) => (
        <li key={l.id} className="flex justify-between gap-3">
          <span className="min-w-0 truncate">{l.cantidad} × {l.nombre}</span>
          <span className="shrink-0 font-mono tabular-nums">{formatCLP(l.precioUnitario * l.cantidad)}</span>
        </li>
      ))}
      <li className="flex justify-between gap-3 text-suave"><span>Envío</span><span className="font-mono tabular-nums">{pedido.envio ? formatCLP(pedido.envio) : 'Gratis'}</span></li>
    </ul>
    <p className="mt-3 flex justify-between font-racing text-lg font-bold text-texto"><span>Total</span><span className="tabular-nums">{formatCLP(pedido.total)}</span></p>
    <p className="mt-2 text-xs text-suave">{entrega}. Te avisaremos por correo cuando cambie el estado del pedido.</p>
  </section>
);
