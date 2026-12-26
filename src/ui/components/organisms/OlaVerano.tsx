import React, { useEffect, useRef } from 'react';

// Cada cuántas vueltas del video (7,5 s) vuelve a pasar la ola: 3 = una pasada cada 22 s aprox.
const VUELTAS_ENTRE_PASADAS = 3;

/** Verano en Chile: del 21 de diciembre al 20 de marzo. Fuera de esas fechas la ola no aparece. */
export const esVerano = (fecha: Date) => {
  const dia = (fecha.getMonth() + 1) * 100 + fecha.getDate();
  return dia >= 1221 || dia <= 320;
};

/**
 * Saludo de verano del Hero: una ola que cruza sobre el video con "Hello Summer !!" y se va.
 * Va al compás del video para no tapar el "MOTOS 360" que aparece en él: parte con la vuelta del
 * video y se detiene si el video se pausa. Con "reducir movimiento" no se muestra.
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
    let t = 0;
    let vueltas = 0;
    let ultimoTiempo = 0;
    let empezo = false;

    const pasar = async () => {
      // Si el Hero ya no está a la vista, no se gasta en dibujar
      if (lienzo.getBoundingClientRect().bottom <= 0) return;
      const { dibujarOla, DURACION } = await import('./dibujoOla');
      const ctx = lienzo.getContext('2d');
      if (cancelado || !ctx) return;
      cancelAnimationFrame(cuadro);
      t = 0;
      let anterior: number | undefined;
      const dibujar = (ahora: number) => {
        // Tope de 0,1 s por cuadro: al volver de otra pestaña sigue donde iba, sin saltos
        if (anterior !== undefined && !video.paused) t += Math.min(0.1, (ahora - anterior) / 1000);
        anterior = ahora;
        const escala = Math.min(window.devicePixelRatio || 1, 2);
        const W = lienzo.clientWidth;
        const H = lienzo.clientHeight;
        const ancho = Math.round(W * escala);
        const alto = Math.round(H * escala);
        if (lienzo.width !== ancho || lienzo.height !== alto) {
          lienzo.width = ancho;
          lienzo.height = alto;
        }
        ctx.setTransform(escala, 0, 0, escala, 0, 0);
        dibujarOla(ctx, W, H, t);
        if (t < DURACION) cuadro = requestAnimationFrame(dibujar);
      };
      cuadro = requestAnimationFrame(dibujar);
    };

    const alPartir = () => {
      if (empezo) return;
      empezo = true;
      void pasar();
    };
    // El video se repite solo: se nota porque el tiempo vuelve hacia atrás
    const alAvanzar = () => {
      if (video.currentTime < ultimoTiempo - 1) {
        vueltas += 1;
        if (vueltas % VUELTAS_ENTRE_PASADAS === 0) void pasar();
      }
      ultimoTiempo = video.currentTime;
    };

    video.addEventListener('playing', alPartir);
    video.addEventListener('timeupdate', alAvanzar);
    if (!video.paused && video.readyState > 2) alPartir();
    return () => {
      cancelado = true;
      cancelAnimationFrame(cuadro);
      video.removeEventListener('playing', alPartir);
      video.removeEventListener('timeupdate', alAvanzar);
    };
  }, [videoRef]);

  return <canvas ref={lienzoRef} aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" />;
};
