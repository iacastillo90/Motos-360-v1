import { go, close } from './harness.mjs';
const meta = (n, a = 'name') => document.head.querySelector(`meta[${a}="${n}"]`)?.getAttribute('content') ?? '';
const rutas = ['/', '/motos', '/motos/motorrad-zx250r', '/motos/no-existe', '/repuestos', '/repuestos/baterias', '/lubricantes', '/accesorios/cascos',
  '/producto/__primero__', '/producto/no-existe', '/mayoristas', '/contacto', '/nosotros', '/checkout', '/login', '/ruta-inexistente'];
let ok = 0, fail = 0;
const titulos = new Set();
for (let r of rutas) {
  if (r === '/producto/__primero__') {
    await go('/repuestos/baterias');
    const a = [...document.querySelectorAll('a[href^="/producto/"]')][0];
    r = a.getAttribute('href');
  }
  await go(r);
  const t = document.title, d = meta('description'), rb = meta('robots'), og = meta('og:title', 'property');
  const bien = t.includes('Motos 360') && d.length > 40 && d.length <= 160 && og === t;
  bien ? ok++ : fail++;
  titulos.add(t);
  console.log(bien ? 'OK  ' : 'FAIL', r.padEnd(36), '|', t, '|', d.length, 'car |', rb);
}
console.log(`\n${ok} OK, ${fail} FAIL, ${titulos.size} títulos distintos de ${rutas.length}`);
await close();
process.exit(fail ? 1 : 0);
