/** Borra la base de esta corrida (solo si tiene el nombre e2e_<marca de tiempo>). E2E_CONSERVAR_BASE=1 la deja para revisarla. */
import { MongoClient } from 'mongodb';
import { BASE, MONGO, PATRON_BASE } from './entorno';

export default async function cierre() {
  if (process.env.E2E_CONSERVAR_BASE === '1' || !PATRON_BASE.test(BASE)) return;
  const cliente = await MongoClient.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  try {
    await cliente.db(BASE).dropDatabase();
  } finally {
    await cliente.close();
  }
}
