import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { MAX_PLANILLA_MB, aplicarPlanillaSchema, compatibilidadGrupoSchema, revisarPlanillaSchema, textoCompatibilidad, type CompatibilidadGrupo } from '@motos360/shared';
import { ErrorHttp } from '../../lib/errores';
import { reportarError } from '../../lib/reportar-error';
import { validarBody } from '../../middlewares/validar';
import { registrarCambio } from '../auditoria/auditoria.service';
import { exigirPermiso } from '../auth/auth.middleware';
import { cambiarEnGrupo, sugerirMotos } from './compatibilidad.service';
import { aplicarPlanilla, exportarProductos, revisarPlanilla } from './planilla.service';

const subida = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PLANILLA_MB * 1024 * 1024, files: 1, fields: 5 } }).single('archivo');

/** Recibe el archivo en memoria (nunca queda en el disco). */
const recibirArchivo: RequestHandler = (req, res, next) => {
  subida(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      next(new ErrorHttp(400, err.code === 'LIMIT_FILE_SIZE' ? `El archivo pesa más de ${MAX_PLANILLA_MB} MB` : 'No se pudo recibir el archivo'));
    } else if (err) next(err);
    else if (!req.file?.size) next(new ErrorHttp(400, 'Elige un archivo de Excel (.xlsx) o CSV'));
    else next();
  });
};

/** Nombre del archivo tal como lo ve la persona (multer lo entrega en latin1). */
const nombreArchivo = (f: Express.Multer.File) => Buffer.from(f.originalname, 'latin1').toString('utf8').replace(/[\u0000-\u001f]/g, '').slice(0, 120);

/** /v1/admin/catalogo — exportar e importar productos con Excel (tarea 2.2) y motos compatibles en grupo (2.3). */
export function rutasPlanilla() {
  const r = Router();

  r.get('/exportar', exigirPermiso('catalogo.ver'), async (_req, res) => {
    const datos = await exportarProductos();
    const dia = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.attachment(`motos360-productos-${dia}.xlsx`);
    res.send(Buffer.from(datos));
  });

  /** Motos que el nombre de cada producto parece indicar, sin confirmar. */
  r.get('/compatibilidad/sugerencias', exigirPermiso('catalogo.editar'), async (_req, res) => {
    res.json(await sugerirMotos());
  });

  r.post('/compatibilidad', exigirPermiso('catalogo.editar'), validarBody(compatibilidadGrupoSchema), async (req, res) => {
    const g = req.body as CompatibilidadGrupo;
    const resultado = await cambiarEnGrupo(g);
    const moto = textoCompatibilidad(g.moto);
    for (const id of resultado.cambiados) {
      await registrarCambio(req, { accion: g.accion === 'agregar' ? 'item.moto-agregada' : 'item.moto-quitada', entidad: 'producto', entidadId: id, detalle: { moto } });
    }
    req.log.info({ accion: g.accion, moto, productos: resultado.cambiados.length, usuario: req.sesion?.email }, 'Motos compatibles en grupo');
    res.json(resultado);
  });

  /** Vista previa: no cambia nada. */
  r.post('/importar/revisar', exigirPermiso('catalogo.editar'), recibirArchivo, async (req, res) => {
    const { crearSubcategorias } = revisarPlanillaSchema.parse(req.body);
    res.json(await revisarPlanilla(req.file!.buffer, nombreArchivo(req.file!), crearSubcategorias === 'si'));
  });

  /** Aplica el mismo archivo ya revisado: exige la huella de la revisión y los campos elegidos. */
  r.post('/importar/aplicar', exigirPermiso('catalogo.editar'), recibirArchivo, async (req, res) => {
    const { huella, campos, crear, crearSubcategorias } = aplicarPlanillaSchema.parse(req.body);
    const archivo = nombreArchivo(req.file!);
    const resultado = await aplicarPlanilla(
      req.file!.buffer,
      huella,
      campos,
      crear === 'si',
      crearSubcategorias === 'si',
      req.sesion!.email,
      (p) =>
        registrarCambio(req, {
          accion: 'item.importado',
          entidad: 'producto',
          entidadId: p.id,
          detalle: { archivo, ...Object.fromEntries(p.cambios.map((c) => [c.campo, c.despues ?? 'sin oferta'])) },
        }),
      (p) =>
        registrarCambio(req, {
          accion: 'item.creado',
          entidad: 'producto',
          entidadId: p.id,
          detalle: { archivo, sku: p.fila.sku, precio: p.fila.precio, stock: p.fila.stock },
        }),
      (familia, nombres) => registrarCambio(req, { accion: 'familia.editada', entidad: 'familia', entidadId: familia, detalle: { archivo, subcategoriasNuevas: nombres.join(', ') } }),
      (err, producto) => reportarError(err, { log: req.log, origen: 'api', idSolicitud: String(req.id), mensaje: 'No se pudo importar un producto de la planilla', extra: { producto } }),
    );
    req.log.info({ aplicados: resultado.aplicados, creados: resultado.creados, subcategorias: resultado.subcategoriasCreadas, fallidos: resultado.fallidos.length, usuario: req.sesion?.email }, 'Planilla de productos aplicada');
    res.json(resultado);
  });

  return r;
}
