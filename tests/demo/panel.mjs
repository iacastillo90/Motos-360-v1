// Flujo del dueño en el panel real (/admin): entra con clave, busca una batería, cambia su precio,
// oferta y descripción, cambia el título de un producto y de una moto, oculta otro producto, restaura y revisa que la tienda muestre cada cambio.
// La API PHP (public/api) se simula aquí con un fetch falso que imita sus respuestas.
import { go, text, $$, click, path, close, sleep, w } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const esperar = async (cond, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (cond()) return true; await sleep(100); } return false; };
const setValor = (el, valor) => {
  const proto = el.tagName === 'TEXTAREA' ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, String(valor));
  el.dispatchEvent(new w.Event('input', { bubbles: true }));
};
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const enviar = async (form) => { form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(300); };

// --- API falsa: imita public/api/*.php ---
const CLAVE = 'clave-de-prueba-123';
const api = { sesion: false, cambios: { productos: {}, motos: {} }, llamadas: [] };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const sinClave = (obj, clave) => Object.fromEntries(Object.entries(obj).filter(([k]) => k !== clave));
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const metodo = init.method ?? 'GET';
  const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
  api.llamadas.push({ u, metodo, headers: init.headers ?? {} });
  if (u === '/api/sesion.php') {
    if (metodo === 'GET') return json(200, { autenticado: api.sesion, configurado: true });
    if (body.accion === 'login') {
      if (body.clave !== CLAVE) return json(401, { error: 'Clave incorrecta' });
      api.sesion = true;
      return json(200, { autenticado: true });
    }
    api.sesion = false;
    return json(200, { autenticado: false });
  }
  if (u === '/api/cambios.php') {
    if (metodo === 'GET') return json(200, api.cambios);
    if (!api.sesion) return json(401, { error: 'Sesión vencida. Vuelve a ingresar.' });
    const g = body.tipo === 'moto' ? 'motos' : 'productos';
    const resto = sinClave(api.cambios[g], body.id);
    api.cambios[g] = body.restaurar || !Object.keys(body.cambios).length ? resto : { ...resto, [body.id]: body.cambios };
    return json(200, { ok: true, ...api.cambios });
  }
  return json(404, { error: 'no existe' });
};

// 1. Antes de editar, la tienda muestra el precio del repo
await go('/producto/motor-baterias-02');
await esperar(() => text().includes('YTX5L-BS'));
check('tienda: precio original de la batería', text().includes('$34.000'));

// 2. Login
await go('/admin');
await esperar(() => !!document.querySelector('#clave'));
check('panel: pide clave', !!document.querySelector('#clave') && text().includes('Panel de productos'));
setValor(document.querySelector('#clave'), 'mala');
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Clave incorrecta'));
check('panel: clave mala muestra error', text().includes('Clave incorrecta'));
setValor(document.querySelector('#clave'), CLAVE);
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Editar productos'));
check('panel: con la clave entra a la lista', text().includes('Editar productos'));
check('panel: las llamadas POST llevan la cabecera anti-CSRF', api.llamadas.filter((l) => l.metodo === 'POST').every((l) => l.headers['X-Motos360'] === '1'));
check('panel: no muestra el panel de demostración', !text().includes('Dashboard') && !text().includes('Bodega'));

// 3. Buscar "bateria" (sin tilde)
setValor(document.querySelector('input[type=search]'), 'bateria');
await sleep(200);
const filas = $$('a[href^="/admin/editar/"]');
check('lista: la búsqueda sin tilde encuentra baterías', filas.length > 0 && filas.every((a) => /bater/i.test(a.textContent)), String(filas.length));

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
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Guardado'));
check('editor: guarda', text().includes('Guardado'));
const guardado = api.cambios.productos['motor-baterias-02'];
check('api: solo se envía lo que cambió', guardado && guardado.precio === 42990 && guardado.precioOferta === 39990 && !('foto' in guardado) && !('oculto' in guardado), JSON.stringify(guardado));

// 5. La tienda muestra el cambio
await go('/producto/motor-baterias-02');
await esperar(() => text().includes('YTX5L-BS'));
check('tienda: muestra el precio de oferta nuevo', text().includes('$39.990'));
check('tienda: muestra la descripción nueva', text().includes('nueva descripción de prueba'));

// 5b. Cambiar el título de un producto
const TITULO = 'Pastillas de freno CBF delanteras con lengüeta';
const bajo = (s) => s.toLowerCase();
await go('/admin/editar/producto/repuestos-frenos-01');
await esperar(() => !!document.querySelector('#titulo'));
check('editor: muestra el campo Título del producto', text().includes('Título del producto'));
check('editor: el título abre con el nombre actual', document.querySelector('#titulo').value === 'Pastillas de freno CBF con lengüeta', document.querySelector('#titulo').value);
setValor(document.querySelector('#titulo'), 'ab');
await enviar(document.querySelector('form'));
await esperar(() => text().includes('El título debe tener'));
check('editor: no deja guardar un título muy corto', text().includes('El título debe tener') && !api.cambios.productos['repuestos-frenos-01']);
setValor(document.querySelector('#titulo'), `  ${TITULO.replace(' con ', '   con ')}  `);
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Guardado'));
const conTitulo = api.cambios.productos['repuestos-frenos-01'];
check('api: guarda solo el título, sin espacios de más', conTitulo && conTitulo.nombre === TITULO && !('precio' in conTitulo), JSON.stringify(conTitulo));
check('editor: el encabezado muestra el título nuevo', bajo(document.querySelector('h1').textContent) === bajo(TITULO), document.querySelector('h1').textContent);

