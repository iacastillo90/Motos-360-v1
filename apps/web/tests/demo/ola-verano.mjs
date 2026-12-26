// Ola de verano del Hero ("Hello Summer !!"): fechas en que aparece y dibujo de una pasada completa.
// No necesita navegador: el dibujo se prueba con un lienzo falso que anota cada llamada.
import { register } from 'tsx/esm/api';
register();
globalThis.Path2D = class { constructor(d) { this.d = d; } };
const { esVerano } = await import('../../src/ui/components/organisms/OlaVerano.tsx');
const { dibujarOla, DURACION } = await import('../../src/ui/components/organisms/dibujoOla.ts');

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

const verano = (mes, dia) => esVerano(new Date(2027, mes - 1, dia, 12));
check('fechas: aparece del 21 de diciembre al 20 de marzo', verano(12, 21) && verano(12, 31) && verano(1, 1) && verano(2, 15) && verano(3, 20));
check('fechas: no aparece el resto del año', !verano(12, 20) && !verano(3, 21) && !verano(7, 1) && !verano(10, 31));

/** Lienzo falso: guarda las letras rellenadas y avisa si llega un número inválido. */
const dibujar = (W, H, t) => {
  const r = { llamadas: 0, letras: 0, invalidos: 0 };
  const ctx = new Proxy({}, {
    set: () => true,
    get: (_, nombre) => (...args) => {
      if (nombre !== 'clearRect') r.llamadas++;
      if (nombre === 'fill' && args[0] instanceof Path2D) r.letras++;
      if (args.flat().some((a) => typeof a === 'number' && !Number.isFinite(a))) r.invalidos++;
      if (nombre === 'arc' && args[2] < 0) r.invalidos++; // un radio negativo detiene el dibujo en el navegador
      if (nombre === 'createLinearGradient') return { addColorStop() {} };
    },
  });
  dibujarOla(ctx, W, H, t);
  return r;
};

for (const [nombre, W, H] of [['computador', 1440, 756], ['celular', 375, 560]]) {
  check(`${nombre}: antes y después de la pasada no queda nada dibujado`, !dibujar(W, H, 0).llamadas && !dibujar(W, H, DURACION).llamadas);
  check(`${nombre}: a mitad de la pasada está el saludo completo (13 letras y signos)`, dibujar(W, H, DURACION / 2).letras === 13, `letras: ${dibujar(W, H, DURACION / 2).letras}`);
  let invalidos = 0;
  for (let t = 0; t <= DURACION; t += 1 / 60) invalidos += dibujar(W, H, t).invalidos;
  check(`${nombre}: ningún cuadro usa números inválidos`, invalidos === 0, `inválidos: ${invalidos}`);
}
check('termina antes de que el video muestre "MOTOS 360" completo', DURACION <= 4.2);

console.log(`${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
