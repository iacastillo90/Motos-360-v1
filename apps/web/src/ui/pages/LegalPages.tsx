import React from 'react';
import { Link } from 'react-router-dom';
import type { SeccionLegal } from '@motos360/shared';
import { PageLayout } from '../components/templates/PageLayout';
import { SITE } from '../../config/site';
import { contenido, txt } from '../../data/sitio';

/**
 * Páginas legales. El texto se edita en el panel → Sitio → Páginas legales y puede usar
 * datos entre llaves dobles ({{email}}, {{direccion}}, {{envioGratis}}...).
 * El dueño debe revisarlas con su abogado o contador antes de publicar el sitio real.
 */

const Pagina: React.FC<{ titulo: string; descripcion: string; secciones: SeccionLegal[] }> = ({ titulo, descripcion, secciones }) => {
  const aviso = contenido().legales.aviso;
  return (
    <PageLayout title={titulo} description={descripcion}>
      <article className="mx-auto max-w-3xl space-y-8 px-4 py-14 sm:px-6">
        <header className="space-y-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-suave">{SITE.nombreCompleto}</p>
          <h1 className="font-racing text-4xl font-extrabold uppercase text-texto sm:text-5xl">{titulo}</h1>
          {aviso && (
            <p className="rounded-md border border-marca/30 bg-marca/10 px-4 py-3 text-sm text-neutral-200">{txt(aviso)}</p>
          )}
        </header>
        {secciones.map((s) => (
          <section key={s.titulo} className="space-y-2">
            <h2 className="font-racing text-2xl font-bold uppercase text-texto">{s.titulo}</h2>
            <div className="space-y-2 text-[15px] leading-relaxed text-neutral-300">
              {s.parrafos.map((p, i) => <p key={i} className="whitespace-pre-line">{txt(p)}</p>)}
            </div>
          </section>
        ))}
        <nav className="flex flex-wrap gap-4 border-t border-white/10 pt-6 font-mono text-xs uppercase tracking-wider" aria-label="Otras políticas">
          <Link to="/terminos" className="text-suave hover:text-marca">Términos y condiciones</Link>
          <Link to="/privacidad" className="text-suave hover:text-marca">Privacidad</Link>
          <Link to="/cambios-y-devoluciones" className="text-suave hover:text-marca">Cambios y devoluciones</Link>
        </nav>
      </article>
    </PageLayout>
  );
};

export const TerminosPage: React.FC = () => (
  <Pagina titulo="Términos y condiciones" descripcion="Condiciones de compra en Motos 360: precios, pagos, despacho, retiro y garantías." secciones={contenido().legales.terminos} />
);

export const PrivacidadPage: React.FC = () => (
  <Pagina titulo="Política de privacidad" descripcion="Cómo Motos 360 usa y protege los datos que dejas al cotizar, reservar o escribirnos." secciones={contenido().legales.privacidad} />
);

export const CambiosPage: React.FC = () => (
  <Pagina titulo="Cambios y devoluciones" descripcion="Cómo cambiar o devolver un producto comprado en Motos 360." secciones={contenido().legales.cambios} />
);
