// Resumen del panel (tarea 4.1) y devolución pendiente contra la API real: el dueño entra y llega al
// resumen, las cifras cuadran con los pedidos de prueba, cada tarjeta abre la lista filtrada, registra la
// devolución de un pedido pagado y anulado, y el vendedor ve los conteos sin montos ni el formulario.
import { go, text, $$, click, path, close, esperar, setValor, enviar, w, mongoose, API_URL, ADMIN } from './harness.mjs';

const { crearOActualizarAdmin } = await import('../../../api/src/modules/auth/auth.service.ts');

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const enlace = (href) => $$('a').find((a) => a.getAttribute('href') === href);
const col = (n) => mongoose.connection.collection(n);
const pesos = (n) => `$${n.toLocaleString('es-CL')}`;
const VENDEDOR = { email: 'vendedor-resumen@motos360.cl', clave: 'clave-vendedor-resumen' };
w.confirm = () => true;

async function entrar(cuenta) {
  await go('/admin');
  await esperar(() => !!document.querySelector('#clave'));
  setValor(document.querySelector('#email'), cuenta.email);
  setValor(document.querySelector('#clave'), cuenta.clave);
  await enviar(document.querySelector('form'));
  return esperar(() => text().includes('Por atender'));
}
async function salir() {
  await go('/admin/cuenta');
  await esperar(() => !!boton(/Salir/));
  await click(boton(/Salir/));
  await esperar(() => !!document.querySelector('#clave'));
}

