/**
 * Ensayo local de compras simultáneas, caídas de la API y carga, con un catálogo del tamaño real.
 *
 *   docker compose up -d mongo
 *   node scripts/ensayo-stock.mjs                 (2.567 productos; --productos N para cambiarlo)
 *
 * Levanta su propia API contra una base nueva en localhost, que se borra al terminar. Nunca apunta a
 * motos360.cl ni a otra base: la dirección no se puede cambiar, solo el puerto de MongoDB (MONGO_PUERTO).
 *
 * Qué comprueba (termina con código 1 si algo falla):
 *  1. Última unidad: muchos compradores a la vez, una sola venta. También con carros que se cruzan.
 *  2. Caída: mata la API (SIGKILL) en medio de una ráfaga de pedidos, varias veces, y revisa que al
 *     volver a partir cada unidad descontada tenga su pedido.
 *  3. Carga: visitas al catálogo con ventas a la vez; informa tiempos y errores.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';

const opcion = (nombre, porDefecto) => {
  const i = process.argv.indexOf(`--${nombre}`);
  return i > 0 ? Number(process.argv[i + 1]) : porDefecto;
};
const PRODUCTOS = opcion('productos', 2567);
const CAIDAS = opcion('caidas', 5);
const SEGUNDOS_CARGA = opcion('segundos', 10);
const PUERTO = 4870;
const API = `http://127.0.0.1:${PUERTO}`;
const ORIGEN = 'http://localhost:8080';
const BASE = `motos360_ensayo_${process.pid}`;
const MONGO = `mongodb://127.0.0.1:${Number(process.env.MONGO_PUERTO ?? 27017)}`;
const CARPETA_API = fileURLToPath(new URL('../apps/api', import.meta.url));

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const agente = new http.Agent({ keepAlive: true, maxSockets: 200 });
let api;
let fallas = 0;
const revisar = (ok, texto) => {
  if (!ok) fallas++;
  console.log(`${ok ? '  bien ' : '  FALLA'} ${texto}`);
};

/* ---------- API ---------- */

async function levantar() {
  api = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    cwd: CARPETA_API,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'development',
      PORT: String(PUERTO),
      MONGODB_URI: `${MONGO}/${BASE}`,
      JWT_SECRET: 'solo-para-el-ensayo-local-no-es-un-secreto-real',
      CORS_ORIGINS: ORIGEN,
      TIENDA_URL: ORIGEN,
      PAGO_SIMULADO: 'true',
      SEED_ON_START: 'true',
      // Cada comprador llega con su propia IP en X-Forwarded-For
      TRUST_PROXY: '1',
      LOG_LEVEL: 'silent',
    },
  });
  for (let i = 0; i < 150; i++) {
    if (api.exitCode !== null) throw new Error(`La API no partió (código ${api.exitCode})`);
    if ((await pedir('GET', '/salud').catch(() => null))?.estado === 200) return;
    await esperar(200);
  }
  throw new Error('La API no respondió en 30 segundos');
}

async function matar() {
  if (!api || api.exitCode !== null || api.signalCode) return;
  const fin = once(api, 'exit');
  api.kill('SIGKILL');
  await fin;
}

/** Una solicitud HTTP; devuelve estado, cuerpo y milisegundos. */
function pedir(metodo, ruta, { cuerpo, ip, encabezados = {} } = {}) {
  return new Promise((bien, mal) => {
    const inicio = performance.now();
    const datos = cuerpo ? JSON.stringify(cuerpo) : undefined;
    const r = http.request(
      API + ruta,
      {
        method: metodo,
        agent: agente,
        headers: { Origin: ORIGEN, 'X-Motos360': '1', ...(ip ? { 'X-Forwarded-For': ip } : {}), ...(datos ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(datos) } : {}), ...encabezados },
      },
      (res) => {
        const partes = [];
        res.on('data', (p) => partes.push(p));
        res.on('error', mal);
        res.on('end', () => bien({ estado: res.statusCode, encabezados: res.headers, cuerpo: Buffer.concat(partes), ms: performance.now() - inicio }));
      },
    );
    r.on('error', mal);
    r.end(datos);
  });
}

