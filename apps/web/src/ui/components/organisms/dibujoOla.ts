/*
 * Dibujo de la ola del saludo de verano del Hero ("Hello Summer !!").
 *
 * Una ola entra desde la izquierda con el saludo flotando detrás de la cresta, lo deja unos segundos
 * al centro y se lo lleva por la derecha. Cada letra sigue la altura y la pendiente del agua.
 * Mientras el saludo está quieto, agua y letras quedan por debajo de los productos de la mesa. Todo depende solo del tiempo `t`, sin estado entre cuadros:
 * se puede pausar, cambiar el tamaño de la ventana o dibujar un instante suelto.
 *
 * Las letras son trazos de la fuente Knewave (licencia SIL OFL 1.1), así no se descarga la fuente
 * completa por 15 caracteres. Si cambia el texto, hay que agregar aquí los trazos que falten.
 */

const TEXTO = 'Hello Summer !!';

/** Tiempos de una pasada, en segundos: la ola trae el saludo, lo deja 3 s a la vista y se lo lleva. */
export const ENTRADA = 1;
export const QUIETO = 3;
export const SALIDA = 1;
export const DURACION = ENTRADA + QUIETO + SALIDA;

/** Hasta dónde llegan hacia abajo los productos de la mesa en hero.mp4 (fracción del alto del video). */
const BASE_PRODUCTOS = 0.842;

/** Alto libre, en px, entre el borde inferior del Hero y los productos de la mesa. */
export const altoLibre = (W: number, H: number) => {
  // El video llena el Hero (object-cover, centrado): en pantallas anchas se recorta arriba y abajo
  const altoVideo = Math.max(H, (W * 9) / 16) * 1.01;
  return Math.max(64, H / 2 - (BASE_PRODUCTOS - 0.5) * altoVideo);
};

