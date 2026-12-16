// Flujo del dueño: entra al panel, edita un producto y una moto, crea uno nuevo, oculta otro,
// y revisa que la tienda muestre cada cambio.
import { go, text, $$, click, path, close, sleep, w, server } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const esperar = async (cond, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (cond()) return true; await sleep(100); } return false; };
const setValor = (el, valor) => {
  const proto = el.tagName === 'TEXTAREA' ? w.HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? w.HTMLSelectElement.prototype : w.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, String(valor));
  el.dispatchEvent(new w.Event('input', { bubbles: true }));
  el.dispatchEvent(new w.Event('change', { bubbles: true }));
};
const boton = (re) => $$('button').find((b) => re.test(b.textContent));

// 1. Antes de entrar al panel, la tienda usa el catálogo del repo
await go('/producto/repuestos-frenos-01');
await esperar(() => text().includes('Pastillas de freno CBF'));
check('tienda sin panel: producto original', text().includes('Pastillas de freno CBF con lengüeta'));

// 2. Login de demostración
await go('/admin/login');
await esperar(() => !!boton(/administrador|admin/i));
await click(boton(/acceso r[aá]pido.*admin|administrador/i) || boton(/admin/i));
await sleep(800);
check('login admin', !path().startsWith('/admin/login'), path());

// 2b. Bodega: separada de Productos, sin precios ni "Nuevo Producto"
await esperar(() => $$('a').some((a) => a.textContent.trim() === 'Bodega'));
check('menú: dice Bodega y no Inventario', $$('a').some((a) => a.textContent.trim() === 'Bodega') && !$$('a').some((a) => a.textContent.trim() === 'Inventario'));
await go('/admin/inventario?stock=bajo');
await esperar(() => path().startsWith('/admin/bodega') && text().includes('Unidades en bodega'));
check('bodega: la ruta antigua lleva a Bodega con su filtro', path() === '/admin/bodega?stock=bajo', path());
check('bodega: resumen arriba', ['Unidades en bodega', 'Valor en bodega', 'Bajo el mínimo', 'Agotados'].every((s) => text().includes(s)));
check('bodega: sin columna de precio ni botón Nuevo Producto', !$$('th').some((th) => th.textContent.trim() === 'Precio') && !text().includes('Nuevo Producto'));
check('bodega: indica que fotos y precios se cambian en Productos', text().includes('Bodega solo cuenta unidades'));

// 3. Lista de productos con categorías legibles
await go('/admin/productos');
await esperar(() => text().includes('Pastillas de freno CBF'));
check('panel: lista muestra producto real', text().includes('Pastillas de freno CBF con lengüeta'));
check('panel: categoría con nombre legible', text().includes('Repuestos') && !/\bfocos-delanteros\b/.test(text()));
const filtro = $$('select').find((s) => [...s.options].some((o) => o.value === 'lubricantes'));
check('panel: filtro de categorías usa las de la tienda', !!filtro);
if (filtro) {
  setValor(filtro, 'lubricantes');
  await sleep(600);
  check('panel: filtro lubricantes muestra aceites', /aceite/i.test(text()) && !text().includes('Pastillas de freno CBF'));
}

