// WebMCP: index.html registra herramientas de solo lectura apenas carga la página (sin esperar a la app),
// en navigator.modelContext y en document.modelContext a la vez, y cada una consulta el servidor MCP de la API.
import { readFileSync } from 'fs';
import { JSDOM } from 'jsdom';
import { $$, API_URL, close, go, mongoose, path } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

await mongoose.connection.collection('productos').updateOne({ slug: 'motor-baterias-02' }, { $set: { precio: 37990 } });

// index.html tal como lo entrega Vite (con __API_URL__ reemplazado), con los scripts del <head> ejecutándose
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8').replace('__API_URL__', API_URL);
const enDoc = [], enNav = [];
let fetchFalla = false;
const fetchApi = globalThis.fetch;
const pagina = new JSDOM(html, {
  url: 'http://localhost:3000/',
  runScripts: 'dangerously',
  beforeParse(win) {
    win.fetch = (...a) => (fetchFalla ? Promise.reject(new TypeError('fetch failed')) : fetchApi(...a));
    Object.defineProperty(win.document, 'modelContext', { value: { registerTool: (t) => { enDoc.push(t); } } });
    // La API anterior puede devolver una promesa; una rechazada no debe quedar sin manejar
    Object.defineProperty(win.navigator, 'modelContext', {
      value: { registerTool: (t) => { enNav.push(t); return t.name === 'listar_motos' ? Promise.reject(new Error('no')) : Promise.resolve(); } },
    });
  },
});
const doc = pagina.window.document;
check('registra al cargar la página, antes de que corra la app', enDoc.length === 4 && enNav.length === 4 && !!doc.querySelector('script[type="module"]'), `${enDoc.length}/${enNav.length}`);
doc.dispatchEvent(new pagina.window.Event('DOMContentLoaded'));
pagina.window.dispatchEvent(new pagina.window.Event('load'));
check('no registra dos veces en el mismo modelContext', enDoc.length === 4 && enNav.length === 4);
const nombres = 'buscar_productos,ver_producto,listar_motos,datos_contacto';
check('las cuatro herramientas en document.modelContext y en navigator.modelContext', enDoc.map((t) => t.name).join() === nombres && enNav.map((t) => t.name).join() === nombres);
check('todas son de solo lectura', [...enDoc, ...enNav].every((t) => t.annotations?.readOnlyHint === true));

const usar = async (nombre, args = {}) => JSON.parse(await enDoc.find((t) => t.name === nombre).execute(args));
const busqueda = await usar('buscar_productos', { texto: 'bateria', limite: 2 });
check('buscar_productos: consulta la API, sin tildes y respeta el límite', busqueda.total === 7 && busqueda.productos.length === 2, JSON.stringify(busqueda).slice(0, 200));
const ficha = await usar('ver_producto', { id: 'motor-baterias-02' });
check('ver_producto: usa el precio que viene de la API', ficha.precioCLP === 37990 && ficha.cotizarPorWhatsApp?.startsWith('https://wa.me/'), String(ficha.precioCLP));
check('datos_contacto: viene del contenido del sitio', (await usar('datos_contacto')).email === 'ventas@motos360.cl');
const nav = await enNav.find((t) => t.name === 'listar_motos').execute({});
check('navigator.modelContext recibe contenido MCP', nav?.content?.[0]?.type === 'text' && JSON.parse(nav.content[0].text).motos.length > 0);
const malo = await enNav.find((t) => t.name === 'ver_producto').execute({ id: 'no-existe' });
check('un error de la herramienta llega como isError', malo?.isError === true);
fetchFalla = true;
const caido = await enDoc.find((t) => t.name === 'datos_contacto').execute({});
check('si la API no responde, devuelve un aviso en vez de fallar', typeof caido === 'string' && caido.includes('No se pudo'));
pagina.window.close();

// Direcciones en inglés que buscan los revisores de agentes, y enlaces del pie con rel
for (const [desde, hasta] of [['/about', '/nosotros'], ['/contact', '/contacto'], ['/terms', '/terminos'], ['/privacy', '/privacidad']]) {
  await go(desde);
  check(`${desde} lleva a ${hasta}`, path() === hasta, path());
}
check('pie: términos con rel="terms-of-service"', $$('footer a[rel="terms-of-service"]').some((a) => a.getAttribute('href') === '/terminos'));
check('pie: privacidad con rel="privacy-policy"', $$('footer a[rel="privacy-policy"]').some((a) => a.getAttribute('href') === '/privacidad'));
await go('/');
check('buscador por moto marcado como herramienta declarativa', $$('form[toolname="buscar_repuestos_por_moto"]').length > 0);

console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
