import React, { useEffect, useRef, useState } from 'react';
import { motion, type Variants } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../atoms/Button';
import { NeonText } from '../atoms/NeonText';
import { Icon } from '../atoms/Icon';
import { useNeonFlicker } from '../../../core/application/useNeonFlicker';
import { MotoFinder } from '../home/MotoFinder';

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

// Bloques que entran desde la izquierda (buscador, texto y botones)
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

// true en pantallas de computador (lg, 1024 px o más). Sin matchMedia se asume computador.
const ESCRITORIO = '(min-width: 1024px)';
const useEsEscritorio = () => {
  const [es, setEs] = useState(() =>
    typeof window === 'undefined' || !window.matchMedia ? true : window.matchMedia(ESCRITORIO).matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(ESCRITORIO);
    const alCambiar = () => setEs(mq.matches);
    alCambiar();
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, []);
  return es;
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
  // En celular el buscador va fuera del hero, justo debajo, para que el video se vea al abrir
  const esEscritorio = useEsEscritorio();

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
    <>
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

      {/* Contenido. En escritorio todo va en una columna angosta a la izquierda:
          título, buscador debajo y luego el texto con los botones. Así el centro
          queda libre para el texto "Motos 360" que aparece en el video. */}
      <div className="relative z-20 mx-auto w-full max-w-7xl lg:max-w-none px-4 sm:px-6 lg:px-6 xl:px-10 2xl:px-12 py-8 sm:py-12 lg:py-6 flex flex-col gap-5 sm:gap-6 lg:gap-4 min-h-[70vh] sm:min-h-[80vh] lg:min-h-[calc(100vh-9rem)] justify-between lg:justify-center">
        <div className="min-w-0">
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
            {/* Un espacio real entre palabras: así el título se lee bien sin JavaScript y para los agentes */}
            {headlineLead.split(' ').map((word, wIdx) => (
              <React.Fragment key={wIdx}>
              <span className="inline-block whitespace-nowrap">
                {word.split('').map((char, cIdx) => (
                  <motion.span
                    key={cIdx}
                    variants={fallingLetterVariants}
                    className="inline-block drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
                  >
                    {char}
                  </motion.span>
                ))}
              </span>{' '}
              </React.Fragment>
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

        {/* Buscador por moto (computador): a la izquierda, justo debajo del título */}
        {esEscritorio && (
          <motion.div
            initial={{ opacity: 0, x: -80 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.5, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="w-full lg:max-w-[330px]"
          >
            <MotoFinder />
          </motion.div>
        )}

        <div className="min-w-0 max-w-3xl lg:max-w-[330px]">
          {/* Concrete Proposition Text */}
          <motion.p
            variants={slideLeftVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.4 }}
            className="text-sm sm:text-base text-neutral-200 max-w-2xl leading-relaxed mb-4 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] font-medium text-xs sm:text-sm"
          >
            Importamos motos 0 km, repuestos, lubricantes y accesorios. Precio de importador para el piloto y para tu taller, con despacho a todo Chile y retiro en Lira 683.
          </motion.p>

          {/* Action CTAs - Responsive wrapping */}
          <motion.div
            variants={slideLeftVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.55 }}
            className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3"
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
        </div>

      </div>
    </section>

    {/* Buscador por moto (celular): fuera del hero, justo debajo */}
    {!esEscritorio && (
      <section className="relative z-10 bg-fondo px-4 sm:px-6 pt-2 pb-6">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto w-full max-w-xl"
        >
          <MotoFinder />
        </motion.div>
      </section>
    )}
    </>
  );
};
