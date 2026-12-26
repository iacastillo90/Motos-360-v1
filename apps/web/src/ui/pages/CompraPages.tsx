/**
 * Compra en línea: carro (/carro), datos y despacho (/checkout) y estado del pedido (/pedido/:numero?t=…).
 * El pago se hace en Mercado Pago; al volver, esta página confirma el pago con la API.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, CreditCard, Minus, Package, Plus, ShoppingCart, Trash2, Truck, XCircle } from 'lucide-react';
import {
  MAX_UNIDADES_POR_PRODUCTO,
  NOMBRE_ESTADO_PEDIDO,
  REGIONES_CHILE,
  datosFacturaSchema,
  type PedidoPublico,
  type FormaEntrega,
} from '@motos360/shared';
import { PageLayout } from '../components/templates/PageLayout';
import { ProductImage } from '../components/atoms/ProductImage';
import { NuevaPestana } from '../components/atoms/NuevaPestana';
import { cambiarCantidad, quitarDelCarro, useCarro, vaciarCarro, ventaEnLinea } from '../../data/carro';
import { contenido, txt } from '../../data/sitio';
import { formatCLP, whatsappLink } from '../../config/site';
import { crearPedido, leerPedido, verificarPago } from '../../lib/pedidos';
import { CampoTrampa, leerTrampa, useEnvio } from '../../lib/solicitudes';
import { ErrorApi } from '../../lib/api';
import { compra, iniciarPago } from '../../lib/embudo';
import { conversacionGuardada } from '../../lib/asistente';

const input =
  'w-full rounded-md border borde-campo bg-hundido/50 px-3 py-2.5 text-sm text-texto placeholder:text-neutral-500 focus:border-marca focus:outline-none';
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

/** Cómo funciona la entrega: retiro con pago inmediato; despacho cotizado antes de cobrar (3.4). */
function AvisoDespacho({ className = '' }: { className?: string }) {
  const t = contenido().tienda;
  return (
    <p className={`text-xs text-suave ${className}`}>
      {t.retiroEnLocal ? 'Retiro en el local: sin costo y pagas al confirmar. ' : ''}
      <strong className="text-texto">Despacho: lo cotizamos.</strong> Te enviamos el costo del envío y el total por correo antes de cobrarte.
    </p>
  );
}

/* ---------- Carro ---------- */