/** Trazos por carácter: [ancho de avance, path], con 100 unidades por em y la línea base en y = 0. */
const GLIFOS: Record<string, [number, string]> = {
  ' ': [31.2, ''],
  'H': [58.8, 'M23.9 -21.8 19.1 -9.6Q18.1 -6.8 17.3 -3.8Q16.5 -0.8 15.6 1.5Q14.7 3.7 12.9 5Q11 6.3 8.7 7Q6.4 7.6 4 7.5Q1.5 7.4 -0.4 6.6Q-4.7 4.6 -3.4 0Q1.2 -20.2 5.2 -32.4Q9.3 -44.6 12 -51.6Q14.6 -58.6 17.5 -66.4Q17.8 -69.3 19.9 -71.6Q22 -73.9 24.9 -75.4Q27.7 -76.9 30.8 -77.6Q33.9 -78.2 36.3 -77.7Q38.7 -77.2 39.9 -75.5Q41 -73.8 40 -70.6Q36.4 -61.4 34.9 -57.6Q33.4 -53.8 32.2 -50.8L29.4 -44.2Q31.5 -44.1 34.7 -44.8Q40.5 -46.1 43.1 -45.7Q43.1 -46.2 43.6 -47.4Q46.4 -59.6 49.9 -69.8Q52.4 -78.2 62.8 -78.6Q66.9 -78.6 69 -76.6Q71.3 -74.5 69.6 -70.9Q60.4 -45.1 56.6 -30.2Q52.3 -13 51 -7Q49.6 -1 48.6 0.1Q47.6 1.2 46.5 1.7Q45.5 2.1 44.5 2.5Q43.5 2.9 42.9 4.5H42.6Q41.8 6.3 39.1 7.3Q36.4 8.3 33.6 8.1Q30.9 7.8 29.1 6.1Q27.2 4.3 28.1 0.7Q29.1 -5 31.4 -11.6Q33.7 -18.1 35 -21.8Q36.4 -25.5 37.3 -28.7Q36.5 -28.3 35.8 -28.1Q35 -27.9 33.9 -27.4Q32.8 -26.8 31.7 -26.4Q30.5 -26 29.4 -25.6Q26.6 -24.5 24.8 -23.4ZM35.2 -28.5Q35.3 -28.5 36.2 -28.8Q35.6 -28.6 35.2 -28.5Z'],
  'e': [48.2, 'M34.9 -14.8Q33 -13.9 31.2 -13.4Q29.4 -12.9 27 -12.4Q20.7 -11.1 17.9 -10.9Q18.2 -9.9 20.9 -8.5Q22.7 -8.2 24.9 -9.1Q27 -9.9 29.4 -10.7Q31.7 -11.4 34 -11.5Q36.2 -11.6 38.2 -9.8Q39 -8 39.5 -7.7Q40 -7.4 40.4 -7.4Q40.8 -7.4 41.3 -7.1Q41.8 -6.8 42.8 -4.8Q43.7 -2.8 42.2 -1Q40.8 0.8 37.8 2.1Q34.8 3.4 30.8 4.2Q26.8 5 22.8 5.3Q13.8 6 9.1 3.9Q2.3 1.6 0.3 -5.2Q-2.3 -14.2 3.2 -26.2Q5.7 -31.8 11.1 -38.2Q15.8 -43.8 21.6 -46.3Q28.3 -49.2 35.6 -49Q43.4 -48.8 46.4 -42.2Q47.9 -38.7 47 -32.4Q45.4 -24.2 42.8 -20.8Q40.2 -17.5 34.9 -14.8ZM29.1 -30.6Q23.8 -31.7 20.8 -24.6Q19.9 -22.7 19.4 -20.6Q22.8 -20.2 26.6 -24.4Q28 -26.1 28.7 -27.9Q29.4 -29.6 29.1 -30.6Z'],
  'l': [29.4, 'M7.8 7.2Q3.2 8.2 3 4.5Q2.7 3.5 1.8 3.4Q0.8 3.2 0 2.8Q-2.1 1.9 -1.2 -2.1Q0.4 -7.6 2.3 -15.5Q4.2 -23.3 7.2 -32.7Q14.3 -55.5 24.8 -73.8Q25.5 -74.7 26.4 -76.2Q27.3 -77.6 28.7 -78.8Q32.2 -82 37.3 -80.3Q37.2 -79 37.9 -78Q38.6 -76.9 39.5 -75.8Q41.8 -73.2 41.6 -71.1Q31 -46 22.5 -15Q21.5 -11.4 20.9 -8.7Q20.3 -6 19.6 -3.9Q19 -1.8 18.2 -0.2Q17.4 1.4 15.8 2.8Q14.2 4.2 12 5.5Q9.8 6.7 7.8 7.2Z'],
  'o': [52.4, 'M14 -42.7Q16.1 -44.2 19.2 -43.4Q19.8 -43.3 20.4 -43.3Q22.6 -47.8 28 -48Q29.4 -48.1 31.9 -48.5Q34.4 -48.9 38 -48.3Q41.5 -47.7 44.2 -46.2Q50.1 -43 51.3 -37Q53.7 -28.2 50.6 -17.8Q47.3 -6.3 39.4 0.6Q35.8 3.8 31.8 4.7Q27.8 5.5 24.6 5.6Q21.4 5.7 18.8 5.7Q16.1 5.6 13.6 5.1Q8.2 4 4.7 0Q0.6 -4.5 1.2 -14Q1.6 -22.4 5.5 -31Q9.3 -39.5 14 -42.7ZM31.6 -22.6Q29.1 -21.8 26.9 -21.9Q25.8 -20.8 25 -19.6Q24.1 -18.3 22.7 -17.2Q21.3 -16.2 21.3 -16.4Q19.6 -14 18.5 -11.4Q17.4 -8.9 18.5 -6.3Q22.5 -5.9 24.4 -6.5Q26.3 -7.1 28 -8.8Q29.6 -10.5 30.5 -12.8Q32.3 -17.1 31.6 -22.6Z'],
  'S': [55.2, 'M16.6 5.8Q11.5 6 7.2 4.5Q3 3.1 0.3 0.6Q-2.3 -1.9 -3 -5.2Q-3.7 -8.6 -1.8 -12.1Q0.8 -16.3 8.6 -14.6Q14.5 -13.4 16.8 -13.3Q19 -13.2 20.6 -13.9Q27.9 -16.3 28.8 -19.1Q29.4 -21.2 26.2 -24Q24.9 -25.2 23.3 -26.4Q21.7 -27.6 20.6 -28.8Q15.6 -32.5 12.8 -37.4Q9.9 -42.2 10.4 -47.9Q10.9 -53.6 12.3 -57.4Q13.7 -61.1 15.8 -64Q19.5 -69.1 25.4 -72.3Q32.2 -75.8 36.3 -76.8Q44.4 -78.6 52.7 -77.1Q55.5 -76.6 57.5 -75.2Q59.5 -73.8 61.5 -72.3Q65 -68.8 63.2 -65.2Q62.5 -63.6 61 -62.6Q59.5 -61.6 57.8 -61.5Q58 -58.8 56.8 -57.5Q54.5 -55.2 48.8 -54.5Q40.6 -55.1 37.7 -53.6Q34.3 -51.8 35.2 -45.8Q35.4 -44.5 36.9 -43.1Q38.3 -41.7 40.2 -40.1Q42.2 -38.5 44.4 -36.5Q46.5 -34.5 48.1 -31.9Q53.7 -22.7 47.2 -10.4Q42.4 -1.2 30.8 3.4Q24.8 5.8 16.6 5.8Z'],
  'u': [60.6, 'M13 -43.9Q15.8 -46.6 19.2 -47Q22.7 -47.5 25.4 -46.3Q28 -45.1 29.2 -42.5Q30.5 -39.8 28.9 -36.4Q25.5 -31.4 23.5 -25.6Q21.5 -19.8 19.8 -13.9Q29 -19.7 35.2 -31.2Q37 -34.6 39.1 -38.1L40.6 -40.9L43.6 -45.7Q44.2 -47.6 45.7 -48.2Q47.2 -48.7 49 -48.7Q50.7 -48.7 52.5 -48.7Q54.3 -48.6 55.8 -49.6Q57.3 -50.6 59.4 -50.4Q61.4 -50.1 63.1 -49Q64.7 -47.9 65.6 -46.4Q66.4 -44.8 65.7 -43.3Q61.5 -34.3 54.2 -9.8Q52.5 -4.3 51 -0.6Q48.5 2.5 44.7 3.6Q40.9 4.7 37.6 4.2Q34.2 3.8 32.2 2Q30.2 0.1 31.3 -2.7Q28.5 -0.4 25.5 1.5Q22.5 3.4 18.2 4Q14 4.6 10.1 3.7Q6.2 2.7 3.5 0Q0.7 -2.7 0.5 -7.2Q-0.1 -23 13 -43.9Z'],
  'm': [76.7, 'M13.9 -43.5Q14.1 -45.4 16.3 -46.6Q18.5 -47.8 21.2 -47.8Q23.9 -47.8 26.5 -46.6Q29 -45.3 29.9 -42.3Q38.4 -49.7 45.4 -48Q47.8 -47.5 49.5 -45.2Q54.6 -50.1 60.8 -51.6Q68.6 -51.9 72 -48Q72.5 -47.5 73 -46.9Q74.4 -45.4 74.6 -44.9Q76.4 -42.1 75.6 -32Q74.5 -18.9 70.6 -5.7Q68.5 1 66.8 1.2Q65.8 1.4 65 1.2Q64.1 1 63.5 0.9Q62.8 0.9 62.7 2.1Q60.7 4.7 56.6 4.7Q52.6 4.7 49.8 2.2Q46.7 -0.4 47.7 -4Q48.6 -7.5 49.8 -11.2Q51 -15 52.4 -19Q54.8 -26 57.7 -33.6Q55.6 -31.2 52 -24.6Q48.4 -17.9 47.5 -16.6Q45.8 -13.2 44.7 -11.2Q43.6 -9.3 41.8 -8.2Q39.9 -7 38.4 -6.7Q36.8 -6.4 35.4 -6.6Q32.1 -7.1 30.7 -9.4Q30.4 -10.2 30.1 -11Q29.8 -11.8 29.6 -13.2Q29.3 -16.3 30.4 -23.3L30.2 -23Q31.4 -24.2 31 -23.6Q27 -17.9 26.2 -16.3Q25.4 -14.7 24.5 -12.8Q23.6 -10.8 22.4 -8.2Q21.2 -5.7 20.5 -3.7Q19.8 -1.7 18.8 0.2Q14.3 8 3 6.5Q0.6 6.2 -1.1 5.3Q-2.8 4.5 -2.5 2.8Q-1.7 -1.2 1.2 -10.5Q6.9 -28.9 8 -34.2Q8.7 -36 9.2 -37.9Q9.8 -39.8 10.4 -41.2Q11.6 -44.5 13.9 -43.5ZM48.6 -18.8V-18.6Q48.8 -19 48.6 -18.8Z'],
  'r': [39.7, 'M24.2 -45.5Q26.1 -47.4 29.7 -49Q33.3 -50.6 35.4 -51.2Q37.5 -51.8 39 -51.8Q42.3 -51.6 40.9 -48.2Q42.6 -47.9 43.4 -46Q44.2 -44.1 43.6 -41.8Q43 -39.5 40.9 -37.3Q38.8 -35.1 35.2 -34.3Q31.7 -33.5 29.4 -30.6Q27 -27.8 25.2 -23.6Q22.2 -16.5 19.8 -3.5Q19 1.2 13.3 4.4Q7.9 7.5 3.4 6.2Q-1.7 4.8 -1.1 -1.3Q-0.9 -5.6 1.5 -12.8Q3.9 -19.9 5.2 -23.6Q6.5 -27.2 7 -29.1L10.4 -41.4Q11.8 -45 14.4 -46.9Q16.9 -48.7 19.2 -49.2Q21.6 -49.6 23.2 -48.6Q24.7 -47.6 24.2 -45.5Z'],
  '!': [37.0, 'M47.1 -72.1Q47.5 -70.9 48 -70.5Q48.5 -70 48.7 -69.8Q49.2 -69.3 48.2 -68Q47.3 -66.2 45.7 -63.8Q42.8 -59.5 42 -57.5Q37.9 -49.3 35.6 -42.5Q33.3 -35.6 31.7 -30.1Q30.1 -24.6 28.6 -20.4Q26.8 -15.5 24.4 -13.1Q23.2 -11.1 20.1 -10.4Q17 -9.7 13.8 -10.2Q10.6 -10.6 8.4 -12.2Q6.1 -13.8 6.7 -16.4Q7.8 -25.8 10.1 -32.2Q12.3 -38.6 14 -42.8Q15.6 -47 16.8 -50.4Q18 -53.7 19.1 -56.2Q20.1 -58.6 21.5 -61.4Q22.9 -64.1 24.6 -67Q26.2 -69.8 27.9 -72.2Q31.8 -77.7 34.5 -78.8Q37.2 -79.8 40 -80Q42.7 -80.2 44.8 -79.4Q46.8 -78.6 47.6 -76.8Q48.4 -75 47.1 -72.1ZM23.2 3.3Q22.1 7.4 18.7 9.4Q15.2 11.5 11.3 11.7Q7.4 11.8 4 10.2Q0.7 8.5 -0.1 5Q-1 1.6 1 -0.9Q2.9 -3.3 5.6 -4.1Q8.3 -4.8 12 -5.1Q15.6 -5.4 18.6 -4.7Q21.6 -4 23.2 -2.1Q24.8 -0.2 23.2 3.3Z'],
};

