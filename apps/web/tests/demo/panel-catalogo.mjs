// Lo nuevo del panel contra la API real: crear un producto y verlo en la tienda, dejarlo sin stock,
// borrarlo, agregar una subcategoría y editar el contenido del sitio (contacto, anuncio, legales).
import { go, text, $$, click, path, close, sleep, w, esperar, setValor, enviar, recargar, mongoose, ADMIN } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const col = (n) => mongoose.connection.collection(n);
w.confirm = () => true;

// Entrar
await go('/admin/productos');
await esperar(() => !!document.querySelector('#clave'));
setValor(document.querySelector('#email'), ADMIN.email);
setValor(document.querySelector('#clave'), ADMIN.clave);
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Editar productos'));
check('panel: la lista ofrece Nuevo producto y Nueva moto', !!$$('a').find((a) => a.getAttribute('href') === '/admin/nuevo/producto') && !!$$('a').find((a) => a.getAttribute('href') === '/admin/nuevo/moto'));
check('panel: las pestañas Categorías y Sitio están', !!$$('a').find((a) => a.getAttribute('href') === '/admin/categorias') && !!$$('a').find((a) => a.getAttribute('href') === '/admin/sitio'));

// 1. Crear un producto
await click($$('a').find((a) => a.getAttribute('href') === '/admin/nuevo/producto'));
await esperar(() => !!document.querySelector('#subcategoria'));
setValor(document.querySelector('#nombre'), 'Kit de arrastre de prueba 428');
setValor(document.querySelector('#familia'), 'repuestos');
await sleep(100);
const subOpciones = [...document.querySelector('#subcategoria').options].map((o) => o.value);
setValor(document.querySelector('#subcategoria'), subOpciones[0]);
setValor(document.querySelector('#marca'), 'DID');
setValor(document.querySelector('#stock'), '7');
setValor(document.querySelector('#precio'), '25990');
setValor(document.querySelector('#descripcion'), 'Cadena y piñones para pruebas.');
await enviar(document.querySelector('form'));
await esperar(() => path().startsWith('/admin/editar/producto/'));
const slug = path().split('/').pop();
check('alta: crea el producto y abre su editor', slug === 'kit-de-arrastre-de-prueba-428', path());
let d = await col('productos').findOne({ slug });
check('base: quedó con precio, stock y subcategoría', d?.precio === 25990 && d?.stock === 7 && d?.categoria === 'repuestos' && d?.subcategoria === subOpciones[0], JSON.stringify({ p: d?.precio, s: d?.stock, c: d?.categoria, sc: d?.subcategoria }));

await go('/admin/productos');
await esperar(() => text().includes('Editar productos'));
check('lista: muestra el producto nuevo con su stock', $$(`a[href="/admin/editar/producto/${slug}"]`).some((a) => /Stock 7/.test(a.textContent)));
check('lista: cuenta 173 resultados', /173 resultados/.test(text()), (text().match(/\d+ resultados/) || [])[0]);

await recargar();
await go(`/producto/${slug}`);
await esperar(() => text().includes('Kit de arrastre de prueba'));
check('tienda: la ficha del producto nuevo se ve', text().includes('Kit de arrastre de prueba 428') && text().includes('$25.990'));

// 2. Dejarlo sin stock desde la ficha
await go(`/admin/editar/producto/${slug}`);
await esperar(() => !!document.querySelector('#stock'));
setValor(document.querySelector('#stock'), '0');
await sleep(100);
await enviar(document.querySelector('#stock').closest('form'));
await esperar(() => text().includes('Guardado'));
d = await col('productos').findOne({ slug });
check('ficha: el stock queda en 0 en la base', d?.stock === 0, String(d?.stock));
await go('/admin/productos');
await esperar(() => text().includes('Editar productos'));
// La lista se dibuja de a 100: se busca el producto, como haría el dueño
setValor(document.querySelector('input[type="search"]'), slug);
await sleep(150);
check('lista: marca Sin stock', $$(`a[href="/admin/editar/producto/${slug}"]`).some((a) => /Sin stock/.test(a.textContent)));

