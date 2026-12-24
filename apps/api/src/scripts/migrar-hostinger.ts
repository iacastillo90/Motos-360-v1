/**
 * Trae a MongoDB lo que el dueño ya guardó en el panel PHP de Hostinger
 * (nombres, precios, ofertas, descripciones, fotos y productos ocultos). Plan de corte: docs/PLAN-CORTE.md.
 *
 * Por defecto es una PRUEBA EN SECO: muestra qué haría y no guarda nada. Para escribir, --confirmar.
 *
 *   npm run migrar-hostinger                         # prueba: lee https://motos360.cl/api/cambios.php
 *   npm run migrar-hostinger -- --confirmar          # migra de verdad (respalda la base antes: docs/RESPALDOS.md)
 *   npm run migrar-hostinger -- --desde https://...  # otro sitio
 *   npm run migrar-hostinger -- --archivo cambios.json --fotos ./fotos   # copia bajada del hPanel
 *   ... --completar  # si el Excel se subió antes: conserva lo que ya cambió en el panel nuevo y trae el resto
 *   ... --forzar     # pisa también lo que el dueño ya editó en el panel nuevo (hallazgo M8)
 *   ... --probar     # igual que sin opciones (se mantiene por compatibilidad)
 *
 * Antes hay que haber corrido `npm run seed`. Se puede repetir: deja cada producto como está en el panel PHP,
 * salvo los que se editaron en el panel nuevo después (salen en "saltados").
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
  const escribir = args.includes('--confirmar');
  const forzar = args.includes('--forzar');
  const completar = args.includes('--completar');
  if (completar && forzar) throw new Error('--completar y --forzar no van juntos: el primero conserva lo del panel nuevo y el segundo lo pisa');
  if (escribir && args.includes('--probar')) throw new Error('--probar y --confirmar no van juntos: elige uno');
  const archivo = opcion(args, 'archivo');
  const dirFotos = opcion(args, 'fotos');
  const desde = (opcion(args, 'desde') ?? 'https://motos360.cl').replace(/\/$/, '');

  if (!(await ProductoModel.estimatedDocumentCount())) throw new Error('La base está vacía: corre primero npm run seed');

  const datos: ArchivoPhp = archivo
    ? JSON.parse(await readFile(archivo, 'utf8'))
    : await fetch(`${desde}/api/cambios.php`, { headers: { Accept: 'application/json' } }).then((r) => {
        // Tras el corte, /api/*.php responde 410: hay que usar la copia de motos360-privado/ (--archivo y --fotos)
        if (!r.ok) throw new Error(`${desde}/api/cambios.php respondió ${r.status}. Usa --archivo y --fotos con la copia de motos360-privado/`);
        return r.json() as Promise<ArchivoPhp>;
      });

  const obtenerFoto = async (nombre: string) => {
    if (dirFotos) return readFile(join(dirFotos, nombre));
    const r = await fetch(`${desde}/api/foto.php?f=${nombre}`);
    if (!r.ok) throw new Error(`No se pudo descargar la foto ${nombre} (${r.status})`);
    return Buffer.from(await r.arrayBuffer());
  };

  const r = await migrarDesdePhp(datos, obtenerFoto, { escribir, forzar, completar });
  // Solo lo que cambia: el catálogo inicial ya trae casi todo y una lista de 170 "sin cambios" esconde lo importante
  const detalle = r.detalle.filter((d) => !d.endsWith(': sin cambios'));
  log.info({ ...r, detalle, sinCambios: r.detalle.length - detalle.length }, escribir ? 'Migración terminada' : 'Prueba terminada: no se guardó nada. Para migrar, repite con --confirmar');
  if (r.saltados.length) log.warn({ saltados: r.saltados }, 'Se dejaron sin tocar porque se editaron en el panel nuevo, a mano o con el Excel (con --completar se trae lo que falta sin pisar; con --forzar se pisan)');
  if (r.avisos.length) log.warn({ avisos: r.avisos }, 'Revisa estos productos con el dueño');
  if (r.errores.length) process.exitCode = 1;
});
