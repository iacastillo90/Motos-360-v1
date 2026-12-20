// Widget del asistente (tarea 5.4, docs/CHATBOT.md 7.5) y mapa de Google con un clic (decisión del dueño, opción A).
// Asistente: apagado no aparece ni llama a la API; encendido aparece (nunca en /admin), abre con teclado como
// diálogo accesible, no crea la conversación hasta el primer botón o texto, muestra tarjetas con precio y stock
// de la API real, ofrece WhatsApp y pide nombre y teléfono solo con consentimiento. Mapa: sin iframe ni
// llamadas a Google hasta pulsar "Ver mapa".
import { go, $$, click, close, sleep, w, esperar, setValor, enviar, recargar, llamadas, mongoose, API_URL } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const tecla = (key, el = document.activeElement ?? document.body, extra = {}) =>
  el.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra }));
const activo = () => document.activeElement;
const burbuja = () => document.querySelector('button[aria-haspopup="dialog"][aria-label*="asistente" i]');
const dialogo = () => document.querySelector('[role="dialog"][aria-labelledby="asistente-titulo"]');
const botonDe = (texto, raiz = dialogo()) => [...(raiz?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === texto);
const llamadasAsistente = () => llamadas.filter((l) => l.u.startsWith(`${API_URL}/v1/asistente/`));
const deGoogle = () => llamadas.filter((l) => /google\./.test(l.u));

const sitio = mongoose.connection.collection('sitio');
const original = (await sitio.findOne({ _id: 'principal' })).contenido;

// ---------- Mapa: nada de Google hasta el clic ----------
await go('/');
await esperar(() => !!document.querySelector('[data-mapa-diferido]'));
check('inicio: el mapa no trae iframe al abrir la página', !document.querySelector('iframe'));
check('inicio: sin llamadas a Google antes del clic', deGoogle().length === 0, deGoogle().map((l) => l.u).join(' | '));
const verMapa = $$('button').find((b) => b.textContent.startsWith('Ver mapa'));
check('inicio: botón real "Ver mapa" con aviso para lectores de pantalla', verMapa?.tagName === 'BUTTON' && verMapa.type === 'button' && /Google Maps/.test(verMapa.textContent));
check('inicio: enlace alternativo a Google Maps en pestaña nueva', $$('[data-mapa-diferido] a').some((a) => a.href === original.contacto.mapsLink && a.target === '_blank'));
verMapa.focus();
await click(verMapa);
const iframe = document.querySelector('iframe');
check('inicio: al pulsar "Ver mapa" se inserta el iframe del panel', iframe?.getAttribute('src') === original.contacto.mapsEmbed);
check('inicio: el iframe tiene título y el foco pasa al mapa', !!iframe?.title && activo() === iframe);

await go('/contacto');
await esperar(() => !!document.querySelector('[data-mapa-diferido]'));
check('contacto: el mapa no trae iframe hasta el clic', !document.querySelector('iframe'));
await click($$('button').find((b) => b.textContent.startsWith('Ver mapa')));
check('contacto: al pulsar "Ver mapa" aparece el mapa', document.querySelector('iframe[title^="Ubicación"]')?.getAttribute('src') === original.contacto.mapsEmbed);

// ---------- Asistente apagado (valor por defecto del sitio) ----------
await go('/');
await sleep(200);
check('apagado: no aparece el botón del asistente', !burbuja());
check('apagado: la tienda no llama a /v1/asistente', llamadasAsistente().length === 0);

// ---------- Asistente encendido ----------
await sitio.updateOne({ _id: 'principal' }, { $set: { 'contenido.asistente': { activo: true } } });
await recargar();
await esperar(() => !!document.querySelector('main'), 10000);
await go('/');
check('encendido: aparece el botón flotante', await esperar(() => !!burbuja()));
check('encendido: es un botón real con aria-expanded="false"', burbuja()?.tagName === 'BUTTON' && burbuja().getAttribute('aria-expanded') === 'false');
check('encendido: no hay ningún diálogo antes de pulsarlo', !dialogo());

await go('/admin');
await sleep(300);
check('/admin: el asistente no aparece en el panel', !burbuja());
await go('/repuestos');
check('catálogo: el botón está en las demás páginas públicas', await esperar(() => !!burbuja()));

// Abrir con teclado: el botón recibe el foco y Enter lo activa (un <button> nativo dispara click)
const b0 = burbuja();
b0.focus();
await click(b0);
check('abrir: se descarga el widget y abre el diálogo', await esperar(() => !!dialogo()));
check('abrir: aria-modal y aria-expanded="true"', dialogo()?.getAttribute('aria-modal') === 'true' && burbuja().getAttribute('aria-expanded') === 'true');
check('abrir: el foco entra al campo de texto', await esperar(() => activo()?.id === 'asistente-texto'));
check('abrir: el diálogo se describe con el aviso de privacidad, que enlaza a /privacidad', document.getElementById(dialogo().getAttribute('aria-describedby'))?.querySelector('a[href="/privacidad"]') !== null);
check('abrir: muestra los botones de inicio', ['Buscar repuesto por moto', 'Ver motos', 'Despacho y retiro', 'Horarios y ubicación', 'Hablar con un vendedor'].every((t) => !!botonDe(t)));
check('abrir: no crea la conversación al abrir (nada enviado a la API)', llamadasAsistente().length === 0);
check('abrir: las respuestas se anuncian (role="log" con aria-live)', dialogo().querySelector('[role="log"]')?.getAttribute('aria-live') === 'polite');

// Tab da la vuelta dentro del diálogo
const enfocables = [...dialogo().querySelectorAll('a[href],button,input:not([tabindex="-1"])')].filter((el) => !el.closest('.hidden'));
enfocables.at(-1).focus();
tecla('Tab');
check('teclado: Tab desde el último vuelve al primero (no sale al fondo)', activo() === enfocables[0]);

// Botón de inicio → respuesta de la API real
await click(botonDe('Ver motos'));
await esperar(() => !text(dialogo()).includes('Escribiendo'));
const pm = llamadasAsistente().at(-1);
check('botón: POST /v1/asistente/mensajes', pm?.u === `${API_URL}/v1/asistente/mensajes` && pm.metodo === 'POST');
check('botón: va sin cookies y con el encabezado anti-CSRF', pm?.credentials === 'omit' && pm.headers['X-Motos360'] === '1');
const guardado = JSON.parse(sessionStorage.getItem('motos360:asistente') ?? 'null');
check('botón: la conversación (id y token) queda en sessionStorage', /^A-\d{4}-\d+$/.test(guardado?.conversacion?.id ?? '') && /^[a-f0-9]{48}$/.test(guardado?.conversacion?.token ?? ''));
check('botón: el foco pasa a la respuesta nueva', dialogo().contains(activo()) && activo() !== document.getElementById('asistente-texto'));

// Texto libre → tarjetas con precio y stock reales
const prod = await mongoose.connection.collection('productos').findOne({ oculto: { $ne: true }, eliminadoEn: null, stock: { $gt: 2 }, precio: { $gt: 0 } });
const palabra = prod?.nombre?.split(/\s+/).find((p) => p.length >= 5) ?? 'aceite';
setValor(document.getElementById('asistente-texto'), palabra);
await enviar(document.getElementById('asistente-texto').form);
await esperar(() => !text(dialogo()).includes('Escribiendo'), 5000);
const tarjetas = [...dialogo().querySelectorAll('li')];
check(`texto "${palabra}": muestra tarjetas de producto`, tarjetas.length > 0, text(dialogo()).slice(-300));
check('tarjetas: con precio en pesos y stock', tarjetas.length > 0 && tarjetas.every((li) => /\$[\d.]+|Precio a consultar/.test(li.textContent) && /Stock|Últimas|Agotado/.test(li.textContent)));
check('tarjetas: el enlace a la ficha es una ruta de la tienda', tarjetas.every((li) => li.querySelector('a')?.getAttribute('href')?.startsWith('/producto/')));
check('texto: el campo se vacía y limita a 300 caracteres', document.getElementById('asistente-texto').value === '' && document.getElementById('asistente-texto').maxLength === 300);

// Hablar con un vendedor → WhatsApp con el mensaje armado y formulario con consentimiento
await click(botonDe('Hablar con un vendedor'));
await esperar(() => !text(dialogo()).includes('Escribiendo'));
const wa = [...dialogo().querySelectorAll('a[href^="https://wa.me/"]')];
check('vendedor: ofrece WhatsApp con el mensaje armado (sin pasar por el selector)', wa.length > 0 && wa.every((a) => new URL(a.href).searchParams.get('text')?.length > 10 && a.dataset.waDirecto !== undefined && a.target === '_blank'));
const form = document.getElementById('asistente-nombre')?.form;
check('vendedor: formulario de nombre y teléfono', !!form && !!document.getElementById('asistente-telefono'));
check('vendedor: casilla de consentimiento sin marcar y aviso con enlace a /privacidad', form?.querySelector('input[type="checkbox"]')?.checked === false && !!form?.querySelector('a[href="/privacidad"]'));
if (form) {
  setValor(document.getElementById('asistente-nombre'), 'Ana Prueba');
  setValor(document.getElementById('asistente-telefono'), '+56 9 1234 5678');
  const antes = llamadasAsistente().length;
  await enviar(form);
  const casilla = form.querySelector('input[type="checkbox"]');
  check('consentimiento: sin la casilla no se envía y el foco va a ella', llamadasAsistente().length === antes && casilla.getAttribute('aria-invalid') === 'true' && activo() === casilla);
  casilla.checked = true;
  await enviar(form);
  await esperar(() => llamadasAsistente().length > antes && !document.getElementById('asistente-nombre'), 5000);
  check('consentimiento: con la casilla se envía a /v1/asistente/contacto', llamadasAsistente().at(-1)?.u === `${API_URL}/v1/asistente/contacto`);
  const chat = await mongoose.connection.collection('solicitudes').findOne({ numero: guardado?.conversacion?.id });
  check('consentimiento: el chat guarda nombre, teléfono y consentimiento', chat?.nombre === 'Ana Prueba' && !!chat?.chat?.consentimiento?.en);
}

// Escape cierra y devuelve el foco al botón flotante
tecla('Escape');
await sleep(100);
check('cerrar: Escape cierra el diálogo', !dialogo());
check('cerrar: el foco vuelve al botón del asistente', activo() === burbuja() && burbuja().getAttribute('aria-expanded') === 'false');

// Ver una ficha con la conversación abierta suma a la intención de compra
const nEventos = llamadasAsistente().filter((l) => l.u.endsWith('/eventos')).length;
await go(`/producto/${prod?.slug ?? prod?._id}`);
await sleep(300);
check('ficha: con conversación en la pestaña avisa "ver_ficha"', llamadasAsistente().filter((l) => l.u.endsWith('/eventos')).length === nEventos + 1);

// Al volver a abrir, el historial sigue (sessionStorage)
await click(burbuja());
await esperar(() => !!dialogo());
check('reabrir: el historial de la pestaña se conserva', /Ver motos/.test(text(dialogo())) && /Ana Prueba/.test(text(dialogo())));
tecla('Escape');
await sleep(100);

// Sin conversación en la pestaña, la tienda no manda eventos
sessionStorage.clear();
const n2 = llamadasAsistente().length;
await go('/repuestos');
await go(`/producto/${prod?.slug ?? prod?._id}`);
await sleep(300);
check('ficha: sin conversación no se manda nada al asistente', llamadasAsistente().length === n2);

// Deja el contenido como estaba
await sitio.updateOne({ _id: 'principal' }, { $set: { contenido: original } });

console.log(`${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);

function text(el) {
  return (el?.textContent ?? '').replace(/\s+/g, ' ');
}