// 4. Editar nombre, precio, stock y descripción de un producto
await go('/admin/productos/repuestos-frenos-01');
await esperar(() => !!document.querySelector('input[name="nombre"]') && document.querySelector('input[name="nombre"]').value);
const campo = (n) => document.querySelector(`[name="${n}"]`);
check('editor: carga categoría y subcategoría', campo('categoria')?.value === 'repuestos' && campo('subcategoria')?.value === 'frenos', `${campo('categoria')?.value}/${campo('subcategoria')?.value}`);
check('editor: descripción real, sin HTML', campo('descripcion')?.value.startsWith('Juego de pastillas') && !campo('descripcion').value.includes('<'));
setValor(campo('nombre'), 'Pastillas de freno CBF edición dueño');
setValor(campo('precio'), 15990);
setValor(campo('stock'), 4);
setValor(campo('descripcion'), 'Texto nuevo escrito por el dueño para la ficha.');
await sleep(150);
{
  const vista = document.querySelector('[aria-label="Vista previa en la tienda"]');
  const tv = vista?.textContent.replace(/\s+/g, ' ') ?? '';
  check('vista previa: muestra nombre, precio y descripción mientras se edita', tv.includes('edición dueño') && /15\.990/.test(tv) && tv.includes('Texto nuevo escrito por el dueño'), tv.slice(0, 200));
  check('vista previa: muestra el stock', tv.includes('4 unidades disponibles'));
  const btnTarjeta = $$('button').find((b) => b.textContent.trim() === 'Tarjeta del catálogo');
  if (btnTarjeta) await click(btnTarjeta);
  const tv2 = document.querySelector('[aria-label="Vista previa en la tienda"]')?.textContent ?? '';
  check('vista previa: cambia a tarjeta del catálogo', !!btnTarjeta && tv2.includes('Stock: 4'));
}
await sleep(200);
await click(boton(/actualizar producto/i));
await esperar(() => path() === '/admin/productos', 4000);
check('editor: guardar vuelve a la lista', path() === '/admin/productos', path() + ' | ' + text().slice(0, 300));

await go('/producto/repuestos-frenos-01');
await esperar(() => text().includes('edición dueño'));
const t = text();
check('tienda: nombre editado', t.includes('Pastillas de freno CBF edición dueño'));
check('tienda: precio editado', /15\.990/.test(t), t.match(/\$\s?[\d.]+/g)?.slice(0, 4).join(' '));
check('tienda: descripción editada', t.includes('Texto nuevo escrito por el dueño'));
check('tienda: stock editado', /4 (unidades|disponibles|en stock)/i.test(t) || t.includes('Quedan 4') || /\b4\b.*stock|stock.*\b4\b/i.test(t), (t.match(/.{30}stock.{30}/i) || [''])[0]);

// 5. Editar el precio de una moto
await go('/admin/productos');
await esperar(() => text().includes('Pastillas'));
const filtroCat = $$('select').find((s) => [...s.options].some((o) => o.value === 'motos'));
setValor(filtroCat, 'motos');
await sleep(600);
const motoLink = $$('a').find((a) => /\/admin\/productos\/[^/]+$/.test(a.getAttribute('href') || '') && !/nuevo$/.test(a.getAttribute('href')));
check('panel: motos en la lista', !!motoLink);
if (motoLink) {
  const motoId = motoLink.getAttribute('href').split('/').pop();
  await go(`/admin/productos/${motoId}`);
  await esperar(() => document.querySelector('[name="precio"]')?.value !== undefined && document.querySelector('[name="nombre"]')?.value);
  check('editor moto: categoría motos', campo('categoria')?.value === 'motos', campo('categoria')?.value);
  setValor(campo('precio'), 2345000);
  await click(boton(/actualizar producto/i));
  await esperar(() => path() === '/admin/productos');
  await go(`/motos/${motoId}`);
  await esperar(() => /2\.345\.000/.test(text()));
  check('tienda: precio de moto editado', /2\.345\.000/.test(text()));
}

// 6. Ocultar un producto (borrador) y ver que la tienda lo saca
await go('/admin/productos/repuestos-frenos-01');
await esperar(() => document.querySelector('[name="nombre"]')?.value);
const estado = campo('estado');
check('editor: tiene estado publicar/ocultar', !!estado);
if (estado) {
  setValor(estado, 'borrador');
  await click(boton(/actualizar producto/i));
  await esperar(() => path() === '/admin/productos');
  await go('/repuestos/frenos');
  await sleep(500);
  check('tienda: producto en borrador no aparece', !text().includes('edición dueño'));
}

// 7. Formulario de producto nuevo con categorías de la tienda
await go('/admin/productos/nuevo');
await esperar(() => !!document.querySelector('[name="categoria"]'));
check('nuevo: categoría por defecto repuestos/frenos', campo('categoria')?.value === 'repuestos' && campo('subcategoria')?.value === 'frenos');
setValor(campo('categoria'), 'motos');
await sleep(300);
check('nuevo: motos ofrece tipos de moto', [...campo('subcategoria').options].map((o) => o.value).join(',') === 'calle,deportiva,touring,enduro,custom,atv');

