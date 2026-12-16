import React, { useRef, useState } from 'react';
import { motion, type Variants } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../atoms/Button';
import { NeonText } from '../atoms/NeonText';
import { Icon } from '../atoms/Icon';
import { useNeonFlicker } from '../../../core/application/useNeonFlicker';
import { MotoFinder } from '../home/MotoFinder';
import { MOTOS as MOTOS_DATA } from '../../../data/catalogo';
import { CIFRAS } from '../../../data/contenido';

export interface HeroSectionProps {
  onExploreCatalog: () => void;
  onOpenCompatibility: () => void;
}

// Letras del título: entran desde la izquierda, una tras otra
const titleContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.035,
      delayChildren: 0.15,
    },
  },
};

const fallingLetterVariants: Variants = {
  hidden: {
    opacity: 0,
    x: -48,
    filter: 'blur(6px)',
  },
  visible: {
    opacity: 1,
    x: 0,
    filter: 'blur(0px)',
    transition: {
      type: 'spring',
      damping: 16,
      stiffness: 170,
      mass: 0.6,
    },
  },
};

// Bloques que entran desde la izquierda (texto, botones y cifras)
const slideLeftVariants: Variants = {
  hidden: { opacity: 0, x: -60 },
  visible: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.6,
      ease: [0.16, 1, 0.3, 1],
    },
  },
};

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExploreCatalog,
  onOpenCompatibility,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const navigate = useNavigate();
  const [isMuted, setIsMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const { intensity, triggerBurst } = useNeonFlicker({ baseIntervalMs: 4000 });

  const toggleSound = () => {
    if (videoRef.current) {
      videoRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  const togglePlayback = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const restartVideo = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play();
      setIsPlaying(true);
      triggerBurst();
    }
  };

  const headlineLead = "TODO PARA TU MOTO, EN";
  const headlineHighlight = "360°";

  return (
    <section className="relative w-full min-h-[70vh] sm:min-h-[80vh] lg:min-h-[calc(100vh-9rem)] flex items-center justify-center overflow-hidden bg-black">
      {/* Background Video Player */}
      <div className="absolute inset-0 w-full h-full overflow-hidden">
        <video
          ref={videoRef}
          src="/video/hero.mp4"
          poster="/video/hero-poster.jpg"
          autoPlay
          loop
          muted={isMuted}
          playsInline
          className="w-full h-full object-cover object-center scale-[1.01] brightness-105 contrast-105"
        />

        {/* Capa sutil para contraste de texto */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/20 to-transparent pointer-events-none" />

        {/* Desvanecimiento suave al fondo */}
        <div className="absolute bottom-0 left-0 right-0 h-24 sm:h-36 bg-gradient-to-t from-fondo via-fondo/40 to-transparent pointer-events-none" />

        {/* Dynamic Electric Neon Glow Accent Tube Overlay */}
        <div
          className="absolute top-0 left-0 right-0 h-[3px] bg-marca transition-opacity duration-150"
          style={{
            opacity: intensity,
            boxShadow: `0 0 25px color-mix(in srgb, var(--color-marca) ${Math.round(intensity * 90)}%, transparent), 0 0 50px color-mix(in srgb, var(--color-marca) ${Math.round(intensity * 50)}%, transparent)`,
          }}
        />
      </div>

      {/* Contenido. En escritorio se reparte en las esquinas: título arriba a la
          izquierda, texto y cifras abajo a la izquierda, buscador abajo a la derecha.
          Así el centro queda libre para el texto "Motos 360" que aparece en el video. */}
      <div className="relative z-20 mx-auto w-full max-w-7xl lg:max-w-none px-4 sm:px-6 lg:px-6 xl:px-10 2xl:px-12 py-10 sm:py-14 lg:py-8 grid gap-5 sm:gap-6 lg:gap-x-10 lg:gap-y-6 lg:grid-cols-[minmax(0,1fr)_310px] 2xl:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr_auto] lg:min-h-[calc(100vh-9rem)] items-center">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1 lg:self-start">
          {/* Engineering Subtitle Pill */}
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="inline-flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-mono tracking-widest text-marca-claro uppercase mb-3 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/10 shadow-lg"
          >
            <span
              className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-marca rounded-full transition-opacity shadow-[0_0_8px_var(--color-marca)]"
              style={{ opacity: intensity }}
            />
            <span className="hidden sm:inline">IMPORTADORA DIRECTA · SANTIAGO</span>
            <span className="sm:hidden">IMPORTADORA</span>
            <span aria-hidden="true" className="text-texto/40 mx-1">·</span>
            <span className="text-neutral-300 hidden sm:inline">DETALLE Y MAYORISTA</span>
            <span className="sm:hidden">DETALLE · MAYOR</span>
          </motion.div>

          {/* Main High-Impact Headline */}
          <motion.h1
            className="text-4xl sm:text-5xl lg:text-5xl xl:text-6xl font-extrabold uppercase tracking-tight text-texto font-racing leading-tight sm:leading-[0.95] mb-0 drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]"
            variants={titleContainerVariants}
            initial="hidden"
            animate="visible"
          >
            {headlineLead.split(' ').map((word, wIdx) => (
              <span key={wIdx} className="inline-block whitespace-nowrap mr-1.5 sm:mr-2 md:mr-3">
                {word.split('').map((char, cIdx) => (
                  <motion.span
                    key={cIdx}
                    variants={fallingLetterVariants}
                    className="inline-block drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
                  >
                    {char}
                  </motion.span>
                ))}
              </span>
            ))}
            <span className="inline-block whitespace-nowrap">
              {headlineHighlight.split('').map((char, cIdx) => (
                <motion.span
                  key={cIdx}
                  variants={fallingLetterVariants}
                  className="inline-block"
                >
                  <NeonText
                    as="span"
                    glow="intense"
                    className="inline-block"
                  >
                    {char}
                  </NeonText>
                </motion.span>
              ))}
            </span>
          </motion.h1>
        </div>

        <div className="min-w-0 max-w-3xl lg:max-w-2xl lg:col-start-1 lg:row-start-3 lg:self-end">
          {/* Concrete Proposition Text */}
          <motion.p
            variants={slideLeftVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.4 }}
            className="text-sm sm:text-base text-neutral-200 max-w-2xl leading-relaxed mb-5 sm:mb-6 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] font-medium text-xs sm:text-sm"
          >
            Importamos motos 0 km, repuestos, lubricantes y accesorios. Precio de importador para el piloto y para tu taller, con despacho a todo Chile y retiro en Lira 683.
          </motion.p>

          {/* Action CTAs - Responsive wrapping */}
          <motion.div
            variants={slideLeftVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.55 }}
            className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 mb-6 sm:mb-8 lg:mb-6"
          >
            <Button
              variant="primary"
              size="md"
              rightIcon={<Icon name="arrowRight" size={14} />}
              onClick={() => {
                triggerBurst();
                onExploreCatalog();
              }}
              className="w-full sm:w-auto"
            >
              Ver Catálogo
            </Button>

            <Button
              variant="secondary"
              size="md"
              leftIcon={<Icon name="wrench" size={14} />}
              onClick={() => navigate('/mayoristas')}
              className="w-full sm:w-auto backdrop-blur-md"
            >
              Soy Mayorista
            </Button>
          </motion.div>

          {/* Key Quick Racing Metrics Strip */}
          <motion.div
            variants={slideLeftVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.7 }}
            className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 sm:p-4 rounded-xl bg-black/45 backdrop-blur-md border border-white/15 shadow-2xl"
          >
            <div>
              <span className="block font-racing text-2xl sm:text-3xl font-bold text-texto tabular-nums">
                {CIFRAS.repuestosEnStock}
              </span>
              <span className="text-[11px] font-mono text-neutral-300 uppercase tracking-wider">
                Repuestos en stock
              </span>
            </div>
            <div>
              <span className="block font-racing text-2xl sm:text-3xl font-bold text-texto tabular-nums">
                {MOTOS_DATA.length}
              </span>
              <span className="text-[11px] font-mono text-neutral-300 uppercase tracking-wider">
                Modelos 0 km
              </span>
            </div>
            <div>
              <span className="block font-racing text-2xl sm:text-3xl font-bold text-texto tabular-nums">
                {CIFRAS.despacho.replace(' h', '')}<span className="text-marca text-xl ml-0.5">h</span>
              </span>
              <span className="text-[11px] font-mono text-neutral-300 uppercase tracking-wider">
                Despacho a todo Chile
              </span>
            </div>
            <div>
              <span className="block font-racing text-2xl sm:text-3xl font-bold text-texto tabular-nums">
                {CIFRAS.garantiaMeses}<span className="text-marca text-xl ml-0.5">meses</span>
              </span>
              <span className="text-[11px] font-mono text-neutral-300 uppercase tracking-wider">
                Garantía
              </span>
            </div>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, x: 80 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.5, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="w-full lg:col-start-2 lg:row-start-1 lg:row-span-3 lg:self-end lg:justify-self-end lg:mb-16"
        >
          <MotoFinder />
        </motion.div>
      </div>
    </section>
  );
};

