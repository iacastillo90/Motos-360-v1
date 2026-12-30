/**
 * Proveedor de IA de mentira para las pruebas: contesta con el formato de Claude y con el de Chat Completions
 * (ChatGPT y compañía), y guarda en la base de esta corrida lo que recibió. La API llega aquí por ia-desvio.mjs.
 * Cada prueba elige cómo se porta con `iaSePorta`.
 */
import { createServer, type IncomingMessage } from 'node:http';
import { MongoClient, type Db } from 'mongodb';
import { BASE, MONGO, PUERTO_IA } from './entorno';

/** El único token que acepta. */
export const TOKEN_IA = 'token-de-mentira-para-las-pruebas-e2e-7Q4Z';

/** normal: responde con el primer producto que recibe. precio-inventado: ofrece un precio que no está en los datos. */
export type ComportamientoIa = 'normal' | 'precio-inventado' | 'caida' | 'cara';

export interface PeticionRecibida {
  proveedor: string;
  modelo: string;
  /** Lo que escribió el cliente, como le llegó al proveedor. */
  pregunta: string;
  /** Todo lo que recibió, en texto. */
  cuerpo: string;
}

const PRECIO_INVENTADO = '$1.234';
/** 60 dólares con el modelo que se usa en las pruebas (US$ 0,1 por millón de tokens de entrada). */
const TOKENS_CAROS = 600_000_000;

const comportamiento = (db: Db) => db.collection<{ _id: string; valor: ComportamientoIa }>('ia_e2e');
const peticiones = (db: Db) => db.collection<PeticionRecibida>('ia_peticiones_e2e');

async function conBase<T>(tarea: (db: Db) => Promise<T>): Promise<T> {
  const cliente = await MongoClient.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  try {
    return await tarea(cliente.db(BASE));
  } finally {
    await cliente.close();
  }
}

export const iaSePorta = (valor: ComportamientoIa) => conBase((db) => comportamiento(db).updateOne({ _id: 'actual' }, { $set: { valor } }, { upsert: true }));

export const peticionesIa = () => conBase((db) => peticiones(db).find().sort({ _id: 1 }).toArray());

/** El gasto se suma por día en toda la base: lo de una prueba dejaría a la siguiente sin presupuesto. */
export const olvidarGastoIa = () => conBase((db) => db.collection('asistente_ia_gasto').deleteMany({}));

interface Dato {
  id: string;
  precio?: string;
}

function redactar(datos: Dato[], como: ComportamientoIa) {
  const producto = datos.find((x) => x.id.startsWith('producto:'));
  if (!producto) return { estado: 'sin_datos', respuesta: '', fuentes: [], recomendados: [] };
  const precio = como === 'precio-inventado' ? PRECIO_INVENTADO : producto.precio;
  return { estado: 'responde', respuesta: `Tengo justo lo que buscas, por ${precio}.`, fuentes: [producto.id], recomendados: [producto.id] };
}

async function leerCuerpo(req: IncomingMessage) {
  const partes: Buffer[] = [];
  for await (const p of req) partes.push(p as Buffer);
  return Buffer.concat(partes).toString('utf8');
}

async function contestar(req: IncomingMessage, db: Db): Promise<{ estado: number; cuerpo: unknown }> {
  const token = req.headers['x-api-key'] ?? req.headers.authorization?.replace(/^Bearer /, '');
  if (token !== TOKEN_IA) return { estado: 401, cuerpo: { error: { message: 'token inválido' } } };
  const proveedor = req.url!.split('/')[1]!;
  const cuerpo = await leerCuerpo(req);
  const { model: modelo, messages } = JSON.parse(cuerpo) as { model: string; messages: { content: string }[] };
  const { datos, pregunta } = JSON.parse(messages.at(-1)!.content) as { datos: Dato[]; pregunta: string };
  await peticiones(db).insertOne({ proveedor, modelo, pregunta, cuerpo });

  const como = (await comportamiento(db).findOne({ _id: 'actual' }))?.valor ?? 'normal';
  if (como === 'caida') return { estado: 503, cuerpo: { error: { message: 'fuera de servicio' } } };
  const texto = JSON.stringify(redactar(datos, como));
  const entrada = como === 'cara' ? TOKENS_CAROS : 1000;
  return {
    estado: 200,
    cuerpo: proveedor === 'api.anthropic.com'
      ? { id: 'msg_e2e', type: 'message', role: 'assistant', model: modelo, content: [{ type: 'text', text: texto }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: entrada, output_tokens: 50 } }
      : { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: texto } }], usage: { prompt_tokens: entrada, completion_tokens: 50, total_tokens: entrada + 50 } },
  };
}

/** Lo enciende el arranque de la corrida. Devuelve cómo apagarlo. */
export async function encenderIa(): Promise<() => Promise<void>> {
  const cliente = await MongoClient.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  const servidor = createServer((req, res) => {
    contestar(req, cliente.db(BASE))
      .catch((e: unknown) => ({ estado: 400, cuerpo: { error: { message: String(e) } } }))
      .then((r) => res.writeHead(r.estado, { 'Content-Type': 'application/json' }).end(JSON.stringify(r.cuerpo)));
  });
  await new Promise<void>((listo, falla) => servidor.once('error', falla).listen(PUERTO_IA, 'localhost', listo));
  return async () => {
    servidor.closeAllConnections();
    await new Promise((listo) => servidor.close(listo));
    await cliente.close();
  };
}
