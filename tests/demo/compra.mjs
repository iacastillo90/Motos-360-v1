// Fases 5 a 7 (demo): compra web con despacho y pasarela simulada → venta en el panel, stock descontado,
// estado del pedido que marca el dueño visible en Mis pedidos, páginas legales.
import { go, text, $$, click, path, close, sleep, w, server } from './harness.mjs';

let ok = 0, fail = 0;
const check = (n, c, x = '') => { if (c) { ok++; console.log('OK  ', n); } else { fail++; console.log('FAIL', n, x); } };
const esperar = async (cond, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (cond()) return true; await sleep(100); } return false; };
const setValor = (el, v) => {
  const proto = el.tagName === 'SELECT' ? w.HTMLSelectElement.prototype : w.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, String(v));
  el.dispatchEvent(new w.Event('input', { bubbles: true }));
  el.dispatchEvent(new w.Event('change', { bubbles: true }));
};
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const enviar = async (form) => { form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300); };
const ID = 'repuestos-frenos-01';
const stockPanel = () => JSON.parse(w.localStorage.getItem('motos360_admin_productos')).find((p) => p.id === ID).stock;

// El dueño abre el panel una vez (crea el inventario)
const { adminDataService } = await server.ssrLoadModule('/src/admin/services/index.ts');
await adminDataService.getProductos();
const stockAntes = stockPanel();

// Cliente inicia sesión
await go('/login');
const emailIn = $$('input').find((i) => i.type === 'email');
setValor(emailIn, 'cliente@ejemplo.cl');
await enviar(emailIn.closest('form'));
await sleep(400);

// Compra
await go(`/producto/${ID}`);
await esperar(() => !!boton(/Agregar al carrito/i));
await click(boton(/Agregar al carrito/i));
await go('/checkout');
await esperar(() => /Revisa tu carrito/.test(text()));
await click(boton(/^Continuar$/));
setValor(document.getElementById('co-nombre'), 'Camila Rojas');
setValor(document.getElementById('co-email'), 'cliente@ejemplo.cl');
setValor(document.getElementById('co-tel'), '+56 9 1111 2222');
await enviar(document.getElementById('co-nombre').closest('form'));
const despacho = $$('input[type="radio"]').find((r) => r.value === 'despacho');
await click(despacho);
await sleep(200);
setValor(document.getElementById('co-dir'), 'Av. Prat 100');
setValor(document.getElementById('co-comuna'), 'Concepción');
const opcionesRegion = [...document.getElementById('co-region').options].map((o) => o.value);
check('checkout: lista las 16 regiones', opcionesRegion.length === 16, String(opcionesRegion.length));
setValor(document.getElementById('co-region'), 'Biobío');
await sleep(200);
check('checkout: costo de despacho por región', /Biobío: \$5\.990/.test(text()), (text().match(/Despacho a.{0,60}/) || [''])[0]);
await enviar(document.getElementById('co-dir').closest('form'));
check('checkout: llega al pago', /Mercado Pago/.test(text()));
await click($$('input[type="radio"]').find((r) => r.value === 'mercadopago'));
const pagarBtn = boton(/Pagar con Mercado Pago/);
check('checkout: botón de pago deshabilitado sin aceptar términos', pagarBtn?.disabled === true);
check('checkout: enlaces a términos y privacidad', $$('a').some((a) => a.getAttribute('href') === '/terminos') && $$('a').some((a) => a.getAttribute('href') === '/privacidad'));
await click(document.querySelector('input[name="acepta"]'));
await enviar(pagarBtn.closest('form'));
check('checkout: pantalla de pasarela simulada', /Pagando con Mercado Pago/.test(text()));
await esperar(() => /Pedido recibido/.test(text()), 4000);
const t = text();
check('confirmación: pedido recibido', /Pedido recibido/.test(t));
check('confirmación: vista previa del correo', /Correo que recibiría cliente@ejemplo\.cl/.test(t) && /fue aprobado/.test(t));
const numero = (t.match(/M360-P-\d{6}-\d{4}/) || [])[0];
check('confirmación: número de pedido', !!numero);

// Panel: venta web y stock
check('panel: stock descontado', stockPanel() === stockAntes - 1, `${stockAntes} → ${stockPanel()}`);
const ventas = (await adminDataService.getVentas({ canal: 'web', pageSize: 500 })).data;
const venta = ventas.find((v) => v.numero === numero);
check('panel: el pedido aparece en Ventas como web', !!venta && venta.canal === 'web' && venta.metodoPago === 'mercadopago');
check('panel: despacho cobrado en la venta', venta?.costoEnvio === 5990);

// Mis pedidos refleja el estado que marca el dueño
await go('/cuenta?tab=pedidos');
await esperar(() => text().includes(numero));
check('mis pedidos: estado inicial pagado', /Pagado, en preparación/.test(text()));
await adminDataService.cambiarEstadoVenta(venta.id, 'despachada');
await go('/');
await go('/cuenta?tab=pedidos');
await esperar(() => text().includes(numero));
check('mis pedidos: estado despachado desde el panel', /Despachado/.test(text()));

// Páginas legales y pie de página
for (const [ruta, re] of [['/terminos', /Garantía legal/], ['/privacidad', /Tus derechos/], ['/cambios-y-devoluciones', /Derecho a retracto/]]) {
  await go(ruta);
  await esperar(() => re.test(text()));
  check(`legal: ${ruta}`, re.test(text()) && document.title.includes('Motos 360'));
}
check('pie: enlaces legales', $$('footer a').some((a) => a.getAttribute('href') === '/cambios-y-devoluciones'));

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
