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
check('accesibilidad: el error del login marca los campos y se anuncia', document.querySelector('#clave').getAttribute('aria-invalid') === 'true' && document.querySelector('#clave').getAttribute('aria-describedby') === 'error-entrar' && document.querySelector('#error-entrar')?.getAttribute('role') === 'alert');
check('accesibilidad: mostrar la clave es un interruptor con nombre', $$('button[aria-label="Mostrar clave"]').length === 1 && document.querySelector('button[aria-label="Mostrar clave"]').getAttribute('aria-pressed') === 'false');
setValor(document.querySelector('#clave'), ADMIN.clave);
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Editar productos'));
check('panel: con la clave entra a la lista', text().includes('Editar productos'));
await esperar(() => document.activeElement === document.querySelector('main h1'));
check('accesibilidad: al entrar, el foco pasa del formulario al título de la pantalla', document.activeElement === document.querySelector('main h1'), document.activeElement?.tagName);
check('panel: las llamadas que cambian datos llevan la cabecera anti-CSRF', llamadas.filter((l) => l.metodo !== 'GET').every((l) => l.headers['X-Motos360'] === '1'));
check('panel: lista los 172 productos y motos', /172 resultados/.test(text()), (text().match(/\d+ resultados/) || [])[0]);
// Arriba, los mismos enlaces de la tienda; a la izquierda, las secciones del panel, la cuenta y la salida
const cabecera = document.querySelector('header');
const lateral = document.querySelector('aside');
const enlacesTienda = [...cabecera.querySelectorAll('nav[aria-label="Tienda"] a')].map((a) => a.getAttribute('href'));
check('encabezado: los enlaces de la tienda y ninguna sección del panel', ['/', '/motos', '/repuestos', '/lubricantes', '/accesorios', '/nosotros', '/contacto'].every((h) => enlacesTienda.includes(h)) && [...cabecera.querySelectorAll('a[href^="/admin"]')].every((a) => a.getAttribute('href') === '/admin/cuenta'), enlacesTienda.join(' '));
check('menú lateral: todas las secciones del dueño', $$('nav[aria-label="Secciones del panel"] a').map((a) => a.textContent.replace(/\d.*/, '').trim()).join('|') === 'Inicio|Visitas|Productos|Ventas|Asistente|Zonas calientes|Pedidos|Solicitudes|Clientes|Asistente|Productos|Categorías|Sitio|Testimonios|Usuarios|Sistema local|Registro|Configuración', $$('nav[aria-label="Secciones del panel"] a').map((a) => a.textContent).join('|'));
check('menú lateral: marca la sección actual', lateral.querySelector('[aria-current="page"]')?.getAttribute('href') === '/admin/productos');
// En celular el mismo menú se abre desde el encabezado
const abrirMenu = cabecera.querySelector('button[aria-haspopup="dialog"]');
abrirMenu.focus();
await click(abrirMenu);
const cajon = () => document.querySelector('[role="dialog"][aria-label="Menú del panel"]');
check('celular: el botón Panel abre el menú y le pasa el foco', !!cajon() && cajon().contains(document.activeElement) && cajon().querySelectorAll('nav a').length === 18);
check('celular: el menú lleva al pie Mi cuenta, Ver sitio y Salir', ['Mi cuenta', 'Ver sitio', 'Salir'].every((t) => cajon().textContent.includes(t)));
document.activeElement.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
await esperar(() => !cajon());
check('celular: Escape lo cierra y devuelve el foco al botón', !cajon() && document.activeElement === abrirMenu);
const nombreDe = (el) => (el?.getAttribute('aria-label') || el?.textContent || '').trim();
const verSitio = cabecera.querySelector('a[href="/"][target="_blank"]');
check('encabezado: Mi cuenta, Ver sitio y Salir van arriba, con nombre, y no en el menú lateral', /Mi cuenta/.test(nombreDe(cabecera.querySelector('a[href="/admin/cuenta"]'))) && /Ver sitio/.test(nombreDe(verSitio)) && cabecera.contains(boton(/Salir/)) && !/Mi cuenta|Ver sitio|Salir/.test(lateral.textContent));
check('accesibilidad: esos textos no se esconden con display:none', [...verSitio.parentElement.querySelectorAll('span')].every((s) => !/(^| )hidden( |$)/.test(s.className)));
check('accesibilidad: Ver sitio avisa que abre otra pestaña', /abre en otra pestaña/.test(verSitio?.textContent));
check('accesibilidad: enlace para saltar al contenido', document.querySelector('a[href="#contenido-panel"]')?.textContent.includes('Saltar al contenido') && !!document.querySelector('main#contenido-panel'));
await esperar(() => document.title.startsWith('Productos | Panel'));
check('accesibilidad: título de la pestaña por sección', document.title.startsWith('Productos | Panel'), document.title);
check('accesibilidad: los campos del panel no apagan el anillo de foco', $$('main input, main select, main textarea').every((el) => !el.classList.contains('outline-none')));

