// Panel → Asistente (tarea 5.5) contra la API real: el dueño enciende el asistente y cambia el umbral,
// ve las conversaciones con su etiqueta y puntaje, convierte una pregunta sin respuesta en sinónimo y
// prueba un texto. El vendedor ve las conversaciones y las preguntas sin respuesta, pero no la configuración.
import { go, text, $$, click, close, sleep, w, esperar, setValor, enviar, mongoose, API_URL, ADMIN } from './harness.mjs';

const { crearOActualizarAdmin } = await import('../../../api/src/modules/auth/auth.service.ts');

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const enlace = (href) => $$('a').find((a) => a.getAttribute('href') === href);
const pestana = (re) => $$('[role="tab"]').find((b) => re.test(b.textContent));
const col = (n) => mongoose.connection.collection(n);
const VENDEDOR = { email: 'vendedor-asistente@motos360.cl', clave: 'clave-vendedor-asis' };
await crearOActualizarAdmin(VENDEDOR.email, VENDEDOR.clave, 'Vendedor', 'vendedor');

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
const tienda = (ruta, body) => fetch(`${API_URL}/v1/asistente/${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Motos360': '1' }, body: JSON.stringify(body) });

// 1. El dueño ve la pantalla con sus cinco pestañas y el asistente apagado
check('dueño: entra', await entrar(ADMIN, 'Editar productos'));
check('menú: tiene Asistente', !!enlace('/admin/asistente'));
await go('/admin/asistente');
await esperar(() => text().includes('Estado: apagado'));
check('asistente: parte apagado', text().includes('Estado: apagado'));
check('pestañas: conversaciones, sin respuesta, configuración, IA y probar', $$('[role="tab"]').map((b) => b.textContent).join('|') === 'Conversaciones|Preguntas sin respuesta|Configuración|Inteligencia artificial|Probar', $$('[role="tab"]').map((b) => b.textContent).join('|'));
check('pestañas: solo la activa entra con Tab', $$('[role="tab"]').filter((b) => b.tabIndex === 0).length === 1 && pestana(/Conversaciones/).getAttribute('aria-selected') === 'true');

// Teclado: flecha a la derecha dos veces llega a Configuración y le pasa el foco
const lista = document.querySelector('[role="tablist"]');
for (let i = 0; i < 2; i++) { lista.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await sleep(100); }
await esperar(() => !!document.querySelector('#asistente-activo'));
check('teclado: las flechas cambian de pestaña y mueven el foco', pestana(/Configuración/).getAttribute('aria-selected') === 'true' && document.activeElement === pestana(/Configuración/));
const panelActivo = document.querySelector('[role="tabpanel"]');
check('pestañas: el panel está unido a su pestaña', panelActivo?.getAttribute('aria-labelledby') === pestana(/Configuración/).id);

// 2. Configuración: enciende, cambia el umbral y el horario humano
check('configuración: muestra el aviso de privacidad y el consentimiento', !!document.querySelector('#asistente-aviso') && !!document.querySelector('#asistente-consentimiento') && text().includes('Ley 21.719'));
check('configuración: cada campo tiene su etiqueta', ['asistente-umbral', 'asistente-horario', 'peso-agregar_carro', 'sin-termino-0', 'faq-respuesta-0'].every((id) => !!document.querySelector(`label[for="${id}"]`)));
await click(document.querySelector('#asistente-activo'));
setValor(document.querySelector('#asistente-umbral'), '30');
setValor(document.querySelector('#asistente-horario'), 'de lunes a viernes desde las 09:30');
await enviar(document.querySelector('form[aria-label="Configuración del asistente"]'));
await esperar(() => text().includes('Guardado. El asistente está encendido'));
check('configuración: guarda y avisa', text().includes('Guardado. El asistente está encendido') && text().includes('Estado: encendido'));
const sitio = await col('sitio').findOne({ _id: 'principal' });
const conf = await col('asistente_config').findOne({ _id: 'principal' });
check('base: encendido en el sitio y umbral 30 en la configuración', sitio?.contenido?.asistente?.activo === true && sitio.contenido.asistente.horarioHumano === 'de lunes a viernes desde las 09:30' && conf?.contenido?.umbral === 30, JSON.stringify({ a: sitio?.contenido?.asistente, u: conf?.contenido?.umbral }));

// Un error de validación se muestra sin perder lo escrito
setValor(document.querySelector('#sin-variantes-0'), '');
await enviar(document.querySelector('form[aria-label="Configuración del asistente"]'));
await esperar(() => /campo: config\.sinonimos\.0\.variantes/.test(text()));
check('configuración: un error dice qué campo revisar', /campo: config\.sinonimos\.0\.variantes/.test(text()), text().slice(-300));
setValor(document.querySelector('#sin-variantes-0'), 'llanta, goma');
check('configuración: la lista con comas se puede escribir', document.querySelector('#sin-variantes-0').value === 'llanta, goma');

// 3. Clientes conversan desde la tienda: una consulta que no entiende y otra lista para comprar
const r1 = await (await tienda('mensajes', { accion: { tipo: 'texto', texto: 'venden pilas de moto' } })).json();
const r2 = await (await tienda('mensajes', { accion: { tipo: 'texto', texto: 'cuanto cuesta el envio' } })).json();
await tienda('eventos', { conversacion: { id: r2.conversacion.id, token: r2.conversacion.token }, evento: 'agregar_carro', productoId: 'motor-baterias-02' });
check('tienda: se crearon dos conversaciones', /^A-/.test(r1.conversacion?.id ?? '') && /^A-/.test(r2.conversacion?.id ?? ''), JSON.stringify(r1).slice(0, 200));

await click(pestana(/Conversaciones/));
await esperar(() => text().includes('2 conversaciones'));
check('conversaciones: lista los dos chats', text().includes('2 conversaciones') && text().includes(r1.conversacion.id) && text().includes(r2.conversacion.id));
setValor(document.querySelector('#filtro-etiqueta'), 'lista-para-comprar');
await esperar(() => text().includes('1 conversaciones'));
check('conversaciones: filtra por etiqueta, con puntaje', text().includes(r2.conversacion.id) && !text().includes(r1.conversacion.id) && text().includes('Lista para comprar') && text().includes('Puntaje 35'));
check('conversaciones: se puede ver el detalle', text().includes('Ver conversación') && text().includes('cuanto cuesta el envio'));

// Borrar una conversación (supresión de datos): pide confirmación
w.confirm = () => false;
await click(boton(/Borrar conversación/));
check('borrar: si no confirma, no borra', text().includes(r2.conversacion.id) && !!(await col('solicitudes').findOne({ numero: r2.conversacion.id })));
setValor(document.querySelector('#filtro-etiqueta'), 'consulta');
await esperar(() => text().includes(r1.conversacion.id));
w.confirm = () => true;
await click(boton(/Borrar conversación/));
await esperar(() => !text().includes(r1.conversacion.id));
check('borrar: confirma y la conversación desaparece de la lista y de la base', !text().includes(r1.conversacion.id) && !(await col('solicitudes').findOne({ numero: r1.conversacion.id })));
check('accesibilidad: al borrar, el foco va al conteo y se anuncia', document.activeElement?.tagName === 'P' && /conversaciones/.test(document.activeElement.textContent) && $$('[role="status"]').some((s) => s.textContent.includes('Conversación borrada')));

// 4. Preguntas sin respuesta: convertir en sinónimo
await click(pestana(/sin respuesta/));
await esperar(() => text().includes('"venden pilas de moto"'));
check('sin respuesta: aparece la pregunta con sus veces', text().includes('"venden pilas de moto"') && text().includes('1 vez'));
const convertir = () => boton(/^Convertir "venden pilas de moto"$/);
check('accesibilidad: Convertir y Marcar resuelta dicen de qué pregunta son', !!convertir() && !!boton(/^Marcar resuelta "venden pilas de moto"$/));
await click(convertir());
await esperar(() => !!document.querySelector('form[aria-label^="Convertir"]'));
let form = document.querySelector('form[aria-label^="Convertir"]');
check('convertir: el foco va al primer campo', document.activeElement === form.querySelector('input'));
form.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
await sleep(200);
check('accesibilidad: Escape cierra el formulario y devuelve el foco a Convertir', !document.querySelector('form[aria-label^="Convertir"]') && document.activeElement === convertir());
await click(convertir());
await esperar(() => !!document.querySelector('form[aria-label^="Convertir"]'));
form = document.querySelector('form[aria-label^="Convertir"]');
setValor(form.querySelector('input'), 'pilas');
setValor(form.querySelector('input[list]'), 'bateria');
await enviar(form);
await esperar(() => text().includes('Listo: "pilas" quedó como sinónimo de "bateria"'));
check('convertir: avisa y la saca de pendientes', text().includes('Listo: "pilas" quedó como sinónimo de "bateria"') && !text().includes('"venden pilas de moto"'));
check('accesibilidad: al salir la pregunta de la lista, el foco va al conteo', document.activeElement?.tagName === 'P' && /preguntas/.test(document.activeElement.textContent), document.activeElement?.outerHTML?.slice(0, 80));
const conf2 = await col('asistente_config').findOne({ _id: 'principal' });
const sr = await col('asistente_sin_respuesta').findOne({ texto: 'venden pilas de moto' });
check('base: sinónimo guardado y pregunta resuelta', conf2.contenido.sinonimos.find((s) => s.termino === 'bateria')?.variantes.includes('pilas') && sr?.estado === 'resuelta');

// 5. Probar
await click(pestana(/Probar/));
await esperar(() => !!document.querySelector('#probar-texto'));
setValor(document.querySelector('#probar-texto'), 'venden pilas de moto');
await enviar(document.querySelector('#probar-texto').closest('form'));
await esperar(() => text().includes('Entendió:'));
check('probar: ya encuentra baterías con el sinónimo nuevo', text().includes('Entendió: productos') && /Bater/i.test(text()));

// 6. Solicitudes tiene el filtro de chats
await go('/admin/solicitudes');
await esperar(() => !!boton(/Chats del asistente/));
check('solicitudes: filtro "Chats del asistente"', !!boton(/Chats del asistente/));
await click(boton(/Chats del asistente/));
await esperar(() => !!document.querySelector('#filtro-etiqueta'));
check('solicitudes: con chats aparece el filtro por etiqueta', !!document.querySelector('#filtro-etiqueta'));
await salir();

// 7. Vendedor: conversaciones y preguntas sin respuesta, sin configuración
check('vendedor: entra', await entrar(VENDEDOR, 'Consultar productos'));
check('vendedor: ve Asistente en el menú', !!enlace('/admin/asistente'));
await go('/admin/asistente');
await esperar(() => $$('[role="tab"]').length > 0);
check('vendedor: solo Conversaciones y Preguntas sin respuesta', $$('[role="tab"]').map((b) => b.textContent).join('|') === 'Conversaciones|Preguntas sin respuesta', $$('[role="tab"]').map((b) => b.textContent).join('|'));
await esperar(() => text().includes('conversaciones'));
check('vendedor: ve los chats, sin botón para borrarlos', text().includes(r2.conversacion.id) && !boton(/Borrar conversación/));
await click(pestana(/sin respuesta/));
await esperar(() => !!document.querySelector('#sin-respuesta-estado'));
setValor(document.querySelector('#sin-respuesta-estado'), 'resuelta');
await esperar(() => text().includes('"venden pilas de moto"'));
check('vendedor: ve las resueltas, sin botón Convertir', text().includes('"venden pilas de moto"') && !boton(/^Convertir$/));
await salir();

await sleep(50);
console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
