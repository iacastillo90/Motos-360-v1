/*
 * Motor de la playa del Hero: convierte el scroll en la animación. Adaptado del archivo que entregó
 * el dueño ("Playa al hacer scroll"). Una ola tapa la pantalla entre una escena y la siguiente.
 * Todo se calcula desde la posición del scroll: al subir, la animación retrocede.
 */

const OLAS = 8;
const SURF = 38;
/** En qué momento tapa la primera ola y cuánto dura cada escena, en pantallas de scroll. */
const PRIMERA = 0.8;
const CADA = 1.75;
const FINAL = 2.1;

const limite = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (v: number) => { const x = limite(v); return x * x * (3 - 2 * x); };
const lista = (f: HTMLImageElement | undefined): f is HTMLImageElement => !!f?.complete && f.naturalWidth > 0;

/** Pone en marcha la animación dentro de `playa` y devuelve la función que la detiene. */
export function iniciarPlaya(playa: HTMLElement): () => void {
  const pantalla = playa.querySelector<HTMLElement>('.playa__pantalla')!;
  const lienzo = playa.querySelector<HTMLCanvasElement>('.playa__ola')!;
  const lienzoSurf = playa.querySelector<HTMLCanvasElement>('.surf canvas')!;
  const c = lienzo.getContext('2d');
  const s = lienzoSurf.getContext('2d');
  if (!c || !s) return () => {};

  const escenas = [...playa.querySelectorAll<HTMLElement>('.escena')];
  const palmas = [...playa.querySelectorAll<HTMLElement>('.palma')];
  const video = playa.querySelector('video');
  const largos = escenas.map((e) => Number(e.dataset.largo) || CADA);
  const tapadas = [PRIMERA];
  for (let i = 1; i < escenas.length - 1; i++) tapadas.push(tapadas[i - 1] + largos[i]);

  let W = 0;
  let H = 0;
  let vertical = false;
  let t = 0;
  let cuadroPedido = 0;
  let videoPausado = false;
  let olas: HTMLImageElement[] = [];
  let surf: HTMLImageElement[] = [];
  let juego = '';

  const cargar = (nombre: string, n: number) =>
    Array.from({ length: n }, (_, i) => {
      const f = new Image();
      f.onload = mover;
      f.src = `/verano/${nombre}-${String(i).padStart(2, '0')}${juego}.webp`;
      return f;
    });

  function medir() {
    const d = Math.min(window.devicePixelRatio || 1, 1.5);
    W = pantalla.clientWidth;
    H = pantalla.clientHeight;
    if (!W || !H) return;
    vertical = W / H < 1;
    playa.dataset.forma = vertical ? 'vertical' : 'horizontal';
    // Medidas de la pantalla para los estilos: 1 % del ancho y del alto
    playa.style.setProperty('--cw', `${W / 100}px`);
    playa.style.setProperty('--ch', `${H / 100}px`);
    playa.style.height = `${(tapadas[tapadas.length - 1] + FINAL) * H}px`;
    for (const [l, ctx] of [[lienzo, c!], [lienzoSurf, s!]] as const) {
      l.width = Math.round(W * d);
      l.height = Math.round(H * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
    }
    // En celular se usan las fotos livianas
    const nuevo = W < 700 ? '-m' : '';
    if (!olas.length || nuevo !== juego) {
      juego = nuevo;
      olas = cargar('ola', OLAS);
      surf = [];
    }
    mover();
  }

  function dibujarOla(m: number, i: number) {
    const u = t - m;
    if (u < -0.72 || u > 0.7) return;
    const frente = u < 0 ? suave((u + 0.72) / 0.68) : 1 - suave((u - 0.05) / 0.62);
    const f = olas[Math.round(limite(u < 0 ? ((u + 0.72) / 0.72) * 7 : 7 - (u / 0.7) * 3, 0, OLAS - 1))];
    if (frente <= 0 || !lista(f)) return;
    const forma = f.naturalWidth / f.naturalHeight;
    let h = H * 1.75;
    let w = h * forma;
    if (w < W * 1.06) { w = W * 1.06; h = w / forma; }
    const x = (W - w) / 2 + Math.sin(t * 2.2 + i) * (w - W) * 0.12;
    c!.save();
    if (i % 2) { c!.translate(W, 0); c!.scale(-1, 1); }
    c!.drawImage(f, x, -h * 0.86 + frente * (h * 0.86 - 1), w, h);
    c!.restore();
  }

  /** La moto avanza sobre la ola grande con el scroll. */
  function surfear(v: number) {
    const u = limite(v);
    const f = surf[Math.round(u * (SURF - 1))];
    if (!lista(f)) return;
    const { naturalWidth: fw, naturalHeight: fh } = f;
    if (!vertical) {
      const k = Math.max(W / fw, H / fh);
      s!.drawImage(f, (W - fw * k) / 2, (H - fh * k) * 0.6, fw * k, fh * k);
      return;
    }
    // En vertical la foto no cabe entera: se sigue a la moto, y el cielo y el mar se completan en espejo
    const w = Math.max(W / 0.44, (H * fw) / fh / 1.6);
    const h = (w * fh) / fw;
    const x = limite(W / 2 - w * (0.31 + 0.245 * u), W - w, 0);
    const y = h >= H ? (H - h) * 0.5 : (H - h) * 0.52;
    s!.drawImage(f, x, y, w, h);
    if (h >= H) return;
    const espejo = (borde: number) => {
      s!.save();
      s!.translate(0, borde * 2);
      s!.scale(1, -1);
      s!.drawImage(f, x, y, w, h);
      s!.restore();
    };
    s!.save(); s!.beginPath(); s!.rect(0, 0, W, y + 1); s!.clip(); espejo(y + 0.5); s!.restore();
    s!.save(); s!.beginPath(); s!.rect(0, y + h - 1, W, H); s!.clip(); espejo(y + h - 0.5); s!.restore();
    const cielo = s!.createLinearGradient(0, 0, 0, y * 1.25);
    cielo.addColorStop(0, '#f2e9e4'); cielo.addColorStop(0.5, 'rgba(242,233,228,.9)'); cielo.addColorStop(1, 'rgba(242,233,228,0)');
    s!.fillStyle = cielo; s!.fillRect(0, 0, W, y * 1.25);
    const mar = s!.createLinearGradient(0, y + h * 0.9, 0, H);
    mar.addColorStop(0, 'rgba(38,98,110,0)'); mar.addColorStop(0.45, 'rgba(38,98,110,.9)'); mar.addColorStop(1, '#1d5563');
    s!.fillStyle = mar; s!.fillRect(0, y + h * 0.9, W, H);
  }

  function dibujar() {
    const actual = tapadas.filter((m) => t >= m).length;
    // La ola grande pesa más: se pide cuando la persona ya va bajando
    if (t > 0.4 && !surf.length) surf = cargar('surf', SURF);
    c!.clearRect(0, 0, W, H);
    tapadas.forEach(dibujarOla);

    escenas.forEach((e, i) => {
      const viva = i === actual;
      e.classList.toggle('viva', viva);
      const desde = i ? t - tapadas[i - 1] : 0;
      e.style.setProperty('--mojada', viva && i ? limite(1.1 - desde / 1.1).toFixed(3) : '0');
      // El agua deja la moto y las conchas, y ahí aparece el precio
      e.style.setProperty('--llega', viva ? suave((desde - 0.03) / 0.5).toFixed(4) : '0');
      if (i) e.classList.toggle('cae', viva && desde > 0.42);
      if (viva && e.classList.contains('surf')) surfear((desde - 0.05) / (largos[i] - 0.4));
    });

    // Las palmeras se asoman en las ofertas y se esconden con la ola siguiente
    const previo = actual ? t - tapadas[actual - 1] : -1;
    const siguiente = actual < tapadas.length ? tapadas[actual] - t : 9;
    palmas.forEach((p, i) => {
      const toca = escenas[actual].classList.contains('oferta') && (actual % 2 === i % 2 || !vertical);
      p.style.setProperty('--asoma', toca ? (suave((previo - 0.3 - i * 0.1) / 0.45) * suave((siguiente - 0.12) / 0.4)).toFixed(4) : '0');
    });

    // El video de la portada descansa cuando no se ve, y sigue si la persona no lo había pausado
    if (video && actual && !video.paused) { videoPausado = true; video.pause(); }
    else if (video && !actual && videoPausado) { videoPausado = false; video.play().catch(() => {}); }
  }

  function cuadro() {
    cuadroPedido = 0;
    const arriba = playa.getBoundingClientRect().top;
    // Mientras se ve el menú, la portada ocupa solo lo que queda de pantalla
    playa.style.setProperty('--tapado', `${Math.round(limite(arriba, 0, H * 0.6))}px`);
    const meta = Math.max(0, -arriba / H);
    const d = meta - t;
    t = Math.abs(d) < 0.0008 ? meta : t + d * 0.14;
    dibujar();
    if (t !== meta) mover();
  }
  function mover() {
    if (!cuadroPedido && H) cuadroPedido = requestAnimationFrame(cuadro);
  }

  window.addEventListener('scroll', mover, { passive: true });
  const observador = new ResizeObserver(medir);
  observador.observe(pantalla);
  medir();
  return () => {
    window.removeEventListener('scroll', mover);
    observador.disconnect();
    cancelAnimationFrame(cuadroPedido);
    H = 0;
  };
}
