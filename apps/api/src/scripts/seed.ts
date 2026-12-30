/** npm run seed — carga o actualiza el catálogo inicial sin pisar lo editado en el panel. */
import { cargarCatalogoInicial } from '../seed/seed';
import { correr } from './_base';

await correr('seed', async ({ log }) => {
  const r = await cargarCatalogoInicial({ edicionesDueno: true });
  log.info(r, 'Catálogo listo');
});
