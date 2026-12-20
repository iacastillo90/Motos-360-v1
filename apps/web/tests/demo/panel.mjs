// Flujo del dueño en el panel (/admin) contra la API real: entra con correo y clave, busca una batería,
// cambia nombre, precio, oferta y descripción, oculta otro producto, restaura, revisa solicitudes y sale.
// Cada cambio se revisa en la base (MongoDB) y en la tienda.
import { go, text, $$, click, path, close, sleep, w, esperar, setValor, enviar, recargar, llamadas, mongoose, ADMIN } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const enBase = (slug) => mongoose.connection.collection('productos').findOne({ slug });

// 1. Antes de editar, la tienda muestra el precio original
await go('/producto/motor-baterias-02');
await esperar(() => text().includes('YTX5L-BS'));
check('tienda: precio original de la batería', text().includes('$34.000'));

// 2. Login
await go('/admin/productos');
await esperar(() => !!document.querySelector('#clave'));
check('panel: pide correo y clave', !!document.querySelector('#email') && !!document.querySelector('#clave') && text().includes('Panel de productos'));
setValor(document.querySelector('#email'), ADMIN.email);
setValor(document.querySelector('#clave'), 'mala');
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Correo o clave incorrectos'));
check('panel: clave mala muestra error', text().includes('Correo o clave incorrectos'));
setValor(document.querySelector('#clave'), ADMIN.clave);
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Editar productos'));
check('panel: con la clave entra a la lista', text().includes('Editar productos'));
check('panel: las llamadas que cambian datos llevan la cabecera anti-CSRF', llamadas.filter((l) => l.metodo !== 'GET').every((l) => l.headers['X-Motos360'] === '1'));
check('panel: lista los 172 productos y motos', /172 resultados/.test(text()), (text().match(/\d+ resultados/) || [])[0]);

// 3. Buscar "bateria" (sin tilde)
setValor(document.querySelector('input[type=search]'), 'bateria');
await sleep(200);
const filas = $$('a[href^="/admin/editar/"]');
check('lista: la búsqueda sin tilde encuentra baterías', filas.length === 7 && filas.every((a) => /bater/i.test(a.textContent)), String(filas.length));

// 4. Editar la batería
await click(filas.find((a) => a.getAttribute('href') === '/admin/editar/producto/motor-baterias-02'));
await esperar(() => !!document.querySelector('#precio'));
check('editor: abre con el precio actual', document.querySelector('#precio').value === '34.000', document.querySelector('#precio').value);
setValor(document.querySelector('#precio'), '42990');
setValor(document.querySelector('#oferta'), '45000');
await sleep(100);
check('editor: avisa si la oferta no es menor', text().includes('La oferta debe ser menor'));
setValor(document.querySelector('#oferta'), '39990');
setValor(document.querySelector('#descripcion'), 'Batería sellada, nueva descripción de prueba.');
setValor(document.querySelector('#nombre'), 'Batería Quick Starter YTX5L-BS Gel Renombrada');
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Guardado'));
check('editor: guarda', text().includes('Guardado'));
let d = await enBase('motor-baterias-02');
check('base: quedó guardado en MongoDB', d.precio === 42990 && d.precioOferta === 39990 && d.nombre.endsWith('Gel Renombrada') && d.editadoEn && d.original.precio === 34000, JSON.stringify({ p: d.precio, o: d.precioOferta }));
check('base: la foto y la visibilidad no cambiaron', d.imagen === d.original.imagen && d.oculto === false);

// 5. La tienda muestra el cambio (la pestaña bajó el catálogo de nuevo al guardar)
await go('/producto/motor-baterias-02');
await esperar(() => text().includes('YTX5L-BS'));
check('tienda: muestra el precio de oferta nuevo', text().includes('$39.990'));
check('tienda: muestra la descripción nueva', text().includes('nueva descripción de prueba'));
check('tienda: muestra el nombre nuevo con la misma URL', text().includes('Gel Renombrada') && path() === '/producto/motor-baterias-02', path());

