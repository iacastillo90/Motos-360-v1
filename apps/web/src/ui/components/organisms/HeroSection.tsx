import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NeonText } from '../atoms/NeonText';
import { Icon } from '../atoms/Icon';
import { Button } from '../atoms/Button';
import { OlaVerano } from './OlaVerano';
import { useNeonFlicker } from '../../../core/application/useNeonFlicker';
import { contenido, txt } from '../../../data/sitio';
import '../animaciones.css';

// Póster del video: es el elemento más grande del inicio en celular (LCP). Va como <img> con
// prioridad alta y en AVIF/WebP, con una versión de 828 px para celular. Si el dueño cambia
// hero-poster.jpg (1280×720) o hero.mp4, hay que regenerar las variantes de public/video/:
//   hero-poster-{828,1280}.{avif,webp} y hero-poster-828.jpg con sharp (ancho 828 y 1280;
//   AVIF calidad 50, WebP 72, JPG mozjpeg 74), y el video de celular con:
//   ffmpeg -i hero.mp4 -an -vf scale=640:-2 -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p -movflags +faststart hero-movil.mp4
const POSTER = '/video/hero-poster';
const VIDEO_ESCRITORIO = '/video/hero.mp4';
// 640×360 (≈ 350 kB): en celular el video completo de 1,5 MB no se nota más nítido
const VIDEO_CELULAR = '/video/hero-movil.mp4';
const CELULAR = '(max-width: 767px)';

// El build (scripts/prerender.mjs) y las pruebas dibujan la tienda en jsdom: ahí no se anima
// nada ni se carga el video, para que el HTML guardado quede en su estado final.
const enJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
// Si se abrió el inicio y llegó dibujado en el build, el título ya está a la vista: al montar React
// no se vuelve a animar (se vería desaparecer y entrar de nuevo). Sí se anima al llegar al inicio
// navegando dentro del sitio, o en desarrollo.
const inicioYaDibujado =
  typeof document !== 'undefined' &&
  window.location.pathname === '/' &&
  (document.getElementById('root')?.childElementCount ?? 0) > 0;
let animarAlMontar = !inicioYaDibujado && !enJsdom;

const coincide = (q: string) => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches;

/** Estilo de entrada desde la izquierda (variables de animaciones.css). */
const entrada = (retraso: number, desde = -60, duracion = 0.6) =>
  ({ '--anim-retraso': `${retraso}s`, '--anim-desde': `${desde}px`, '--anim-duracion': `${duracion}s` }) as React.CSSProperties;

