import React, { useEffect, useRef, useState } from 'react';
import { motion, type Variants } from 'motion/react';
import { NeonText } from '../atoms/NeonText';
import { Icon } from '../atoms/Icon';
import { Button } from '../atoms/Button';
import { OlaVerano } from './OlaVerano';
import { useNeonFlicker } from '../../../core/application/useNeonFlicker';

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

export const HeroSection: React.FC = () => {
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

  const headlineLead = "TODO PARA TU MOTO, EN";
  const headlineHighlight = "360°";

  return (
    <section className="zona-oscura relative w-full min-h-[70vh] sm:min-h-[80vh] lg:min-h-[calc(100vh-9rem)] flex items-center justify-center overflow-hidden bg-black">
      {/* Background Video Player */}
      <div className="absolute inset-0 w-full h-full overflow-hidden">
        {/* En celular el video ocupa solo la parte de abajo, al doble del ancho de la pantalla: así el
            letrero "MOTOS 360" (46 % del cuadro) cabe entero. Arriba se funde con el negro, bajo el título. */}
        <div className="video-hero absolute inset-x-0 bottom-0 h-full overflow-hidden">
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
        </div>

        {/* Capa sutil para contraste de texto */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/20 to-transparent pointer-events-none" />

        {/* Desvanecimiento suave al fondo */}
        <div className="absolute bottom-0 left-0 right-0 h-24 sm:h-36 bg-gradient-to-t from-fondo via-fondo/40 to-transparent pointer-events-none" />

        {/* Saludo de verano: una ola que pasa sobre el video y se va */}
        <OlaVerano videoRef={videoRef} />

        {/* Dynamic Electric Neon Glow Accent Tube Overlay */}
        <div
          className="absolute top-0 left-0 right-0 h-[3px] bg-marca transition-opacity duration-150"
          style={{
            opacity: intensity,
            boxShadow: `0 0 25px color-mix(in srgb, var(--color-marca) ${Math.round(intensity * 90)}%, transparent), 0 0 50px color-mix(in srgb, var(--color-marca) ${Math.round(intensity * 50)}%, transparent)`,
          }}
        />
      </div>

      {/* Contenido: la etiqueta, el título y dos botones, a la izquierda. Así el centro queda libre
          para el texto "Motos 360" que aparece en el video. En escritorio el título va arriba: el
          margen superior lo deja a la misma altura que tenía cuando el buscador iba debajo. */}
      <div className="relative z-20 mx-auto w-full max-w-7xl lg:max-w-none px-4 sm:px-6 lg:px-6 xl:px-10 2xl:px-12 py-8 sm:py-12 lg:pb-6 lg:pt-[max(1.5rem,calc(50vh-26.45rem))] flex flex-col gap-5 sm:gap-6 lg:gap-4 min-h-[70vh] sm:min-h-[80vh] lg:min-h-[calc(100vh-9rem)] justify-start">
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
            <span>IMPORTADORA DIRECTA · SANTIAGO</span>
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

          <motion.div
            className="mt-4 lg:mt-5 flex gap-2.5 sm:gap-3"
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.6, ease: 'easeOut' }}
          >
            <Button to="/motos" className="max-sm:px-4">Ver motos</Button>
            <Button to="/repuestos" variant="secondary" className="max-sm:px-4 !bg-black/60 backdrop-blur-sm">Buscar repuesto</Button>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
