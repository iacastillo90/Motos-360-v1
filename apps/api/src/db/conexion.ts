import mongoose from 'mongoose';
import type { Logger } from '../lib/logger';

mongoose.set('strictQuery', true);

export async function conectarMongo(uri: string, log: Logger) {
  mongoose.connection.on('disconnected', () => log.warn('MongoDB desconectado'));
  mongoose.connection.on('reconnected', () => log.info('MongoDB reconectado'));
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, maxPoolSize: 10 });
  log.info({ db: mongoose.connection.name }, 'MongoDB conectado');
  return mongoose.connection;
}

export const estadoMongo = () =>
  (['desconectada', 'conectada', 'conectando', 'desconectando'] as string[])[mongoose.connection.readyState] ?? 'desconocido';

export const desconectarMongo = () => mongoose.disconnect();