// 6. Un visitante que abre el sitio después ve lo mismo
await recargar();
await go('/repuestos/baterias');
await esperar(() => text().includes('Gel Renombrada'));
check('tienda recién abierta: muestra los datos editados', text().includes('Gel Renombrada') && text().includes('$39.990'));

// 7. Ocultar otro producto
await go('/admin/editar/producto/motor-baterias-01');
await esperar(() => !!document.querySelector('#precio'));
const nombreOculto = document.querySelector('h1').textContent;
const ocultar = $$('input[type=checkbox]').find((c) => c.closest('label')?.textContent.includes('Ocultar del sitio'));
await click(ocultar);
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Guardado'));
check('base: el producto quedó oculto', (await enBase('motor-baterias-01')).oculto === true);
await go('/admin/productos');
await esperar(() => text().includes('Editar productos'));
check('lista: muestra la etiqueta Oculto', $$('a[href="/admin/editar/producto/motor-baterias-01"]').some((a) => /Oculto/.test(a.textContent)));
await recargar();
await go('/repuestos/baterias');
await esperar(() => $$('article').length > 0);
check('tienda: el producto oculto no aparece en su categoría', !text().toLowerCase().includes(nombreOculto.toLowerCase()) && $$('article').length === 6, nombreOculto);

// 8. Restaurar el original
await go('/admin/editar/producto/motor-baterias-02');
await esperar(() => !!boton(/Restaurar original/));
w.confirm = () => true;
await click(boton(/Restaurar original/));
await esperar(() => text().includes('volvió a sus datos originales'));
d = await enBase('motor-baterias-02');
check('base: restaurar vuelve a los datos originales', d.precio === 34000 && d.precioOferta == null && d.editadoEn === null && d.nombre === d.original.nombre);
await go('/producto/motor-baterias-02');
await esperar(() => text().includes('YTX5L-BS'));
check('tienda: vuelve al precio original', text().includes('$34.000') && !text().includes('$39.990'));

// 9. Solicitudes: llega una consulta desde el sitio y el dueño la marca como atendida
await go('/contacto');
await esperar(() => !!document.querySelector('#contacto-nombre'));
setValor(document.querySelector('#contacto-nombre'), 'María González');
setValor(document.querySelector('#contacto-email'), 'maria@correo.cl');
setValor(document.querySelector('#contacto-motivo'), 'tecnico');
setValor(document.querySelector('#contacto-mensaje'), '¿La YTX5L-BS sirve para mi Honda Wave 2022?');
await enviar(document.querySelector('#contacto-nombre').closest('form'));
await esperar(() => text().includes('Mensaje enviado'));
await go('/admin/solicitudes');
await esperar(() => text().includes('María González'));
check('solicitudes: el panel muestra la consulta recién enviada', text().includes('María González') && text().includes('Honda Wave 2022'));
check('solicitudes: la pestaña cuenta 1 nueva', /Solicitudes\s*1/.test(text()));
const selEstado = document.querySelector('select[aria-label^="Estado de"]');
setValor(selEstado, 'cerrada');
await sleep(600);
const sol = await mongoose.connection.collection('solicitudes').findOne({ nombre: 'María González' });
check('base: la consulta quedó cerrada', sol?.estado === 'cerrada', sol?.estado);
check('solicitudes: ya no quedan nuevas', !/Solicitudes\s*1/.test(text()));

// 10. Salir
await go('/admin');
await esperar(() => !!boton(/Salir/));
await click(boton(/Salir/));
await esperar(() => !!document.querySelector('#clave'));
check('panel: salir vuelve a pedir la clave', !!document.querySelector('#clave'), path());
await recargar();
await go('/admin');
await esperar(() => !!document.querySelector('#clave') || text().includes('Editar productos'));
check('panel: después de salir la sesión no sigue abierta', !!document.querySelector('#clave'));

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
