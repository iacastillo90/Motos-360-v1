// Estadísticas (tarea 4.13, docs/ESTADISTICAS.md) contra la API real: sin aceptar el aviso no se mide nada; al aceptar,
// lo que la persona ve, busca y toca llega al panel → Estadísticas; el vendedor no ve montos.
import { go, text, $$, click, path, close, esperar, setValor, enviar, sleep, w, mongoose, llamadas, API_URL, ADMIN } from './harness.mjs';

const { crearOActualizarAdmin } = await import('../../../api/src/modules/auth/auth.service.ts');

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const col = (n) => mongoose.connection.collection(n);
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const mediciones = () => llamadas.filter((l) => l.u === `${API_URL}/v1/medicion`);
const conteo = async (tipo, clave) => (await col('estadisticas_dia').findOne({ tipo, clave }))?.n ?? 0;
const aviso = () => document.querySelector('section[aria-label="Aviso de cookies"]');
const elegir = async (texto) => { await esperar(() => !!aviso()); await click([...aviso().querySelectorAll('button')].find((b) => b.textContent.trim() === texto)); };
const P = 'motor-baterias-02';

// Al ocultar la pestaña, la tienda manda lo que tenga junto (igual que al cerrar o cambiar de app)
let oculta = false;
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (oculta ? 'hidden' : 'visible') });
const mandar = async () => {
  oculta = true;
  document.dispatchEvent(new w.Event('visibilitychange'));
  oculta = false;
  await sleep(300);
};

// 1. Sin aceptar
await go('/repuestos');
await go(`/producto/${P}`);
await elegir('Rechazar');
await go('/');
await click(document.querySelector('[data-zona="inicio-familias"] a'));
await mandar();
check('sin aceptar: no se manda ninguna medición ni se guarda nada en el navegador', mediciones().length === 0 && !localStorage.getItem('motos360:visita'));

// 2. Con el aviso aceptado
await go('/');
await click($$('footer button').find((b) => b.textContent.trim() === 'Preferencias de cookies'));
await elegir('Aceptar');
await click(document.querySelector('[data-zona="inicio-familias"] a'));
await go('/repuestos');
await esperar(() => !!document.querySelector('#catalogo-buscar'));
for (const t of ['bat', 'bateria']) setValor(document.querySelector('#catalogo-buscar'), t);
await sleep(100);
await go('/repuestos/baterias');
await esperar(() => !!document.querySelector('#catalogo-buscar'));
setValor(document.querySelector('#catalogo-buscar'), 'turbina espacial');
await sleep(100);
await go(`/producto/${P}`);
await click($$('[data-zona="ficha-producto"] a[href^="https://wa.me/"]').find((a) => /Cotizar por WhatsApp/.test(a.textContent)));
await click(document.querySelector('[role="dialog"] a[data-wa-directo]'));
await sleep(300);
// El botón flotante no es de un producto, aunque se toque en una ficha
await click(document.querySelector('[data-zona="whatsapp-flotante"]'));
await click(document.querySelector('[role="dialog"] a[data-wa-directo]'));
await mandar();
check('aceptado: una visita, con id al azar', (await conteo('visita', 'total')) === 1 && /^[a-f0-9]{32}$/.test(JSON.parse(localStorage.getItem('motos360:visita')).id));
check('aceptado: cuenta las páginas', (await conteo('pagina', '/')) === 1 && (await conteo('pagina', '/producto')) === 1);
check('aceptado: cuenta el producto visto', (await conteo('producto', P)) === 1);
check('búsqueda: cuenta lo que quedó escrito, no cada letra', (await conteo('busqueda', 'bateria')) === 1 && (await conteo('busqueda', 'bat')) === 0);
check('búsqueda: anota la que no encontró nada', (await col('estadisticas_dia').findOne({ clave: 'turbina espacial' }))?.sinResultados === 1);
check('WhatsApp: cuenta el producto cotizado, y no el botón flotante', (await conteo('whatsapp', P)) === 1);
check('zonas: cuenta los clics por zona', (await conteo('zona', 'inicio-familias')) === 1 && (await conteo('zona', 'whatsapp-flotante')) === 1);
check('la medición viaja sin cookies', mediciones().length > 0 && mediciones().every((l) => l.credentials === 'omit'));

// 3. Las zonas de la página existen en la lista de la API
const { ZONAS_TIENDA } = await import('../../../../packages/shared/src/estadisticas.ts');
const zonas = new Set();
for (const r of ['/', '/motos', '/repuestos', `/producto/${P}`, '/carro']) {
  await go(r);
  await sleep(200);
  $$('[data-zona]').forEach((z) => zonas.add(z.dataset.zona));
}
check('zonas: todas las de la tienda tienen nombre en el panel', zonas.size >= 14 && [...zonas].every((z) => z in ZONAS_TIENDA), [...zonas].join());

