import React, { ReactNode, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Navbar } from '../organisms/Navbar';
import { Footer } from '../organisms/Footer';
import { TopBars } from '../home/TopBars';
import { FloatingContact } from '../home/HomeSections';
import { Toast } from '../molecules/Toast';
import { WhatsAppSelector } from '../molecules/WhatsAppSelector';
import { Cookies } from '../molecules/Cookies';
import { usePageMeta, type PageMeta } from '../../hooks/usePageMeta';
import { pagina } from '../../../lib/analytics';

export interface PageLayoutProps extends PageMeta {
  children: ReactNode;
  className?: string;
}

/** Plantilla común de las páginas públicas: barras superiores, menú, footer y avisos. */
export const PageLayout: React.FC<PageLayoutProps> = ({ children, className = '', title, description, noindex }) => {
  usePageMeta({ title, description, noindex });
  // Página vista (solo con consentimiento). Después de usePageMeta, para que lleve el título nuevo
  const { pathname } = useLocation();
  useEffect(pagina, [pathname]);

  return (
    <div className={`min-h-screen bg-fondo text-texto flex flex-col selection:bg-marca selection:text-sobre-marca overflow-x-hidden ${className}`}>
      {/* Saltar al contenido (WCAG 2.4.1): primer elemento con Tab, solo se ve con el foco */}
      <a
        href="#contenido"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('contenido')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-marca focus:px-4 focus:py-2 focus:font-semibold focus:text-texto"
      >
        Saltar al contenido
      </a>
      <TopBars />
      <Navbar />

      {/* tabIndex -1: recibe el foco desde "Saltar al contenido" y al cambiar de página (Router) */}
      <main id="contenido" tabIndex={-1} className="flex-1 w-full min-w-0 focus:outline-none">{children}</main>

      <Footer />
      <FloatingContact />
      <WhatsAppSelector />
      <Toast />
      <Cookies />
    </div>
  );
};
