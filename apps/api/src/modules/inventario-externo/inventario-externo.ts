/**
 * Conexión con el sistema de inventario del local (tarea 2.5): qué proveedor está activo, el margen
 * de seguridad, la sincronización a mano o programada y el aviso de ventas.
 *
 * La API arma una sola conexión al arrancar (crearApp) y la deja activa para el resto del código:
 * el catálogo público y los pedidos le preguntan el margen, y el cobro le avisa las ventas pagadas.
 */
import { ErrorHttp } from '../../lib/errores';
import type { Env } from '../../config/env';
import type { Logger } from '../../lib/logger';
import type { ProveedorInventario } from './proveedor';
import { crearConexionBsale } from './bsale';
import { crearProveedorFalso } from './proveedor-falso';
import { informarVentaCon, sincronizarCon } from './sincronizacion.service';
import { invalidarCatalogo } from '../catalogo/cache-publica';

export interface OpcionesInventarioExterno {
  /** null = sin sistema del local (INVENTARIO_PROVEEDOR=ninguno). */
  proveedor: ProveedorInventario | null;
  /** Cada cuántos minutos se sincroniza sola. 0 = apagado (solo a mano desde el panel). */
  minutos?: number;
  /** Unidades que se descuentan del stock publicado si el proveedor no recibe las ventas. */
  margen?: number;
}

export interface InventarioExterno {
  readonly proveedor: ProveedorInventario | null;
  readonly minutos: number;
  /** Margen que se aplica de verdad: 0 sin proveedor o si el proveedor recibe cada venta. */
  readonly margen: number;
  readonly informaVentas: boolean;
  enCurso(): boolean;
  /** Sincroniza ahora. Lanza 409 si no hay proveedor o si ya hay una en curso. */
  sincronizar(origen: string): ReturnType<typeof sincronizarCon>;
  /** Empieza a sincronizar cada `minutos`. Devuelve la función para detenerlo. */
  programar(log: Logger): () => void;
}

export function crearInventarioExterno(o: OpcionesInventarioExterno): InventarioExterno {
  const proveedor = o.proveedor;
  const minutos = Math.max(0, o.minutos ?? 0);
  const informaVentas = !!proveedor?.informarVenta;
  const margen = proveedor && !informaVentas ? Math.max(0, Math.floor(o.margen ?? 0)) : 0;
  let corriendo = false;

  const sincronizar = async (origen: string) => {
    if (!proveedor) throw new ErrorHttp(409, 'No hay un sistema de inventario configurado (INVENTARIO_PROVEEDOR=ninguno).');
    if (corriendo) throw new ErrorHttp(409, 'Ya hay una sincronización en curso. Espera a que termine.');
    corriendo = true;
    try {
      return await sincronizarCon(proveedor, origen);
    } finally {
      corriendo = false;
    }
  };

  return {
    proveedor,
    minutos,
    margen,
    informaVentas,
    enCurso: () => corriendo,
    sincronizar,
    programar(log) {
      if (!proveedor || minutos <= 0) {
        if (proveedor) log.info({ proveedor: proveedor.nombre }, 'Inventario del local: sincronización programada apagada (INVENTARIO_SYNC_MINUTOS=0)');
        return () => {};
      }
      const una = () => {
        if (corriendo) return;
        sincronizar('programada')
          .then((r) => {
            const datos = { resultado: r.resultado, actualizados: r.actualizados, sinProducto: r.totalSinProducto, sinSku: r.totalSinSku };
            if (r.resultado === 'ok') log.info(datos, 'Inventario del local sincronizado');
            else log.warn({ ...datos, error: r.error }, 'Sincronización con el inventario del local con problemas');
          })
          .catch((err) => log.error({ err }, 'No se pudo sincronizar con el inventario del local'));
      };
      const t = setInterval(una, minutos * 60_000);
      t.unref();
      // Una primera pasada poco después de arrancar
      const primera = setTimeout(una, 15_000);
      primera.unref();
      log.info({ proveedor: proveedor.nombre, minutos, margen }, 'Inventario del local: sincronización programada');
      return () => {
        clearInterval(t);
        clearTimeout(primera);
      };
    },
  };
}

/** Conexión con Bsale armada con las variables BSALE_* (el token solo viene del entorno). */
export function bsaleDesdeEnv(env: Env) {
  return crearConexionBsale({
    token: env.BSALE_TOKEN ?? '',
    url: env.BSALE_API_URL,
    sucursalId: env.BSALE_SUCURSAL_ID ?? 0,
    listaPreciosId: env.BSALE_LISTA_PRECIOS_ID ?? 0,
    listaOfertaId: env.BSALE_LISTA_OFERTA_ID,
    ivaId: env.BSALE_IVA_ID,
    tipoNotaCreditoId: env.BSALE_TIPO_NOTA_CREDITO_ID,
    descontarVentas: env.BSALE_DESCONTAR_VENTAS,
    skuDespacho: env.BSALE_SKU_DESPACHO,
  });
}

/** Arma la conexión según las variables de entorno (INVENTARIO_PROVEEDOR, INVENTARIO_SYNC_MINUTOS, INVENTARIO_MARGEN_STOCK). */
export function inventarioDesdeEnv(env: Env): InventarioExterno {
  let proveedor: ProveedorInventario | null = null;
  // "falso" solo existe fuera de producción (lo revisa también config/env.ts)
  if (env.INVENTARIO_PROVEEDOR === 'falso' && env.NODE_ENV !== 'production') proveedor = crearProveedorFalso();
  // Bsale: una sola conexión para stock, listas de precios y (3.5B) documentos. config/env.ts exige las tres
  if (env.INVENTARIO_PROVEEDOR === 'bsale') proveedor = bsaleDesdeEnv(env).proveedor;
  return crearInventarioExterno({ proveedor, minutos: env.INVENTARIO_SYNC_MINUTOS, margen: env.INVENTARIO_MARGEN_STOCK });
}

/* ---------- Conexión activa (la usan el catálogo y los pedidos) ---------- */

let activo: InventarioExterno | null = null;

/** Deja activa la conexión (lo hace crearApp). */
export function usarInventarioExterno(x: InventarioExterno | null) {
  activo = x;
  // El stock publicado descuenta el margen de seguridad: si cambia la configuración, cambia el catálogo
  invalidarCatalogo();
}

/**
 * Unidades que no se venden en línea de un producto: el margen de seguridad, solo para productos que
 * se sincronizan con el sistema del local (con SKU y no manuales) y si el sistema no recibe las ventas.
 */
export function margenDe(p: { sku?: string | null; manual?: boolean | null }): number {
  if (!activo || activo.margen <= 0 || !p.sku || p.manual) return 0;
  return activo.margen;
}

/** Stock que se publica para la venta en línea (nunca bajo cero). */
export const stockPublicado = (p: { stock: number; sku?: string | null; manual?: boolean | null }) => Math.max(0, (p.stock ?? 0) - margenDe(p));

/** Hay margen activo (para no consultar la base cuando no hace falta). */
export const hayMargen = () => !!activo && activo.margen > 0;

/** Avisa una venta pagada al sistema del local, si el proveedor lo permite. Nunca lanza error. */
export async function informarVenta(pedido: { numero: string; lineas: { sku?: string | null; cantidad: number }[] }) {
  const proveedor = activo?.proveedor;
  if (!proveedor?.informarVenta) return;
  await informarVentaCon(proveedor, pedido).catch(() => {});
}