// 3. Borrarlo
await go(`/admin/editar/producto/${slug}`);
await esperar(() => !!boton(/Borrar producto/));
await click(boton(/Borrar producto/));
await esperar(() => path() === '/admin/productos');
d = await col('productos').findOne({ slug });
check('borrar: vuelve a la lista y el producto queda borrado en la base', path() === '/admin/productos' && !!d?.eliminadoEn, path());
await esperar(() => /172 resultados/.test(text()));
check('lista: vuelve a 172 resultados', /172 resultados/.test(text()), (text().match(/\d+ resultados/) || [])[0]);
await recargar();
await go(`/producto/${slug}`);
await sleep(400);
check('tienda: el producto borrado ya no se ve', !text().includes('Kit de arrastre de prueba 428'));

// 4. Categorías: agregar una subcategoría a Repuestos
await go('/admin/categorias');
await esperar(() => !!boton(/Guardar Repuestos/));
const bloque = boton(/Guardar Repuestos/).closest('section');
await click([...bloque.querySelectorAll('button')].find((b) => /Agregar subcategoría/.test(b.textContent)));
const inputs = [...bloque.querySelectorAll('input')];
check('accesibilidad: al agregar una fila el foco va a su campo, que tiene etiqueta', document.activeElement === inputs[inputs.length - 1] && /^Subcategoría \d+ de Repuestos$/.test(inputs[inputs.length - 1].getAttribute('aria-label') ?? ''), inputs[inputs.length - 1]?.getAttribute('aria-label'));
check('accesibilidad: Subir, Bajar y Quitar dicen de qué fila son', [...bloque.querySelectorAll('button[aria-label^="Quitar fila "]')].length >= 2 && !!bloque.querySelector('button[aria-label^="Subir fila 2"]'));
setValor(inputs[inputs.length - 1], 'Transmisión Prueba');
await click(boton(/Guardar Repuestos/));
await esperar(() => text().includes('El menú y el catálogo ya muestran el cambio'));
const familias = await col('familias').find().toArray();
const fam = familias.find((f) => f._id === 'repuestos' || f.id === 'repuestos' || f.slug === 'repuestos');
check('categorías: la subcategoría nueva queda en la base', fam?.subcategorias?.some((s) => s.slug === 'transmision-prueba'), JSON.stringify(fam?.subcategorias?.map((s) => s.slug)));
await recargar();
await go('/repuestos/transmision-prueba');
await sleep(500);
check('tienda: la subcategoría nueva tiene su página', text().includes('Transmisión Prueba'));

// 4b. Familias (4.6): crear una, verla en el menú y en su página, y borrarla
await go('/admin/categorias');
await esperar(() => !!document.querySelector('#familia-nueva'));
check('familias: las de origen no se pueden borrar', !boton(/Borrar familia/));
setValor(document.querySelector('#familia-nueva'), 'Ropa de Prueba');
await enviar(document.querySelector('#familia-nueva').closest('form'));
check('familias: sin subcategoría avisa en el campo', document.activeElement?.id === 'familia-nueva-sub' && text().includes('Escribe al menos una subcategoría'));
setValor(document.querySelector('#familia-nueva-sub'), 'Chaquetas');
await enviar(document.querySelector('#familia-nueva').closest('form'));
await esperar(() => text().includes('Familia Ropa de Prueba creada'));
check('base: la familia queda creada', !!(await col('familias').findOne({ _id: 'ropa-de-prueba' })));
await recargar();
await go('/ropa-de-prueba');
await esperar(() => text().includes('Chaquetas'));
check('tienda: la familia nueva tiene su página y está en el menú', path() === '/ropa-de-prueba' && document.querySelector('h1')?.textContent === 'Ropa de Prueba' && !!document.querySelector('header a[href="/ropa-de-prueba"]') && !document.querySelector('meta[name="description"]')?.content.includes('undefined'));
await go('/admin/categorias');
await esperar(() => !!boton(/Borrar familia/));
w.confirm = () => true;
await click(boton(/Borrar familia/));
await esperar(() => text().includes('Familia Ropa de Prueba borrada'));
check('base: la familia vacía se borra', !(await col('familias').findOne({ _id: 'ropa-de-prueba' })));