let n = 0;
/** Pedido de retiro creado en la tienda; `como` lo deja pagado o pagado y anulado. */
async function pedido(como) {
  const r = await fetch(`${API_URL}/v1/pedidos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Motos360': '1' },
    body: JSON.stringify({
      items: [{ productoId: 'motor-baterias-02', cantidad: 1 }],
      cliente: { nombre: 'Camila Pérez', email: `camila${++n}@correo.cl`, telefono: '+56 9 1234 5678' },
      despacho: { tipo: 'retiro' },
      aceptaTerminos: true,
    }),
  });
  const p = await r.json();
  const estado = como === 'anulado' ? 'cancelado' : 'pagado';
  await col('pedidos').updateOne({ numero: p.numero }, { $set: { estado, 'pago.estado': 'approved', 'pago.pagadoEn': new Date() }, $unset: { venceEn: 1 } });
  return p;
}

// Preparación: ventas en línea, un pagado, dos pagados y anulados, una solicitud nueva, un chat listo y stock bajo
await col('sitio').updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
const pagado = await pedido('pagado');
const anulado = await pedido('anulado');
const anulado2 = await pedido('anulado');
check('preparación: se crearon los pedidos', [pagado, anulado, anulado2].every((p) => /^P-/.test(p.numero ?? '')));
const ahora = new Date();
await col('solicitudes').insertMany([
  { numero: 'C-2612-9001', tipo: 'contacto', estado: 'nueva', titulo: 'Consulta por una batería', nombre: 'Jorge', email: 'jorge@correo.cl', datos: {}, creadaEn: ahora, actualizadaEn: ahora },
  {
    numero: 'H-2612-9001', tipo: 'chat', estado: 'nueva', titulo: 'Chat del asistente', nombre: '', email: '', datos: {}, creadaEn: ahora, actualizadaEn: ahora,
    chat: { puntaje: 9, etiqueta: 'lista-para-comprar', acciones: [], mensajes: [], estado: {}, tokenHash: 'x'.repeat(64), expiraEn: new Date(Date.now() + 86_400_000), totalMensajes: 0, eventos: 0 },
  },
]);
await col('productos').updateOne({ slug: 'motor-baterias-03' }, { $set: { stock: 1, stockMinimo: 4 } });

// 1. El dueño entra y llega al resumen
check('dueño: entra y llega al resumen', await entrar(ADMIN));
check('resumen: es la página de entrada (/admin)', path() === '/admin', path());
check('resumen: un h1 y las secciones con h2', document.querySelectorAll('main h1').length === 1 && ['Por atender', 'Ventas pagadas', 'Pedidos por estado'].every((t) => $$('main h2').some((h) => h.textContent.includes(t))));
const pestanas = () => $$('nav[aria-label="Secciones del panel"] a');
check('menú: Inicio es la primera pestaña', pestanas()[0]?.getAttribute('href') === '/admin' && /Inicio/.test(pestanas()[0]?.textContent ?? ''));
const tarjeta = (href) => enlace(href)?.textContent ?? '';
const tDev = () => tarjeta('/admin/pedidos?pendiente=devolucion');
check('resumen: 2 devoluciones pendientes con el monto por devolver', /Devoluciones pendientes\s*2/.test(tDev()) && tDev().includes(pesos(anulado.total + anulado2.total)), tDev());
check('resumen: 1 pedido por preparar y 1 documento pendiente', /Pedidos por preparar\s*1/.test(tarjeta('/admin/pedidos?estado=pagado')) && /Documentos pendientes\s*1/.test(tarjeta('/admin/pedidos?pendiente=documento')));
const hoyVentas = () => $$('section[aria-labelledby="res-ventas"] li')[0]?.textContent ?? '';
check('resumen: ventas de hoy con el monto del pagado (sin los anulados)', hoyVentas().includes(pesos(pagado.total)) && /1 pedido pagado/.test(hoyVentas()), hoyVentas());
check('resumen: solicitudes sin responder y chats listos', /Solicitudes sin responder\s*1/.test(tarjeta('/admin/solicitudes?estado=nueva')) && /Chats listos para comprar\s*1/.test(tarjeta('/admin/solicitudes?tipo=chat&etiqueta=lista-para-comprar&estado=nueva')));
check('resumen: productos con poco stock, con el producto en la lista', /Productos con poco stock\s*1/.test(tarjeta('/admin/productos?stock=bajo')) && !!enlace('/admin/inventario/motor-baterias-03'));
check('resumen: cada tarjeta es un enlace (se usa con el teclado)', $$('main li > a').length >= 14 && $$('main li > a').every((a) => a.getAttribute('href')?.startsWith('/admin')));

// 2. La tarjeta abre la lista filtrada
await click(enlace('/admin/pedidos?pendiente=devolucion'));
await esperar(() => text().includes(anulado.numero) && text().includes(anulado2.numero));
check('pedidos: la tarjeta abre la lista filtrada por devolución pendiente', path() === '/admin/pedidos?pendiente=devolucion', path());
check('pedidos: el filtro queda marcado y solo salen los anulados pagados', boton(/Devolución pendiente/)?.getAttribute('aria-pressed') === 'true' && !text().includes(pagado.numero));
check('pedidos: etiqueta "Devolución pendiente" en la lista', $$(`a[href="/admin/pedidos/${anulado.numero}"]`).some((a) => /Devolución pendiente/.test(a.textContent)));

// 3. El dueño registra la devolución con el monto total y la fecha de hoy por defecto
await go(`/admin/pedidos/${anulado.numero}`);
await esperar(() => !!document.querySelector('#dev-monto'));
check('detalle: etiqueta y bloque de devolución', text().includes('Devolución pendiente') && text().includes('Devolución del dinero'));
const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
const monto = () => document.querySelector('#dev-monto');
check('detalle: monto por defecto = total y fecha = hoy', monto().value === anulado.total.toLocaleString('es-CL') && document.querySelector('#dev-fecha').value === hoy, `${monto().value} ${document.querySelector('#dev-fecha').value}`);
setValor(monto(), String(anulado.total + 1));
await enviar(monto().closest('form'));
check('detalle: no deja registrar más que el total pagado', text().includes('No puede pasar del total pagado'));
setValor(monto(), String(anulado.total));
setValor(document.querySelector('#dev-nota'), 'Operación 987654');
await enviar(monto().closest('form'));
await esperar(() => text().includes('Devolución registrada'));
const enBase = await col('pedidos').findOne({ numero: anulado.numero });
check('detalle: queda registrada en la base con quién la hizo', enBase?.devolucion?.monto === anulado.total && enBase.devolucion.fecha === hoy && enBase.devolucion.registradoPor === ADMIN.email);
check('detalle: muestra la devolución y ya no la etiqueta ni el formulario', text().includes(`${pesos(anulado.total)} el ${hoy}`) && !monto() && !$$('span').some((s) => s.textContent === 'Devolución pendiente'));
check('detalle: el historial anota la devolución', text().includes('Devolución registrada:'));

await go('/admin');
await esperar(() => /Devoluciones pendientes\s*1/.test(tDev()));
check('resumen: queda 1 devolución pendiente', /Devoluciones pendientes\s*1/.test(tDev()));
await salir();

// 4. El vendedor ve los conteos sin montos y no puede registrar devoluciones
await crearOActualizarAdmin(VENDEDOR.email, VENDEDOR.clave, 'Vendedor', 'vendedor');
check('vendedor: entra y llega al resumen', await entrar(VENDEDOR));
const ventas = $$('section[aria-labelledby="res-ventas"]')[0]?.textContent ?? '';
check('vendedor: ve cuántos pedidos se pagaron, sin montos', /1 pedido/.test(ventas) && !/\$/.test(ventas), ventas);
check('vendedor: ve la devolución pendiente sin el monto', /Devoluciones pendientes\s*1/.test(tDev()) && !/\$/.test(tDev()), tDev());
await go(`/admin/pedidos/${anulado2.numero}`);
await esperar(() => text().includes('Devolución del dinero'));
check('vendedor: ve la etiqueta pero no el formulario', text().includes('Devolución pendiente') && !monto() && text().includes('La registra un usuario con permiso para anular pedidos'));

await close();
console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
