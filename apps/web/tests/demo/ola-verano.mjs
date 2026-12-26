// Ola de verano del Hero ("Hello Summer !!"): fechas en que aparece y dibujo de una pasada completa.
// No necesita navegador: el dibujo se prueba con un lienzo falso que anota cada llamada.
import { register } from 'tsx/esm/api';
register();
globalThis.Path2D = class { constructor(d) { this.d = d; } };
const { esVerano } = await import('../../src/ui/components/organisms/OlaVerano.tsx');
const { dibujarOla, altoLibre, DURACION, ENTRADA, QUIETO, SALIDA } = await import('../../src/ui/components/organisms/dibujoOla.ts');

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

const verano = (mes, dia) => esVerano(new Date(2027, mes - 1, dia, 12));
check('fechas: aparece del 21 de diciembre al 20 de marzo', verano(12, 21) && verano(12, 31) && verano(1, 1) && verano(2, 15) && verano(3, 20));
check('fechas: no aparece el resto del año', !verano(12, 20) && !verano(3, 21) && !verano(7, 1) && !verano(10, 31));

/** Lienzo falso: guarda las letras rellenadas y avisa si llega un número inválido. */
const dibujar = (W, H, t) => {
  const r = { llamadas: 0, letras: 0, invalidos: 0, arriba: Infinity };
  let base = 0; // línea base de la letra que se está ubicando
  const ctx = new Proxy({}, {
    set: () => true,
    get: (_, nombre) => (...args) => {
      if (nombre !== 'clearRect') r.llamadas++;
      if (nombre === 'fill' && args[0] instanceof Path2D) r.letras++;
      if (args.flat().some((a) => typeof a === 'number' && !Number.isFinite(a))) r.invalidos++;
      if (nombre === 'translate' && args[1] > 20) base = args[1];
      if (nombre === 'scale') r.arriba = Math.min(r.arriba, base - args[0] * 82); // letra (76) + contorno
      if (nombre === 'arc' && args[2] < 0) r.invalidos++; // un radio negativo detiene el dibujo en el navegador
      if (nombre === 'createLinearGradient') return { addColorStop() {} };
    },
  });
  dibujarOla(ctx, W, H, t);
  return r;
};

check('tiempos: entra en 1 s, queda 3 s y sale en 1 s', ENTRADA === 1 && QUIETO === 3 && SALIDA === 1 && DURACION === 5);
for (const [nombre, W, H] of [['computador', 1440, 756], ['pantalla grande', 1920, 936], ['celular', 375, 560]]) {
  check(`${nombre}: antes y después de la pasada no queda nada dibujado`, !dibujar(W, H, 0).llamadas && !dibujar(W, H, DURACION).llamadas);
  check(`${nombre}: a mitad de la pasada está el saludo completo (13 letras y signos)`, dibujar(W, H, DURACION / 2).letras === 13, `letras: ${dibujar(W, H, DURACION / 2).letras}`);
  // Lo pidió el dueño: mientras el saludo está quieto se ven completos los productos de la mesa
  let arriba = Infinity;
  for (let t = ENTRADA; t <= ENTRADA + QUIETO; t += 0.05) arriba = Math.min(arriba, dibujar(W, H, t).arriba);
  check(`${nombre}: quieto, el saludo queda bajo los productos de la mesa`, arriba >= H - altoLibre(W, H) - 2, `sobra: ${(arriba - H + altoLibre(W, H)).toFixed(1)} px`);
  let invalidos = 0;
  for (let t = 0; t <= DURACION; t += 1 / 60) invalidos += dibujar(W, H, t).invalidos;
  check(`${nombre}: ningún cuadro usa números inválidos`, invalidos === 0, `inválidos: ${invalidos}`);
}
console.log(`${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
