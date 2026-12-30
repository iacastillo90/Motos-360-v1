import { existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { go, text, $$, click, path, close, sleep, w, server, llamadas, API_URL } from './harness.mjs';
let ok = 0, fail = 0; const res = [];
const check = (name, cond, extra = '') => { (cond ? ok++ : fail++); res.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' :: ' + extra : ''}`); };
const setSel = async (sel, v) => { const set = Object.getOwnPropertyDescriptor(w.HTMLSelectElement.prototype, 'value').set; set.call(sel, v); sel.dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(200); };
const conMedida = (i) => +i.getAttribute('width') > 0 && +i.getAttribute('height') > 0;
const PUBLIC = fileURLToPath(new URL('../../public', import.meta.url));
/** Rutas fijas (de /public) del src y el srcset de las imágenes de la página que no existen en el repo. */
const imagenesFaltantes = () => [...new Set($$('img').flatMap((i) => [i.getAttribute('src'), ...(i.getAttribute('srcset') || '').split(',').map((x) => x.trim().split(' ')[0])]))]
  .filter((u) => u && u.startsWith('/') && !u.startsWith('//') && !u.startsWith('/v1/') && !existsSync(PUBLIC + u));
const precios = () => $$('article').map((a) => (a.textContent.match(/\$([\d.]+)/) || [])[1]).filter(Boolean).map((x) => +x.replace(/\./g, ''));

// HOME
await go('/'); await sleep(500);
let t = text();
// Secciones de la página: los h2 del pie (Catálogo, Motos 360, Contacto oficial) no cuentan
const h2 = $$('main h2').map((h) => h.textContent.trim());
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
check('home: el hero tiene los botones "Ver motos" y "Buscar repuesto"', [['/motos', 'Ver motos'], ['/repuestos', 'Buscar repuesto']].every(([href, texto]) => $$('[data-zona="inicio-portada"]')[0]?.querySelector(`a[href="${href}"]`)?.textContent === texto));
check('home: el horario es el mismo en la barra de arriba, el local y el pie, con el sábado', ['Lunes a viernes 09:30 a 18:00', 'Sábados 10:00 a 14:00'].every((h) => t.split(h).length - 1 === 3) && !/18:30/.test(t), (t.match(/Lunes a viernes.{0,50}/g) || []).join(' | '));
const iClientes = h2.findIndex((x) => /nuestros clientes/i.test(x));
check('home: los testimonios van justo antes de "Comprar un repuesto sin apostar"', iClientes >= 0 && /sin apostar/i.test(h2[iClientes + 1] ?? ''), h2.join(' | '));
check('home: sin venta por mayor en el encabezado ni en las secciones', !/Compra por mayor/i.test(h2.join(' ')) && !$$('a[href="/mayoristas"]').length && !/por mayor|mayorista/i.test(t));
check('home: tarjeta de moto con precio', /1\.690\.000/.test(t));
check('home: "Cotizar por WhatsApp" en tarjetas de moto', $$('a').filter((a) => /Cotizar por WhatsApp/.test(a.textContent)).length >= 4);
const bentoImgs = $$('section img').filter((i) => /\/img\/bento\//.test(i.getAttribute('src')));
check('home: 12 fotos bento (6 por modo) con srcset, sizes y medida', bentoImgs.length === 12 && bentoImgs.every((i) => /-320\.webp 320w/.test(i.getAttribute('srcset')) && i.getAttribute('sizes') && conMedida(i)), String(bentoImgs.length));
const logoMenu = document.querySelector('header img');
check('home: logo del menú con versiones 1x/2x y medida', /motos360-logo-128\.webp 128w/.test(logoMenu?.getAttribute('srcset')) && /-256\.webp 256w/.test(logoMenu?.getAttribute('srcset')) && conMedida(logoMenu) && logoMenu.getAttribute('loading') === 'eager');
const emblema = document.querySelector('footer img');
check('home: emblema del pie con versiones 225/450, medida y lazy', /emblema-fondo-oscuro-225\.webp 225w/.test(emblema?.getAttribute('srcset')) && conMedida(emblema) && emblema.getAttribute('loading') === 'lazy');
const pista = document.querySelector('footer picture img');
check('home: imagen del pie decorativa, lazy, con medida y recorte para celular', pista?.getAttribute('alt') === '' && pista.getAttribute('loading') === 'lazy' && conMedida(pista) && /pista-celular\.webp/.test(document.querySelector('footer picture source')?.getAttribute('srcset')));
const sinMedida = $$('img').filter((i) => !conMedida(i)).map((i) => i.getAttribute('src'));
check('home: fotos de producto, moto, bento y marca con width/height', !sinMedida.some((u) => /\/img\/(bento|repuestos|lubricantes|accesorios|motos)\/|\/brand\//.test(u)), sinMedida.join(','));
check('home: src y srcset apuntan a archivos que existen', !imagenesFaltantes().length, imagenesFaltantes().join(','));
check('home: sin rutas de imagen borradas', !$$('img').some((i) => /img\/brand\/|fachada|logo\.png/.test(i.getAttribute('src'))));
// Hero sin motion (6.3, T1): botón para pausar el video y selector de WhatsApp con animación CSS
const pausa = document.querySelector('button[aria-label="Pausar video de fondo"]');
check('home: botón "Pausar video de fondo" (aria-pressed)', pausa?.getAttribute('aria-pressed') === 'true' || pausa?.getAttribute('aria-pressed') === 'false');
check('home: el video no lleva src en el HTML (se pide después de cargar)', !document.querySelector('section video')?.getAttribute('src'));
await click($$('a[href^="https://wa.me/"]').find((a) => a.dataset.waDirecto === undefined));
const dialogo = document.querySelector('[role="dialog"][aria-labelledby="wa-selector-titulo"]');
check('WhatsApp: abre el selector de número', !!dialogo && dialogo.classList.contains('anim-wa-hoja'));
document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
await sleep(400);
check('WhatsApp: Escape cierra el selector (tras la animación de salida)', !document.querySelector('[aria-labelledby="wa-selector-titulo"]'));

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

// CATÁLOGO Y FICHA PRODUCTO (se cotiza por WhatsApp; no hay carrito)
await go('/repuestos/baterias');
const cards = $$('article');
check('/repuestos/baterias: 7 productos', cards.length === 7, String(cards.length));
check('cards: "Cotizar" por WhatsApp, sin carrito', cards.every((c) => /Cotizar/.test(c.textContent) && c.querySelector('a[href^="https://wa.me/"]')) && !document.querySelector('[aria-label="Ver carrito"]'));
const fotosCards = cards.map((c) => c.querySelector('img'));
check('catálogo: primera fila sin lazy y con fetchpriority alto (2 primeras)', fotosCards.slice(0, 2).every((i) => i.getAttribute('loading') === 'eager' && i.getAttribute('fetchpriority') === 'high'));
check('catálogo: 3.ª y 4.ª sin lazy ni prioridad; desde la 5.ª, lazy', fotosCards.slice(2, 4).every((i) => i.getAttribute('loading') === 'eager' && !i.getAttribute('fetchpriority')) && fotosCards.slice(4).every((i) => i.getAttribute('loading') === 'lazy'));
check('catálogo: fotos con srcset 480/1200, sizes y medida', fotosCards.every((i) => /-480\.webp 480w, .*-1200\.webp 1200w$/.test(i.getAttribute('srcset')) && i.getAttribute('sizes') && conMedida(i)));
check('catálogo: src y srcset apuntan a archivos que existen', !imagenesFaltantes().length, imagenesFaltantes().join(','));
await go('/producto/motor-baterias-01'); t = text();
const fotoFicha = $$('main img')[0];
check('ficha producto: foto principal con prioridad alta, srcset y medida', !!fotoFicha?.getAttribute('alt') && fotoFicha.getAttribute('loading') === 'eager' && fotoFicha.getAttribute('fetchpriority') === 'high' && /480w, .*1200w/.test(fotoFicha.getAttribute('srcset')) && conMedida(fotoFicha));
check('ficha producto: relacionados sin prioridad y lazy', $$('main article img').length > 0 && $$('main article img').every((i) => !i.getAttribute('fetchpriority') && i.getAttribute('loading') === 'lazy'));
check('ficha producto: precio y "Cotizar por WhatsApp"', /Cotizar por WhatsApp/.test(t) && !/Agregar al carrito/.test(t) && /\$/.test(t));
check('ficha producto: WhatsApp "¿Le sirve a mi moto?"', $$('a').some((a) => /Le sirve a mi moto/.test(a.textContent) && /wa\.me|whatsapp/.test(a.href)));

await go('/mayoristas'); check('/mayoristas: en pausa, lleva a /contacto', window.location.pathname === '/contacto');
await go('/nosotros'); check('/nosotros: sin venta por mayor', !/por mayor|mayorista/i.test(text()));
for (const [pth, re] of [['/contacto', /CENTRO DE OPERACIONES|Contacto/i], ['/no-existe', /404|no encontrada|no existe/i]]) {
  await go(pth); check(`${pth}: carga`, re.test(text()));
}
// Páginas de demostración que se quitaron (cuentas simuladas): dan 404 y no hay enlaces a ellas. El carro y el checkout ahora son reales (ver compra.mjs)
const quitadas = ['/login', '/cuenta'];
for (const pth of quitadas) { await go(pth); check(`${pth}: quitada, da 404`, /404|no existe/i.test(text())); }
await go('/');
check('footer: "Baterías" -> /repuestos/baterias', $$('footer a').some((a) => a.getAttribute('href') === '/repuestos/baterias' && a.textContent.trim() === 'Baterías'));
const links = [...new Set($$('a[href^="/"]').map((a) => a.getAttribute('href')))];
const rotos = [];
for (const l of links) { await go(l); if (/P[aá]gina no encontrada|Error 404/i.test(text())) rotos.push(l); }
check(`home: ${links.length} enlaces internos sin 404`, !rotos.length, rotos.join(','));
check('home: sin enlaces a páginas quitadas', !links.some((l) => quitadas.some((a) => l === a || l.startsWith(a + '/') || l.startsWith(a + '?'))), links.join(','));

// DATOS DESDE LA API
check('api: la tienda pidió el catálogo a la API', llamadas.some((l) => l.u === `${API_URL}/v1/catalogo`));
check('api: el catálogo se pide una sola vez al abrir', llamadas.filter((l) => l.u === `${API_URL}/v1/catalogo`).length === 1);
check('api: ninguna llamada a la API PHP vieja', !llamadas.some((l) => l.u.includes('.php')));
// Sin X-Motos360 ni cookies, el navegador las manda sin preflight OPTIONS (R12 de docs/AUDITORIA-RENDIMIENTO.md)
const publicas = llamadas.filter((l) => [`${API_URL}/v1/catalogo`, `${API_URL}/v1/sitio`].includes(l.u));
check('api: sitio y catálogo se piden sin cabecera propia ni cookies (sin preflight)', publicas.length >= 2 && publicas.every((l) => l.metodo === 'GET' && !l.headers['X-Motos360'] && l.credentials !== 'include'));

console.log(res.join('\n'));
console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
