// Si la API no responde al abrir el sitio, se muestra un aviso con "Reintentar" y WhatsApp (no una página en blanco).
import { text, $$, close, esperar, recargar, caerApi, click } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

caerApi(true);
await recargar();
await esperar(() => text().includes('No pudimos cargar la tienda'));
check('sin API: muestra el aviso', text().includes('No pudimos cargar la tienda'));
check('sin API: ofrece WhatsApp', $$('a[href^="https://wa.me/"]').length > 0);
caerApi(false);
await click($$('button').find((b) => /Reintentar/.test(b.textContent)));
await esperar(() => !!document.querySelector('main'));
check('sin API: "Reintentar" carga la tienda cuando la API vuelve', !!document.querySelector('main') && !text().includes('No pudimos cargar'));

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
