import React from 'react';

export interface LandingTemplateProps {
  navbar: React.ReactNode;
  hero: React.ReactNode;
  techSpecs: React.ReactNode;
  productGrid: React.ReactNode;
  catalog: React.ReactNode;
  testimonials: React.ReactNode;
  footer: React.ReactNode;
  modalsAndDrawers?: React.ReactNode;
}

export const LandingTemplate: React.FC<LandingTemplateProps> = ({
  navbar,
  hero,
  techSpecs,
  productGrid,
  catalog,
  testimonials,
  footer,
  modalsAndDrawers,
}) => {
  return (
    <div className="min-h-screen bg-[#0f0f0f] text-white flex flex-col selection:bg-[#f05212] selection:text-white">
      {/* Top Navbar */}
      {navbar}

      {/* Main Page Flow */}
      <main className="flex-1 w-full">
        {hero}
        {techSpecs}
        {productGrid}
        {catalog}
        {testimonials}
      </main>

      {/* Corporate Footer */}
      {footer}

      {/* Overlay Portals / Modals & Cart */}
      {modalsAndDrawers}
    </div>
  );
};
