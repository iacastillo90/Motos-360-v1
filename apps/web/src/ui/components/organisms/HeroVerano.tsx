import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../atoms/Icon';
import { Button } from '../atoms/Button';
import { MOTOS } from '../../../data/catalogo';
import { contenido } from '../../../data/sitio';
import type { Moto } from '../../../data/types';
import { iniciarPlaya } from './motorPlaya';
import './playa.css';

const VERTICAL = '(max-aspect-ratio: 1/1)';
const pesos = (n: number) => `$${n.toLocaleString('es-CL')}`;
const coincide = (q: string) => !!window.matchMedia?.(q).matches;

/** Conchitas de cada oferta: [foto, x, y, tamaño, desde dónde llega, giro] */
type Concha = [number, string, string, number, number, number];

/** Las motos que trae cada ola. El nombre y el precio salen del catálogo, con los cambios del panel. */
const OFERTAS: { id: string; foto: string; medida: [number, number]; arena: string; titulo: string; detalle: string; conchas: Concha[] }[] = [
  {
    id: 'motorrad-ttx250', foto: 'ttx250', medida: [784, 329], arena: 'TTX', titulo: 'Mira lo que trajo la ola', detalle: 'precio lista cada una',
    conchas: [[1, '3%', '74%', 74, -30, 20], [2, '40%', '78%', 96, 90, -18], [3, '-6%', '68%', 52, -50, 40], [4, '26%', '86%', 44, 60, 8], [2, '14%', '86%', 50, -40, 150]],
  },
  {
    id: 'motorrad-r150-negra', foto: 'r150', medida: [705, 421], arena: 'R150', titulo: 'Otra ola, otra moto', detalle: 'precio lista',
    conchas: [[2, '50%', '76%', 88, -60, 24], [4, '97%', '70%', 60, 70, -30], [1, '88%', '84%', 82, 50, 60], [3, '60%', '88%', 46, -30, 0]],
  },
  {
    id: 'motorrad-ttx150-azul', foto: 'ttx150', medida: [758, 475], arena: 'TTX', titulo: '¿Y si te vas a la costa?', detalle: 'precio lista',
    conchas: [[3, '0%', '80%', 66, -60, -20], [1, '42%', '80%', 84, 80, 100], [2, '20%', '88%', 58, -20, -60], [4, '32%', '84%', 42, 60, 30]],
  },
];

const Precio: React.FC<{ moto: Moto }> = ({ moto }) => (moto.precio > 0 ? <div className="precio">{pesos(moto.precio)}</div> : null);

/**
 * Hero de verano: una playa que avanza con el scroll. Parte con el video "Bienvenido, verano"; cada
 * ola deja una moto con su precio, la R250 surfea la ola grande y termina en la playa al atardecer.
 * Con "reducir movimiento", ahorro de datos o un navegador sin `overflow: clip`, las escenas quedan
 * quietas, una debajo de otra.
 */
