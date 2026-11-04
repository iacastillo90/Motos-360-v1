import React from 'react';
import { Review, INITIAL_REVIEWS } from '../../../core/domain/models/Review';
import { ReviewCard } from '../molecules/ReviewCard';
import { Icon } from '../atoms/Icon';

export interface TestimonialsSectionProps {
  reviews?: Review[];
}

export const TestimonialsSection: React.FC<TestimonialsSectionProps> = ({
  reviews = INITIAL_REVIEWS,
}) => {
  return (
    <section id="testimonios" className="py-20 bg-[#0f0f0f] border-t border-white/5 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 text-xs font-mono text-[#f05212] uppercase tracking-widest mb-3">
            <span className="w-2 h-2 bg-[#f05212] rounded-xs" />
            <span>VALIDACIÓN EN CONDICIONES REALES</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-white font-racing">
            PROBADO POR <span className="text-[#f05212]">PILOTOS Y ESCUDERÍAS</span>
          </h2>
          <p className="text-sm sm:text-base text-[#8a8aa3] mt-3">
            Datos telemétricos medidos en circuito y bancos de potencia Dyno por mecánicos y corredores federados.
          </p>
        </div>

        {/* Reviews Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {reviews.map((rev) => (
            <ReviewCard key={rev.id} review={rev} />
          ))}
        </div>

        {/* Bottom Trust Metric Bar */}
        <div className="mt-14 p-6 bg-[#140B06] border border-white/10 rounded-sm grid grid-cols-2 sm:grid-cols-4 gap-6 text-center">
          <div>
            <span className="font-racing text-3xl font-bold text-white block tabular-nums">
              4.9<span className="text-[#f05212]">/5</span>
            </span>
            <span className="text-xs text-[#8a8aa3] font-mono uppercase">
              Satisfacción en Boxes
            </span>
          </div>
          <div>
            <span className="font-racing text-3xl font-bold text-white block tabular-nums">
              +480
            </span>
            <span className="text-xs text-[#8a8aa3] font-mono uppercase">
              Tandas Completadas
            </span>
          </div>
          <div>
            <span className="font-racing text-3xl font-bold text-white block tabular-nums">
              0
            </span>
            <span className="text-xs text-[#8a8aa3] font-mono uppercase">
              Roturas de Cadena en Carrera
            </span>
          </div>
          <div>
            <span className="font-racing text-3xl font-bold text-white block tabular-nums">
              100%
            </span>
            <span className="text-xs text-[#8a8aa3] font-mono uppercase">
              Garantía de Devolución
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