// 3. Buscar "bateria" (sin tilde)
setValor(document.querySelector('input[type=search]'), 'bateria');
await sleep(200);
const filas = $$('a[href^="/admin/editar/"]');
check('lista: la búsqueda sin tilde encuentra baterías', filas.length === 7 && filas.every((a) => /bater/i.test(a.textContent)), String(filas.length));

// 4. Editar la batería
await click(filas.find((a) => a.getAttribute('href') === '/admin/editar/producto/motor-baterias-02'));
await esperar(() => !!document.querySelector('#precio'));
check('editor: abre con el precio actual', document.querySelector('#precio').value === '34.000', document.querySelector('#precio').value);
await esperar(() => document.activeElement === document.querySelector('main h1'));
check('accesibilidad: al abrir otra sección el foco va a su título', document.activeElement === document.querySelector('main h1'), document.activeElement?.tagName);
check('accesibilidad: título de la pestaña del editor', document.title.startsWith('Editar producto | Panel'), document.title);
check('accesibilidad: la ayuda queda unida a su campo', document.querySelector('#precio').getAttribute('aria-describedby') === 'precio-ayuda' && !!document.querySelector('#precio-ayuda'));
check('accesibilidad: la subida de foto está dentro de su etiqueta (muestra el foco)', document.querySelector('#foto')?.closest('label')?.className.includes('has-[:focus-visible]:outline-2'));
const nombreAntes = document.querySelector('#nombre').value;
setValor(document.querySelector('#nombre'), 'a');
await enviar(document.querySelector('form'));
check('accesibilidad: nombre corto marca el campo, une el error y le lleva el foco', document.querySelector('#nombre').getAttribute('aria-invalid') === 'true' && document.querySelector('#nombre').getAttribute('aria-describedby') === 'nombre-error' && document.querySelector('#nombre-error')?.getAttribute('role') === 'alert' && document.activeElement === document.querySelector('#nombre'));
check('accesibilidad: Guardar no se deshabilita (no pierde el foco)', !document.querySelector('form button[type=submit]').disabled);
setValor(document.querySelector('#nombre'), nombreAntes);
await sleep(50);
check('accesibilidad: al corregir el nombre se quita el error', document.querySelector('#nombre').getAttribute('aria-invalid') === null);
setValor(document.querySelector('#precio'), '42990');
setValor(document.querySelector('#oferta'), '45000');
await sleep(100);
check('editor: avisa si la oferta no es menor', text().includes('La oferta debe ser menor'));
check('accesibilidad: la oferta inválida queda marcada', document.querySelector('#oferta').getAttribute('aria-invalid') === 'true' && document.querySelector('#oferta').getAttribute('aria-describedby') === 'oferta-error');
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
// La lista se dibuja de a 100: se busca el producto, como haría el dueño
setValor(document.querySelector('input[type="search"]'), 'motor-baterias-01');
await sleep(150);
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

