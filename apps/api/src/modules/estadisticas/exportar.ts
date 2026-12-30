/** Estadísticas a Excel (4.13): una hoja por tabla, con las listas completas. */
import type { Agrupacion, ProductoContado, SeccionEstadisticas } from '@motos360/shared';
import { escribirXlsx, type Celda, type HojaNueva } from '../../lib/xlsx';
import { fechaLocal } from '../../lib/zona-horaria';
import { PedidoModel } from '../pedidos/pedido.model';
import {
  estadisticasAsistente, estadisticasProductos, estadisticasVentas, estadisticasVisitas, estadisticasZonas, filtroVentas, type Opciones,
} from './estadisticas.service';
import { periodosDe } from './periodos';

const NOMBRE_PERIODO: Record<Agrupacion, string> = { dia: 'Por día', semana: 'Por semana', mes: 'Por mes' };
/** Pedidos de la hoja de detalle: más que esto no lo abre bien un Excel en el celular. */
const MAX_PEDIDOS = 10_000;

const hoja = (nombre: string, columnas: [string, number][], filas: Celda[][]): HojaNueva => ({
  nombre,
  anchos: columnas.map(([, a]) => a),
  filas: [columnas.map(([t]) => t), ...filas],
});
const hojaProductos = (nombre: string, titulo: string, lista: ProductoContado[]) =>
  hoja(nombre, [['Producto', 50], ['SKU', 16], [titulo, 16]], lista.map((p) => [p.nombre, p.sku ?? '', p.n]));

async function hojasVentas(o: Opciones): Promise<HojaNueva[]> {
  const ahora = o.ahora ?? new Date();
  const e = await estadisticasVentas(o);
  const monto = (m?: number): Celda[] => (o.verMontos ? [m ?? 0] : []);
  const pedidos = await PedidoModel.find(filtroVentas(periodosDe(o.por, ahora)[0].desde, ahora))
    .sort({ 'pago.pagadoEn': -1 })
    .limit(MAX_PEDIDOS)
    .select('numero pago.pagadoEn pago.reversa despacho.tipo lineas.cantidad subtotal costoDespacho total')
    .lean();
  return [
    hoja(
      NOMBRE_PERIODO[o.por],
      [['Desde', 14], ['Hasta', 14], ['Pedidos pagados', 18], ['Unidades', 12], ...(o.verMontos ? [['Ventas ($)', 16], ['Promedio por pedido ($)', 24]] as [string, number][] : [])],
      e.periodos.map((p) => [p.desde, p.hasta, p.pedidos, p.unidades, ...(o.verMontos ? [p.monto ?? 0, p.pedidos ? Math.round((p.monto ?? 0) / p.pedidos) : 0] : [])]),
    ),
    hoja('Productos vendidos', [['Producto', 50], ['SKU', 16], ['Unidades', 12], ...(o.verMontos ? [['Ventas ($)', 16]] as [string, number][] : [])], e.productos.map((p) => [p.nombre, p.sku ?? '', p.n, ...monto(p.monto)])),
    // Sin nombre ni contacto del cliente: eso está en Pedidos y en Clientes
    hoja(
      'Pedidos',
      [['Pedido', 16], ['Fecha de pago', 16], ['Entrega', 12], ['Unidades', 12], ...(o.verMontos ? [['Productos ($)', 16], ['Despacho ($)', 14], ['Devuelto ($)', 14], ['Total ($)', 16]] as [string, number][] : [])],
      pedidos.map((p) => {
        const devuelto = p.pago.reversa?.situacion === 'reembolso-parcial' ? p.pago.reversa.monto : 0;
        return [
          p.numero, fechaLocal(p.pago.pagadoEn!), p.despacho.tipo === 'retiro' ? 'Retiro' : 'Despacho', p.lineas.reduce((s, l) => s + l.cantidad, 0),
          ...(o.verMontos ? [p.subtotal, p.costoDespacho, devuelto, p.total - devuelto] : []),
        ];
      }),
    ),
  ];
}

const HOJAS: Record<SeccionEstadisticas, (o: Opciones) => Promise<HojaNueva[]>> = {
  visitas: async (o) => {
    const e = await estadisticasVisitas(o);
    return [
      hoja(NOMBRE_PERIODO[o.por], [['Desde', 14], ['Hasta', 14], ['Visitas', 12], ['Páginas vistas', 16]], e.periodos.map((p) => [p.desde, p.hasta, p.visitas, p.paginas])),
      hoja('Páginas', [['Página', 50], ['Veces vista', 14]], e.paginas.map((p) => [p.ruta, p.vistas])),
    ];
  },
  productos: async (o) => {
    const e = await estadisticasProductos(o);
    return [
      hojaProductos('Más vistos', 'Veces visto', e.vistos),
      hoja('Más buscados', [['Búsqueda', 40], ['Veces', 12], ['Sin resultados', 16]], e.busquedas.map((b) => [b.texto, b.n, b.sinResultados])),
      hoja('Más preguntados', [['Producto', 50], ['SKU', 16], ['Total', 10], ['Por WhatsApp', 16], ['Desde el asistente', 20]], e.preguntados.map((p) => [p.nombre, p.sku ?? '', p.n, p.whatsapp, p.asistente])),
      hojaProductos('Agregados al carro', 'Veces agregado', e.alCarro),
      hoja('Temas del asistente', [['Tema', 40], ['Veces', 12]], e.temasAsistente.map((t) => [t.texto, t.n])),
    ];
  },
  ventas: hojasVentas,
  asistente: async (o) => {
    const e = await estadisticasAsistente(o);
    return [
      hoja(
        NOMBRE_PERIODO[o.por],
        [['Desde', 14], ['Hasta', 14], ['Conversaciones', 16], ['Listas para comprar', 20], ['Pasaron al vendedor', 20], ['Compras pagadas', 18]],
        e.periodos.map((p) => [p.desde, p.hasta, p.iniciadas, p.listas, p.vendedor, p.compras]),
      ),
    ];
  },
  zonas: async (o) => {
    const e = await estadisticasZonas(o);
    return [hoja('Zonas', [['Página', 24], ['Zona', 34], ['Clics y toques', 16]], e.zonas.map((z) => [z.pagina, z.nombre, z.toques]))];
  },
};

export const exportarEstadisticas = async (seccion: SeccionEstadisticas, o: Opciones) => Buffer.from(escribirXlsx(...(await HOJAS[seccion]({ ...o, completo: true }))));