// 8. Producto creado en el panel aparece en la tienda
const { adminDataService } = await server.ssrLoadModule('/src/admin/services/index.ts');
const nuevo = await adminDataService.createProducto({
  sku: 'ACC-9001', nombre: 'Casco abatible de prueba', categoria: 'accesorios', subcategoria: 'cascos', marca: 'Genérico',
  descripcionCorta: 'Casco de prueba.', descripcion: 'Casco abatible creado desde el panel.', precio: 59990, precioOferta: null,
  costo: 30000, stock: 5, stockMinimo: 1, compatibilidad: [], esUniversal: false, estado: 'publicado', destacado: false,
  imagenes: [{ url: '/img/accesorios/cascos/cascos-01.webp', orden: 0, esPrincipal: true }],
});
await go('/accesorios/cascos');
await esperar(() => text().includes('Casco abatible de prueba'));
check('tienda: producto nuevo aparece en su categoría', text().includes('Casco abatible de prueba'));
await go(`/producto/${nuevo.id}`);
await esperar(() => text().includes('Casco abatible creado desde el panel'));
check('tienda: ficha del producto nuevo', text().includes('Casco abatible creado desde el panel') && /59\.990/.test(text()));

// 9. Borrar en el panel lo saca de la tienda
await adminDataService.deleteProducto(nuevo.id);
await go('/accesorios/cascos');
await sleep(500);
check('tienda: producto borrado desaparece', !text().includes('Casco abatible de prueba'));

// 10. Precio rápido desde la lista y cambio de precios en %
await go('/admin/productos');
await esperar(() => !!$$('button').find((b) => b.getAttribute('aria-label') === 'Cambiar precio de Pastillas de freno CBF trapezoidales'));
const btnPrecio = $$('button').find((b) => b.getAttribute('aria-label') === 'Cambiar precio de Pastillas de freno CBF trapezoidales');
check('lista: el precio se puede editar con un clic', !!btnPrecio);
if (btnPrecio) {
  await click(btnPrecio);
  const inp = document.querySelector('input[aria-label="Nuevo precio de Pastillas de freno CBF trapezoidales"]');
  check('lista: aparece el campo de precio', !!inp);
  if (inp) {
    setValor(inp, '12990');
    inp.dispatchEvent(new w.FocusEvent('blur', { bubbles: true }));
    inp.dispatchEvent(new w.FocusEvent('focusout', { bubbles: true }));
    await sleep(400);
  }
  await go('/producto/repuestos-frenos-02');
  await esperar(() => /12\.990/.test(text()));
  check('tienda: precio cambiado desde la lista', /12\.990/.test(text()));
}

await go('/admin/productos');
await esperar(() => !!document.querySelector('input[placeholder="Buscar por SKU, nombre, marca..."]'));
setValor(document.querySelector('input[placeholder="Buscar por SKU, nombre, marca..."]'), 'trapezoidales');
await sleep(200);
const todos = document.querySelector('thead input[type="checkbox"]');
if (todos) await click(todos);
const accion = $$('select').find((sel) => [...sel.options].some((o) => o.value === 'precio'));
check('lista: acción masiva de precios en %', !!accion);
if (accion) {
  setValor(accion, 'precio');
  await sleep(150);
  setValor(document.querySelector('input[aria-label="Porcentaje de cambio de precio"]'), '10');
  const confirmOriginal = w.confirm;
  w.confirm = () => true;
  await click(boton(/^aplicar$/i));
  await sleep(500);
  w.confirm = confirmOriginal;
  await go('/producto/repuestos-frenos-02');
  await esperar(() => /14\.300/.test(text()));
  check('tienda: precio subido 10% y redondeado a $100', /14\.300/.test(text()), (text().match(/\$\s?[\d.]+/g) || []).slice(0, 3).join(' '));
}

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
