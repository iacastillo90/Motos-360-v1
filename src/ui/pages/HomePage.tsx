import React from 'react';
import { PageLayout } from '../components/templates/PageLayout';
import { HeroSection } from '../components/organisms/HeroSection';
import {
  BenefitsStrip, CategoryBento, WeeklyDeals, MotoShowroom,
  WholesaleSection, WhyMotos360, Testimonios, VisitUs,
} from '../components/home/HomeSections';

/**
 * Home en 9 secciones:
 * 1 hero · 2 beneficios · 3 bento de familias · 4 ofertas
 * 5 motos · 6 mayoristas · 7 por qué Motos 360 · 8 testimonios · 9 local
 */
export const HomePage: React.FC = () => {
  return (
    <PageLayout description="Motos 360 Importadora: motos nuevas, repuestos, lubricantes y accesorios con despacho a todo Chile. Venta al detalle y por mayor en Lira 683, Santiago Centro.">
      <HeroSection />
      <BenefitsStrip />
      <CategoryBento />
      <WeeklyDeals />
      <MotoShowroom />
      <WholesaleSection />
      <WhyMotos360 />
      <Testimonios />
      <VisitUs />
    </PageLayout>
  );
};
