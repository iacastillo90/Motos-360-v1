import React, { useRef, useState } from 'react';
import { motion, type Variants } from 'motion/react';
import { Button } from '../atoms/Button';
import { NeonText } from '../atoms/NeonText';
import { Icon } from '../atoms/Icon';
import { useNeonFlicker } from '../../../core/application/useNeonFlicker';

export interface HeroSectionProps {
  onExploreCatalog: () => void;
  onOpenCompatibility: () => void;
}

// Animation variants for cascading falling letters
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
    y: -90,
    scale: 1.3,
    filter: 'blur(6px)',
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: 'blur(0px)',
    transition: {
      type: 'spring',
      damping: 11,
      stiffness: 140,
      mass: 0.7,
    },
  },
};

const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 25 },
  visible: {
    opacity: 1,
    y: 0,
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

  const headlineLead = "MÁXIMO RENDIMIENTO PARA TU";
  const headlineHighlight = "MOTOR";

  return (
    <section className="relative w-full min-h-[70vh] sm:min-h-[80vh] lg:min-h-screen flex items-center justify-center overflow-hidden bg-black">
      {/* Background Video Player */}
      <div className="absolute inset-0 w-full h-full overflow-hidden">
        <video
          ref={videoRef}
          src="/assets/aistudio/Hero_d29e9add.mp4"
          autoPlay
          loop
          muted={isMuted}
          playsInline
          className="w-full h-full object-cover object-center scale-[1.01] brightness-105 contrast-105"
        />

        {/* Capa sutil para contraste de texto */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/20 to-transparent pointer-events-none" />

        {/* Desvanecimiento suave al fondo */}
        <div className="absolute bottom-0 left-0 right-0 h-24 sm:h-36 bg-gradient-to-t from-[#0f0f0f] via-[#0f0f0f]/40 to-transparent pointer-events-none" />

        {/* Dynamic Electric Neon Glow Accent Tube Overlay */}
        <div
          className="absolute top-0 left-0 right-0 h-[3px] bg-[#f05212] transition-opacity duration-150"
          style={{
            opacity: intensity,
            boxShadow: `0 0 25px rgba(240, 82, 18, ${intensity * 0.9}), 0 0 50px rgba(240, 82, 18, ${intensity * 0.5})`,
          }}
        />
      </div>

      {/* Main Content Container */}
      <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-24 flex flex-col w-full">
        <div className="max-w-3xl">
          {/* Engineering Subtitle Pill */}
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="inline-flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-mono tracking-widest text-[#ff6900] uppercase mb-3 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/10 shadow-lg"
          >
            <span
              className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-[#f05212] rounded-full transition-opacity shadow-[0_0_8px_#f05212]"
              style={{ opacity: intensity }}
            />
            <span className="hidden sm:inline">COMPETICIÓN · CIRCUIT SPEC ENGINEERING</span>
            <span className="sm:hidden">CIRCUIT SPEC</span>
            <span aria-hidden="true" className="text-white/40 mx-1">·</span>
            <span className="text-neutral-300 hidden sm:inline">HOMOLOGACIÓN FIM OPEN</span>
            <span className="sm:hidden">HOMOLOGADO</span>
          </motion.div>

          {/* Main High-Impact Headline */}
          <motion.h1
            className="text-2.5xl sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl font-extrabold uppercase tracking-tight text-white font-racing leading-tight sm:leading-[0.95] mb-4 sm:mb-6 drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]"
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
                    flicker
                    glow="intense"
                    className="inline-block"
                  >
                    {char}
                  </NeonText>
                </motion.span>
              ))}
            </span>
          </motion.h1>

          {/* Concrete Proposition Text */}
          <motion.p
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.4 }}
            className="text-sm sm:text-base text-neutral-200 max-w-2xl leading-relaxed mb-6 sm:mb-8 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] font-medium text-xs sm:text-sm"
          >
            Ingeniería de competición nacida en circuito. Baterías AGM, filtros de alto flujo, cadenas X-Ring y bujías láser.
          </motion.p>

          {/* Action CTAs - Responsive wrapping */}
          <motion.div
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.55 }}
            className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 mb-8 sm:mb-10"
          >
            <Button
              variant="primary"
              size="sm"
              neonGlow
              rightIcon={<Icon name="arrowRight" size={14} sm:size={16} />}
              onClick={() => {
                triggerBurst();
                onExploreCatalog();
              }}
              className="font-racing uppercase tracking-wider text-xs sm:text-sm px-6 sm:px-8 py-2.5 sm:py-3.5 w-full sm:w-auto shadow-[0_0_20px_rgba(240,82,18,0.5)] hover:shadow-[0_0_30px_rgba(240,82,18,0.8)]"
            >
              Explorar Pista
            </Button>

            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Icon name="wrench" size={14} sm:size={16} />}
              onClick={onOpenCompatibility}
              className="font-racing uppercase tracking-wider text-xs sm:text-sm px-4 sm:px-6 py-2.5 sm:py-3.5 bg-black/60 backdrop-blur-md border border-white/20 hover:border-[#ff6900]/60 shadow-lg text-white w-full sm:w-auto"
            >
              Mi Moto
            </Button>
          </motion.div>

          {/* Key Quick Racing Metrics Strip */}
          <motion.div
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.7 }}
            className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 sm:p-4 rounded-xl bg-black/45 backdrop-blur-md border border-white/15 shadow-2xl"
          >
            <div>
              <span className="block font-racing text-2xl sm:text-3xl font-bold text-white tabular-nums">
                180<span className="text-[#f05212] text-xl ml-0.5">A</span>
              </span>
              <span className="text-[11px] font-mono text-neutral-300 uppercase tracking-wider">
                Arranque CCA AGM
              </span>
            </div>

            <div>
              <span className="block font-racing text-2xl sm:text-3xl font-bold text-white tabular-nums">
                9.800<span className="text-[#f05212] text-xl ml-0.5">lbs</span>
              </span>
              <span className="text-[11px] font-mono text-neutral-300 uppercase tracking-wider">
                Tensión Cadena X-Ring
              </span>
            </div>

            <div>
              <span className="block font-racing text-2xl sm:text-3xl font-bold text-white tabular-nums">
                10<span className="text-[#f05212] text-xl ml-0.5">µm</span>
              </span>
              <span className="text-[11px] font-mono text-neutral-300 uppercase tracking-wider">
                Micras Micro-Fibra
              </span>
            </div>

            <div>
              <span className="block font-racing text-2xl sm:text-3xl font-bold text-white tabular-nums">
                0.6<span className="text-[#f05212] text-xl ml-0.5">mm</span>
              </span>
              <span className="text-[11px] font-mono text-neutral-300 uppercase tracking-wider">
                Láser Iridio Sovkó
              </span>
            </div>
          </motion.div>
        </div>

        {/* Empty spacer for layout balance if needed, or remove completely */}
      </div>
    </section>
  );
};

