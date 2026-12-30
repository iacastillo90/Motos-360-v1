#!/usr/bin/env node
/**
 * Ayudante de restaurar-mongo.sh y probar-respaldo.sh: cuenta documentos por colección y compara
 * con el manifiesto de un respaldo. Solo lee.
 *
 * La URI se recibe por la variable MONGO_URI_CONTEO (nunca como argumento, para que no se vea en "ps").
 * El driver "mongodb" se busca en MONGO_NODE_MODULES (carpeta que contiene node_modules, por ejemplo la
 * de la app Node.js de la API en Hostinger) o, si no está, en la raíz de este repositorio.
 *
 *   node scripts/mongo-conteos.mjs colecciones <base>             → número de colecciones (0 si no existe)
 *   node scripts/mongo-conteos.mjs conteos <base>                 → JSON { coleccion: documentos }
 *   node scripts/mongo-conteos.mjs comparar <manifiesto> <base>   → tabla; sale con 1 si algo no cuadra
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raizRepo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const carpetaModulos = process.env.MONGO_NODE_MODULES || raizRepo;

function cargarDriver() {
  try {
    return createRequire(path.join(carpetaModulos, 'noop.js'))('mongodb');
  } catch {
    console.error(`ERROR: no encuentro el paquete "mongodb" en ${carpetaModulos}. Define MONGO_NODE_MODULES (ver docs/RESPALDOS.md).`);
    process.exit(1);
  }
}

const BASE_VALIDA = /^[A-Za-z0-9_-]{1,63}$/;

async function conBase(base, fn) {
  const uri = process.env.MONGO_URI_CONTEO;
  if (!uri) throw new Error('Falta la variable MONGO_URI_CONTEO');
  if (!BASE_VALIDA.test(base)) throw new Error(`Nombre de base no válido: ${base}`);
  const { MongoClient } = cargarDriver();
  const cliente = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
  try {
    await cliente.connect();
    return await fn(cliente.db(base));
  } finally {
    await cliente.close();
  }
}

async function conteos(db) {
  const colecciones = await db.listCollections({ type: 'collection' }, { nameOnly: true }).toArray();
  const r = {};
  for (const { name } of colecciones.sort((a, b) => a.name.localeCompare(b.name))) {
    if (name.startsWith('system.')) continue;
    r[name] = await db.collection(name).countDocuments({});
  }
  return r;
}

async function main() {
  const [orden, ...args] = process.argv.slice(2);
  if (orden === 'colecciones' && args.length === 1) {
    const n = await conBase(args[0], (db) => db.listCollections({}, { nameOnly: true }).toArray());
    console.log(n.length);
    return 0;
  }
  if (orden === 'conteos' && args.length === 1) {
    console.log(JSON.stringify(await conBase(args[0], conteos), null, 2));
    return 0;
  }
  if (orden === 'comparar' && args.length === 2) {
    const manifiesto = JSON.parse(readFileSync(args[0], 'utf8'));
    const esperado = manifiesto.colecciones ?? {};
    const real = await conBase(args[1], conteos);
    let malas = 0;
    console.log('Colección'.padEnd(34) + 'Respaldo'.padStart(10) + 'Restaurada'.padStart(12) + '  Estado');
    for (const nombre of Object.keys(esperado).sort()) {
      const ok = real[nombre] === esperado[nombre];
      if (!ok) malas++;
      console.log(nombre.padEnd(34) + String(esperado[nombre]).padStart(10) + String(real[nombre] ?? 'falta').padStart(12) + `  ${ok ? 'OK' : 'NO CUADRA'}`);
    }
    for (const nombre of Object.keys(real).filter((n) => !(n in esperado)).sort()) {
      // Una colección que ya estaba en el destino y no venía en el respaldo: no es error, pero se avisa.
      console.log(nombre.padEnd(34) + '-'.padStart(10) + String(real[nombre]).padStart(12) + '  (no venía en el respaldo)');
    }
    const total = Object.values(esperado).reduce((a, b) => a + b, 0);
    console.log(malas === 0 ? `Conteos OK: ${Object.keys(esperado).length} colecciones, ${total} documentos.` : `ERROR: ${malas} colección(es) no cuadran con el manifiesto.`);
    return malas === 0 ? 0 : 1;
  }
  console.error('Uso: mongo-conteos.mjs colecciones <base> | conteos <base> | comparar <manifiesto.json> <base>');
  return 2;
}

main().then(
  (codigo) => process.exit(codigo),
  (e) => {
    console.error(`ERROR: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  },
);
