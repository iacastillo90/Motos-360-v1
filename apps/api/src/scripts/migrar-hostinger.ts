/**
 * Trae a MongoDB lo que el dueño ya guardó en el panel PHP de Hostinger
 * (nombres, precios, ofertas, descripciones, fotos y productos ocultos).
 *
 *   npm run migrar-hostinger                         # lee https://motos360.cl/api/cambios.php
 *   npm run migrar-hostinger -- --desde https://...  # otro sitio
 *   npm run migrar-hostinger -- --archivo cambios.json --fotos ./fotos   # copia bajada del hPanel
 *   ... --probar                                     # muestra qué haría, sin guardar nada
 *
 * Antes hay que haber corrido `npm run seed`. Se puede repetir: deja cada producto como está en el panel PHP.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ProductoModel } from '../modules/catalogo/producto.model';
import { migrarDesdePhp, type ArchivoPhp } from '../seed/migracion';
import { correr } from './_base';

const opcion = (args: string[], nombre: string) => {
  const i = args.indexOf(`--${nombre}`);
  return i >= 0 ? args[i + 1] : undefined;
};

await correr('migrar-hostinger', async ({ log, args }) => {
  const probar = args.includes('--probar');
  const archivo = opcion(args, 'archivo');
  const dirFotos = opcion(args, 'fotos');
  const desde = (opcion(args, 'desde') ?? 'https://motos360.cl').replace(/\/$/, '');

  if (!(await ProductoModel.estimatedDocumentCount())) throw new Error('La base está vacía: corre primero npm run seed');

  const datos: ArchivoPhp = archivo
    ? JSON.parse(await readFile(archivo, 'utf8'))
    : await fetch(`${desde}/api/cambios.php`, { headers: { Accept: 'application/json' } }).then((r) => {
        if (!r.ok) throw new Error(`${desde}/api/cambios.php respondió ${r.status}`);
        return r.json() as Promise<ArchivoPhp>;
      });

  const obtenerFoto = async (nombre: string) => {
    if (dirFotos) return readFile(join(dirFotos, nombre));
    const r = await fetch(`${desde}/api/foto.php?f=${nombre}`);
    if (!r.ok) throw new Error(`No se pudo descargar la foto ${nombre} (${r.status})`);
    return Buffer.from(await r.arrayBuffer());
  };

  const r = await migrarDesdePhp(datos, obtenerFoto, probar);
  log.info({ ...r, probar }, probar ? 'Prueba terminada (no se guardó nada)' : 'Migración terminada');
  if (r.errores.length) process.exitCode = 1;
});
