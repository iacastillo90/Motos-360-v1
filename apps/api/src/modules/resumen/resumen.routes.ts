/**
 * /v1/admin/resumen — dashboard del panel (tarea 4.1). Pide pedidos.ver.
 *
 * Montos en pesos (ventas del día, la semana y el mes, y lo que falta devolver): solo para quien tiene
 * PERMISO_MONTOS. El vendedor ve cada pedido con su total, pero no las ventas acumuladas de la tienda: ve
 * cuántos pedidos se pagaron, sin la suma. Stock bajo solo con catalogo.ver y solicitudes y chats solo con
 * solicitudes.gestionar (los mismos permisos de sus listas).
 */
import { Router } from 'express';
import { tienePermiso, type Permiso } from '@motos360/shared';
import { exigirPermiso } from '../auth/auth.middleware';
import { resumenPanel } from './resumen.service';

/**
 * Permiso que deja ver los montos acumulados. Hoy no hay uno propio para reportes: se usa pedidos.anular,
 * que es solo del dueño y ya es el que maneja el dinero (anular pagados y registrar devoluciones).
 * Si el dueño quiere que el vendedor vea las ventas, se agrega un permiso "ventas.ver" en shared.
 */
export const PERMISO_MONTOS: Permiso = 'pedidos.anular';

export function rutasResumen() {
  const r = Router();
  r.get('/', exigirPermiso('pedidos.ver'), async (req, res) => {
    const rol = req.sesion!.rol;
    res.set('Cache-Control', 'no-store');
    res.json(
      await resumenPanel({
        verMontos: tienePermiso(rol, PERMISO_MONTOS),
        verCatalogo: tienePermiso(rol, 'catalogo.ver'),
        verSolicitudes: tienePermiso(rol, 'solicitudes.gestionar'),
      }),
    );
  });
  return r;
}