export const HeroVerano: React.FC = () => {
  const playaRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [quieta, setQuieta] = useState(false);
  const [reproduciendo, setReproduciendo] = useState(false);

  // El título del panel (Sitio → Inicio) queda para buscadores y lectores de pantalla
  const inicio = contenido().inicio;

  const ofertas = OFERTAS.flatMap((o) => {
    const moto = MOTOS.find((m) => m.id === o.id);
    return moto ? [{ ...o, moto }] : [];
  });
  const r250 = MOTOS.find((m) => m.id === 'motorrad-r250-azul');
  const escenas = ofertas.map((o) => o.id).join();

  useEffect(() => {
    if (/jsdom/i.test(navigator.userAgent) || !playaRef.current) return;
    const ahorroDatos = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (coincide('(prefers-reduced-motion: reduce)') || ahorroDatos || !window.CSS?.supports?.('overflow-x', 'clip')) {
      setQuieta(true);
      return;
    }
    return iniciarPlaya(playaRef.current);
  }, [escenas]);

  const reproducir = () => {
    const v = videoRef.current;
    if (!v) return;
    if (!v.getAttribute('src')) v.src = coincide(VERTICAL) ? '/verano/portada-vertical.mp4' : '/verano/portada.mp4';
    v.play()?.catch(() => {});
  };

  // El video se pide después de que cargó la página, para no competir con la foto de portada
  useEffect(() => {
    if (/jsdom/i.test(navigator.userAgent) || quieta || coincide('(prefers-reduced-motion: reduce)')) return;
    if (document.readyState === 'complete') { reproducir(); return; }
    window.addEventListener('load', reproducir, { once: true });
    return () => window.removeEventListener('load', reproducir);
  }, [quieta]);

  const saltar = () => {
    const playa = playaRef.current;
    if (playa) window.scrollTo({ top: playa.getBoundingClientRect().bottom + window.scrollY, behavior: 'instant' });
  };

  return (
    <section ref={playaRef} data-zona="inicio-portada" data-quieta={quieta || undefined} aria-label="Verano en Motos 360" className="playa">
      <h1 className="sr-only">{inicio.titulo} {inicio.destacado}</h1>
      <div className="playa__pantalla">
        <div className="zona-oscura escena portada viva">
          <div className="portada__cuadro">
            <picture>
              <source media={VERTICAL} type="image/avif" srcSet="/verano/portada-vertical.avif" />
              <source media={VERTICAL} type="image/webp" srcSet="/verano/portada-vertical.webp" />
              <source type="image/avif" srcSet="/verano/portada.avif" />
              <img src="/verano/portada.webp" alt="Bienvenido, verano: moto R250 azul, casco, baúl, batería y aceite frente a la playa" fetchPriority="high" />
            </picture>
            <video
              ref={videoRef}
              preload="none"
              loop
              muted
              playsInline
              aria-hidden="true"
              tabIndex={-1}
              onPlaying={() => setReproduciendo(true)}
              onPause={() => setReproduciendo(false)}
            />
            <div className="portada__pie">
              <div className="portada__botones">
                <Button to="/motos" className="max-sm:px-4">Ver motos</Button>
                <Button to="/repuestos" variant="secondary" className="max-sm:px-4 !bg-black/60 backdrop-blur-sm">Buscar repuesto</Button>
              </div>
              <div className="baja" aria-hidden="true">Baja, que viene la ola</div>
            </div>
            <button
              type="button"
              className="playa__control playa__pausa"
              aria-pressed={!reproduciendo}
              aria-label="Pausar video de fondo"
              title={reproduciendo ? 'Pausar video' : 'Reproducir video'}
              onClick={() => (reproduciendo ? videoRef.current?.pause() : reproducir())}
            >
              <Icon name={reproduciendo ? 'pause' : 'play'} size={16} />
            </button>
          </div>
        </div>

        {ofertas.map(({ moto, ...o }, i) => (
          <div key={o.id} className={`escena oferta${i % 2 ? ' alreves' : ''}`}>
            <div className="escrito" aria-hidden="true">{o.arena}</div>
            <div className="oferta__caja">
              {o.conchas.map(([n, x, y, tam, dx, giro], j) => (
                <i key={j} className="concha" aria-hidden="true" style={{ '--x': x, '--y': y, '--t': `${tam}px`, '--dx': `${dx}px`, '--g': `${giro}deg` } as React.CSSProperties}>
                  <img src={`/verano/concha-${n}.webp`} alt="" loading="lazy" />
                </i>
              ))}
              <div className="producto">
                <div className="apoyo"><img src={`/verano/${o.foto}.webp`} width={o.medida[0]} height={o.medida[1]} alt={moto.nombre} /></div>
              </div>
              <div className="dato">
                <p className="titulo">{o.titulo}</p>
                <p>{moto.nombre}{moto.precio > 0 && `, ${o.detalle}`}</p>
                <Precio moto={moto} />
                <Button to={`/motos/${o.id}`} className="boton">Quiero verla</Button>
              </div>
            </div>
          </div>
        ))}

        <div className="escena surf" data-largo="2.7">
          <canvas role="img" aria-label="La R250 azul surfeando una ola grande" />
          <p className="titulo">¡Agárrate, viene la grande!</p>
        </div>

        <div className="escena final">
          {r250 && <img className="moto" src="/verano/r250.webp" width={798} height={465} alt={r250.nombre} />}
          <div className="final__texto">
            <p className="titulo">Ahora sí, a la playa</p>
            {r250 && r250.precio > 0 && <><p>{r250.nombre}, precio lista</p><b>{pesos(r250.precio)}</b></>}
            <Button to="/motos" className="boton">Ver las {MOTOS.length} motos</Button>
          </div>
        </div>

        <div className="palma" aria-hidden="true"><img src="/verano/palma.webp" alt="" /></div>
        <div className="palma izq" aria-hidden="true"><img src="/verano/palma.webp" alt="" /></div>
        <canvas className="playa__ola" aria-hidden="true" />
        <button type="button" className="playa__control playa__saltar" onClick={saltar}>Saltar animación</button>
      </div>
    </section>
  );
};
