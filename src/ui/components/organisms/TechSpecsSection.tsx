import React from 'react';
import { RACING_METRICS } from '../../../core/domain/models/Metric';
import { FeatureItem } from '../molecules/FeatureItem';
import { Icon } from '../atoms/Icon';

export const TechSpecsSection: React.FC = () => {
  return (
    <section id="ingenieria" className="py-20 bg-[#140B06] border-t border-white/5 relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute right-0 top-1/3 w-96 h-96 bg-[#f05212]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Header */}
        <div className="max-w-3xl mb-16">
          <div className="flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-2">
            <span className="w-2 h-2 bg-[#f05212] rounded-xs" />
            <span>ARQUITECTURA DE COMPETICIÓN</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-white font-racing">
            INGENIERÍA PARA LA <span className="text-[#f05212]">MÁXIMA EXIGENCIA</span>
          </h2>
          <p className="text-sm sm:text-base text-[#8a8aa3] mt-3">
            Cada componente está diseñado para superar los márgenes de seguridad OEM y operar a regímenes continuos superiores a 14.000 RPM sin degradación.
          </p>
        </div>

        {/* 4 Performance Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
          {RACING_METRICS.map((metric) => (
            <div
              key={metric.id}
              className="p-5 bg-[#0f0f0f] border border-white/10 rounded-sm relative group hover:border-[#f05212]/40 transition-colors"
            >
              <span className="text-3xl sm:text-4xl font-extrabold font-racing text-white tabular-nums tracking-wide block">
                {metric.value}
              </span>
              <span className="text-sm font-bold font-racing uppercase text-[#ff6900] tracking-wider block mt-1">
                {metric.label}
              </span>
              <p className="text-xs text-[#8a8aa3] mt-1.5 leading-relaxed">
                {metric.context}
              </p>
            </div>
          ))}
        </div>

        {/* Core Technical Pillars Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <FeatureItem
            icon="battery"
            title="Descarga Instantánea AGM"
            description="Placas plomo-calcio de alta pureza con separadores de fibra de vidrio absorbente que entregan 180A CCA en milisegundos."
            badge="QUICK STARTER"
          />
          <FeatureItem
            icon="flame"
            title="Filtrado Sintético 10µm"
            description="Flujo de lubricante ininterrumpido a presión constante con válvula de alivio pre-calibrada en silicona fluorada."
            badge="ULTRA-FLOW"
          />
          <FeatureItem
            icon="layers"
            title="Retén X-Ring Cuádruple"
            description="Sellos de 4 labios de baja fricción que retienen grasa de litio sintética un 40% más tiempo y soportan 9.800 lbs."
            badge="GOLD ALLOY 525"
          />
          <FeatureItem
            icon="zap"
            title="Arco Eléctrico Láser"
            description="Punta de iridio de 0.6mm soldada por haz láser continuo que focaliza la chispa y asegura una combustión estequiométrica."
            badge="SOVKÓ 299V"
          />
        </div>

        {/* Dyno Bench Quote */}
        <div className="mt-12 p-6 bg-[#1d1d22] border-l-4 border-[#f05212] rounded-r-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Icon name="gauge" size={28} className="text-[#ff6900] shrink-0" />
            <div>
              <h4 className="text-base font-bold font-racing uppercase text-white">
                Verificación en Banco de Pruebas Dinamométrico
              </h4>
              <p className="text-xs text-[#8a8aa3]">
                Todas las partidas de producto se muestrean en banco con curvas de potencia de barrido completo antes de su embalaje.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-[#ff6900] font-semibold uppercase bg-[#0f0f0f] px-3 py-1.5 border border-white/10 shrink-0">
            CERTIFICACIÓN ISO 9001 / FIM
          </span>
        </div>
      </div>
    </section>
  );
};
