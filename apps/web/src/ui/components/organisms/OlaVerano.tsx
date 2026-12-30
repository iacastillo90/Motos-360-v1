import React, { useEffect, useRef } from 'react';

// Pausa sin ola entre una pasada y la siguiente
const PAUSA_MS = 3000;

/** Verano en Chile: del 21 de diciembre al 20 de marzo. Fuera de esas fechas no aparece la ola ni la franja de verano. */
export const esVerano = (fecha: Date) => {
  const dia = (fecha.getMonth() + 1) * 100 + fecha.getDate();
  return dia >= 1221 || dia <= 320;
};

/**
 * Saludo de verano del Hero: una ola entra sobre el video con "Hello Summer !!", lo deja a la vista
 * y se lo lleva (5 s). Descansa 3 s y vuelve a empezar, en bucle.
 * Se detiene si el video se pausa. Con "reducir movimiento" no se muestra.
 * Es un adorno: no recibe clics ni lo leen los lectores de pantalla.
 */
export const OlaVerano: React.FC<{ videoRef: React.RefObject<HTMLVideoElement | null> }> = ({ videoRef }) => {
  const lienzoRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    const lienzo = lienzoRef.current;
    if (!video || !lienzo || !esVerano(new Date())) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let cancelado = false;
    let cuadro = 0;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let empezo = false;

    const pasar = async () => {
      const { dibujarOla, DURACION } = await import('./dibujoOla');
      const ctx = lienzo.getContext('2d');
      if (cancelado || !ctx) return;
      const descansar = () => {
        espera = setTimeout(() => void pasar(), PAUSA_MS);
      };
      // Si el Hero ya no está a la vista, no se gasta en dibujar
      if (lienzo.getBoundingClientRect().bottom <= 0) return descansar();
      let t = 0;
      let anterior: number | undefined;
      const dibujar = (ahora: number) => {
        // Tope de 0,1 s por cuadro: al volver de otra pestaña sigue donde iba, sin saltos
        if (anterior !== undefined && !video.paused) t += Math.min(0.1, (ahora - anterior) / 1000);
        anterior = ahora;
        const escala = Math.min(window.devicePixelRatio || 1, 2);
        const W = lienzo.clientWidth;
        const H = lienzo.clientHeight;
        const altoHero = lienzo.parentElement?.clientHeight ?? H;
        const ancho = Math.round(W * escala);
        const alto = Math.round(H * escala);
        if (lienzo.width !== ancho || lienzo.height !== alto) {
          lienzo.width = ancho;
          lienzo.height = alto;
        }
        // El lienzo cubre solo la mitad de abajo del Hero; el dibujo usa las medidas del Hero entero
        ctx.setTransform(escala, 0, 0, escala, 0, (H - altoHero) * escala);
        dibujarOla(ctx, W, altoHero, t);
        if (t < DURACION) cuadro = requestAnimationFrame(dibujar);
        else descansar();
      };
      cuadro = requestAnimationFrame(dibujar);
    };

    const alPartir = () => {
      if (empezo) return;
      empezo = true;
      void pasar();
    };
    video.addEventListener('playing', alPartir);
    if (!video.paused && video.readyState > 2) alPartir();
    return () => {
      cancelado = true;
      cancelAnimationFrame(cuadro);
      clearTimeout(espera);
      video.removeEventListener('playing', alPartir);
    };
  }, [videoRef]);

  return <canvas ref={lienzoRef} aria-hidden="true" className="absolute inset-x-0 bottom-0 w-full h-1/2 pointer-events-none" />;
};
