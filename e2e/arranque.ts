/**
 * Corre una vez, con la API y la tienda ya levantadas (Playwright arranca los webServer antes).
 * Enciende en la base de esta corrida lo que el catálogo inicial trae apagado: la venta en línea
 * (como en docs/AUDITORIA-ACCESIBILIDAD.md) y el asistente. Nadie ha pedido todavía GET /v1/sitio,
 * así que la caché de la API no tiene la versión vieja.
 * También confirma el stock del producto que se compra: el catálogo inicial trae stock de muestra y, sin SKU,
 * la tienda dice "Consultar disponibilidad" y no lo vende en línea.
 * Por último enciende el correo y el proveedor de IA de mentira, que se apagan solos al terminar la corrida.
 */
import { MongoClient } from 'mongodb';
import { encenderCorreo } from './correo';
import { encenderIa } from './ia';
import { BASE, MONGO, PATRON_BASE, PRODUCTO_COMPRA } from './entorno';

export default async function arranque() {
  if (!PATRON_BASE.test(BASE)) throw new Error(`Base de pruebas con nombre inesperado: ${BASE}`);
  const cliente = await MongoClient.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  try {
    const r = await cliente
      .db(BASE)
      .collection('sitio')
      .updateOne({}, { $set: { 'contenido.tienda.ventaEnLinea': true, 'contenido.asistente.activo': true } });
    if (r.matchedCount !== 1) throw new Error(`La API no cargó el contenido del sitio en ${BASE} (¿SEED_ON_START?)`);
    const p = await cliente
      .db(BASE)
      .collection('productos')
      .updateOne({ slug: PRODUCTO_COMPRA.slug, stock: { $gt: 0 } }, { $set: { stockDeMuestra: false } });
    if (p.matchedCount !== 1) throw new Error(`No está el producto de la compra con stock: ${PRODUCTO_COMPRA.slug}`);
  } finally {
    await cliente.close();
  }
  const apagar = await Promise.all([encenderCorreo(), encenderIa()]);
  return () => Promise.all(apagar.map((f) => f()));
}
