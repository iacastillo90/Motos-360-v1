import type { Logger } from '../../lib/logger';
import { liberarVencidos } from './pedidos.service';

/**
 * Tarea programada del servidor (tarea 3.2): cada `minutos` anula los pedidos cuya reserva de stock
 * venció y devuelve el stock. No mantiene vivo el proceso (unref) y nunca corre dos barridos a la
 * vez: si el anterior no terminó, se salta la vuelta. Devuelve la función que la detiene.
 */
export function programarVencimientos(log: Logger, minutos: number, barrer: () => Promise<number> = liberarVencidos): () => void {
  let corriendo = false;
  const una = async () => {
    if (corriendo) return;
    corriendo = true;
    try {
      const n = await barrer();
      if (n) log.info({ n }, 'Pedidos con la reserva vencida anulados; el stock volvió a la venta');
    } catch (err) {
      log.error({ err }, 'No se pudieron revisar los pedidos vencidos');
    } finally {
      corriendo = false;
    }
  };
  const t = setInterval(() => void una(), minutos * 60_000);
  t.unref();
  // Una primera pasada poco después de arrancar (por si el servidor estuvo detenido)
  const primera = setTimeout(() => void una(), 10_000);
  primera.unref();
  return () => {
    clearInterval(t);
    clearTimeout(primera);
  };
}
