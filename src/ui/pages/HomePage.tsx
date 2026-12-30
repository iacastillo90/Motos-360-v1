import React from 'react';
import { PageLayout } from '../components/templates/PageLayout';
import { HeroSection } from '../components/organisms/HeroSection';
import { HeroVerano } from '../components/organisms/HeroVerano';
import { esVerano } from '../components/organisms/OlaVerano';
import { FranjaVerano, OndaVerano } from '../components/home/FranjaVerano';
import {
  BenefitsStrip, CategoryBento, WeeklyDeals, MotoShowroom,
  Testimonios, WhyMotos360, VisitUs,
} from '../components/home/HomeSections';

/**
 * Home en 8 secciones:
 * 1 hero · 2 beneficios · 3 bento de familias · 4 ofertas
 * 5 motos · 6 testimonios · 7 por qué Motos 360 · 8 local
 * En verano el hero es la playa que avanza con el scroll. También se suma una franja después de las familias y una onda de neón antes del pie.
 */
export const HomePage: React.FC = () => {
  const verano = esVerano(new Date());
  return (
    <PageLayout description="Motos 360 Importadora: motos nuevas, repuestos, lubricantes y accesorios con despacho a todo Chile. Venta al detalle en Lira 683, Santiago Centro." className={verano ? 'con-playa' : ''}>
      {verano ? <HeroVerano /> : <HeroSection />}
      <BenefitsStrip />
      <CategoryBento />
      <FranjaVerano />
      <WeeklyDeals />
      <MotoShowroom />
      <Testimonios />
      <WhyMotos360 />
      <VisitUs />
      <OndaVerano />
    </PageLayout>
  );
};