export const CarroPage: React.FC = () => {
  const { lineas, subtotal } = useCarro();
  const faltaStock = lineas.some((l) => l.faltaStock);
  const titulo = useRef<HTMLHeadingElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  // Lo que cambió en el carro, para lectores de pantalla (WCAG 4.1.3)
  const [anuncio, setAnuncio] = useState('');

  /** Cambia la cantidad de una línea (0 la quita), lo anuncia y, si la línea desaparece, deja el foco en la siguiente o en el título. */
  const cambiar = (i: number, cantidad: number) => {
    const l = lineas[i];
    const nuevoSubtotal = formatCLP(subtotal + l.precio * (cantidad - l.cantidad));
    if (cantidad > 0) {
      cambiarCantidad(l.productoId, cantidad);
      setAnuncio(`${l.producto.nombre}: ${cantidad} ${cantidad === 1 ? 'unidad' : 'unidades'}. Subtotal ${nuevoSubtotal}`);
      return;
    }
    quitarDelCarro(l.productoId);
    setAnuncio(`${l.producto.nombre} quitado del carro. Subtotal ${nuevoSubtotal}`);
    requestAnimationFrame(() => {
      const filas = lista.current?.querySelectorAll<HTMLElement>('li a[data-nombre]');
      (filas?.length ? filas[Math.min(i, filas.length - 1)] : titulo.current)?.focus();
    });
  };
  const vaciar = () => {
    vaciarCarro();
    setAnuncio('Carro vacío');
    requestAnimationFrame(() => titulo.current?.focus());
  };

  if (!ventaEnLinea()) return <PageLayout title="Carro" noindex><SinVenta /></PageLayout>;

  return (
    <PageLayout title="Carro de compras" noindex>
      <section data-zona="carro" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h1 ref={titulo} tabIndex={-1} className={`${tituloPagina} focus:outline-none`}>Tu carro</h1>
        <p className="sr-only" aria-live="polite">{anuncio}</p>
        {lineas.length === 0 ? (
          <div className="mt-10 rounded-xl border border-white/10 bg-superficie p-10 text-center">
            <ShoppingCart size={40} className="mx-auto text-suave" aria-hidden />
            <p className="mt-4 text-suave">Tu carro está vacío.</p>
            <Link to="/repuestos" className="mt-6 inline-flex rounded-md bg-marca px-6 py-3 font-racing font-bold uppercase text-texto">Ver repuestos</Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]">
            <ul ref={lista} className="divide-y divide-white/10 rounded-xl border border-white/10 bg-superficie">
              {lineas.map((l, i) => (
                <li key={l.productoId} className="flex gap-4 p-4">
                  {/* La foto repite el enlace del nombre: fuera del orden del foco y de los lectores de pantalla */}
                  <Link to={`/producto/${l.productoId}`} tabIndex={-1} aria-hidden="true" className="w-20 shrink-0"><ProductImage src={l.producto.imagenSm || l.producto.imagen} alt="" /></Link>
                  <div className="min-w-0 flex-1">
                    <Link to={`/producto/${l.productoId}`} data-nombre className="font-racing text-lg font-bold uppercase leading-tight text-texto hover:text-marca-claro line-clamp-2">{l.producto.nombre}</Link>
                    <p className="mt-1 font-mono text-xs text-suave">{formatCLP(l.precio)} c/u</p>
                    {l.faltaStock && (
                      <p className="mt-1 text-xs text-amber-400">
                        {l.producto.stockPorConfirmar ? 'Hay que consultar la disponibilidad: cotízalo por WhatsApp y quítalo del carro.' : l.tope === 0 ? 'Se agotó: quítalo del carro.' : l.tope < l.producto.stock ? `Máximo ${l.tope} por pedido: ajusta la cantidad.` : `Quedan ${l.producto.stock}: ajusta la cantidad.`}
                      </p>
                    )}
                    {!l.faltaStock && l.cantidad >= l.tope && l.tope < MAX_UNIDADES_POR_PRODUCTO && <p className="mt-1 text-xs text-suave">Máximo {l.tope} por pedido.</p>}
                    <div className="mt-3 flex items-center gap-2">
                      <button type="button" aria-label={`Una unidad menos de ${l.producto.nombre}`} onClick={() => cambiar(i, l.cantidad - 1)} className="rounded-md border border-white/15 p-2 hover:border-marca"><Minus size={14} /></button>
                      <span className="w-8 text-center font-mono"><span className="sr-only">Cantidad: </span>{l.cantidad}</span>
                      <button type="button" aria-label={`Una unidad más de ${l.producto.nombre}`} disabled={l.cantidad >= l.tope} onClick={() => cambiar(i, l.cantidad + 1)} className="rounded-md border border-white/15 p-2 hover:border-marca disabled:opacity-40"><Plus size={14} /></button>
                      <button type="button" onClick={() => cambiar(i, 0)} aria-label={`Quitar ${l.producto.nombre}`} className="ml-auto inline-flex items-center gap-1 text-xs text-suave hover:text-marca-claro"><Trash2 size={14} /> Quitar</button>
                    </div>
                  </div>
                  <p className="shrink-0 font-mono font-bold text-texto">{formatCLP(l.subtotal)}</p>
                </li>
              ))}
            </ul>
            <aside className="h-fit rounded-xl border border-marca/40 bg-superficie p-5 neon-border">
              <p className="flex justify-between text-sm text-suave">Subtotal <span className="font-mono font-bold text-texto">{formatCLP(subtotal)}</span></p>
              <AvisoDespacho className="mt-3" />
              <Link
                to="/checkout"
                aria-disabled={faltaStock}
                onClick={(e) => faltaStock && e.preventDefault()}
                className={`mt-5 flex w-full items-center justify-center gap-2 rounded-md bg-marca py-3 font-racing font-bold uppercase text-texto hover:bg-marca-oscuro ${faltaStock ? 'pointer-events-none opacity-50' : ''}`}
              >
                Continuar compra
              </Link>
              <button type="button" onClick={vaciar} className="mt-3 w-full text-center font-mono text-[11px] uppercase text-suave hover:text-texto">Vaciar carro</button>
            </aside>
          </div>
        )}
      </section>
    </PageLayout>
  );
};

