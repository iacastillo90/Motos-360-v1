// Testimonios de clientes (tarea 4.10) contra la API real: el cliente deja su testimonio en
// /testimonio, queda por revisar (no sale en la portada), el dueño lo aprueba en Panel → Testimonios
// y recién ahí reemplaza a los de ejemplo en la portada. Uno con groserías llega marcado.
// Las reglas del filtro y los permisos los prueba la API (apps/api/tests/testimonios.test.ts).
import { go, text, $$, click, close, w, esperar, setValor, enviar, recargar, mongoose, ADMIN } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const boton = (re) => $$('button').find((b) => re.test(b.textContent));
const col = () => mongoose.connection.collection('testimonios');
w.confirm = () => true;

const TEXTO = 'Me encontraron las pastillas exactas para mi CB190R y me explicaron cómo cambiarlas.';

// La portada trae los de ejemplo y el enlace para dejar uno
await go('/');
await esperar(() => !!document.querySelector('#testimonios blockquote'));
const ejemplo = document.querySelector('#testimonios blockquote')?.textContent ?? '';
check('portada: muestra los testimonios de ejemplo', ejemplo.length > 10);
check('portada: invita a dejar un testimonio', !!$$('#testimonios a').find((a) => a.getAttribute('href') === '/testimonio'));

// Formulario de la tienda
await go('/testimonio');
await esperar(() => !!document.querySelector('#testimonio-nombre'));
const form = () => document.querySelector('#testimonio-nombre').closest('form');
setValor(document.querySelector('#testimonio-nombre'), 'Carla V.');
setValor(document.querySelector('#testimonio-texto'), TEXTO);
await enviar(form());
await esperar(() => !!document.querySelector('[aria-invalid="true"]') || !!document.querySelector('[data-error-general]'));
check('formulario: sin nota ni permiso no se envía y avisa', (await col().countDocuments()) === 0 && /estrellas|permiso/i.test(text()));
setValor(document.querySelector('#testimonio-detalle'), 'Repartidora · Ñuñoa');
setValor(document.querySelector('#testimonio-producto'), 'Pastillas de freno');
await click(document.querySelector('input[name="estrellas"][value="4"]'));
await click(document.querySelector('input[type="checkbox"]'));
await enviar(form());
await esperar(() => text().includes('Gracias, Carla'));
check('formulario: confirma que quedó por revisar', text().includes('Gracias, Carla') && /revisamos/i.test(text()));
const t = await col().findOne({ nombre: 'Carla V.' });
check('formulario: guardado como pendiente con nota y sin alertas', t?.estado === 'pendiente' && t.estrellas === 4 && t.alertas.length === 0 && t.detalle === 'Repartidora · Ñuñoa');

// Uno con groserías llega marcado
await go('/');
await go('/testimonio');
await esperar(() => !!document.querySelector('#testimonio-nombre'));
setValor(document.querySelector('#testimonio-nombre'), 'Anónimo');
setValor(document.querySelector('#testimonio-texto'), 'Puros weones atendiendo, nunca más vuelvo a comprar acá.');
await click(document.querySelector('input[name="estrellas"][value="1"]'));
await click(document.querySelector('input[type="checkbox"]'));
await enviar(form());
await esperar(() => text().includes('Gracias, Anónimo'));
check('formulario: el filtro marca las groserías', (await col().findOne({ nombre: 'Anónimo' }))?.alertas?.includes('groserias'));

// Sin aprobar, la portada sigue con los de ejemplo
await recargar();
await go('/');
await esperar(() => !!document.querySelector('#testimonios blockquote'));
check('portada: sin aprobar no aparece', !text().includes('pastillas exactas'));

// Panel → Testimonios
await go('/admin/testimonios');
await esperar(() => !!document.querySelector('#clave'));
setValor(document.querySelector('#email'), ADMIN.email);
setValor(document.querySelector('#clave'), ADMIN.clave);
await enviar(document.querySelector('form'));
await esperar(() => text().includes('Carla V.'));
check('panel: lista los por revisar', text().includes('Carla V.') && text().includes('Anónimo') && /Por revisar\s*\(2\)/.test(text()), text().slice(0, 300));
check('panel: muestra la alerta del filtro', text().includes('Groserías o insultos'));
await click(boton(/Aprobar el testimonio de Carla V\./));
await esperar(() => text().includes('publicado en la portada'));
check('panel: aprobar avisa y cuenta el aprobado', text().includes('publicado en la portada') && /Aprobado\s*\(1\)/.test(text()));
check('panel: queda aprobado en la base', (await col().findOne({ nombre: 'Carla V.' }))?.estado === 'aprobado');

// La portada muestra solo los aprobados
await recargar();
await go('/');
await esperar(() => text().includes('pastillas exactas'));
const citas = $$('#testimonios blockquote').map((b) => b.textContent);
check('portada: muestra el aprobado en lugar de los de ejemplo', citas.length === 1 && citas[0].includes('pastillas exactas') && !citas.includes(ejemplo), JSON.stringify(citas));
check('portada: con su nota de 4 estrellas', !!document.querySelector('#testimonios [aria-label="4 de 5 estrellas"]'));
check('portada: el pendiente con groserías no sale', !text().includes('nunca más vuelvo'));

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
