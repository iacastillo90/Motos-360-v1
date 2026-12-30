// Inventario del panel (tarea 4.2) contra la API real: el dueño registra entradas y mermas desde el
// editor del producto y ve el historial; una merma mayor que el stock se rechaza; el stock mínimo
// muestra el aviso de stock bajo en la lista; el vendedor ve el historial pero no el formulario.
// La seguridad real está en la API (apps/api/tests/inventario.test.ts y permisos.test.ts).
import { go, text, $$, click, close, sleep, w, esperar, setValor, enviar, mongoose, ADMIN } from './harness.mjs';

const { crearOActualizarAdmin } = await import('../../../api/src/modules/auth/auth.service.ts');

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const col = (n) => mongoose.connection.collection(n);
const SLUG = 'motor-baterias-03';
const VENDEDOR = { email: 'vendedor-inventario@motos360.cl', clave: 'clave-vendedor-inv-1' };
w.confirm = () => true;

async function entrar(cuenta, espera) {
  await go('/admin/productos');
  await esperar(() => !!document.querySelector('#clave'));
  setValor(document.querySelector('#email'), cuenta.email);
  setValor(document.querySelector('#clave'), cuenta.clave);
  await enviar(document.querySelector('form'));
  return esperar(() => text().includes(espera));
}
const formMovimiento = () => document.querySelector('#mov-tipo')?.closest('form');

await col('productos').updateOne({ slug: SLUG }, { $set: { stock: 4, stockMinimo: 0 } });
// Con stock de muestra sin confirmar (se marca antes de entrar: la lista del panel se carga una vez)
const MUESTRA = 'motor-baterias-04';
await col('productos').updateOne({ slug: MUESTRA }, { $set: { stock: 5, stockDeMuestra: true }, $unset: { sku: 1 } });

// 1. El dueño registra una entrada desde el editor
check('dueño: entra', await entrar(ADMIN, 'Editar productos'));
check('lista: sin productos con mínimo no hay aviso de stock bajo', !text().includes('con stock bajo'));
await go(`/admin/editar/producto/${SLUG}`);
await esperar(() => !!document.querySelector('#mov-tipo') && text().includes('Todavía no hay movimientos'));
check('editor: muestra el inventario con el formulario y el historial vacío', !!formMovimiento() && text().includes('Stock: 4'));
setValor(document.querySelector('#mov-tipo'), 'entrada');
setValor(document.querySelector('#mov-cantidad'), '6');
setValor(document.querySelector('#mov-motivo'), 'Factura 991 del proveedor');
await enviar(formMovimiento());
await esperar(() => text().includes('Stock: 4 → 10'));
check('entrada: avisa el stock nuevo', text().includes('Listo: entrada de 6 unidades. Stock: 4 → 10.'));
check('entrada: el historial la muestra con motivo y usuario', text().includes('Factura 991 del proveedor') && text().includes(ADMIN.email) && text().includes('+6'));
check('base: el stock quedó en 10', (await col('productos').findOne({ slug: SLUG }))?.stock === 10);
check('ficha: el campo stock muestra el nuevo valor', document.querySelector('#stock')?.value === '10', document.querySelector('#stock')?.value);

// 2. Una merma mayor que el stock no se registra
setValor(document.querySelector('#mov-tipo'), 'merma');
await sleep(50);
setValor(document.querySelector('#mov-cantidad'), '11');
setValor(document.querySelector('#mov-motivo'), 'Se cayó la caja');
await enviar(formMovimiento());
check('merma: avisa que el stock no puede quedar negativo', text().includes('no puede quedar negativo'));
check('base: el stock sigue en 10', (await col('productos').findOne({ slug: SLUG }))?.stock === 10);
setValor(document.querySelector('#mov-cantidad'), '3');
await enviar(formMovimiento());
await esperar(() => text().includes('Stock: 10 → 7'));
check('merma: se registra y resta', (await col('productos').findOne({ slug: SLUG }))?.stock === 7 && text().includes('-3'));

