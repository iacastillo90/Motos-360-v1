import type { Env } from '../../config/env';
import type { Logger } from '../../lib/logger';
import { obtenerSitio } from '../sitio/sitio.service';
import { elegirPasarela } from './pasarela';

/**
 * Al arrancar: si la venta en línea está encendida y no hay forma de cobrar, deja un error claro en el log.
 * La API parte igual (el catálogo y los formularios sirven), pero POST /v1/pedidos responde 503.
 * Devuelve true si encontró el problema.
 */
export async function revisarPagosAlArrancar(env: Env, log: Logger): Promise<boolean> {
  const sitio = await obtenerSitio().catch(() => null); // base sin contenido todavía: no hay venta que revisar
  if (!sitio?.contenido.tienda.ventaEnLinea || elegirPasarela(env) !== 'ninguna') return false;
  log.error(
    { pasarela: 'ninguna', nodeEnv: env.NODE_ENV },
    'La venta en línea está encendida pero no hay MP_ACCESS_TOKEN: los pedidos responden 503. Configura Mercado Pago o apaga la venta en línea en el panel.',
  );
  return true;
}
