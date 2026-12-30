// Panel → Asistente → Inteligencia artificial (tarea 9.3) y el widget en modo con IA, contra la API real con la IA
// simulada: el dueño guarda un token que no se vuelve a ver, enciende la IA, la tienda lo avisa y marca las
// respuestas, y al borrar el token todo vuelve al modo guiado.
import { go, text, $$, click, close, sleep, w, esperar, setValor, enviar, recargar, mongoose, llamadas, ADMIN } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const uno = (s) => document.querySelector(s);
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const pestana = (re) => $$('[role="tab"]').find((b) => re.test(b.textContent));
const formIa = () => uno('form[aria-label="Modo del asistente"]');
const formToken = () => uno('form[aria-label="Token del proveedor"]');
const TOKEN = 'sk-prueba-de-pantalla-1234567890-FINA';
await mongoose.connection.collection('sitio').updateOne({ _id: 'principal' }, { $set: { 'contenido.asistente': { activo: true } } });

await go('/admin/productos');
await esperar(() => !!uno('#clave'));
setValor(uno('#email'), ADMIN.email);
setValor(uno('#clave'), ADMIN.clave);
await enviar(uno('form'));
await esperar(() => text().includes('Editar productos'));
await go('/admin/asistente');
await esperar(() => !!pestana(/Inteligencia/));
await click(pestana(/Inteligencia/));
await esperar(() => !!formIa());
check('parte en modo guiado', uno('#ia-modo-guiado').checked && !uno('#ia-modo-ia').checked);
check('avisa que la IA es simulada', text().includes('IA simulada'));
check('dice qué sabe la IA y cómo busca', /\d+ documentos/.test(text()) && text().includes('Se busca por palabras'));
check('cada campo tiene su etiqueta', ['ia-proveedor', 'ia-modelo', 'ia-tope-diario', 'ia-tope-mensual', 'ia-token'].every((id) => !!uno(`label[for="${id}"]`)));

// Token: se valida, se guarda y no se vuelve a mostrar
setValor(uno('#ia-token'), 'corto');
await enviar(formToken());
check('token incompleto: lo dice junto al campo y le lleva el foco', uno('#ia-token').getAttribute('aria-invalid') === 'true' && text().includes('parece incompleto') && document.activeElement === uno('#ia-token'));
setValor(uno('#ia-token'), TOKEN);
await enviar(formToken());
await esperar(() => text().includes('Termina en FINA'));
check('token: guardado, con el campo vacío y solo sus últimos 4 caracteres', text().includes('Termina en FINA') && uno('#ia-token').value === '' && !document.body.innerHTML.includes(TOKEN));
check('token: el campo no lo muestra al escribir', uno('#ia-token').type === 'password');

// Topes
setValor(uno('#ia-tope-diario'), '50');
await enviar(formIa());
check('tope diario mayor que el mensual: marca el campo', uno('#ia-tope-diario').getAttribute('aria-invalid') === 'true' && document.activeElement === uno('#ia-tope-diario'));
setValor(uno('#ia-tope-diario'), '0,5');
await click(uno('#ia-modo-ia'));
await enviar(formIa());
await esperar(() => text().includes('El asistente responde con IA'));
const guardada = await mongoose.connection.collection('asistente_ia').findOne({ _id: 'principal' });
check('guarda el modo con IA y el tope con coma decimal', guardada?.config?.modo === 'ia' && guardada.config.topeDiarioUsd === 0.5, JSON.stringify(guardada?.config));
check('en la base el token está cifrado', !JSON.stringify(guardada).includes(TOKEN));
check('el encabezado ya no dice "sin IA"', text().includes('Una IA responde') && !text().includes('contenido del sitio, sin IA'));
await click(boton(/Probar conexión con Claude/));
await esperar(() => text().includes('Conexión lista'));
check('probar conexión: dice que está lista', text().includes('Conexión lista con Claude'));

// Cambiar de proveedor muestra su token y sus modelos
setValor(uno('#ia-proveedor'), 'deepseek');
await sleep(50);
check('otro proveedor: pide su propio token, con enlace para crearlo y su advertencia', text().includes('Todavía no hay un token') && !!uno('a[href="https://platform.deepseek.com/api_keys"]') && text().includes('China') && uno('#ia-modelo').value === 'deepseek-flash');

await click(pestana(/Probar/));
await esperar(() => !!uno('#probar-texto'));
setValor(uno('#probar-texto'), 'tienen pastillas de freno?');
await enviar(uno('#probar-texto').closest('form'));
await esperar(() => text().includes('Entendió:'));
check('Probar: dice que respondió la IA', text().includes('Respondió la IA'));

// Tienda
await go('/');
await recargar();
await esperar(() => !!uno('main'), 10000);
await go('/');
const burbuja = () => uno('button[aria-haspopup="dialog"][aria-label*="asistente" i]');
const dialogo = () => uno('[role="dialog"][aria-labelledby="asistente-titulo"]');
await esperar(() => !!burbuja());
await click(burbuja());
await esperar(() => !!dialogo());
check('tienda: avisa que responde una IA de un proveedor externo', dialogo().textContent.includes('inteligencia artificial de un proveedor externo'));
setValor(uno('#asistente-texto'), 'tienen pastillas de freno?');
await enviar(uno('#asistente-texto').form);
await esperar(() => dialogo().textContent.includes('redactada con IA'));
check('tienda: la respuesta va marcada como IA y con tarjetas de la tienda', dialogo().textContent.includes('Respuesta redactada con IA') && dialogo().querySelectorAll('li a[href^="/producto/"]').length > 0);
await click([...dialogo().querySelectorAll('button')].find((b) => /vendedor/i.test(b.textContent)));
await esperar(() => !!dialogo().querySelector('a[href^="https://wa.me/"]'));
check('tienda: los botones siguen siendo del modo guiado', (dialogo().textContent.match(/redactada con IA/g) ?? []).length === 1 && !!dialogo().querySelector('a[href^="https://wa.me/"]'));

// Borrar el token vuelve al modo guiado
await go('/admin/asistente');
await esperar(() => !!pestana(/Inteligencia/));
await click(pestana(/Inteligencia/));
await esperar(() => !!formIa());
w.confirm = () => false;
await click(boton(/Borrar token/));
check('borrar token: si no confirma, no borra', text().includes('Termina en FINA'));
w.confirm = () => true;
await click(boton(/Borrar token/));
await esperar(() => text().includes('borrado'));
check('borrar token: vuelve al modo guiado', uno('#ia-modo-guiado').checked && text().includes('contenido del sitio, sin IA'));
check('la tienda nunca llama a un proveedor de IA', !llamadas.some((l) => /anthropic|openai|generativelanguage|deepseek|openrouter/.test(l.u)));

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
