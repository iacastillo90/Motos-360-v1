import React, { ReactNode } from 'react';
import { Navbar } from '../organisms/Navbar';
import { Footer } from '../organisms/Footer';
import { TopBars } from '../home/TopBars';
import { FloatingContact } from '../home/HomeSections';
import { Toast } from '../molecules/Toast';
import { WhatsAppSelector } from '../molecules/WhatsAppSelector';
import { usePageMeta, type PageMeta } from '../../hooks/usePageMeta';

export interface PageLayoutProps extends PageMeta {
  children: ReactNode;
  className?: string;
}

/** Plantilla común de las páginas públicas: barras superiores, menú, footer y avisos. */
export const PageLayout: React.FC<PageLayoutProps> = ({ children, className = '', title, description, noindex }) => {
  usePageMeta({ title, description, noindex });

  return (
    <div className={`min-h-screen bg-fondo text-texto flex flex-col selection:bg-marca selection:text-texto overflow-x-hidden ${className}`}>
      <TopBars />
      <Navbar />

      <main className="flex-1 w-full min-w-0">{children}</main>

      <Footer />
      <FloatingContact />
      <WhatsAppSelector />
      <Toast />
    </div>
  );
};
