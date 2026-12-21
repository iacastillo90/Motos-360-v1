/**
 * Corre una vez, con la API y la tienda ya levantadas (Playwright arranca los webServer antes).
 * Enciende en la base de esta corrida lo que el catálogo inicial trae apagado: la venta en línea
 * (como en docs/AUDITORIA-ACCESIBILIDAD.md) y el asistente. Nadie ha pedido todavía GET /v1/sitio,
 * así que la caché de la API no tiene la versión vieja.
 */
import { MongoClient } from 'mongodb';
import { BASE, MONGO, PATRON_BASE } from './entorno';

export default async function arranque() {
  if (!PATRON_BASE.test(BASE)) throw new Error(`Base de pruebas con nombre inesperado: ${BASE}`);
  const cliente = await MongoClient.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  try {
    const r = await cliente
      .db(BASE)
      .collection('sitio')
      .updateOne({}, { $set: { 'contenido.tienda.ventaEnLinea': true, 'contenido.asistente.activo': true } });
    if (r.matchedCount !== 1) throw new Error(`La API no cargó el contenido del sitio en ${BASE} (¿SEED_ON_START?)`);
  } finally {
    await cliente.close();
  }
}