let compradores = 0;
const nuevaIp = () => {
  const n = ++compradores;
  return `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;
};
const comprar = (slugs, cantidad = 1) => {
  const ip = nuevaIp();
  return pedir('POST', '/v1/pedidos', {
    ip,
    cuerpo: {
      items: slugs.map((productoId) => ({ productoId, cantidad })),
      cliente: { nombre: 'Cliente de Ensayo', email: `ensayo${compradores}@example.com`, telefono: '+56 9 1234 5678' },
      despacho: { tipo: 'retiro' },
      aceptaTerminos: true,
    },
  });
};

/* ---------- Datos ---------- */

async function preparar(db) {
  const productos = db.collection('productos');
  const base = await productos.find({ eliminadoEn: null }).toArray();
  const copias = [];
  for (let i = base.length; i < PRODUCTOS; i++) {
    const { _id, sku, ...resto } = base[i % base.length];
    copias.push({ ...resto, slug: `ensayo-${i}`, nombre: `${resto.nombre} ${i}`, orden: i });
  }
  if (copias.length) await productos.insertMany(copias);
  await productos.updateMany({}, { $set: { stock: 100, stockDeMuestra: false, oculto: false, precio: 9990 }, $unset: { precioOferta: 1 } });
  await db.collection('sitio').updateOne({}, { $set: { 'contenido.tienda.ventaEnLinea': true } });
  return (await productos.find({ eliminadoEn: null }).project({ slug: 1 }).toArray()).map((p) => p.slug);
}

const fijar = (db, slugs, stock) => db.collection('productos').updateMany({ slug: { $in: slugs } }, { $set: { stock } });

/** Unidades descontadas del stock que ningún pedido vigente explica (0 = todo cuadra). */
async function descuadre(db, slugs, inicial) {
  const [productos, vendidas] = await Promise.all([
    db.collection('productos').find({ slug: { $in: slugs } }).project({ slug: 1, stock: 1 }).toArray(),
    db
      .collection('pedidos')
      .aggregate([{ $match: { stockDevuelto: false } }, { $unwind: '$lineas' }, { $group: { _id: '$lineas.productoId', n: { $sum: '$lineas.cantidad' } } }])
      .toArray(),
  ]);
  const porSlug = new Map(vendidas.map((v) => [v._id, v.n]));
  let perdidas = 0;
  let sobrevendidas = 0;
  for (const p of productos) {
    const dif = inicial - p.stock - (porSlug.get(p.slug) ?? 0);
    if (dif > 0) perdidas += dif;
    else sobrevendidas -= dif;
  }
  return { perdidas, sobrevendidas };
}

/* ---------- Ensayos ---------- */

async function ultimaUnidad(db, slugs) {
  console.log('\n1. Compras simultáneas');
  const contar = (rs) => rs.reduce((c, r) => ({ ...c, [r.estado]: (c[r.estado] ?? 0) + 1 }), {});
  const [a, b, c] = slugs;

  await fijar(db, [a], 1);
  const una = contar(await Promise.all(Array.from({ length: 100 }, () => comprar([a]))));
  revisar(una[201] === 1 && una[409] === 99, `100 compradores por la última unidad: ${JSON.stringify(una)}`);

  // Carros cruzados: unos piden B y C, otros C y B, con 10 unidades de cada uno
  await fijar(db, [b, c], 10);
  const cruz = contar(await Promise.all(Array.from({ length: 100 }, (_, i) => comprar(i % 2 ? [b, c] : [c, b]))));
  const queda = await db.collection('productos').find({ slug: { $in: [b, c] } }).project({ stock: 1 }).toArray();
  revisar((cruz[201] ?? 0) <= 10 && !cruz[500] && queda.every((p) => p.stock === 10 - (cruz[201] ?? 0)), `100 carros cruzados por 10 unidades: ${JSON.stringify(cruz)}, quedan ${queda.map((p) => p.stock)}`);
}

async function caidas(db, slugs) {
  console.log(`\n2. API muerta (SIGKILL) en medio de una ráfaga, ${CAIDAS} veces`);
  const INICIAL = 1000;
  await fijar(db, slugs, INICIAL);
  for (let i = 0; i < CAIDAS; i++) {
    const rafaga = Array.from({ length: 80 }, (_, j) => comprar([0, 1, 2, 3].map((k) => slugs[(j + k) % slugs.length])).catch(() => null));
    await esperar(60 + i * 40);
    await matar();
    await Promise.all(rafaga);
    if (i < CAIDAS - 1) await levantar();
  }
  const antes = await descuadre(db, slugs, INICIAL);
  console.log(`         justo después de las caídas: ${antes.perdidas} unidades sin pedido, ${antes.sobrevendidas} vendidas de más`);

  // Lo que quedó a medias se repara cuando tiene unos minutos: se envejece en vez de esperar
  const hace = new Date(Date.now() - 3600_000);
  await db.collection('productos').updateMany({ 'operacionesStock.0': { $exists: true } }, { $set: { 'operacionesStock.$[].en': hace } });
  for (const campo of ['stockPorDevolver', 'stockPorReservar']) await db.collection('pedidos').updateMany({ [campo]: { $exists: true } }, { $set: { [`${campo}.en`]: hace } });
  await levantar();
  await esperar(12_000); // la primera revisión corre 10 segundos después de partir
  const despues = await descuadre(db, slugs, INICIAL);
  revisar(despues.perdidas === 0 && despues.sobrevendidas === 0, `después de volver a partir: ${despues.perdidas} unidades sin pedido, ${despues.sobrevendidas} vendidas de más`);
}

const percentil = (ms, p) => ms.sort((x, y) => x - y)[Math.min(ms.length - 1, Math.floor((ms.length * p) / 100))] ?? 0;

async function carga(db, slugs, { visitantes, comprasPorSegundo }) {
  await fijar(db, slugs, 100_000);
  const tiempos = { catalogo: [], ficha: [], compra: [], salud: [] };
  let errores = 0;
  let bytes = 0;
  const fin = Date.now() + SEGUNDOS_CARGA * 1000;
  const medir = async (lista, promesa, bueno) => {
    const r = await promesa.catch(() => null);
    if (r?.estado !== bueno) return void errores++;
    lista.push(r.ms);
    return r;
  };
  const visitante = async () => {
    while (Date.now() < fin) {
      const ip = nuevaIp();
      const r = await medir(tiempos.catalogo, pedir('GET', '/v1/catalogo', { ip, encabezados: { 'Accept-Encoding': 'br' } }), 200);
      if (r) bytes = r.cuerpo.length;
      await medir(tiempos.ficha, pedir('GET', `/v1/productos/${slugs[Math.floor(Math.random() * slugs.length)]}`, { ip }), 200);
      await esperar(200);
    }
  };
  const compras = [];
  const vendedor = async () => {
    while (comprasPorSegundo && Date.now() < fin) {
      compras.push(medir(tiempos.compra, comprar([slugs[Math.floor(Math.random() * slugs.length)]]), 201));
      await esperar(1000 / comprasPorSegundo);
    }
  };
  const pulso = async () => {
    while (Date.now() < fin) {
      await medir(tiempos.salud, pedir('GET', '/salud', { ip: nuevaIp() }), 200);
      await esperar(100);
    }
  };
  await Promise.all([...Array.from({ length: visitantes }, visitante), vendedor(), pulso()]);
  await Promise.all(compras);
  const total = Object.values(tiempos).reduce((s, t) => s + t.length, 0);
  console.log(`   ${visitantes} visitantes, ${comprasPorSegundo} compras/s: ${Math.round(total / SEGUNDOS_CARGA)} solicitudes/s, ${errores} errores, catálogo de ${Math.round(bytes / 1024)} kB (brotli)`);
  for (const [que, ms] of Object.entries(tiempos)) if (ms.length) console.log(`     ${que.padEnd(9)} p50 ${percentil(ms, 50).toFixed(0)} ms · p95 ${percentil(ms, 95).toFixed(0)} ms · p99 ${percentil(ms, 99).toFixed(0)} ms · ${ms.length}`);
  revisar(errores === 0, 'sin errores');
}

/* ---------- */

const cliente = await MongoClient.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
const db = cliente.db(BASE);
try {
  await levantar();
  const slugs = await preparar(db);
  console.log(`API en ${API}, base ${BASE}, ${slugs.length} productos`);
  await ultimaUnidad(db, slugs);
  await caidas(db, slugs.slice(10, 20));
  console.log(`\n3. Carga, ${SEGUNDOS_CARGA} s cada una`);
  await carga(db, slugs, { visitantes: 50, comprasPorSegundo: 0 });
  await carga(db, slugs, { visitantes: 50, comprasPorSegundo: 2 });
  await carga(db, slugs, { visitantes: 50, comprasPorSegundo: 20 });
} finally {
  await matar();
  await db.dropDatabase();
  await cliente.close();
  agente.destroy();
}
console.log(fallas ? `\n${fallas} comprobaciones fallaron` : '\nTodo bien');
process.exit(fallas ? 1 : 0);