const letras = (() => {
  let x = 0;
  return [...TEXTO].map((c) => {
    const [avance, d] = GLIFOS[c];
    const letra = { centro: x + avance / 2, avance, trazo: d ? new Path2D(d) : null };
    x += avance;
    return letra;
  });
})();
const ANCHO_TEXTO = letras.reduce((s, l) => s + l.avance, 0);

const limitar = (v: number) => Math.min(1, Math.max(0, v));
const suave = (v: number) => {
  const u = limitar(v);
  return u * u * (3 - 2 * u);
};
/** Número "al azar" pero fijo para cada semilla, entre 0 y 1. */
const azar = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Dibuja el instante `t` (segundos desde que parte la pasada) en un área de `W` × `H`. */
export function dibujarOla(ctx: CanvasRenderingContext2D, W: number, H: number, t: number) {
  ctx.clearRect(0, 0, W, H);
  if (t <= 0 || t >= DURACION) return;

  const libre = altoLibre(W, H);
  const nivel = libre * 0.34; // agua tranquila bajo el saludo
  const A = libre * 1.4; // alto de la cresta, que solo cruza al entrar
  const em = Math.min((W * 0.88) / (ANCHO_TEXTO / 100), libre * 0.87); // tamaño de la letra
  const anchoTexto = (ANCHO_TEXTO / 100) * em;
  const cola = Math.max(W * 0.4, A * 2);

  // Entrada: la cresta cruza toda la pantalla y el saludo llega detrás, frenando hasta el centro
  const e = 1 - (1 - limitar(t / ENTRADA)) ** 2;
  const partida = -A * 0.35;
  const ventaja = anchoTexto / 2 + A * 0.95; // cuánto va la cresta delante del centro del texto
  const frente = partida + (W + A * 1.3 - partida) * e;
  // Salida: el agua se retira hacia la derecha y se lleva el saludo, cada vez más rápido
  const v = limitar((t - ENTRADA - QUIETO) / SALIDA);
  const q = v * v;
  const centro = partida - ventaja + (W / 2 - partida + ventaja) * e + (W / 2 + anchoTexto / 2 + em) * q;
  const orilla = -cola * 1.1 + (W + cola * 1.1) * q; // donde termina el agua por la izquierda

  // Altura del agua sobre el borde inferior en cada `x`
  const altura = (x: number, fase = 0) => {
    const u = (frente - x) / A;
    const cresta = (A - nivel) * Math.exp(-(((u - 0.38) / 0.4) ** 2));
    const vaiven = libre * 0.04 * Math.sin(x / (libre * 1.15) - t * 3.2 + fase) * suave((u - 0.5) / 0.6);
    // Al irse, el agua se levanta un poco bajo el saludo, como una ola que lo empuja
    const empuje = libre * 0.25 * Math.sin(Math.PI * v) * Math.exp(-(((x - centro + anchoTexto * 0.3) / (anchoTexto * 0.45)) ** 2));
    return (nivel + cresta + vaiven + empuje) * suave((x - orilla) / cola);
  };

  const X = (u: number) => frente - u * A;
  const Y = (v: number) => H - v * A;
  const PICO = 0.38;
  const paso = Math.max(8, W / 110);

  /** Borde superior del agua, desde la orilla hasta la cresta (solo lo que cae en pantalla). */
  const lomo = (subir: number, fase = 0) => {
    const desde = Math.max(-paso, orilla);
    const hasta = Math.min(X(PICO), W + paso);
    const puntos: [number, number][] = [];
    const punto = (x: number) => puntos.push([x, H - altura(x, fase) - subir * suave((x - orilla) / (cola * 0.5))]);
    for (let x = desde; x < hasta; x += paso) punto(x);
    punto(hasta);
    return puntos;
  };
  const seguir = (puntos: [number, number][]) => puntos.forEach(([x, y]) => ctx.lineTo(x, y));

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Ola de atrás: más oscura y un poco más alta, da profundidad
  const atras = lomo(A * 0.09, 2.2);
  ctx.beginPath();
  ctx.moveTo(atras[0][0], H);
  seguir(atras);
  ctx.bezierCurveTo(X(0.02), Y(1.0), X(0.22), Y(0.16), X(-0.42), H);
  ctx.closePath();
  const fondo = ctx.createLinearGradient(0, H - A, 0, H);
  fondo.addColorStop(0, '#0b7f9e');
  fondo.addColorStop(1, '#06344f');
  ctx.fillStyle = fondo;
  ctx.fill();

  // 2. Ola principal, con el labio de la cresta que se enrosca hacia adelante
  const mece = 0.03 * Math.sin(t * 6);
  const punta: [number, number] = [-0.3 + mece, 0.6 - mece];
  const principal = lomo(0);
  const labio = () => {
    ctx.bezierCurveTo(X(0.12), Y(1.04), X(-0.24), Y(0.98), X(punta[0]), Y(punta[1]));
  };
  ctx.beginPath();
  ctx.moveTo(principal[0][0], H);
  seguir(principal);
  labio();
  ctx.bezierCurveTo(X(-0.17), Y(0.78), X(0.0), Y(0.84), X(0.12), Y(0.76));
  ctx.bezierCurveTo(X(0.3), Y(0.62), X(0.26), Y(0.28), X(0.06), Y(0.13));
  ctx.bezierCurveTo(X(-0.06), Y(0.05), X(-0.24), Y(0.02), X(-0.5), H);
  ctx.closePath();
  const agua = ctx.createLinearGradient(0, H - A * 1.02, 0, H);
  agua.addColorStop(0, '#5ff0e0');
  agua.addColorStop(0.3, '#17c3cf');
  agua.addColorStop(0.65, '#0a86ab');
  agua.addColorStop(1, '#075078');
  ctx.fillStyle = agua;
  ctx.fill();

  // Vetas dentro del agua: siguen el lomo cada vez más abajo, y suben por la pared de la cresta
  ctx.save();
  ctx.clip();
  for (let i = 1; i <= 4; i++) {
    const prof = 0.1 + i * 0.1;
    ctx.beginPath();
    principal.forEach(([x, y], j) => {
      const py = H - (H - y) * (1 - prof) + A * 0.012 * Math.sin(x / (A * 0.16) + i * 2);
      if (j) ctx.lineTo(x, py);
      else ctx.moveTo(x, py);
    });
    ctx.setLineDash([A * (0.5 - i * 0.07), A * (0.16 + i * 0.07)]);
    // El dibujo de las vetas viaja con la ola, pero más lento: se ve correr el agua
    ctx.lineDashOffset = -(frente * 0.35 + t * libre * 0.5) - i * A * 0.3;
    ctx.lineWidth = A * (0.026 - i * 0.004);
    ctx.strokeStyle = `rgba(214, 255, 250, ${0.55 - i * 0.1})`;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let i = 0; i < 5; i++) {
    const k = i * 0.085;
    ctx.beginPath();
    ctx.moveTo(X(0.02 + k), Y(0.06));
    ctx.bezierCurveTo(X(0.32 + k), Y(0.3), X(0.36 + k), Y(0.66), X(0.1 + k * 0.9), Y(0.86 + k * 0.12));
    ctx.lineWidth = A * (0.022 - i * 0.003);
    ctx.strokeStyle = `rgba(230, 255, 252, ${0.6 - i * 0.1})`;
    ctx.stroke();
  }
  ctx.restore();

  // 3. Espuma del borde: una franja y globos de distinto tamaño
  ctx.fillStyle = '#f6fffd';
  ctx.strokeStyle = '#f6fffd';
  ctx.lineWidth = A * 0.035;
  ctx.beginPath();
  // En la orilla el agua llega a cero: ahí la franja no se dibuja, para no dejar una raya en el borde
  const conEspuma = principal.filter(([x, y]) => x < 0 || H - y > libre * 0.06);
  if (conEspuma.length) ctx.moveTo(conEspuma[0][0], conEspuma[0][1]);
  seguir(conEspuma);
  labio();
  ctx.stroke();
  const globo = (x: number, y: number, r: number) => {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  };
  ctx.beginPath();
  // Los globos del lomo van fijos al agua (quedan atrás mientras la ola avanza)
  const cada = A * 0.075;
  for (let n = Math.floor(Math.max(-cada, orilla) / cada); n * cada < Math.min(X(PICO), W + cada); n++) {
    const x = n * cada;
    const r = A * (0.014 + 0.026 * azar(n)) * (0.6 + 0.9 * suave(1.5 - (frente - x) / A));
    globo(x, H - altura(x) + r * 0.35, r * suave((x - orilla) / (cola * 0.2)));
  }
  // Los del labio caen con la cresta
  for (let i = 0; i <= 13; i++) {
    const k = i / 13;
    const p = 1 - k;
    const bx = p * p * p * PICO + 3 * p * p * k * 0.12 + 3 * p * k * k * -0.24 + k * k * k * punta[0];
    const by = p * p * p * 0.98 + 3 * p * p * k * 1.04 + 3 * p * k * k * 0.98 + k * k * k * punta[1];
    const r = A * (0.028 + 0.03 * azar(i + 50) + 0.035 * Math.sin(k * 2.6)) * (1 - 0.55 * k ** 6) * (1 + 0.12 * Math.sin(t * 9 + i * 1.7));
    globo(X(bx), Y(by), r);
  }
  // Espuma que empuja la ola a ras de suelo
  for (let i = 0; i < 16; i++) {
    const u = -0.62 + i * 0.065;
    const r = A * (0.035 + 0.05 * azar(i + 90)) * (1 + 0.15 * Math.sin(t * 8 + i));
    globo(X(u), Y(0.02 + 0.07 * suave(1 - Math.abs(i - 7) / 8)), r);
  }
  ctx.fill();

  // 4. Gotas que salta la cresta: salen del labio y caen con su propio peso
  ctx.beginPath();
  const velocidad = W * 0.45;
  for (let i = 0; i < 46; i++) {
    const vida = 0.55 + 0.45 * azar(i + 200);
    const edad = (t + azar(i + 300) * vida) % vida;
    const g = A * 2.6;
    const x = X(-0.25 + 0.6 * azar(i + 400)) + (azar(i + 500) - 0.25) * velocidad * 0.8 * edad;
    const y = Y(0.98) - A * (0.45 + 0.75 * azar(i + 600)) * edad + (g * edad * edad) / 2;
    const r = A * (0.006 + 0.016 * azar(i + 700)) * (1 - 0.6 * (edad / vida));
    globo(x, y, r);
  }
  ctx.fill();

  // 5. El saludo, letra por letra sobre el agua
  const escala = em / 100;
  const colocadas = letras.flatMap((l, i) => {
    if (!l.trazo) return [];
    const x = centro + (l.centro - ANCHO_TEXTO / 2) * escala;
    if (x < -em || x > W + em) return [];
    // La altura se promedia en el ancho de la letra para que no tiemble con cada onda
    const alto = (altura(x - em * 0.35) + altura(x) + altura(x + em * 0.35)) / 3;
    const pendiente = (altura(x + em * 0.4) - altura(x - em * 0.4)) / (em * 0.8);
    // La base de la letra va un poco hundida en el agua: así el saludo queda bajo los productos
    const y = H - alto + em * (0.13 - 0.02 * Math.sin(t * 5 - i * 0.55));
    return [{ ...l, trazo: l.trazo, x, y, giro: -Math.atan(pendiente) * 0.6 }];
  });
  const conLetra = (l: (typeof colocadas)[number], pintar: () => void) => {
    ctx.save();
    ctx.translate(l.x, l.y);
    ctx.rotate(l.giro);
    ctx.scale(escala, escala);
    ctx.translate(-l.avance / 2, 0);
    pintar();
    ctx.restore();
  };
  // Primero todos los contornos y después los rellenos: así un contorno no tapa la letra vecina
  for (const l of colocadas)
    conLetra(l, () => {
      ctx.translate(2.5, 4.5);
      ctx.strokeStyle = '#04263b';
      ctx.lineWidth = 15;
      ctx.stroke(l.trazo);
    });
  for (const l of colocadas)
    conLetra(l, () => {
      ctx.strokeStyle = '#04263b';
      ctx.lineWidth = 13;
      ctx.stroke(l.trazo);
    });
  const sol = ctx.createLinearGradient(0, -74, 0, 4);
  sol.addColorStop(0, '#fff6c9');
  sol.addColorStop(0.45, '#ffd23f');
  sol.addColorStop(1, '#ff7a1a');
  for (const l of colocadas)
    conLetra(l, () => {
      ctx.fillStyle = sol;
      ctx.fill(l.trazo);
    });
}
