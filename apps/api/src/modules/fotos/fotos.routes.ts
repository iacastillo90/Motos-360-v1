import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { MAX_FOTO_BYTES, abrirFoto, procesarYGuardar } from './fotos.service';
import { ErrorHttp } from '../../lib/errores';
import { registrarCambio } from '../auditoria/auditoria.service';

/** GET /v1/fotos/:nombre — público, con caché de un año (el nombre nunca cambia). */
export function rutasFotosPublicas() {
  const r = Router();
  r.get('/:nombre', async (req, res) => {
    const f = await abrirFoto(req.params.nombre);
    if (!f) {
      res.status(404).json({ error: 'Foto no encontrada' });
      return;
    }
    res.set({
      'Content-Type': f.tipo,
      'Content-Length': String(f.largo),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    f.stream().on('error', () => res.destroy()).pipe(res);
  });
  return r;
}

const subida = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FOTO_BYTES, files: 1, fields: 5 } });

/** POST /v1/admin/fotos — multipart con el campo "foto". Responde { grande, chica }. La ruta exige catalogo.editar antes de recibir el archivo. */
export const subirFoto: RequestHandler[] = [
  subida.single('foto'),
  async (req, res) => {
    if (!req.file) throw new ErrorHttp(400, 'No llegó la foto');
    const f = await procesarYGuardar(req.file.buffer, req.sesion?.email);
    await registrarCambio(req, { accion: 'foto.subida', entidad: 'foto', entidadId: f.grande });
    res.status(201).json(f);
  },
];
