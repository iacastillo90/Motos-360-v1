import React from 'react';
import { Link } from 'react-router-dom';
import { PageLayout } from '../components/templates/PageLayout';
import { CONTACTO, SITE, formatCLP } from '../../config/site';

/**
 * Páginas legales (BORRADOR DE DEMO).
 * Están redactadas como base razonable para una tienda en Chile, pero el dueño debe revisarlas
 * con su abogado o contador antes de publicar el sitio real: razón social, RUT y plazos son CONFIRMAR.
 */

const Aviso = () => (
  <p className="rounded-md border border-marca/30 bg-marca/10 px-4 py-3 text-sm text-neutral-200">
    Borrador para la demostración. Antes de publicar el sitio, el dueño debe completar su razón social y RUT, y revisar este texto con su asesor legal.
  </p>
);

const Seccion: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <section className="space-y-2">
    <h2 className="font-racing text-2xl font-bold uppercase text-texto">{titulo}</h2>
    <div className="space-y-2 text-[15px] leading-relaxed text-neutral-300">{children}</div>
  </section>
);

const Pagina: React.FC<{ titulo: string; descripcion: string; children: React.ReactNode }> = ({ titulo, descripcion, children }) => (
  <PageLayout title={titulo} description={descripcion}>
    <article className="mx-auto max-w-3xl space-y-8 px-4 py-14 sm:px-6">
      <header className="space-y-3">
        <p className="font-mono text-[11px] uppercase tracking-wider text-suave">{SITE.nombreCompleto}</p>
        <h1 className="font-racing text-4xl font-extrabold uppercase text-texto sm:text-5xl">{titulo}</h1>
        <Aviso />
      </header>
      {children}
      <nav className="flex flex-wrap gap-4 border-t border-white/10 pt-6 font-mono text-xs uppercase tracking-wider" aria-label="Otras políticas">
        <Link to="/terminos" className="text-suave hover:text-marca">Términos y condiciones</Link>
        <Link to="/privacidad" className="text-suave hover:text-marca">Privacidad</Link>
        <Link to="/cambios-y-devoluciones" className="text-suave hover:text-marca">Cambios y devoluciones</Link>
      </nav>
    </article>
  </PageLayout>
);

export const TerminosPage: React.FC = () => (
  <Pagina titulo="Términos y condiciones" descripcion="Condiciones de compra en la tienda en línea de Motos 360: precios, pagos, despacho, retiro y garantías.">
    <Seccion titulo="Quiénes venden">
      <p>
        El sitio pertenece a {SITE.nombreCompleto}, con local en {CONTACTO.direccion}, {CONTACTO.region}. Puedes escribirnos a {CONTACTO.email} o al WhatsApp {CONTACTO.whatsappTexto}.
      </p>
    </Seccion>
    <Seccion titulo="Precios y stock">
      <p>Los precios están en pesos chilenos e incluyen IVA. El precio que vale es el que ves al confirmar el pedido.</p>
      <p>El stock se actualiza con cada venta. Si un producto se agota después de tu compra, te avisamos y te ofrecemos cambiarlo o devolverte el dinero completo.</p>
    </Seccion>
    <Seccion titulo="Medios de pago">
      <p>Aceptamos Webpay Plus, Mercado Pago y transferencia bancaria. Con transferencia, el pedido se prepara cuando el pago queda acreditado.</p>
    </Seccion>
    <Seccion titulo="Despacho y retiro">
      <p>
        Puedes retirar gratis en el local o pedir despacho a todo Chile. El costo depende de la región y se muestra antes de pagar. En la Región Metropolitana el despacho es gratis sobre {formatCLP(SITE.envioGratisMinimo)}.
      </p>
      <p>Las motos 0 km se entregan en el local, con su documentación al día.</p>
    </Seccion>
    <Seccion titulo="Garantía legal">
      <p>
        Todos los productos nuevos tienen la garantía legal de seis meses que establece la Ley 19.496 sobre Protección de los Derechos de los Consumidores. Si un producto falla, puedes elegir cambiarlo, repararlo o recibir la devolución de lo pagado.
      </p>
    </Seccion>
  </Pagina>
);

export const PrivacidadPage: React.FC = () => (
  <Pagina titulo="Política de privacidad" descripcion="Cómo Motos 360 usa y protege los datos que dejas al comprar, cotizar o crear tu cuenta.">
    <Seccion titulo="Qué datos pedimos">
      <p>Nombre, correo, teléfono y, si pides despacho, la dirección de entrega. Los usamos solo para procesar tu pedido, responder tus cotizaciones y avisarte del estado de tu compra.</p>
    </Seccion>
    <Seccion titulo="Con quién los compartimos">
      <p>Con la empresa de despacho y con el medio de pago que elijas, solo lo necesario para completar la compra. No vendemos ni arrendamos tus datos.</p>
    </Seccion>
    <Seccion titulo="Correos de ofertas">
      <p>Solo te enviamos ofertas si lo aceptas expresamente. Cada correo trae un enlace para darte de baja.</p>
    </Seccion>
    <Seccion titulo="Tus derechos">
      <p>
        Puedes pedir acceder, corregir o eliminar tus datos escribiendo a {CONTACTO.email}, según la Ley 19.628 y la Ley 21.719 sobre protección de datos personales.
      </p>
    </Seccion>
  </Pagina>
);

export const CambiosPage: React.FC = () => (
  <Pagina titulo="Cambios y devoluciones" descripcion="Cómo cambiar o devolver un producto comprado en Motos 360.">
    <Seccion titulo="Derecho a retracto">
      <p>
        En compras por el sitio tienes 10 días desde que recibes el producto para arrepentirte, siempre que esté sin uso, con su embalaje y etiquetas. Te devolvemos lo pagado por el mismo medio de pago.
      </p>
    </Seccion>
    <Seccion titulo="Productos con falla">
      <p>Si un producto falla dentro de los seis meses de garantía legal, tráelo al local o escríbenos y coordinamos el cambio, la reparación o la devolución.</p>
    </Seccion>
    <Seccion titulo="Excepciones">
      <p>Por seguridad e higiene, no se aceptan devoluciones de cascos usados ni de lubricantes abiertos, salvo que tengan una falla de fábrica.</p>
    </Seccion>
    <Seccion titulo="Cómo pedirlo">
      <p>Escríbenos a {CONTACTO.email} o al WhatsApp {CONTACTO.whatsappTexto} con tu número de pedido.</p>
    </Seccion>
  </Pagina>
);
