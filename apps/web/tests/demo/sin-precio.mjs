// Motos sin precio: se prueba con la mitad sin precio (o SIN_PRECIOS=todas).
process.env.SIN_PRECIOS ||= 'mixtas';
const { go, text, $$, click, close, sleep, w } = await import('./harness.mjs');
const out = []; let f = 0;
const check = (n, c, e = '') => { if (!c) f++; out.push(`${c ? 'OK  ' : 'FAIL'} ${n}${e ? ' :: ' + e : ''}`); };
const modo = process.env.SIN_PRECIOS;
await go('/motos');
const orden = $$('select[aria-label="Ordenar"] option').map((o) => o.value);
if (modo === 'todas') {
  check('sin precios: orden por precio escondido', !orden.includes('precio-asc'), orden.join(','));
  check('sin precios: 10 tarjetas "Precio a consultar"', (text().match(/Precio a consultar/g) || []).length === 10);
  await go('/motos/motorrad-zx250r');
  check('sin precios: ficha muestra "Precio a consultar" y sin "Precio de lista"', /Precio a consultar/.test(text()) && !/Precio de lista/.test(text()));
  await click($$('button').find((b) => b.textContent.trim() === 'Reservar'));
  check('sin precios: reserva sigue funcionando', !!document.getElementById('reserva'));
  check('sin precios: relacionadas siguen (4)', $$('div.mt-16 article').length === 4);
} else {
  const sel = document.querySelector('select[aria-label="Ordenar"]');
  const set = Object.getOwnPropertyDescriptor(w.HTMLSelectElement.prototype, 'value').set;
  for (const v of ['precio-asc', 'precio-desc']) {
    set.call(sel, v); sel.dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(200);
    const conPrecio = $$('article').map((a) => !/Precio a consultar/.test(a.textContent));
    const primeraSin = conPrecio.indexOf(false);
    check(`precios mixtos (${v}): las "a consultar" quedan al final`, primeraSin > 0 && conPrecio.slice(primeraSin).every((x) => !x), conPrecio.map((x) => (x ? 'P' : '-')).join(''));
  }
}
console.log(out.join('\n')); console.log(`${f} FAIL`);
await close(); process.exit(f ? 1 : 0);
