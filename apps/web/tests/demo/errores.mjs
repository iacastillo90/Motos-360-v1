// Errores no manejados del navegador → POST /v1/errores-cliente (tarea 6.6, docs/OBSERVABILIDAD.md).
import { close, server, sleep, w, go, API_URL } from './harness.mjs';

let ok = 0, fail = 0;
const check = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('OK  ', nombre); } else { fail++; console.log('FAIL', nombre, extra); } };

const { vigilarErrores, reportesActivos } = await server.ssrLoadModule('/src/lib/errores.ts');

check('apagado en desarrollo', reportesActivos({ PROD: false }) === false);
check('se enciende en desarrollo con VITE_REPORTAR_ERRORES=1', reportesActivos({ PROD: false, VITE_REPORTAR_ERRORES: '1' }) === true);
check('encendido en producción', reportesActivos({ PROD: true }) === true);
check('se apaga en producción con VITE_REPORTAR_ERRORES=0', reportesActivos({ PROD: true, VITE_REPORTAR_ERRORES: '0' }) === false);

// Se capturan los envíos (cuerpo y respuesta de la API real)
const envios = [];
const fetchAntes = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const r = await fetchAntes(url, init);
  if (String(url).endsWith('/v1/errores-cliente')) envios.push({ url: String(url), init, cuerpo: JSON.parse(init.body), status: r.status });
  return r;
};

const apagado = vigilarErrores({ activo: false, ventana: w });
w.dispatchEvent(new w.ErrorEvent('error', { error: new Error('no debe salir'), message: 'no debe salir' }));
await sleep(200);
check('apagado no manda nada', envios.length === 0);
apagado();

const dejar = vigilarErrores({ activo: true, ventana: w });
await go('/pedido/P-2026-0001?t=TokenPrivado123');
const err = new TypeError('x is undefined');
w.dispatchEvent(new w.ErrorEvent('error', { error: err, message: err.message }));
w.dispatchEvent(new w.ErrorEvent('error', { error: err, message: err.message }));
const rechazo = new w.Event('unhandledrejection');
rechazo.reason = new Error('promesa olvidada');
w.dispatchEvent(rechazo);
const extension = new w.ErrorEvent('error', { message: 'otra cosa', filename: 'chrome-extension://abc/x.js' });
w.dispatchEvent(extension);
await sleep(500);

const [primero, segundo] = envios;
check('manda el error a la API y la API responde 204', primero?.status === 204 && primero.url === `${API_URL}/v1/errores-cliente`, JSON.stringify(envios.map((e) => e.status)));
check('cuerpo: mensaje, ruta sin consulta, versión y tipo', primero?.cuerpo.mensaje === 'TypeError: x is undefined' && primero.cuerpo.ruta === '/pedido/P-2026-0001' && !!primero.cuerpo.version && primero.cuerpo.tipo === 'error', JSON.stringify(primero?.cuerpo));
check('no manda el token del pedido', !JSON.stringify(envios.map((e) => e.cuerpo)).includes('TokenPrivado123'));
check('sin cookies y con el encabezado de la tienda', primero?.init.credentials === 'omit' && primero.init.headers['X-Motos360'] === '1' && primero.init.keepalive === true);
check('las promesas rechazadas también se reportan', segundo?.cuerpo.tipo === 'promesa' && segundo.cuerpo.mensaje === 'Error: promesa olvidada' && segundo.status === 204, JSON.stringify(segundo?.cuerpo));
check('el mismo error va una sola vez y se ignoran las extensiones', envios.length === 2, String(envios.length));

for (let i = 0; i < 10; i++) w.dispatchEvent(new w.ErrorEvent('error', { error: new Error(`e${i}`) }));
await sleep(500);
check('máximo 5 reportes por página', envios.length === 5, String(envios.length));

dejar();
w.dispatchEvent(new w.ErrorEvent('error', { error: new Error('después de dejar') }));
await sleep(200);
check('deja de escuchar', envios.length === 5);

globalThis.fetch = fetchAntes;
console.log(`\n${ok} OK, ${fail} FAIL`);
await close();
process.exit(fail ? 1 : 0);