await go('/producto/repuestos-frenos-01');
await esperar(() => bajo(text()).includes(bajo(TITULO)));
check('tienda: la ficha muestra el título nuevo', bajo(document.querySelector('h1')?.textContent ?? '') === bajo(TITULO), document.querySelector('h1')?.textContent);
check('tienda: la pestaña usa el título nuevo', document.title.startsWith(TITULO), document.title);
await go('/repuestos/frenos');
await esperar(() => bajo(text()).includes(bajo(TITULO)));
check('tienda: el catálogo muestra el título nuevo', bajo(text()).includes(bajo(TITULO)));

await go('/admin');
await esperar(() => !!document.querySelector('input[type=search]'));
setValor(document.querySelector('input[type=search]'), 'delanteras con');
await sleep(200);
const filasTitulo = $$('a[href="/admin/editar/producto/repuestos-frenos-01"]');
check('lista: muestra y encuentra el título nuevo', filasTitulo.length === 1 && filasTitulo[0].textContent.includes(TITULO), String(filasTitulo.length));

// 5c. Cambiar el título de una moto
await go('/admin/editar/moto/motorrad-r250-azul');
await esperar(() => !!document.querySelector('#titulo'));
setValor(document.querySelector('#titulo'), 'Motorrad R250 Azul edición 2026');
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Guardado'));
check('api: guarda el título de la moto', api.cambios.motos['motorrad-r250-azul']?.nombre === 'Motorrad R250 Azul edición 2026');
await go('/motos/motorrad-r250-azul');
await esperar(() => bajo(text()).includes('edición 2026'));
check('tienda: la ficha de la moto muestra el título nuevo', bajo(document.querySelector('h1')?.textContent ?? '').includes('edición 2026'));
check('tienda: la pestaña de la moto usa el título nuevo', document.title.startsWith('Motorrad R250 Azul edición 2026'), document.title);
await go('/motos');
await esperar(() => bajo(text()).includes('edición 2026'));
check('tienda: el listado de motos muestra el título nuevo', bajo(text()).includes('edición 2026'));

// 6. Ocultar otro producto
await go('/admin/editar/producto/motor-baterias-01');
await esperar(() => !!document.querySelector('#precio'));
const nombreOculto = document.querySelector('h1').textContent;
const ocultar = $$('input[type=checkbox]').find((c) => c.closest('label')?.textContent.includes('Ocultar del sitio'));
await click(ocultar);
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Guardado'));
check('api: guarda el producto como oculto', api.cambios.productos['motor-baterias-01']?.oculto === true);
await go('/repuestos/baterias');
await sleep(400);
check('tienda: el producto oculto no aparece en su categoría', !text().toLowerCase().includes(nombreOculto.toLowerCase()), nombreOculto);

// 7. Restaurar el original
await go('/admin/editar/producto/motor-baterias-02');
await esperar(() => !!boton(/Restaurar original/));
w.confirm = () => true;
await click(boton(/Restaurar original/));
await esperar(() => text().includes('volvió a sus datos originales'));
check('editor: restaurar borra los cambios', !api.cambios.productos['motor-baterias-02']);
await go('/producto/motor-baterias-02');
await esperar(() => text().includes('YTX5L-BS'));
check('tienda: vuelve al precio original', text().includes('$34.000') && !text().includes('$39.990'));

// 7b. Producto que viene oculto en el catálogo ("Por Editar"): solo se ve en el panel hasta que el dueño lo publica
const POR_EDITAR = 'repuestos-filtros-09';
const filaPorEditar = () => $$(`a[href="/admin/editar/producto/${POR_EDITAR}"]`)[0];
const casillaOcultar = () => $$('input[type=checkbox]').find((c) => c.closest('label')?.textContent.includes('Ocultar del sitio'));
await go('/repuestos/filtros');
await esperar(() => /filtro aceite r15/i.test(text()));
check('tienda: muestra los filtros con el título del Excel', /filtro aceite r15 everestt/i.test(text()));
check('tienda: no muestra los productos "Por Editar"', !/por editar/i.test(text()));
await go('/admin');
await esperar(() => !!document.querySelector('input[type=search]'));
setValor(document.querySelector('input[type=search]'), '7521');
await sleep(200);
check('lista: encuentra por SKU y lo marca oculto', !!filaPorEditar() && /Por Editar/.test(filaPorEditar().textContent) && /Oculto/.test(filaPorEditar().textContent));
await go(`/admin/editar/producto/${POR_EDITAR}`);
await esperar(() => !!document.querySelector('#precio'));
check('editor: abre con "Ocultar del sitio" marcado', casillaOcultar().checked === true);
setValor(document.querySelector('#precio'), '3000');
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Guardado'));
check('api: cambiar solo el precio no lo publica', api.cambios.productos[POR_EDITAR]?.precio === 3000 && !('oculto' in api.cambios.productos[POR_EDITAR]));
await go('/repuestos/filtros');
await sleep(400);
check('tienda: sigue oculto después de cambiar el precio', !/por editar/i.test(text()));
await go(`/admin/editar/producto/${POR_EDITAR}`);
await esperar(() => !!document.querySelector('#titulo'));
setValor(document.querySelector('#titulo'), 'Filtro de aceite GN125 de prueba');
await click(casillaOcultar());
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Guardado'));
check('api: publicarlo guarda oculto = false', api.cambios.productos[POR_EDITAR]?.oculto === false);
await go(`/producto/${POR_EDITAR}`);
await esperar(() => /GN125 de prueba/i.test(text()));
check('tienda: publicado se ve con su título y precio', /GN125 de prueba/i.test(text()) && text().includes('$3.000'));

// 8. Salir
await go('/admin');
await esperar(() => !!boton(/Salir/));
await click(boton(/Salir/));
await esperar(() => !!document.querySelector('#clave'));
check('panel: salir vuelve a pedir la clave', !!document.querySelector('#clave'), path());

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
