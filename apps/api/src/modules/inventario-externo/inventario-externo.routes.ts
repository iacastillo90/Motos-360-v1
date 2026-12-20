import { Router } from 'express';
import { z } from 'zod';
import type { EstadoInventarioExterno } from '@motos360/shared';
import { exigirPermiso } from '../auth/auth.middleware';
import type { InventarioExterno } from './inventario-externo';
import * as sync from './sincronizacion.service';

const pagina = z.coerce.number().int().min(1).max(1000).optional().catch(undefined);

/**
 * /v1/admin/inventario-externo — sincronización con el sistema de inventario del local (tarea 2.5).
 * Todo pide inventario.sincronizar (solo el dueño).
 */
export function rutasInventarioExterno(inv: InventarioExterno) {
  const r = Router();

  r.get('/estado', exigirPermiso('inventario.sincronizar'), async (_req, res) => {
    const [ultima, ultimaCorrecta, ventasConError] = await Promise.all([sync.ultimaSincronizacion(), sync.ultimaCorrecta(), sync.ventasConError()]);
    const estado: EstadoInventarioExterno = {
      proveedor: inv.proveedor?.nombre ?? 'ninguno',
      activo: !!inv.proveedor,
      minutos: inv.proveedor ? inv.minutos : 0,
      informaVentas: inv.informaVentas,
      margen: inv.margen,
      enCurso: inv.enCurso(),
      ultima,
      ultimaCorrecta,
      ventasConError,
    };
    res.set('Cache-Control', 'no-store');
    res.json(estado);
  });

  r.get('/sincronizaciones', exigirPermiso('inventario.sincronizar'), async (req, res) => {
    res.json(await sync.listarSincronizaciones(pagina.parse(req.query.pagina)));
  });

  r.get('/sin-pareja', exigirPermiso('inventario.sincronizar'), async (_req, res) => {
    res.json(await sync.sinPareja());
  });

  r.post('/sincronizar', exigirPermiso('inventario.sincronizar'), async (req, res) => {
    const registro = await inv.sincronizar(req.sesion!.email);
    req.log.info({ resultado: registro.resultado, actualizados: registro.actualizados, usuario: req.sesion?.email }, 'Sincronización con el inventario del local');
    res.json(registro);
  });

  return r;
}
