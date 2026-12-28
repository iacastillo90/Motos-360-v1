import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { esVerano } from '../organisms/OlaVerano';

const CELESTE = '#22c3ee';
const NARANJO = '#ff6a1f';

/** Onda de neón, la misma luz de la ola del Hero. Adorno: no la leen los lectores de pantalla. */
const Onda: React.FC<{ color: string; className?: string }> = ({ color, className = '' }) => (
  <svg aria-hidden="true" viewBox="0 0 1200 40" preserveAspectRatio="none" className={`pointer-events-none block h-6 w-full sm:h-8 ${className}`}>
    {[[11, 0.12], [6, 0.22], [2.5, 1]].map(([grosor, opacidad]) => (
      <path
        key={grosor}
        d="M0 22 C100 4 200 4 300 20 S500 38 600 20 S800 4 900 20 S1100 36 1200 18"
        fill="none"
        stroke={color}
        strokeWidth={grosor}
        strokeOpacity={opacidad}
        vectorEffect="non-scaling-stroke"
      />
    ))}
  </svg>
);

const PASOS = [
  { titulo: 'Neumáticos', texto: 'Mira el dibujo y la presión antes de un viaje largo.', href: '/repuestos/neumaticos' },
  { titulo: 'Frenos', texto: 'Pastillas y discos para bajar cuestas con calma.', href: '/repuestos/frenos' },
  { titulo: 'Aceite', texto: 'Con calor, un aceite fresco cuida el motor.', href: '/lubricantes' },
  { titulo: 'Maletas y baúles', texto: 'Para llevar la toalla, la carpa o el asado.', href: '/accesorios/maletas' },
];

/** Franja de verano del inicio: sigue la luz de neón del Hero. Solo aparece en las fechas de `esVerano`. */
export const FranjaVerano: React.FC = () => {
  if (!esVerano(new Date())) return null;
  return (
    <section aria-labelledby="franja-verano" className="zona-oscura relative overflow-hidden bg-[#071019] text-texto">
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_45%_90%_at_8%_50%,rgba(255,106,31,0.2),transparent),radial-gradient(ellipse_45%_90%_at_95%_50%,rgba(34,195,238,0.2),transparent)]" />
      <Onda color={CELESTE} className="relative" />
      <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <p className="font-mono text-xs uppercase tracking-widest text-[#7fdcf5]">Verano en moto</p>
        <h2
          id="franja-verano"
          className="mt-2 font-racing text-3xl font-extrabold uppercase leading-none text-[#ffe9d2] sm:text-4xl lg:text-5xl"
          style={{ textShadow: `0 0 6px ${NARANJO}, 0 0 18px ${NARANJO}, 0 0 40px ${NARANJO}` }}
        >
          Deja tu moto lista para la ruta
        </h2>
        <ul className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {PASOS.map((p) => (
            <li key={p.href}>
              <Link
                to={p.href}
                className="group flex h-full flex-col rounded-xl border border-[#22c3ee]/40 bg-black/40 p-4 transition-all hover:border-[#22c3ee] hover:shadow-[0_0_22px_rgba(34,195,238,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7fdcf5] sm:p-5"
              >
                <span className="font-racing text-xl font-bold uppercase leading-tight">{p.titulo}</span>
                <span className="mt-1 mb-4 text-xs leading-relaxed text-neutral-300 sm:text-sm">{p.texto}</span>
                <span className="mt-auto inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#ff9a62] transition-all group-hover:gap-2.5">
                  Ver <ArrowRight size={13} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <Onda color={NARANJO} className="relative" />
    </section>
  );
};

/** Onda de neón que cierra el inicio justo antes del pie de página, también solo en verano. */
export const OndaVerano: React.FC = () =>
  esVerano(new Date()) ? (
    <div className="bg-[#0a0a0c] pt-4">
      <Onda color={CELESTE} />
    </div>
  ) : null;
