import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../atoms/Button';
import { NeonText } from '../atoms/NeonText';
import { Icon } from '../atoms/Icon';
import { useNeonFlicker } from '../../../core/application/useNeonFlicker';
import { MotoFinder } from '../home/MotoFinder';
import { contenido, txt } from '../../../data/sitio';
import '../animaciones.css';

export interface HeroSectionProps {
  onExploreCatalog: () => void;
  onOpenCompatibility: () => void;
}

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

/** Estilo de entrada desde la izquierda (variables de animaciones.css). */
const entrada = (retraso: number, desde = -60, duracion = 0.6) =>
  ({ '--anim-retraso': `${retraso}s`, '--anim-desde': `${desde}px`, '--anim-duracion': `${duracion}s` }) as React.CSSProperties;

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExploreCatalog,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const navigate = useNavigate();
  const { neonRef, triggerBurst } = useNeonFlicker();
  // En celular el buscador va fuera del hero, justo debajo, para que el video se vea al abrir
  const esEscritorio = useEsEscritorio();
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
    <>
    <section className="relative w-full min-h-[70vh] sm:min-h-[80vh] lg:min-h-[calc(100vh-9rem)] flex items-center justify-center overflow-hidden bg-black">
      {/* Fondo: póster (imagen) y encima el video, que se carga después */}
      <div className="absolute inset-0 w-full h-full overflow-hidden">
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

        {/* Capa sutil para contraste de texto */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/20 to-transparent pointer-events-none" />

        {/* Desvanecimiento suave al fondo */}
        <div className="absolute bottom-0 left-0 right-0 h-24 sm:h-36 bg-gradient-to-t from-fondo via-fondo/40 to-transparent pointer-events-none" />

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

      {/* Contenido. En escritorio todo va en una columna angosta a la izquierda:
          título, buscador debajo y luego el texto con los botones. Así el centro
          queda libre para el texto "Motos 360" que aparece en el video. */}
      <div className="relative z-20 mx-auto w-full max-w-7xl lg:max-w-none px-4 sm:px-6 lg:px-6 xl:px-10 2xl:px-12 py-8 sm:py-12 lg:py-6 flex flex-col gap-5 sm:gap-6 lg:gap-4 min-h-[70vh] sm:min-h-[80vh] lg:min-h-[calc(100vh-9rem)] justify-between lg:justify-center">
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
        </div>

        {/* Buscador por moto (computador): a la izquierda, justo debajo del título.
            El HTML del build se dibuja en escritorio: "hidden lg:block" evita que en un celular
            se vea aquí (y salte) antes de que React lo mueva debajo del hero. */}
        {esEscritorio && (
          <div
            className={`${animar ? 'anim-entra-izq ' : ''}hidden lg:block w-full lg:max-w-[330px]`}
            style={animar ? entrada(0.5, -80, 0.7) : undefined}
          >
            <MotoFinder />
          </div>
        )}

        <div className="min-w-0 max-w-3xl lg:max-w-[330px]">
          {/* Concrete Proposition Text */}
          <p
            className={`${animar ? 'anim-entra-izq ' : ''}text-sm sm:text-base text-neutral-200 max-w-2xl leading-relaxed mb-4 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] font-medium text-xs sm:text-sm`}
            style={animar ? entrada(0.4) : undefined}
          >
            {txt(inicio.texto)}
          </p>

          {/* Action CTAs - Responsive wrapping */}
          <div
            className={`${animar ? 'anim-entra-izq ' : ''}flex flex-col sm:flex-row items-center gap-2 sm:gap-3`}
            style={animar ? entrada(0.55) : undefined}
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
          </div>
        </div>
      </div>

      {/* Pausar o reproducir el video de fondo (WCAG 2.2.2). Arriba a la derecha: abajo choca con
          los botones en celular y con el botón flotante de WhatsApp en computador. */}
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

    {/* Buscador por moto (celular): fuera del hero, justo debajo */}
    {!esEscritorio && (
      <section className="lg:hidden relative z-10 bg-fondo px-4 sm:px-6 pt-2 pb-6">
        <div className="anim-al-ver mx-auto w-full max-w-xl">
          <MotoFinder />
        </div>
      </section>
    )}
    </>
  );
};
