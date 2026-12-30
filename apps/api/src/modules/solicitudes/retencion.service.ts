import type { Logger } from '../../lib/logger';
import { CambioModel } from '../auditoria/cambio.model';
import { SolicitudModel } from './solicitud.model';

/**
 * Las que se borran por antigüedad. Los chats tienen su propio plazo (Panel → Asistente) y una suscripción
 * a ofertas vale hasta que la persona pide salir.
 */
const CON_PLAZO = ['contacto', 'mayorista', 'reserva-moto'] as const;

/** Borra las solicitudes sin cambios hace más de `meses`. Deja en el registro cuántas, nunca de quién. */
export async function borrarSolicitudesAntiguas(meses: number, ahora = new Date()): Promise<number> {
  if (meses <= 0) return 0;
  const limite = new Date(ahora);
  limite.setMonth(limite.getMonth() - meses);
  const { deletedCount: n } = await SolicitudModel.deleteMany({ tipo: { $in: CON_PLAZO }, actualizadaEn: { $lt: limite } });
  if (n) await CambioModel.create({ quien: 'sistema', accion: 'solicitud.vencida', entidad: 'solicitud', entidadId: `${n} ${n === 1 ? 'solicitud' : 'solicitudes'}`, detalle: { meses } });
  return n;
}

const DIA = 24 * 60 * 60 * 1000;

/** Una pasada al minuto de arrancar y otra cada día. Con `meses` en 0 no programa nada. Devuelve la función que la detiene. */
export function programarRetencion(log: Logger, meses: number): () => void {
  if (meses <= 0) return () => {};
  const una = () =>
    void borrarSolicitudesAntiguas(meses)
      .then((n) => n && log.info({ n, meses }, 'Solicitudes antiguas borradas'))
      .catch((err) => log.error({ err }, 'No se pudieron borrar las solicitudes antiguas'));
  const primera = setTimeout(una, 60_000);
  const t = setInterval(una, DIA);
  primera.unref();
  t.unref();
  return () => {
    clearTimeout(primera);
    clearInterval(t);
  };
}