export const HeroSection: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { neonRef } = useNeonFlicker();
  const [animar] = useState(() => animarAlMontar);
  const [reproduciendo, setReproduciendo] = useState(false);
  // El video se muestra encima del póster recién cuando tiene un cuadro para dibujar
  const [videoVisible, setVideoVisible] = useState(false);

  useEffect(() => {
    if (!enJsdom) animarAlMontar = true;
  }, []);

  const reproducir = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (!v.getAttribute('src')) v.src = coincide(CELULAR) ? VIDEO_CELULAR : VIDEO_ESCRITORIO;
    const p = v.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }, []);

  // El video no compite con el póster (LCP): se pide recién después de que la página terminó de
  // cargar y el navegador está libre. Con "reducir movimiento" o "ahorro de datos" no parte solo:
  // queda el póster y el botón para reproducirlo.
  useEffect(() => {
    if (enJsdom) return;
    const ahorroDatos = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (coincide('(prefers-reduced-motion: reduce)') || ahorroDatos) return;

    let cancelado = false;
    let idle: number | undefined;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const iniciar = () => {
      if (!cancelado) reproducir();
    };
    const trasCargar = () => {
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(iniciar, { timeout: 3000 });
      else espera = setTimeout(iniciar, 500);
    };
    if (document.readyState === 'complete') trasCargar();
    else window.addEventListener('load', trasCargar, { once: true });
    return () => {
      cancelado = true;
      window.removeEventListener('load', trasCargar);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      if (espera) clearTimeout(espera);
    };
  }, [reproducir]);

  const alternarVideo = () => {
    const v = videoRef.current;
    if (!v) return;
    if (reproduciendo) v.pause();
    else reproducir();
  };

  // Textos del hero: panel → Sitio → Inicio
  const inicio = contenido().inicio;
  const headlineLead = inicio.titulo.toUpperCase();
  const headlineHighlight = inicio.destacado;

  // Letras del título. Solo se separan letra por letra cuando hay animación de entrada;
  // si no, van las palabras enteras (así queda el HTML del build).
  let indiceLetra = 0;
  const letras = (palabra: string, envolver: (c: string) => React.ReactNode = (c) => c) =>
    animar
      ? palabra.split('').map((char, cIdx) => (
          <span
            key={cIdx}
            className="anim-letra inline-block"
            style={{ '--i': indiceLetra++ } as React.CSSProperties}
          >
            {envolver(char)}
          </span>
        ))
      : envolver(palabra);

  return (
    <section data-zona="inicio-portada" className="zona-oscura relative w-full min-h-[70vh] sm:min-h-[80vh] lg:min-h-[calc(100vh-9rem)] flex items-center justify-center overflow-hidden bg-black">
      {/* Fondo: póster (imagen) y encima el video, que se carga después */}
      <div className="absolute inset-0 w-full h-full overflow-hidden">
        {/* En celular el video ocupa solo la parte de abajo, al doble del ancho de la pantalla: así el
            letrero "MOTOS 360" (46 % del cuadro) cabe entero. Arriba se funde con el negro, bajo el título. */}
        <div className="video-hero absolute inset-x-0 bottom-0 h-full overflow-hidden">
        <picture>
          <source media={CELULAR} type="image/avif" srcSet={`${POSTER}-828.avif`} />
          <source media={CELULAR} type="image/webp" srcSet={`${POSTER}-828.webp`} />
          <source media={CELULAR} type="image/jpeg" srcSet={`${POSTER}-828.jpg`} />
          <source type="image/avif" srcSet={`${POSTER}-1280.avif`} />
          <source type="image/webp" srcSet={`${POSTER}-1280.webp`} />
          <img
            src={`${POSTER}.jpg`}
            alt=""
            width={1280}
            height={720}
            fetchPriority="high"
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01] brightness-105 contrast-105"
          />
        </picture>
        <video
          ref={videoRef}
          preload="none"
          loop
          muted
          playsInline
          aria-hidden="true"
          tabIndex={-1}
          onPlaying={() => {
            setVideoVisible(true);
            setReproduciendo(true);
          }}
          onPause={() => setReproduciendo(false)}
          className={`absolute inset-0 w-full h-full object-cover object-center scale-[1.01] brightness-105 contrast-105 transition-opacity duration-500 ${videoVisible ? 'opacity-100' : 'opacity-0'}`}
        />
        </div>

        {/* Capa sutil para contraste de texto */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/20 to-transparent pointer-events-none" />

        {/* Desvanecimiento suave al fondo */}
        <div className="absolute bottom-0 left-0 right-0 h-24 sm:h-36 bg-gradient-to-t from-fondo via-fondo/40 to-transparent pointer-events-none" />

        {/* Saludo de verano: una ola que pasa sobre el video y se va */}
        <OlaVerano videoRef={videoRef} />

        {/* Tubo neón superior: parpadea con CSS (anim-neon) */}
        <div
          ref={neonRef}
          className="anim-neon absolute top-0 left-0 right-0 h-[3px] bg-marca"
          style={{
            boxShadow:
              '0 0 25px color-mix(in srgb, var(--color-marca) 90%, transparent), 0 0 50px color-mix(in srgb, var(--color-marca) 50%, transparent)',
          }}
        />
      </div>

      {/* Contenido: la etiqueta, el título y dos botones, a la izquierda. Así el centro queda libre
          para el texto "Motos 360" que aparece en el video. En escritorio el título va arriba: el
          margen superior lo deja a la misma altura que tenía cuando el buscador iba debajo. */}
      <div className="relative z-20 mx-auto w-full max-w-7xl lg:max-w-none px-4 sm:px-6 lg:px-6 xl:px-10 2xl:px-12 py-8 sm:py-12 lg:pb-6 lg:pt-[max(1.5rem,calc(50vh-25.7rem))] flex flex-col gap-5 sm:gap-6 lg:gap-4 min-h-[70vh] sm:min-h-[80vh] lg:min-h-[calc(100vh-9rem)] justify-start">
        <div className="min-w-0">
          {/* Engineering Subtitle Pill */}
          <div
            className={`${animar ? 'anim-entra-izq ' : ''}inline-flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-mono tracking-widest text-marca-claro uppercase mb-3 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/10 shadow-lg`}
            style={animar ? entrada(0, -40, 0.5) : undefined}
          >
            <span
              ref={neonRef}
              className="anim-neon w-1.5 h-1.5 sm:w-2 sm:h-2 bg-marca rounded-full shadow-[0_0_8px_var(--color-marca)]"
            />
            <span className="truncate max-w-[calc(100vw-7.5rem)] sm:max-w-none">{txt(inicio.etiqueta).toUpperCase()}</span>
          </div>

          {/* Main High-Impact Headline */}
          <h1 className="text-4xl sm:text-5xl lg:text-5xl xl:text-6xl font-extrabold uppercase tracking-tight text-texto font-racing leading-tight sm:leading-[0.95] mb-0 drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]">
            {/* Un espacio real entre palabras: así el título se lee bien sin JavaScript y para los agentes */}
            {headlineLead.split(' ').map((word, wIdx) => (
              <React.Fragment key={wIdx}>
                <span className="inline-block whitespace-nowrap drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                  {letras(word)}
                </span>{' '}
              </React.Fragment>
            ))}
            <span className="inline-block whitespace-nowrap">
              {letras(headlineHighlight, (t) => (
                <NeonText as="span" glow="intense" className="inline-block">
                  {t}
                </NeonText>
              ))}
            </span>
          </h1>

          <div className={`${animar ? 'anim-entra-izq ' : ''}mt-4 lg:mt-5 flex gap-2.5 sm:gap-3`} style={animar ? entrada(0.6, -40, 0.5) : undefined}>
            <Button to="/motos" className="max-sm:px-4">Ver motos</Button>
            <Button to="/repuestos" variant="secondary" className="max-sm:px-4 !bg-black/60 backdrop-blur-sm">Buscar repuesto</Button>
          </div>
        </div>
      </div>

      {/* Pausar o reproducir el video de fondo (WCAG 2.2.2). Arriba a la derecha: abajo choca con
          el botón flotante de WhatsApp en computador. */}
      <button
        type="button"
        onClick={alternarVideo}
        aria-pressed={!reproduciendo}
        aria-label="Pausar video de fondo"
        title={reproduciendo ? 'Pausar video' : 'Reproducir video'}
        className="absolute top-3 right-3 sm:top-5 sm:right-5 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/50 text-texto backdrop-blur-md transition-colors hover:bg-black/70 hover:border-white/40"
      >
        <Icon name={reproduciendo ? 'pause' : 'play'} size={16} />
      </button>
    </section>
  );
};