// 4. El panel
const entrar = async (c) => {
  await go('/admin');
  await esperar(() => !!document.querySelector('#clave'));
  setValor(document.querySelector('#email'), c.email);
  setValor(document.querySelector('#clave'), c.clave);
  await enviar(document.querySelector('form'));
  return esperar(() => text().includes('Por atender'));
};
await col('pedidos').insertOne({
  numero: 'P-9999-0001', token: 'x', estado: 'pagado', conAsistente: true, documentos: [], historial: [], creadoEn: new Date(),
  lineas: [{ productoId: P, nombre: 'Batería de prueba', imagen: '', precioUnitario: 45000, cantidad: 1 }],
  subtotal: 45000, costoDespacho: 0, total: 45000,
  cliente: { nombre: 'Ana', email: 'ana@correo.cl', telefono: '1' }, despacho: { tipo: 'retiro' }, pago: { estado: 'approved', pagadoEn: new Date() },
});
check('panel: entra', await entrar(ADMIN));
const menu = () => document.querySelector('nav[aria-label="Secciones del panel"]');
const seccion = () => [...menu().querySelectorAll('button')].find((b) => /Estadísticas/.test(b.textContent));
const submenu = () => document.getElementById(seccion().getAttribute('aria-controls'));
const hijos = () => [...submenu().querySelectorAll('a')];
check('menú: Estadísticas parte cerrado', seccion()?.getAttribute('aria-expanded') === 'false' && submenu().hidden);
await click(seccion());
check('menú: al abrirlo salen sus cinco páginas', !submenu().hidden && hijos().map((a) => a.textContent).join('|') === 'Visitas|Productos|Ventas|Asistente|Zonas calientes');
await click(hijos()[0]);
await esperar(() => text().includes('En línea ahora'));
check('visitas: muestra las cifras y desde cuándo se mide', path() === '/admin/estadisticas/visitas' && /En línea ahora\s*1/.test(text()) && /Hoy\s*1\s*visitas/.test(text()) && text().includes('Se mide desde el'), text().slice(0, 600));
check('visitas: el gráfico tiene nombre y su tabla', !!document.querySelector('main [role="img"][aria-label^="Visitas por día"]') && document.querySelectorAll('main table tbody tr').length === 30);
await click(boton(/^Por mes$/));
await esperar(() => document.querySelectorAll('main table tbody tr').length === 12);
check('periodo: por mes queda en la dirección y cambia la tabla', path().endsWith('?por=mes') && document.querySelectorAll('main table tbody tr').length === 12 && boton(/^Por mes$/).getAttribute('aria-pressed') === 'true');
await click(hijos()[1]);
await esperar(() => text().includes('Por los que más preguntan'));
check('productos: vistos, buscados y preguntados', text().includes('“bateria”') && text().includes('No encontró nada') && text().includes('1 por WhatsApp · 0 desde el asistente'));
await click(hijos()[2]);
await esperar(() => text().includes('Productos más vendidos'));
check('ventas: el dueño ve los montos', document.querySelector('main').textContent.includes('$45.000'));
await click(hijos()[3]);
await esperar(() => text().includes('Terminaron en compra'));
check('asistente: cuenta la compra de quien conversó', /Terminaron en compra\s*1/.test(text()));
await click(hijos()[4]);
await esperar(() => text().includes('Lo más tocado'));
check('zonas: muestra el nombre de la zona', text().includes('Familias') && text().includes('Botón flotante de WhatsApp'));
const antes = mediciones().length;
await mandar();
document.dispatchEvent(new w.Event('visibilitychange'));
check('el panel no se mide a sí mismo', mediciones().length === antes);

await click(boton(/Salir/));
await crearOActualizarAdmin('vende@motos360.cl', 'clave-vendedor-123', 'Vendedor', 'vendedor');
await entrar({ email: 'vende@motos360.cl', clave: 'clave-vendedor-123' });
await go('/admin/estadisticas/ventas');
await esperar(() => text().includes('Productos más vendidos'));
check('vendedor: ve cantidades y ningún monto', /1 pedido/.test(text()) && !document.querySelector('main').textContent.includes('$'));

// 5. El equipo no suma: este navegador ya entró al panel, y sigue marcado aunque cierre la sesión
const sinMedir = async () => {
  const [antes, visitas] = [mediciones().length, await conteo('visita', 'total')];
  await go('/');
  await click(document.querySelector('[data-zona="inicio-familias"] a'));
  await go(`/producto/${P}`);
  await mandar();
  document.dispatchEvent(new w.Event('visibilitychange'));
  await sleep(300);
  return mediciones().length === antes && (await conteo('visita', 'total')) === visitas && !localStorage.getItem('motos360:visita');
};
check('equipo: con el aviso aceptado, la tienda no se mide después de entrar al panel', JSON.parse(localStorage.getItem('motos360:consentimiento')).analitica === true && (await sinMedir()));
await go('/admin');
await esperar(() => !!boton(/Salir/));
await click(boton(/Salir/));
await esperar(() => !!document.querySelector('#clave'));
check('equipo: tampoco después de salir del panel', localStorage.getItem('motos360:equipo') === '1' && (await sinMedir()));

await close();
console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