// 9b. Archivar, devolver a la lista y borrar (4.8)
await click(boton(/^\s*Archivar/));
await esperar(() => !text().includes('Honda Wave 2022'));
check('solicitudes: al archivar sale de la lista, se avisa y el foco va al conteo', !text().includes('Honda Wave 2022') && /quedó archivada/.test(text()) && document.activeElement?.tagName === 'P');
setValor(document.querySelector('#filtro-archivadas'), '1');
await esperar(() => text().includes('Honda Wave 2022'));
check('solicitudes: aparece en Archivadas', text().includes('Honda Wave 2022'));
await click(boton(/Devolver a la lista/));
await esperar(() => !text().includes('Honda Wave 2022'));
setValor(document.querySelector('#filtro-archivadas'), '');
await esperar(() => text().includes('Honda Wave 2022'));
check('solicitudes: devuelta a la lista', text().includes('Honda Wave 2022'));

// 9c. Clientes (4.4): la persona que escribió aparece en la lista, se busca y se descarga
await go('/admin/clientes');
await esperar(() => text().includes('1 cliente'));
check('clientes: aparece quien escribió, con su origen', text().includes('María González') && text().includes('maria@correo.cl') && text().includes('Contacto'));
setValor(document.querySelector('input[type="search"]'), 'nadie');
await esperar(() => text().includes('No hay clientes con ese filtro'));
check('clientes: la búsqueda filtra', text().includes('0 clientes') && !text().includes('María González'));
setValor(document.querySelector('input[type="search"]'), 'gonzalez');
await esperar(() => text().includes('María González'));
const descargado = [];
URL.createObjectURL = (b) => { descargado.push(b); return 'blob:prueba'; };
w.HTMLAnchorElement.prototype.click = function () { descargado.push(this.download); };
await click(boton(/Descargar Excel/));
await esperar(() => text().includes('Excel descargado'));
check('clientes: descarga el Excel', descargado[0]?.size > 500 && /^motos360-clientes-\d{4}-\d{2}-\d{2}\.xlsx$/.test(descargado[1] ?? ''), String(descargado[1]));
// 9d. Datos personales: se ven, se descargan y se borran a pedido de la persona
await mongoose.connection.collection('solicitudes').insertOne({ numero: 'K-0000-9999', tipo: 'contacto', estado: 'nueva', titulo: 'Contacto', nombre: 'Rosa Díaz', email: 'rosa@correo.cl', datos: { Mensaje: 'Quiero mis datos' }, archivadaEn: new Date(), creadaEn: new Date(), actualizadaEn: new Date() });
await click(boton(/^\s*Sus datos de María González/));
await esperar(() => text().includes('Descargar sus datos'));
check('datos personales: abre los de un cliente, con el foco en su título', /Datos guardados de maria@correo\.cl/.test(document.activeElement?.textContent ?? ''));
setValor(document.querySelector('#persona-datos'), 'rosa@correo.cl');
await enviar(document.querySelector('#persona-datos').closest('form'));
await esperar(() => text().includes('K-0000-9999'));
check('datos personales: encuentra a quien no está en la lista (archivada)', text().includes('K-0000-9999') && document.querySelector('input[type="checkbox"]')?.checked === true);
descargado.length = 0;
await click(boton(/Descargar sus datos/));
await esperar(() => text().includes('Revísalo antes de enviarlo'));
check('datos personales: descarga el Excel', descargado[0]?.size > 500 && /^motos360-datos-personales-/.test(descargado[1] ?? ''), String(descargado[1]));
const rosa = () => mongoose.connection.collection('solicitudes').findOne({ numero: 'K-0000-9999' });
w.confirm = () => false;
await click(boton(/Borrar sus datos/));
check('datos personales: si no confirma, no se borra', !!(await rosa()));
w.confirm = () => true;
await click(boton(/Borrar sus datos/));
await esperar(() => text().includes('1 registro borrado'));
check('datos personales: se borran y se avisa', text().includes('1 registro borrado') && !(await rosa()));

await go('/admin/solicitudes');
await esperar(() => text().includes('Honda Wave 2022'));

w.confirm = () => false;
await click(boton(/^\s*Borrar K-/));
check('solicitudes: si no confirma, no se borra', !!(await mongoose.connection.collection('solicitudes').findOne({ _id: sol._id })));
w.confirm = () => true;
await click(boton(/^\s*Borrar K-/));
await esperar(() => !text().includes('Honda Wave 2022'));
check('base: la solicitud borrada ya no está', !(await mongoose.connection.collection('solicitudes').findOne({ _id: sol._id })));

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
