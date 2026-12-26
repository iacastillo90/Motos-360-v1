// Usuarios y roles del panel (tarea 4.3) contra la API real: el dueño crea un vendedor, el vendedor
// solo ve lo que su rol permite (sin editar productos, sitio, categorías ni usuarios, y sin anular
// pedidos), cambia su clave, y la recuperación por correo crea una clave nueva con el enlace.
// La seguridad real está en la API (apps/api/tests/permisos.test.ts); aquí se revisa lo que se muestra.
import { go, text, $$, click, path, close, sleep, w, esperar, setValor, enviar, mongoose, API_URL, ADMIN } from './harness.mjs';

const { pedirRecuperacion } = await import('../../../api/src/modules/auth/auth.service.ts');

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const enlace = (href) => $$('a').find((a) => a.getAttribute('href') === href);
const col = (n) => mongoose.connection.collection(n);
const VENDEDOR = { email: 'vendedora@motos360.cl', clave: 'clave-vendedora-1' };
w.confirm = () => true;

async function entrar(cuenta, espera) {
  await go('/admin/productos');
  await esperar(() => !!document.querySelector('#clave'));
  setValor(document.querySelector('#email'), cuenta.email);
  setValor(document.querySelector('#clave'), cuenta.clave);
  await enviar(document.querySelector('form'));
  return esperar(() => text().includes(espera));
}
async function salir() {
  await go('/admin/cuenta');
  await esperar(() => !!boton(/Salir/));
  await click(boton(/Salir/));
  await esperar(() => !!document.querySelector('#clave'));
}

// Un pedido pagado, para revisar qué cambios de estado ofrece el panel a cada rol
await col('sitio').updateOne({ _id: 'principal' }, { $set: { 'contenido.tienda.ventaEnLinea': true } });
const rp = await fetch(`${API_URL}/v1/pedidos`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Motos360': '1' },
  body: JSON.stringify({
    items: [{ productoId: 'motor-baterias-02', cantidad: 1 }],
    cliente: { nombre: 'María González', email: 'maria@correo.cl', telefono: '+56 9 1234 5678', rut: '12.345.678-5' },
    despacho: { tipo: 'rm', direccion: 'Av. Siempre Viva 742', comuna: 'Ñuñoa' },
    aceptaTerminos: true,
  }),
});
const { numero } = await rp.json();
check('preparación: se creó un pedido', rp.status === 201 && /^P-/.test(numero ?? ''), String(rp.status));
await col('pedidos').updateOne({ numero }, { $set: { estado: 'pagado' } });
const opcionesEstado = () => $$('#estado option').map((o) => o.value);

// 1. El dueño ve todas las secciones y crea un vendedor
check('dueño: entra', await entrar(ADMIN, 'Editar productos'));
check('dueño: ve Usuarios y Registro', !!enlace('/admin/usuarios') && !!enlace('/admin/registro'));
await go(`/admin/pedidos/${numero}`);
await esperar(() => !!document.querySelector('#estado'));
check('dueño: puede anular un pedido', opcionesEstado().includes('cancelado'), opcionesEstado().join(','));

await go('/admin/usuarios');
await esperar(() => text().includes('Nuevo usuario') && text().includes(ADMIN.email));
check('usuarios: lista al dueño con su rol', text().includes('(tú)'));
setValor(document.querySelector('#nuevo-email'), VENDEDOR.email);
setValor(document.querySelector('#nuevo-nombre'), 'Valentina');
setValor(document.querySelector('#nuevo-rol'), 'vendedor');
setValor(document.querySelector('#nuevo-clave'), VENDEDOR.clave);
await enviar(document.querySelector('#nuevo-email').closest('form'));
await esperar(() => text().includes(`Usuario ${VENDEDOR.email} creado`));
const v = await col('usuarios').findOne({ email: VENDEDOR.email });
check('base: el vendedor quedó creado con su rol y la clave como hash', v?.rol === 'vendedor' && v?.activo === true && /^\$2[aby]\$/.test(v?.claveHash ?? ''), JSON.stringify({ rol: v?.rol }));

await go('/admin/registro');
await esperar(() => text().includes('creó el usuario'));
check('registro: anota quién creó el usuario', text().includes(`${ADMIN.email} creó el usuario ${VENDEDOR.email}`));
await salir();

