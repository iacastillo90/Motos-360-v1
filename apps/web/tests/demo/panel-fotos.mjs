// Panel → Productos → Fotos sin uso (tarea 4.7) contra la API real: el dueño ve las fotos que nada usa,
// desmarca una, confirma y se borra solo el resto. Las reglas de qué está en uso las prueba la API
// (apps/api/tests/fotos-limpieza.test.ts).
import { go, text, $$, click, close, w, esperar, setValor, enviar, llamadas, mongoose, ADMIN } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };
const boton = (re) => $$('main button').find((b) => re.test(b.textContent));
const archivos = () => mongoose.connection.collection('fotos.files');

const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'fotos' });
const subir = async (id, dias) => {
  for (const n of [`${id}.webp`, `${id}-480.webp`]) {
    await new Promise((r, mal) => bucket.openUploadStream(n, { metadata: { contentType: 'image/webp', subidaPor: ADMIN.email } }).on('finish', r).on('error', mal).end(Buffer.alloc(1024)));
  }
  await archivos().updateMany({ filename: { $regex: `^${id}` } }, { $set: { uploadDate: new Date(Date.now() - dias * 864e5) } });
};
const [A, B, USADA] = ['a', 'b', 'c'].map((c) => c.repeat(24));
await subir(A, 60);
await subir(B, 30);
await subir(USADA, 90);
await mongoose.connection.collection('productos').updateOne({}, { $set: { imagen: `/v1/fotos/${USADA}.webp` } });

await go('/admin/productos');
await esperar(() => !!document.querySelector('#clave'));
setValor(document.querySelector('#email'), ADMIN.email);
setValor(document.querySelector('#clave'), ADMIN.clave);
await enviar(document.querySelector('form'));
await esperar(() => !!document.querySelector('a[href="/admin/fotos"]'));
check('productos: tiene el enlace a Fotos sin uso', !!document.querySelector('a[href="/admin/fotos"]'));
await click(document.querySelector('a[href="/admin/fotos"]'));
await esperar(() => $$('main li img').length > 0);
const vistas = $$('main li img').map((i) => i.getAttribute('src'));
check('lista: solo las que nada usa, la más antigua primero', vistas.length === 2 && vistas[0].includes(A) && vistas[1].includes(B), vistas.join());
check('lista: cuenta las sin uso y las en uso', /2 sin uso/.test(text()) && /1 en uso/.test(text()));
check('lista: vienen marcadas y el botón dice cuántas', !!boton(/Borrar 2 fotos/));

await click($$('main li input[type="checkbox"]')[1]);
check('desmarcar una cambia el botón', !!boton(/Borrar 1 foto \(2 KB\)/), text().slice(0, 400));

let pregunta = '';
w.confirm = (m) => { pregunta = m; return false; };
await click(boton(/Borrar 1 foto/));
check('pide confirmar y avisa que no se puede deshacer', /1 foto\? No se puede deshacer/.test(pregunta), pregunta);
check('sin confirmar no se borra nada', !llamadas.some((l) => /sin-uso\/borrar/.test(l.u)) && (await archivos().countDocuments()) === 6);

w.confirm = () => true;
await click(boton(/Borrar 1 foto/));
await esperar(() => /Se borró 1 foto/.test(text()));
check('confirmada: avisa lo que borró', /Se borró 1 foto \(2 KB\)/.test(text()));
const quedan = (await archivos().find().toArray()).map((a) => a.filename);
check('base: se borró solo la marcada', quedan.length === 4 && !quedan.some((n) => n.startsWith(A)), quedan.join());
await esperar(() => $$('main li img').length === 1);
check('la lista queda al día', $$('main li img').length === 1);

await go('/admin/registro');
await esperar(() => /borró por falta de uso la foto/.test(text()));
check('registro: queda quién borró la foto', text().includes(`${ADMIN.email} borró por falta de uso la foto /v1/fotos/${A}.webp`));

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
