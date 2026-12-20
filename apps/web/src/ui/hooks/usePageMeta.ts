import { useEffect } from 'react';
import { CONTACTO, SITE } from '../../config/site';

/** Ambiente de pruebas (VITE_AMBIENTE=staging al compilar): ninguna página se indexa. Ver docs/STAGING.md. */
const STAGING = import.meta.env.VITE_AMBIENTE?.trim().toLowerCase() === 'staging';

/** Título y descripción por defecto. Es una función: el nombre y la dirección llegan de la API al abrir el sitio. */
export const metaDefault = () => ({
  title: `${SITE.nombreCompleto} — Motos, repuestos y accesorios`,
  description: `Importadora de motos, repuestos, lubricantes y accesorios. Venta al detalle y por mayor. ${CONTACTO.direccion}.`,
});

export interface PageMeta {
  /** Título de la página, sin la marca: se agrega " | Motos 360" */
  title?: string;
  /** Descripción para buscadores, idealmente de 120 a 160 caracteres */
  description?: string;
  /** Páginas privadas o de error: no indexar */
  noindex?: boolean;
}

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/** Recorta un texto a ~155 caracteres sin cortar palabras. */
export const resumen = (texto: string, max = 155) => {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  if (limpio.length <= max) return limpio;
  return `${limpio.slice(0, max).replace(/\s+\S*$/, '')}…`;
};

/** Actualiza el título, la descripción y las etiquetas Open Graph de la página. */
export function usePageMeta({ title, description, noindex = false }: PageMeta) {
  useEffect(() => {
    const base = metaDefault();
    const fullTitle = title ? `${title} | ${SITE.nombre}` : base.title;
    const desc = description ? resumen(description) : base.description;
    document.title = fullTitle;
    setMeta('name', 'description', desc);
    setMeta('property', 'og:title', fullTitle);
    setMeta('property', 'og:description', desc);
    setMeta('name', 'robots', noindex || STAGING ? 'noindex, nofollow' : 'index, follow');
  }, [title, description, noindex]);
}
