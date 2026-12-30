// Revisa scripts/verificar-corte.mjs (tarea 8.6) contra un sitio y una API de mentira: las fichas que el dueño
// ocultó tienen que dar 404 sin contar como error, y una ficha visible caída o una oculta publicada sí son error.
import { spawn } from 'child_process';
import { readFileSync } from 'fs';
import { createServer } from 'http';
import { fileURLToPath } from 'url';

const { grupos } = JSON.parse(readFileSync(new URL('./corte/urls-sitio-estatico.json', import.meta.url), 'utf8'));
const fichas = [...new Set(Object.values(grupos).flat())].filter((u) => /^\/(producto|motos)\/[^/]+$/.test(u));
const [caso, ...resto] = fichas;
const visibles = new Set(resto); // la primera está oculta en el panel
let rota = null; // ficha que responde al revés de lo que corresponde
let apiCaida = false;

const escuchar = (fn) => new Promise((ok) => { const s = createServer(fn).listen(0, '127.0.0.1', () => ok([s, `http://127.0.0.1:${s.address().port}`])); });
const [api, urlApi] = await escuchar((_req, res) => {
  if (apiCaida) return res.writeHead(503).end();
  const de = (tipo) => [...visibles].filter((u) => u.startsWith(tipo)).map((u) => ({ id: u.slice(tipo.length) }));
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ productos: de('/producto/'), motos: de('/motos/') }));
});
const [sitio, urlSitio] = await escuchar((req, res) => {
  const [ruta, consulta] = req.url.split('?');
  if (ruta === '/api/foto.php' && consulta) return res.writeHead(301, { Location: `https://api.ejemplo.cl/v1/fotos/${consulta.slice(2)}` }).end();
  if (ruta.startsWith('/api/')) return res.writeHead(410).end();
  let ok = !['/login', '/cuenta'].includes(ruta) && (!fichas.includes(ruta) || visibles.has(ruta));
  if (ruta === rota) ok = !ok;
  res.writeHead(ok ? 200 : 404).end();
});

const correr = () => new Promise((ok) => {
  const p = spawn(process.execPath, [fileURLToPath(new URL('../scripts/verificar-corte.mjs', import.meta.url)), urlSitio, '--sin-archivos', '--api', urlApi]);
  let salida = '';
  p.stdout.on('data', (d) => { salida += d; });
  p.stderr.on('data', (d) => { salida += d; });
  p.on('close', (codigo) => ok({ codigo, salida }));
});

let fallas = 0;
const check = (nombre, ok, detalle) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${nombre}`); if (!ok) { fallas++; console.log(detalle); } };

let r = await correr();
check('una ficha oculta en el panel da 404 y no cuenta como error', r.codigo === 0 && r.salida.includes('1 fichas están ocultas'), r.salida);
rota = caso;
r = await correr();
check('una ficha oculta que sigue publicada es error', r.codigo === 1 && r.salida.includes(`${caso} `) && r.salida.includes('1 de '), r.salida);
rota = resto[0];
r = await correr();
check('una ficha visible que da 404 es error', r.codigo === 1 && r.salida.includes(`${resto[0]} `) && r.salida.includes('1 de '), r.salida);
rota = null;
apiCaida = true;
r = await correr();
check('sin API no da el corte por bueno', r.codigo === 1 && r.salida.includes('No se pudo leer'), r.salida);

api.close();
sitio.close();
console.log(fallas ? `\n${fallas} FAIL` : '\n4 OK, 0 FAIL');
process.exit(fallas ? 1 : 0);