// 5. Sitio: cambiar correo, anuncio y aviso legal
await go('/admin/sitio');
await esperar(() => !!document.querySelector('#s-email'));
const medios = [...document.querySelectorAll('#sitio-mediosPago input')];
check('accesibilidad: cada medio de pago tiene etiqueta (antes axe "label", 5 nodos)', medios.length > 0 && medios.every((m, i) => m.getAttribute('aria-label') === `Medio de pago ${i + 1}`), medios.map((m) => m.getAttribute('aria-label')).join('|'));
check('accesibilidad: los botones de las filas nombran la fila', !!document.querySelector('#sitio-mediosPago button[aria-label="Quitar fila 1: Mercado Pago"]'));
check('accesibilidad: ningún campo del editor del sitio queda sin nombre', $$('main input:not([type=file]):not([type=checkbox]), main textarea').every((el) => el.getAttribute('aria-label') || (el.id && document.querySelector(`label[for="${el.id}"]`))));
const medio2 = document.querySelector('#sitio-mediosPago button[aria-label^="Subir fila 2"]');
await click(medio2);
check('accesibilidad: al subir una fila el foco la sigue', document.activeElement?.getAttribute('aria-label')?.startsWith('Bajar fila 1') ?? false, document.activeElement?.getAttribute('aria-label'));
await click(document.activeElement);
check('sitio: carga el correo actual', document.querySelector('#s-email').value === 'ventas@motos360.cl', document.querySelector('#s-email').value);
setValor(document.querySelector('#s-email'), 'hola@motos360.cl');
setValor(document.querySelector('#s-anuncio'), 'Despacho express esta semana: {{despacho}}');
setValor(document.querySelector('#l-aviso'), '');
await click(boton(/Guardar contenido/));
await esperar(() => text().includes('El sitio ya muestra el contenido nuevo'));
check('sitio: guarda', text().includes('El sitio ya muestra el contenido nuevo'), text().slice(-300));
const docs = await Promise.all((await mongoose.connection.db.listCollections().toArray()).filter((c) => /siti/.test(c.name)).map((c) => col(c.name).findOne({ _id: 'principal' })));
check('base: el contenido quedó guardado', JSON.stringify(docs).includes('hola@motos360.cl'));

await recargar();
await go('/contacto');
await esperar(() => text().includes('hola@motos360.cl'));
check('tienda: Contacto muestra el correo nuevo', text().includes('hola@motos360.cl') && !text().includes('ventas@motos360.cl'));
check('tienda: la franja de arriba muestra el anuncio con el dato reemplazado', /Despacho express esta semana: \S/.test(text()) && !text().includes('{{despacho}}'));
const rutaPriv = $$('a').map((a) => a.getAttribute('href')).find((h) => /privacidad/.test(h || '')) || '/privacidad';
await go(rutaPriv);
await sleep(300);
check('tienda: privacidad usa el correo nuevo', text().includes('hola@motos360.cl') && !text().includes('{{email}}'), rutaPriv);

// 6. Un error de validación se muestra y no guarda
await go('/admin/sitio');
await esperar(() => !!document.querySelector('#s-email'));
setValor(document.querySelector('#s-email'), 'no-es-correo');
await click(boton(/Guardar contenido/));
await sleep(600);
check('sitio: un correo mal escrito muestra error', /Contacto:/.test(text()), text().slice(-300));

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
