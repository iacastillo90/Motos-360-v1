// Los formularios del sitio guardan en la API (contacto, reserva de moto y newsletter).
import { go, text, $$, close, sleep, esperar, setValor, enviar, mongoose } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const solicitudes = () => mongoose.connection.collection('solicitudes');
const yymm = (() => { const d = new Date(); return `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}`; })();

// CONTACTO
await go('/contacto');
await esperar(() => !!document.querySelector('#contacto-nombre'));
setValor(document.querySelector('#contacto-nombre'), 'Pedro Rojas');
setValor(document.querySelector('#contacto-email'), 'pedro@correo.cl');
setValor(document.querySelector('#contacto-motivo'), 'ventas');
setValor(document.querySelector('#contacto-mensaje'), 'Quiero cotizar 10 cascos para mi equipo de reparto.');
await enviar(document.querySelector('#contacto-nombre').closest('form'));
await esperar(() => text().includes('Mensaje enviado'));
check('contacto: confirma con número de consulta', text().includes('Mensaje enviado') && text().includes(`K-${yymm}-0001`), (text().match(/K-\d{4}-\d{4}/) || [])[0]);
let s = await solicitudes().findOne({ tipo: 'contacto' });
check('contacto: quedó guardado con motivo y mensaje', s?.email === 'pedro@correo.cl' && s.datos.Motivo === 'Ventas y pedidos' && /10 cascos/.test(s.datos.Mensaje));
check('contacto: ya no dice que queda solo en el navegador', !/solo en este navegador/i.test(text()));

// RESERVA DE MOTO
await go('/motos/motorrad-zx250r');
await esperar(() => text().includes('ZX250R'));
$$('button').find((b) => b.textContent.trim() === 'Reservar')?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await esperar(() => !!document.querySelector('#rm-nombre'));
setValor(document.querySelector('#rm-nombre'), 'Camila Fuentes');
setValor(document.querySelector('#rm-tel'), '+56 9 8765 4321');
const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
setValor(document.querySelector('#rm-fecha'), manana);
await enviar(document.querySelector('#rm-nombre').closest('form'));
await esperar(() => text().includes('Reserva enviada'));
check('reserva: confirma con número de reserva', text().includes('Reserva enviada') && new RegExp(`R-${yymm}-0001`).test(text()));
s = await solicitudes().findOne({ tipo: 'reserva-moto' });
check('reserva: guardada con la moto y el precio de la base', s?.motoSlug === 'motorrad-zx250r' && /ZX250R/.test(s.titulo) && /^\$/.test(s.datos['Precio de lista']));

// NEWSLETTER (pie de página)
const correo = document.querySelector('footer input[type=email]');
setValor(correo, 'fan@correo.cl');
await enviar(correo.closest('form'));
await esperar(() => /Te avisaremos/.test(text()));
check('newsletter: confirma la suscripción', /Te avisaremos/.test(text()));
check('newsletter: quedó guardada', (await solicitudes().countDocuments({ tipo: 'newsletter', email: 'fan@correo.cl' })) === 1);

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
