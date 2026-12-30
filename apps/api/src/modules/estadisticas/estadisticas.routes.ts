import { Router, type Request } from 'express';
import { z } from 'zod';
import { AGRUPACIONES, SECCIONES_ESTADISTICAS, tienePermiso, type Agrupacion, type SeccionEstadisticas } from '@motos360/shared';
import { noEncontrado } from '../../lib/errores';
import { fechaLocal } from '../../lib/zona-horaria';
import type { Limites } from '../../middlewares/limites';
import { validarBody } from '../../middlewares/validar';
import { exigirPermiso } from '../auth/auth.middleware';
import { PERMISO_MONTOS } from '../resumen/resumen.routes';
import { estadisticasAsistente, estadisticasProductos, estadisticasVentas, estadisticasVisitas, estadisticasZonas, type Opciones } from './estadisticas.service';
import { exportarEstadisticas } from './exportar';
import { medicionSchema, registrarMedicion, type Medicion } from './medicion.service';

/**
 * POST /v1/medicion: la tienda manda lo que se vio, buscó y tocó, solo si la persona aceptó el aviso de cookies.
 * No lee la IP (más que para el límite) ni la sesión.
 */
export function rutasMedicion(limites: Limites) {
  const r = Router();
  r.post('/', limites.medicion, validarBody(medicionSchema), async (req, res) => {
    await registrarMedicion(req.body as Medicion);
    res.status(204).end();
  });
  return r;
}

const LEER: Record<SeccionEstadisticas, (o: Opciones) => Promise<unknown>> = {
  visitas: estadisticasVisitas,
  productos: estadisticasProductos,
  ventas: estadisticasVentas,
  asistente: estadisticasAsistente,
  zonas: estadisticasZonas,
};
const consulta = z.object({ por: z.enum(Object.keys(AGRUPACIONES) as [Agrupacion, ...Agrupacion[]]).default('dia') });

function pedido(req: Request): { seccion: SeccionEstadisticas; opciones: Opciones } {
  const seccion = SECCIONES_ESTADISTICAS.find((s) => s === req.params.seccion);
  if (!seccion) throw noEncontrado('Estadística');
  // Los montos, solo para quien maneja el dinero: la misma regla del Resumen (4.1)
  return { seccion, opciones: { por: consulta.parse(req.query).por, verMontos: tienePermiso(req.sesion!.rol, PERMISO_MONTOS) } };
}

/** /v1/admin/estadisticas/:seccion y su Excel (?por=dia|semana|mes). */
export function rutasEstadisticas() {
  const r = Router();
  r.get('/:seccion', exigirPermiso('estadisticas.ver'), async (req, res) => {
    const { seccion, opciones } = pedido(req);
    res.json(await LEER[seccion](opciones));
  });
  r.get('/:seccion/exportar', exigirPermiso('estadisticas.ver'), async (req, res) => {
    const { seccion, opciones } = pedido(req);
    const datos = await exportarEstadisticas(seccion, opciones);
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.attachment(`motos360-estadisticas-${seccion}-${fechaLocal(new Date())}.xlsx`);
    res.send(datos);
  });
  return r;
}