/* ---------- Checkout ---------- */

const horas = (n: number) => `${n} ${n === 1 ? 'hora' : 'horas'}`;

export const CheckoutPage: React.FC = () => {
  const { lineas, subtotal } = useCarro();
  const navigate = useNavigate();
  const envio = useEnvio('checkout');
  const s = contenido();
  const opciones = useMemo(() => {
    const o: { tipo: FormaEntrega; nombre: string; detalle: string }[] = [];
    if (s.tienda.retiroEnLocal) o.push({ tipo: 'retiro', nombre: 'Retiro en el local', detalle: `${s.contacto.direccion} · sin costo, pagas ahora` });
    o.push({ tipo: 'despacho', nombre: 'Despacho a domicilio', detalle: 'Lo cotizamos y te enviamos el total antes de cobrar' });
    return o;
  }, [s]);
  const [tipo, setTipo] = useState<FormaEntrega>(opciones[0].tipo);
  // "Envío por pagar en destino": solo si la tienda lo ofrece
  const [porPagar, setPorPagar] = useState(false);
  const enDestino = tipo === 'despacho' && s.tienda.envioPorPagarEnDestino && porPagar;
  // Despacho sin "por pagar": el pedido se envía para cotizar, sin cobro
  const cotiza = tipo === 'despacho' && !enDestino;
  // "Necesito factura" (3.5A): sin marcarlo, el pedido lleva boleta
  const [pideFactura, setPideFactura] = useState(false);
  // El pedido ya está creado y el navegador va camino a Mercado Pago (puede tardar unos segundos)
  const [urlPago, setUrlPago] = useState('');
  const tituloEspera = useRef<HTMLHeadingElement>(null);
  // El botón de pagar está al final del formulario: sin esto, en el celular quedaría a la vista el pie de página
  useEffect(() => {
    if (!urlPago) return;
    window.scrollTo(0, 0);
    tituloEspera.current?.focus({ preventScroll: true });
  }, [urlPago]);
  const conProductos = ventaEnLinea() && lineas.length > 0;
  useEffect(() => {
    if (conProductos) iniciarPago(lineas);
    // Solo al abrir el checkout: cambiar las líneas después no es otro inicio
  }, [conProductos]);
  const total = subtotal;
  // Mensaje de error de un campo, enlazado al control con envio.campo(c) (aria-invalid + aria-describedby)
  const err = (c: string) => envio.campos[c] && <span id={envio.idError(c)} className="mt-1 block text-xs text-marca-claro">{envio.campos[c]}</span>;

  if (!ventaEnLinea()) return <PageLayout title="Checkout" noindex><SinVenta /></PageLayout>;
  if (urlPago) {
    return (
      <PageLayout title="Ir a pagar" noindex>
        <div className="max-w-3xl mx-auto px-4 py-24 text-center">
          <h1 ref={tituloEspera} tabIndex={-1} className={`${tituloPagina} focus:outline-none`}>Te estamos llevando a Mercado Pago</h1>
          <p role="status" className="mt-4 text-suave">Tu pedido quedó guardado. Si la página de pago no se abre sola, usa este botón.</p>
          <a href={urlPago} className="mt-8 inline-flex items-center gap-2 rounded-md bg-marca px-6 py-3 font-racing font-bold uppercase text-texto hover:bg-marca-oscuro">
            <CreditCard size={16} aria-hidden /> Ir a pagar
          </a>
        </div>
      </PageLayout>
    );
  }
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
      <section data-zona="checkout" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h1 className={tituloPagina}>Datos de la compra</h1>
        <form
          ref={envio.raiz}
          className="relative mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]"
          onSubmit={async (e) => {
            e.preventDefault();
            if (envio.enviando) return;
            const f = new FormData(e.currentTarget);
            const v = (k: string) => String(f.get(k) ?? '').trim();
            const trampa = leerTrampa(e.currentTarget);
            const r = await envio.enviar(async () => {
              // Los datos de factura se revisan antes de enviar con el mismo esquema que usa la API
              let factura: ReturnType<typeof datosFacturaSchema.parse> | undefined;
              if (pideFactura) {
                const datos = datosFacturaSchema.safeParse({ rut: v('fac-rut'), razonSocial: v('fac-razon'), giro: v('fac-giro'), direccion: v('fac-direccion'), comuna: v('fac-comuna'), region: v('fac-region') || undefined });
                if (!datos.success) {
                  const campos: Record<string, string> = {};
                  for (const i of datos.error.issues) campos[`factura.${i.path.join('.')}`] ??= i.message;
                  throw new ErrorApi('Revisa los datos de la factura.', 400, campos);
                }
                factura = datos.data;
              }
              return crearPedido({
                items: lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad })),
                cliente: { nombre: v('nombre'), email: v('email'), telefono: v('telefono'), ...(v('rut') ? { rut: v('rut') } : {}) },
                despacho:
                  tipo === 'retiro'
                    ? { tipo, ...(v('notas') ? { notas: v('notas') } : {}) }
                    : {
                        tipo,
                        direccion: v('direccion'),
                        comuna: v('comuna'),
                        region: v('region') as (typeof REGIONES_CHILE)[number],
                        ...(v('notas') ? { notas: v('notas') } : {}),
                        ...(enDestino ? { porPagarEnDestino: true } : {}),
                      },
                ...(factura ? { factura } : {}),
                ...(conversacionGuardada() ? { conAsistente: true } : {}),
                aceptaTerminos: f.get('terminos') === 'on',
                sitioWeb: trampa,
              } as Parameters<typeof crearPedido>[0]);
            });
            if (!r) return;
            if (r.urlPago) setUrlPago(r.urlPago);
            vaciarCarro();
            if (r.urlPago) window.location.assign(r.urlPago);
            else navigate(`/pedido/${r.numero}?t=${r.token}`);
          }}
        >
          <CampoTrampa />
          <div className="space-y-6">
            <fieldset className="grid gap-4 rounded-xl border border-white/10 bg-superficie p-5 sm:grid-cols-2">
              <legend className="px-1 font-racing text-xl font-bold uppercase text-texto">Tus datos</legend>
              <div className="sm:col-span-2"><label className="block text-xs text-neutral-400">Nombre y apellido<input name="nombre" required autoComplete="name" {...envio.campo('cliente.nombre')} className={`${input} mt-1`} /></label>{err('cliente.nombre')}</div>
              <div><label className="block text-xs text-neutral-400">Correo<input name="email" type="email" required autoComplete="email" {...envio.campo('cliente.email')} className={`${input} mt-1`} /></label>{err('cliente.email')}</div>
              <div><label className="block text-xs text-neutral-400">Teléfono<input name="telefono" type="tel" required autoComplete="tel" placeholder="+56 9 ..." {...envio.campo('cliente.telefono')} className={`${input} mt-1`} /></label>{err('cliente.telefono')}</div>
              <div><label className="block text-xs text-neutral-400">RUT (opcional, para la boleta)<input name="rut" placeholder="12.345.678-5" {...envio.campo('cliente.rut')} className={`${input} mt-1`} /></label>{err('cliente.rut')}</div>
            </fieldset>

            <fieldset className="rounded-xl border border-white/10 bg-superficie p-5">
              <legend className="px-1 font-racing text-xl font-bold uppercase text-texto">Documento</legend>
              <label className="flex items-start gap-2 text-sm text-neutral-300">
                <input type="checkbox" name="pideFactura" checked={pideFactura} onChange={(e) => setPideFactura(e.target.checked)} className="mt-0.5 accent-[var(--color-marca)]" />
                <span>Necesito factura <span className="text-suave">(si no, te enviamos boleta)</span></span>
              </label>
              {pideFactura && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div><label className="block text-xs text-neutral-400">RUT de la empresa<input name="fac-rut" required placeholder="76.123.456-0" autoComplete="off" {...envio.campo('factura.rut')} className={`${input} mt-1`} /></label>{err('factura.rut')}</div>
                  <div><label className="block text-xs text-neutral-400">Razón social<input name="fac-razon" required autoComplete="organization" maxLength={120} {...envio.campo('factura.razonSocial')} className={`${input} mt-1`} /></label>{err('factura.razonSocial')}</div>
                  <div className="sm:col-span-2"><label className="block text-xs text-neutral-400">Giro<input name="fac-giro" required maxLength={80} placeholder="Venta de repuestos" {...envio.campo('factura.giro')} className={`${input} mt-1`} /></label>{err('factura.giro')}</div>
                  <div className="sm:col-span-2"><label className="block text-xs text-neutral-400">Dirección de la empresa<input name="fac-direccion" required maxLength={120} {...envio.campo('factura.direccion')} className={`${input} mt-1`} /></label>{err('factura.direccion')}</div>
                  <div><label className="block text-xs text-neutral-400">Comuna<input name="fac-comuna" required maxLength={60} {...envio.campo('factura.comuna')} className={`${input} mt-1`} /></label>{err('factura.comuna')}</div>
                  <div>
                    <label className="block text-xs text-neutral-400">Región
                      <select name="fac-region" required defaultValue="" {...envio.campo('factura.region')} className={`${input} mt-1`}>
                        <option value="" disabled>Elige la región</option>
                        {REGIONES_CHILE.map((r) => <option key={r}>{r}</option>)}
                      </select>
                    </label>
                    {err('factura.region')}
                  </div>
                </div>
              )}
            </fieldset>

            <fieldset className="rounded-xl border border-white/10 bg-superficie p-5">
              <legend className="px-1 font-racing text-xl font-bold uppercase text-texto">Entrega</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {opciones.map((o) => (
                  <label key={o.tipo} className={`cursor-pointer rounded-lg border p-3 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-acento ${tipo === o.tipo ? 'border-marca bg-marca/10' : 'borde-campo'}`}>
                    <input type="radio" name="tipo" value={o.tipo} checked={tipo === o.tipo} onChange={() => setTipo(o.tipo)} className="sr-only" />
                    <span className="block font-bold text-texto">{o.nombre}</span>
                    <span className="block text-xs text-suave">{o.detalle}</span>
                  </label>
                ))}
              </div>
              {tipo === 'despacho' && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <p className="sm:col-span-2 rounded-md border border-marca/40 bg-marca/10 px-3 py-2 text-xs text-texto">
                    El despacho se cotiza: revisamos tu dirección y te enviamos por correo el costo del envío y el total, con el enlace para pagar. No te cobramos nada hasta que aceptes.
                  </p>
                  <div className="sm:col-span-2"><label className="block text-xs text-neutral-400">Dirección<input name="direccion" required autoComplete="street-address" placeholder="Calle, número, depto." {...envio.campo('despacho.direccion')} className={`${input} mt-1`} /></label>{err('despacho.direccion')}</div>
                  <div><label className="block text-xs text-neutral-400">Comuna<input name="comuna" required autoComplete="address-level2" {...envio.campo('despacho.comuna')} className={`${input} mt-1`} /></label>{err('despacho.comuna')}</div>
                  <div>
                    <label className="block text-xs text-neutral-400">Región
                      <select name="region" required defaultValue="" autoComplete="address-level1" {...envio.campo('despacho.region')} className={`${input} mt-1`}>
                        <option value="" disabled>Elige la región</option>
                        {REGIONES_CHILE.map((r) => <option key={r}>{r}</option>)}
                      </select>
                    </label>
                    {err('despacho.region')}
                  </div>
                  {s.tienda.envioPorPagarEnDestino && (
                    <div className="sm:col-span-2">
                      <label className="flex items-start gap-2 text-sm text-neutral-300">
                        <input type="checkbox" name="porPagarEnDestino" checked={porPagar} onChange={(e) => setPorPagar(e.target.checked)} {...envio.campo('despacho.porPagarEnDestino')} className="mt-0.5 accent-[var(--color-marca)]" />
                        <span>Prefiero pagar el envío al recibir (por pagar en destino). Pagas ahora solo los productos.</span>
                      </label>
                      {err('despacho.porPagarEnDestino')}
                    </div>
                  )}
                </div>
              )}
              <div className="mt-4">
                <label className="block text-xs text-neutral-400">Notas para la entrega (opcional)<textarea name="notas" rows={2} maxLength={300} {...envio.campo('despacho.notas')} className={`${input} mt-1`} /></label>
                {err('despacho.notas')}
              </div>
            </fieldset>
          </div>

          <aside className="h-fit space-y-3 rounded-xl border border-marca/40 bg-superficie p-5 neon-border">
            <ul className="space-y-2 text-sm">
              {lineas.map((l) => (
                <li key={l.productoId} className="flex justify-between gap-3"><span className="text-suave">{l.cantidad} × {l.producto.nombre}</span><span className="shrink-0 font-mono">{formatCLP(l.subtotal)}</span></li>
              ))}
            </ul>
            <p className="flex justify-between border-t border-white/10 pt-3 text-sm text-suave">Despacho <span className="font-mono text-texto">{tipo === 'retiro' ? 'Retiro sin costo' : enDestino ? 'Por pagar al recibir' : 'Por cotizar'}</span></p>
            <p className="flex justify-between font-racing text-xl font-bold uppercase text-texto">{cotiza ? 'Productos' : 'Total'} <span className="font-mono">{formatCLP(total)}</span></p>
            {cotiza && <p className="text-xs text-suave">Te enviamos el total con el despacho antes de cobrarte.</p>}
            <label className="flex items-start gap-2 text-xs text-neutral-300">
              <input type="checkbox" name="terminos" required {...envio.campo('aceptaTerminos')} className="mt-0.5 accent-[var(--color-marca)]" />
              <span>Acepto los <Link to="/terminos" target="_blank" className="underline">términos y condiciones<NuevaPestana /></Link> y la <Link to="/cambios-y-devoluciones" target="_blank" className="underline">política de cambios<NuevaPestana /></Link>.</span>
            </label>
            {err('aceptaTerminos')}
            {envio.error && <p role="alert" tabIndex={-1} data-error-general className="rounded-md border border-marca/50 bg-marca/10 px-3 py-2 text-sm text-marca-claro">{envio.error}</p>}
            {/* aria-disabled y no disabled: un botón deshabilitado suelta el foco y se pierde (WCAG 2.4.3) */}
            <button type="submit" aria-disabled={envio.enviando} className="flex w-full items-center justify-center gap-2 rounded-md bg-marca py-3.5 font-racing font-bold uppercase text-texto hover:bg-marca-oscuro aria-disabled:opacity-50">
              {cotiza ? (
                <><Truck size={16} aria-hidden /> {envio.enviando ? 'Enviando…' : 'Pedir cotización del despacho'}</>
              ) : (
                <><CreditCard size={16} aria-hidden /> {envio.enviando ? 'Preparando el pago…' : 'Pagar con Mercado Pago'}</>
              )}
            </button>
            <p className="text-center text-[11px] text-suave">
              {cotiza
                ? `No pagas nada todavía. Guardamos tus productos por ${horas(s.tienda.horasParaCotizar)} mientras cotizamos.`
                : `Pagas en Mercado Pago con tarjeta o saldo. Guardamos tus productos por ${horas(s.tienda.horasParaPagar)}.`}
            </p>
          </aside>
        </form>
      </section>
    </PageLayout>
  );
};