// 2. El vendedor solo ve lo que su rol permite
check('vendedor: entra y ve los productos solo para consultar', await entrar(VENDEDOR, 'Consultar productos'));
check('vendedor: ve Inicio, Productos, Pedidos y Solicitudes', !!enlace('/admin') && !!enlace('/admin/productos') && !!enlace('/admin/pedidos') && !!enlace('/admin/solicitudes'));
check('vendedor: no ve Categorías, Sitio, Usuarios ni Registro', !enlace('/admin/categorias') && !enlace('/admin/sitio') && !enlace('/admin/usuarios') && !enlace('/admin/registro'));
check('vendedor: no ve Nuevo producto ni enlaces para editar', !enlace('/admin/nuevo/producto') && !enlace('/admin/nuevo/moto') && !$$('a[href^="/admin/editar/"]').length);
check('vendedor: igual ve precios y stock', /\$\d/.test(text()) && /Stock \d/.test(text()));
for (const ruta of ['/admin/sitio', '/admin/configuracion', '/admin/categorias', '/admin/usuarios', '/admin/registro', '/admin/clientes', '/admin/editar/producto/motor-baterias-02', '/admin/nuevo/producto']) {
  await go(ruta);
  await esperar(() => path() === '/admin');
  check(`vendedor: ${ruta} lo devuelve al inicio`, path() === '/admin', path());
}

await go(`/admin/pedidos/${numero}`);
await esperar(() => !!document.querySelector('#estado'));
check('vendedor: puede preparar y despachar, pero no anular', opcionesEstado().includes('preparando') && opcionesEstado().includes('despachado') && !opcionesEstado().includes('cancelado'), opcionesEstado().join(','));
setValor(document.querySelector('#estado'), 'preparando');
await enviar(document.querySelector('#estado').closest('form'));
await esperar(() => text().includes('Guardado'));
check('vendedor: deja el pedido en preparación', (await col('pedidos').findOne({ numero }))?.estado === 'preparando');

// 3. Mi cuenta: cambia su clave
await go('/admin/cuenta');
await esperar(() => !!document.querySelector('#clave-actual'));
check('cuenta: muestra el rol', text().includes('Rol: Vendedor'));
setValor(document.querySelector('#clave-actual'), VENDEDOR.clave);
setValor(document.querySelector('#clave-nueva'), 'otra-clave-vendedora');
setValor(document.querySelector('#clave-repetir'), 'otra-clave-distinta');
await enviar(document.querySelector('#clave-actual').closest('form'));
check('cuenta: avisa si las claves nuevas no son iguales', text().includes('no son iguales'));
check('accesibilidad: el error queda en "Repite la clave", marcado y con el foco', document.querySelector('#clave-repetir').getAttribute('aria-invalid') === 'true' && document.querySelector('#clave-repetir').getAttribute('aria-describedby') === 'clave-repetir-error' && document.activeElement === document.querySelector('#clave-repetir'));
setValor(document.querySelector('#clave-repetir'), 'otra-clave-vendedora');
await enviar(document.querySelector('#clave-actual').closest('form'));
await esperar(() => text().includes('Clave cambiada'));
check('cuenta: cambia la clave y la sesión sigue abierta', text().includes('Clave cambiada') && !document.querySelector('#clave'));
await salir();
check('cuenta: entra con la clave nueva', await entrar({ email: VENDEDOR.email, clave: 'otra-clave-vendedora' }, 'Consultar productos'));
await salir();

// 4. Recuperación de clave
await go('/admin');
await esperar(() => !!boton(/Olvidaste tu clave/));
await click(boton(/Olvidaste tu clave/));
await esperar(() => !!document.querySelector('#email-recuperar'));
setValor(document.querySelector('#email-recuperar'), 'nadie@motos360.cl');
await enviar(document.querySelector('#email-recuperar').closest('form'));
await esperar(() => text().includes('te enviamos un enlace'));
check('recuperar: responde sin decir si el correo existe', text().includes('Si el correo es de un usuario del panel'));

const r = await pedirRecuperacion(VENDEDOR.email);
await go(`/admin/recuperar#t=${r.token}`);
await esperar(() => !!document.querySelector('#clave-nueva'));
check('recuperar: el enlace abre el formulario sin sesión', !!document.querySelector('#clave-nueva') && text().includes('Clave nueva'));
setValor(document.querySelector('#clave-nueva'), 'clave-recuperada-123');
setValor(document.querySelector('#clave-repetir'), 'clave-recuperada-123');
await enviar(document.querySelector('#clave-nueva').closest('form'));
await esperar(() => text().includes('Listo: tu clave nueva'));
check('recuperar: guarda la clave nueva', text().includes('Listo: tu clave nueva'));
check('recuperar: saca el enlace de la barra de direcciones', !w.location.hash, w.location.hash);
check('recuperar: entra con la clave recuperada', await entrar({ email: VENDEDOR.email, clave: 'clave-recuperada-123' }, 'Consultar productos'));
await salir();

await go(`/admin/recuperar#t=${r.token}`);
await esperar(() => !!document.querySelector('#clave-nueva'));
setValor(document.querySelector('#clave-nueva'), 'otra-mas-12345');
setValor(document.querySelector('#clave-repetir'), 'otra-mas-12345');
await enviar(document.querySelector('#clave-nueva').closest('form'));
await esperar(() => text().includes('ya venció'));
check('recuperar: el enlace sirve una sola vez', text().includes('no es válido o ya venció'));

await sleep(50);
console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
