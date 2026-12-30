/**
 * Las pruebas usan un MongoDB real (el del docker compose sirve):
 *   docker compose up -d mongo   y luego   npm test -w @motos360/api
 * Se puede cambiar con MONGODB_URI_TEST. La base de prueba se borra al empezar cada archivo.
 */
import mongoose from 'mongoose';
import { afterAll, beforeAll } from 'vitest';
import { invalidarCatalogo } from '../src/modules/catalogo/cache-publica';

const URI = process.env.MONGODB_URI_TEST ?? 'mongodb://localhost:27017/motos360_test';

beforeAll(async () => {
  await mongoose.connect(URI, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  // La caché en memoria del catálogo y del sitio es del proceso: no puede pasar de un archivo a otro
  invalidarCatalogo();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
