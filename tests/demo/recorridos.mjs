import { go, text, $$, click, path, close, sleep, w, server } from './harness.mjs';
const { FUNCIONES } = await server.ssrLoadModule('/src/config/site.ts');
let ok = 0, fail = 0; const res = [];
const check = (name, cond, extra = '') => { (cond ? ok++ : fail++); res.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' :: ' + extra : ''}`); };
const setSel = async (sel, v) => { const set = Object.getOwnPropertyDescriptor(w.HTMLSelectElement.prototype, 'value').set; set.call(sel, v); sel.dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(200); };
const precios = () => $$('article').map((a) => (a.textContent.match(/\$([\d.]+)/) || [])[1]).filter(Boolean).map((x) => +x.replace(/\./g, ''));

// HOME
await go('/'); await sleep(500);
let t = text();
const h2 = $$('h2').map((h) => h.textContent.trim());
check('home: hero sin lo que pidió sacar el dueño (sin buscador por moto, párrafo ni botones de catálogo y mayorista)', !$$('form#buscador').length && !/Buscador por moto|Importamos motos 0 km/i.test($$('main')[0]?.textContent ?? t) && !/Ver catálogo|Soy mayorista/i.test($$('section')[0]?.textContent));
check('home: hero sin franja de cifras', !$$('section')[0]?.textContent.match(/Repuestos en stock/i));
check('home: tarjeta "10 modelos" de Motos 0 km', $$('a[href="/motos"]').some((a) => /10 modelos/i.test(a.textContent) && /Motos 0 km/.test(a.textContent)));
check('home: sin cinta de categorías ni "Explora todo el catálogo"', !/EXPLORA TODO EL/i.test(t) && !$$('.animate-marquee').length);
check('home: bento Baterías -> /repuestos/baterias', $$('a[href="/repuestos/baterias"]').some((a) => /Baterías/.test(a.textContent)));
check('home: sin "Motor y encendido"', !/Motor y encendido/i.test(t));
check('home: "Ver las 10 motos"', /Ver las 10 motos/.test(t));
check('home: bento "10 modelos"', /10 modelos/.test(t));
check('home: testimonios de Chile, sin Madrid/Navarra', /Maipú/.test(t) && !/Madrid|Navarra/.test(t));
// Del 21 de diciembre al 20 de marzo se suma la franja de verano (mismas fechas que esVerano en OlaVerano.tsx)
const hoy = new Date(), dia = (hoy.getMonth() + 1) * 100 + hoy.getDate();
const verano = dia >= 1221 || dia <= 320;
check('home: 8 secciones (hero h1 + beneficios + 6 con título), más la franja en verano', $$('h1').length === 1 && h2.length === (verano ? 7 : 6), h2.join(' | '));
const playa = $$('.playa')[0];
check('home: la playa con scroll es el hero solo en verano', !!playa === verano);
if (playa) {
  const ofertas = [...playa.querySelectorAll('.oferta, .final')];
  const { MOTOS } = await server.ssrLoadModule('/src/data/catalogo.ts');
  const precioDe = (id) => '$' + MOTOS.find((m) => m.id === id).precio.toLocaleString('es-CL');
  check('home: cada ola muestra el precio del catálogo y lleva a la ficha', ['motorrad-ttx250', 'motorrad-r150-negra', 'motorrad-ttx150-azul'].every((id, i) => ofertas[i]?.querySelector('.precio')?.textContent === precioDe(id) && ofertas[i].querySelector(`a[href="/motos/${id}"]`)) && ofertas[3]?.querySelector('b')?.textContent === precioDe('motorrad-r250-azul'));
  check('home: la animación se puede saltar y el video, pausar', /Saltar animación/.test(playa.textContent) && !!playa.querySelector('.playa__pausa[aria-label]'));
}
check('home: la franja de verano aparece solo en sus fechas', !!$$('#franja-verano').length === verano);
check('home: el hero tiene los botones "Ver motos" y "Buscar repuesto"', [['/motos', 'Ver motos'], ['/repuestos', 'Buscar repuesto']].every(([href, texto]) => $$('section')[0]?.querySelector(`a[href="${href}"]`)?.textContent === texto));
check('home: el horario es el mismo en la barra de arriba, el local y el pie, con el sábado', ['Lunes a viernes 09:30 a 18:00', 'Sábados 10:00 a 14:00'].every((h) => t.split(h).length - 1 === 3) && !/18:30/.test(t), (t.match(/Lunes a viernes.{0,50}/g) || []).join(' | '));
const iClientes = h2.findIndex((x) => /nuestros clientes/i.test(x));
check('home: los testimonios van justo antes de "Comprar un repuesto sin apostar"', iClientes >= 0 && /sin apostar/i.test(h2[iClientes + 1] ?? ''), h2.join(' | '));
check('home: sin venta por mayor en el encabezado ni en las secciones', !/Compra por mayor/i.test(h2.join(' ')) && !$$('a[href="/mayoristas"]').length && !/por mayor|mayorista/i.test(t));
check('home: tarjeta de moto con precio', /1\.690\.000/.test(t));
check('home: "Cotizar por WhatsApp" en tarjetas de moto', $$('a').filter((a) => /Cotizar por WhatsApp/.test(a.textContent)).length >= 4);
check('home: sin rutas de imagen borradas', !$$('img').some((i) => /img\/brand\/|fachada|logo\.png/.test(i.getAttribute('src'))));

// CATÁLOGO: productos con foto que mandó el dueño el 29 de diciembre (cilindros, rectificadores, ejes de levas y rodilleras)
for (const [ruta, visibles, producto] of [
  ['/repuestos/pistones-y-cilindros', 24, /Cilindro Completo GN125/i],
  ['/repuestos/sistema-electrico', 17, /Rectificador Gixxer 150/i],
  ['/repuestos/ejes-de-levas', 13, /Eje de Levas Honda NXR150 Bross/i],
  ['/accesorios/guantes-y-protecciones', 9, /Guantes de moto con protecciones/i],
]) {
  await go(ruta); await sleep(200);
  const { productosPorFamilia } = await server.ssrLoadModule('/src/data/catalogo.ts');
  const [, familia, sub] = ruta.split('/');
  check(`${ruta}: ${visibles} productos publicados`, productosPorFamilia(familia, sub).length === visibles && producto.test(text()), String(productosPorFamilia(familia, sub).length));
}
check('protecciones: Vemar Colores y Scoyco con el precio confirmado', /48\.600/.test(text()) && /74\.520/.test(text()));
await go('/repuestos/valvulas-y-culata'); await sleep(200);
check('ejes de levas: el enlace antiguo de Válvulas y culata lleva al nuevo', path() === '/repuestos/ejes-de-levas' && !/Válvulas y culata/i.test(text()), path());
await go('/producto/repuestos-rectificadores-09'); await sleep(200);
check('ficha: sin stock conocido dice "Consultar disponibilidad" y no "Agotado"', /Consultar disponibilidad/.test(text()) && !/Agotado por ahora/.test(text()));

// MOTOS
await go('/motos'); t = text();
check('/motos: 10 modelos disponibles', /10 modelos disponibles/.test(t));
const tipos = $$('button').map((b) => b.textContent.trim()).filter((x) => ['Todas','Calle','Deportivas','Touring','Enduro','Custom','ATV'].includes(x));
check('/motos: solo tipos que existen', tipos.join(',') === 'Todas,Calle,Deportivas,Touring', tipos.join(','));
const orden = $$('select[aria-label="Ordenar"] option').map((o) => o.value);
check('/motos: orden por precio visible (hay precios)', orden.includes('precio-asc'), orden.join(','));
const selOrden = document.querySelector('select[aria-label="Ordenar"]');
await setSel(selOrden, 'precio-asc');
let p = precios();
check('/motos: menor precio ascendente', p.length === 10 && p.every((x, i) => !i || p[i - 1] <= x), p.join(','));
await setSel(selOrden, 'precio-desc');
p = precios();
check('/motos: mayor precio descendente', p.length === 10 && p.every((x, i) => !i || p[i - 1] >= x), p.join(','));
await click($$('button').find((b) => b.textContent.trim() === 'Deportivas'));
check('/motos: filtro Deportivas = 6 (R150, R250 y ZX)', /6 modelos disponibles/.test(text()));

// FICHA MOTO
await go('/motos/motorrad-zx250r'); t = text();
check('ficha moto: nombre y descripción', /Motorrad ZX250R/.test(t) && /deportiva más completa/.test(t));
check('ficha moto: precio de lista', /Precio de lista/.test(t) && /2\.990\.000/.test(t));
const btns = $$('a,button').map((b) => b.textContent.trim());
const iW = btns.findIndex((x) => /Cotizar por WhatsApp/.test(x)), iR = btns.findIndex((x) => x === 'Reservar');
check('ficha moto: Cotizar por WhatsApp antes que Reservar', iW >= 0 && iR > iW);
const waBtn = $$('a').find((a) => /Cotizar por WhatsApp/.test(a.textContent));
check('ficha moto: WhatsApp es el botón verde lleno', /bg-\[#25D366\]/.test(waBtn?.className ?? ''));
await click($$('button').find((b) => b.textContent.trim() === 'Reservar'));
check('ficha moto: abre la reserva', !!document.getElementById('reserva'));
const rel = $$('h2').find((h) => /También te puede/.test(h.textContent));
const relBox = rel?.closest('div.mt-16');
check('ficha moto: "También te puede interesar" con 4 motos', !!relBox && relBox.querySelectorAll('article').length === 4);
const otra = relBox.querySelector('article h3 a[href^="/motos/"]');
const dest = otra.getAttribute('href');
await click(otra);
check('ficha moto: relacionada navega y cierra la reserva', path() === dest && !document.getElementById('reserva'), path());
await go('/motos/moto-01');
check('ficha moto: id antiguo -> "Moto no encontrada"', /Moto no encontrada/.test(text()));

// NOSOTROS
await go('/nosotros'); t = text();
check('nosotros: "10 Modelos 0 km"', /10\s*Modelos 0 km/i.test(t));
check('nosotros: sin foto de fachada', !$$('img').some((i) => /fachada/.test(i.getAttribute('src'))));

// CATÁLOGO, FICHA PRODUCTO, CARRITO, CHECKOUT
await go('/repuestos/baterias');
const cards = $$('article');
check('/repuestos/baterias: 7 productos', cards.length === 7, String(cards.length));
if (FUNCIONES.tiendaOnline) {
  await click(cards[0].querySelector('button'));
  check('carrito: agregar suma 1', /1/.test(document.querySelector('[aria-label="Ver carrito"]')?.textContent ?? ''));
} else {
  check('cards: "Cotizar" por WhatsApp, sin carrito', cards.every((c) => /Cotizar/.test(c.textContent) && c.querySelector('a[href^="https://wa.me/"]')) && !document.querySelector('[aria-label="Ver carrito"]'));
}
await go('/producto/motor-baterias-01'); t = text();
if (FUNCIONES.tiendaOnline) check('ficha producto: precio y "Agregar al carrito"', /Agregar al carrito/.test(t) && /\$/.test(t));
else check('ficha producto: precio y "Cotizar por WhatsApp"', /Cotizar por WhatsApp/.test(t) && !/Agregar al carrito/.test(t) && /\$/.test(t));
check('ficha producto: WhatsApp "¿Le sirve a mi moto?"', $$('a').some((a) => /Le sirve a mi moto/.test(a.textContent) && /wa\.me|whatsapp/.test(a.href)));
if (FUNCIONES.tiendaOnline) {
  await go('/checkout'); t = text();
  check('checkout: muestra el producto del carrito', /Revisa tu carrito/.test(t) && /Batería/.test(t));
}

await go('/mayoristas'); check('/mayoristas: en pausa, lleva a /contacto', window.location.pathname === '/contacto');
await go('/nosotros'); check('/nosotros: sin venta por mayor', !/por mayor|mayorista/i.test(text()));
for (const [pth, re] of [['/contacto', /CENTRO DE OPERACIONES|Contacto/i], ['/no-existe', /404|no encontrada|no existe/i]]) {
  await go(pth); check(`${pth}: carga`, re.test(text()));
}
// Funciones apagadas en src/config/site.ts: su ruta debe dar 404 y no debe haber enlaces a ellas
const apagadas = [...(FUNCIONES.cuentas ? [] : ['/login', '/cuenta']), ...(FUNCIONES.tiendaOnline ? [] : ['/checkout']), ...(FUNCIONES.admin ? [] : ['/admin'])];
for (const pth of apagadas) { await go(pth); check(`${pth}: apagada, da 404`, /404|no existe/i.test(text())); }
if (FUNCIONES.cuentas) {
  await go('/login'); check('/login: carga', /Iniciar sesión/i.test(text()));
  if (FUNCIONES.admin) {
    const atajo = $$('a[href="/admin/login"]').find((a) => /panel de administración/i.test(a.textContent));
    check('/login: botón demo al panel del dueño', !!atajo && /SOLO DEMO/.test(text()));
    if (atajo) { await click(atajo); for (let i = 0; i < 60 && !/Panel/.test(text()); i++) await sleep(100); check('/login: el botón abre el panel del dueño', path().startsWith('/admin') && /Panel/.test(text()), path()); }
  }
}
await go('/');
check('footer: "Baterías" -> /repuestos/baterias', $$('footer a').some((a) => a.getAttribute('href') === '/repuestos/baterias' && a.textContent.trim() === 'Baterías'));
const links = [...new Set($$('a[href^="/"]').map((a) => a.getAttribute('href')))];
const rotos = [];
for (const l of links) { await go(l); if (/P[aá]gina no encontrada|Error 404/i.test(text())) rotos.push(l); }
check(`home: ${links.length} enlaces internos sin 404`, !rotos.length, rotos.join(','));
check('home: sin enlaces a funciones apagadas', !links.some((l) => apagadas.some((a) => l === a || l.startsWith(a + '/') || l.startsWith(a + '?'))), links.join(','));

console.log(res.join('\n'));
console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