// 3. Stock mínimo desde la ficha: aviso en la lista
setValor(document.querySelector('#stock-minimo'), '8');
await sleep(100);
await enviar(document.querySelector('#stock').closest('form'));
await esperar(() => text().includes('Guardado'));
const d = await col('productos').findOne({ slug: SLUG });
check('ficha: guarda el mínimo sin tocar el stock', d?.stockMinimo === 8 && d?.stock === 7, JSON.stringify({ min: d?.stockMinimo, stock: d?.stock }));
check('ficha: guardar sin cambiar el stock no anota un ajuste', (await col('movimientos_inventario').countDocuments({ producto: SLUG, tipo: 'ajuste' })) === 0);
check('editor: muestra el aviso de stock bajo', text().includes('Stock bajo'));
await go('/admin/productos');
await esperar(() => text().includes('Editar productos'));
check('lista: avisa que hay 1 producto con stock bajo', text().includes('Hay 1 producto con stock bajo'));
await click(boton(/Ver solo esos/));
check('lista: el filtro deja solo ese producto', /1 resultado(?!s)/.test(text()) && !!document.querySelector(`a[href="/admin/editar/producto/${SLUG}"]`), (text().match(/\d+ resultados?/) || [])[0]);

// 4. Stock por confirmar: el campo parte vacío y escribir el mismo número de la muestra lo confirma
const deMuestra = async () => (await col('productos').findOne({ slug: MUESTRA }))?.stockDeMuestra;
const campoStock = () => document.querySelector('#stock');
await go(`/admin/editar/producto/${MUESTRA}`);
await esperar(() => !!campoStock());
check('por confirmar: el campo parte vacío y lo explica', campoStock()?.value === '' && text().includes('Por confirmar. La tienda dice'), campoStock()?.value);
setValor(document.querySelector('#stock-minimo'), '1');
await sleep(100);
await enviar(campoStock().closest('form'));
await esperar(() => text().includes('Guardado'));
check('por confirmar: guardar otro dato no lo confirma', (await deMuestra()) === true && campoStock()?.value === '');
setValor(campoStock(), '5');
await sleep(100);
setValor(campoStock(), '');
await sleep(100);
check('por confirmar: borrar lo escrito lo deja como estaba', campoStock()?.value === '' && text().includes('Por confirmar. La tienda dice'));
setValor(campoStock(), '5');
await sleep(100);
await enviar(campoStock().closest('form'));
await esperar(() => text().includes('Guardado'));
const conf = await col('productos').findOne({ slug: MUESTRA });
check('por confirmar: escribir el mismo número lo confirma', conf?.stockDeMuestra === false && conf?.stock === 5 && campoStock()?.value === '5' && !text().includes('Por confirmar. La tienda dice'), JSON.stringify({ m: conf?.stockDeMuestra, s: conf?.stock, v: campoStock()?.value }));
await col('productos').updateOne({ slug: MUESTRA }, { $set: { stockMinimo: 0 } });

// 5. El vendedor ve el historial, sin el formulario
await crearOActualizarAdmin(VENDEDOR.email, VENDEDOR.clave, '', 'vendedor');
await go('/admin/cuenta');
await esperar(() => !!boton(/Salir/));
await click(boton(/Salir/));
check('vendedor: entra', await entrar(VENDEDOR, 'Consultar productos'));
check('vendedor: ve el aviso de stock bajo', text().includes('Hay 1 producto con stock bajo'));
// La lista se dibuja de a 100: se busca el producto, como haría el dueño
setValor(document.querySelector('input[type="search"]'), SLUG);
await sleep(150);
const enlace = document.querySelector(`a[href="/admin/inventario/${SLUG}"]`);
check('vendedor: el producto abre su inventario (no el editor)', !!enlace && !document.querySelector(`a[href="/admin/editar/producto/${SLUG}"]`));
await go(`/admin/inventario/${SLUG}`);
await esperar(() => text().includes('Factura 991'));
check('vendedor: ve el historial', text().includes('Factura 991 del proveedor') && text().includes('Se cayó la caja'));
check('vendedor: no ve el formulario de movimientos', !document.querySelector('#mov-tipo') && !boton(/Registrar movimiento/));

await sleep(50);
console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
