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
    <section className="relative w-full min-h-[92vh] lg:min-h-screen flex items-center justify-center overflow-hidden bg-black">
      {/* Background Video Player - Sin capas oscuras pesadas para lucir el video */}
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

        {/* Capa sutil únicamente para contraste de texto sin apagar el video */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/20 to-transparent pointer-events-none" />
        
        {/* Desvanecimiento suave al fondo solo en la parte inferior para fusionar con la siguiente sección */}
        <div className="absolute bottom-0 left-0 right-0 h-36 bg-gradient-to-t from-[#0f0f0f] via-[#0f0f0f]/40 to-transparent pointer-events-none" />

        {/* Dynamic Electric Neon Glow Accent Tube Overlay at the top */}
        <div
          className="absolute top-0 left-0 right-0 h-[3px] bg-[#f05212] transition-opacity duration-150"
          style={{
            opacity: intensity,
            boxShadow: `0 0 25px rgba(240, 82, 18, ${intensity * 0.9}), 0 0 50px rgba(240, 82, 18, ${intensity * 0.5})`,
          }}
        />
      </div>

      {/* Main Content Container con mejor acomodo y legibilidad */}
      <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 flex flex-col justify-between w-full">
        <div className="max-w-3xl">
          {/* Engineering Subtitle Pill */}
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="inline-flex items-center gap-2.5 text-xs font-mono tracking-widest text-[#ff6900] uppercase mb-4 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/10 shadow-lg"
          >
            <span
              className="w-2 h-2 bg-[#f05212] rounded-full transition-opacity shadow-[0_0_8px_#f05212]"
              style={{ opacity: intensity }}
            />
            <span>COMPETICIÓN · CIRCUIT SPEC ENGINEERING</span>
            <span aria-hidden="true" className="text-white/40">·</span>
            <span className="text-neutral-300">HOMOLOGACIÓN FIM OPEN</span>
          </motion.div>

          {/* Main High-Impact Headline with Falling Letters Animation */}
          <motion.h1
            className="text-4xl sm:text-6xl lg:text-7xl font-extrabold uppercase tracking-tight text-white font-racing leading-[0.95] mb-6 drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]"
            variants={titleContainerVariants}
            initial="hidden"
            animate="visible"
          >
            {headlineLead.split(' ').map((word, wIdx) => (
              <span key={wIdx} className="inline-block whitespace-nowrap mr-3 sm:mr-4">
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
            transition={{ delay: 0.6 }}
            className="text-base sm:text-lg text-neutral-200 max-w-2xl leading-relaxed mb-8 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] font-medium"
          >
            Ingeniería de alta competición nacida en circuito. Baterías Quick Starter con descarga AGM instantánea, filtros de aceite sintéticos de flujo continuo, cadenas X-Ring de aleación cuádruple y bujías Sovkó de encendido láser.
          </motion.p>

          {/* Action CTAs */}
          <motion.div
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.75 }}
            className="flex flex-wrap items-center gap-4 mb-10"
          >
            <Button
              variant="primary"
              size="lg"
              neonGlow
              rightIcon={<Icon name="arrowRight" size={18} />}
              onClick={() => {
                triggerBurst();
                onExploreCatalog();
              }}
              className="font-racing uppercase tracking-wider text-lg px-8 py-4 shadow-[0_0_20px_rgba(240,82,18,0.5)] hover:shadow-[0_0_30px_rgba(240,82,18,0.8)]"
            >
              Explorar Catálogo Pista
            </Button>

            <Button
              variant="secondary"
              size="lg"
              leftIcon={<Icon name="wrench" size={18} />}
              onClick={onOpenCompatibility}
              className="font-racing uppercase tracking-wider text-lg px-6 py-4 bg-black/60 backdrop-blur-md border border-white/20 hover:border-[#ff6900]/60 shadow-lg text-white"
            >
              Consultar Mi Moto
            </Button>
          </motion.div>

          {/* Key Quick Racing Metrics Strip - Acomodado con estilo HUD traslúcido */}
          <motion.div
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.9 }}
            className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 sm:p-5 rounded-xl bg-black/45 backdrop-blur-md border border-white/15 shadow-2xl"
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