/* ---------- Estado del pedido ---------- */

const ICONO: Record<PedidoPublico['estado'], React.ElementType> = {
  'por-cotizar': Truck,
  'pendiente-pago': Clock,
  pagado: CheckCircle2,
  preparando: Package,
  despachado: Truck,
  entregado: CheckCircle2,
  cancelado: XCircle,
};

const textoDespacho = (p: PedidoPublico) =>
  p.despacho.tipo === 'retiro'
    ? 'Retiro en el local'
    : p.despachoPorPagar
      ? 'Por pagar al recibir'
      : p.estado === 'por-cotizar' || (p.estado === 'cancelado' && !p.cotizacion && p.despacho.tipo === 'despacho')
        ? 'Por cotizar'
        : p.costoDespacho
          ? formatCLP(p.costoDespacho)
          : 'Gratis';

/** "24 de diciembre a las 15:30": hasta cuándo se guardan los productos (puede ser otro día). */
const fechaYHora = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('es-CL', { day: 'numeric', month: 'long' })} a las ${d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
};

/** Mercado Pago devuelve al cliente con payment_id=null (el texto) cuando se fue sin pagar. */
const esIdPago = (id: string | null): id is string => !!id && id !== 'null' && /^[\w-]{1,40}$/.test(id);

export const PedidoPage: React.FC = () => {
  const { numero = '' } = useParams();
  const [q] = useSearchParams();
  const token = q.get('t') ?? '';
  const idPago = [q.get('payment_id'), q.get('collection_id')].find(esIdPago);
  const volvioRechazado = ['rejected', 'failure', 'null'].includes(q.get('status') ?? q.get('collection_status') ?? '');
  const [pedido, setPedido] = useState<PedidoPublico | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    // Si no se pudo confirmar el pago (Mercado Pago no responde, o el pago no es de este pedido) igual se muestra el
    // pedido con su estado: el aviso de Mercado Pago a la API lo pone al día después
    const cargar = idPago ? verificarPago(numero, token, idPago).catch(() => leerPedido(numero, token)) : leerPedido(numero, token);
    cargar
      .then((p) => {
        if (!vivo) return;
        setPedido(p);
        // Solo al volver de pagar: abrir después el enlace del correo no es otra compra
        if (idPago) compra(p);
      })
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

        {pedido.estado === 'por-cotizar' && (
          <div className="mt-6 rounded-xl border border-marca/40 bg-superficie p-5">
            <p className="text-sm text-texto">Estamos cotizando el despacho a tu dirección. Te enviaremos el costo del envío y el total a {pedido.cliente.email}, con el enlace para pagar.</p>
            <p className="mt-1 text-xs text-suave">Todavía no te cobramos nada.{pedido.venceEn ? ` Guardamos tus productos hasta el ${fechaYHora(pedido.venceEn)}.` : ''}</p>
          </div>
        )}
        {pedido.estado === 'pendiente-pago' && (
          <div className="mt-6 rounded-xl border border-marca/40 bg-superficie p-5">
            {volvioRechazado || pedido.pago.estado === 'rejected' ? (
              <p className="text-sm text-marca-claro">El pago no se completó. Puedes intentarlo de nuevo con otra tarjeta.</p>
            ) : (
              <p className="text-sm text-suave">Falta el pago. Si ya pagaste, puede tardar unos minutos en confirmarse.</p>
            )}
            {pedido.venceEn && <p className="mt-1 text-xs text-suave">Guardamos tus productos hasta el {fechaYHora(pedido.venceEn)}.</p>}
            {pedido.urlPago && (
              <a href={pedido.urlPago} className="mt-4 inline-flex items-center gap-2 rounded-md bg-marca px-6 py-3 font-racing font-bold uppercase text-texto hover:bg-marca-oscuro">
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
              <li key={l.productoId} className="flex justify-between gap-3"><span className="text-suave">{l.cantidad} × {l.nombre}{l.sku ? <span className="font-mono text-xs"> · SKU {l.sku}</span> : ''}</span><span className="shrink-0 font-mono">{formatCLP(l.subtotal)}</span></li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between gap-3 border-t border-white/10 pt-3 text-sm text-suave">
            Despacho{pedido.cotizacion ? ` (${pedido.cotizacion.forma})` : ''}
            <span className="shrink-0 font-mono text-texto">{textoDespacho(pedido)}</span>
          </p>
          {pedido.cotizacion?.nota && <p className="text-xs text-suave">{pedido.cotizacion.nota}</p>}
          <p className="flex justify-between font-racing text-xl font-bold uppercase text-texto">{pedido.estado === 'por-cotizar' ? 'Productos' : 'Total'} <span className="font-mono">{formatCLP(pedido.total)}</span></p>
          {pedido.pideFactura && <p className="mt-4 text-xs text-suave">Documento: factura a nombre de tu empresa.</p>}
          <p className="mt-4 text-xs text-suave">Entrega: {d.tipo === 'retiro' ? `retiro en ${contenido().contacto.direccion} (${txt('{{horario}}')})` : `${d.direccion}, ${d.comuna}${d.region ? `, ${d.region}` : ''}`}</p>
        </div>
        <p className="mt-6 text-sm text-suave">¿Dudas con tu pedido? <a href={whatsappLink(`Hola, tengo una consulta por mi pedido ${pedido.numero}`)} className="underline">Escríbenos por WhatsApp</a>.</p>
      </section>
    </PageLayout>
  );
};
