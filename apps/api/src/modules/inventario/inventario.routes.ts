import { Router } from 'express';
import { z } from 'zod';
import { movimientoManualSchema } from '@motos360/shared';
import { validarBody } from '../../middlewares/validar';
import { obtenerItem } from '../admin/items.service';
import { registrarCambio } from '../auditoria/auditoria.service';
import { exigirPermiso } from '../auth/auth.middleware';
import * as inventario from './inventario.service';

const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/, 'Producto no válido');
const pagina = z.coerce.number().int().min(1).max(1000).optional().catch(undefined);

/**
 * /v1/admin/inventario — historial de stock, stock bajo y movimientos manuales.
 * Ver y consultar: catalogo.ver. Entradas, mermas y ajustes: inventario.movimientos (hoy solo el dueño).
 */
export function rutasInventario() {
  const r = Router();

  /** Productos con stock igual o menor a su mínimo (para el aviso del panel y el dashboard). */
  r.get('/stock-bajo', exigirPermiso('catalogo.ver'), async (_req, res) => {
    res.json(await inventario.listarStockBajo());
  });

  r.get('/:slug/movimientos', exigirPermiso('catalogo.ver'), async (req, res) => {
    res.json(await inventario.listarMovimientos(slug.parse(req.params.slug), pagina.parse(req.query.pagina)));
  });

  r.post('/:slug/movimientos', exigirPermiso('inventario.movimientos'), validarBody(movimientoManualSchema), async (req, res) => {
    const s = slug.parse(req.params.slug);
    const m = await inventario.registrarMovimiento(s, req.body, req.sesion!.email);
    await registrarCambio(req, {
      accion: `inventario.${m.tipo}`,
      entidad: 'producto',
      entidadId: s,
      detalle: { cantidad: m.cantidad, stockAntes: m.stockAntes, stockDespues: m.stockDespues, motivo: m.motivo },
    });
    req.log.info({ producto: s, tipo: m.tipo, cantidad: m.cantidad, usuario: req.sesion?.email }, 'Movimiento de inventario');
    res.status(201).json({ movimiento: inventario.aMovimiento(m.toObject()), item: await obtenerItem('producto', s) });
  });

  return r;
}
