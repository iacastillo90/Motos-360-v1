/**
 * Lee las estadísticas del panel (tarea 4.13): visitas, productos, ventas, asistente y zonas.
 * Las ventas salen de los pedidos pagados (las mismas reglas del Resumen); el resto, de los contadores por día.
 */
import {
  REVERSAS_SIN_DINERO, ZONAS_TIENDA, type Agrupacion, type EstadisticasAsistente, type EstadisticasProductos, type EstadisticasVentas,
  type EstadisticasVisitas, type EstadisticasZonas, type ProductoContado, type TotalVentas, type ZonaTienda,
} from '@motos360/shared';
import { fechaLocal, inicioDeFecha, ZONA_CHILE } from '../../lib/zona-horaria';
import { MotoModel } from '../catalogo/moto.model';
import { ProductoModel } from '../catalogo/producto.model';
import { PedidoModel } from '../pedidos/pedido.model';
import { ConteoModel, PresenciaModel, type TipoContador } from './medicion.model';
import { agrupar, inicioDe, periodosDe } from './periodos';

/** Lo que manda la tienda. Los contadores del asistente los suma la API aunque nadie acepte el aviso. */
const DE_LA_TIENDA: TipoContador[] = ['visita', 'pagina', 'producto', 'busqueda', 'carro', 'whatsapp', 'zona'];
/** La tienda avisa cada minuto que sigue abierta: 3 minutos toleran un aviso perdido. */
const EN_LINEA_MS = 3 * 60 * 1000;
const MAX_LISTA = 20;
/** Tope de la descarga a Excel. */
const MAX_EXPORTAR = 1000;

export interface Opciones {
  por: Agrupacion;
  verMontos: boolean;
  /** Listas largas para el Excel. */
  completo?: boolean;
  ahora?: Date;
}

const primerDia = async (): Promise<string | null> =>
  (await Promise.all(DE_LA_TIENDA.map((tipo) => ConteoModel.findOne({ tipo }).sort({ dia: 1 }).select('dia').lean())))
    .map((d) => d?.dia)
    .filter((d) => d !== undefined)
    .sort()[0] ?? null;

/** Total de cada clave en el rango, de más a menos. */
const ranking = (tipo: TipoContador, desde: string, limite: number) =>
  ConteoModel.aggregate<{ _id: string; n: number; sinResultados: number }>([
    { $match: { tipo, dia: { $gte: desde } } },
    { $group: { _id: '$clave', n: { $sum: '$n' }, sinResultados: { $sum: { $ifNull: ['$sinResultados', 0] } } } },
    { $sort: { n: -1, _id: 1 } },
    { $limit: limite },
  ]);

/** Pone nombre y SKU a los productos y motos contados. Los que no existen en el catálogo (borrados o inventados) no salen. */
async function conNombre<T extends { _id: string }>(filas: T[]): Promise<(T & Omit<ProductoContado, 'n'>)[]> {
  const ids = filas.map((f) => f._id);
  const [productos, motos] = await Promise.all([
    ProductoModel.find({ slug: { $in: ids } }).select('slug nombre sku').lean(),
    MotoModel.find({ slug: { $in: ids } }).select('slug nombre').lean(),
  ]);
  const nombres = new Map<string, Omit<ProductoContado, 'n' | 'id'>>([
    ...motos.map((m) => [m.slug, { tipo: 'moto', nombre: m.nombre }] as const),
    ...productos.map((p) => [p.slug, { tipo: 'producto', nombre: p.nombre, ...(p.sku ? { sku: p.sku } : {}) }] as const),
  ]);
  return filas.flatMap((f) => (nombres.has(f._id) ? [{ ...f, id: f._id, ...nombres.get(f._id)! }] : []));
}

export async function estadisticasVisitas({ por, completo, ahora = new Date() }: Opciones): Promise<EstadisticasVisitas> {
  const periodos = periodosDe(por, ahora);
  const hoy = fechaLocal(ahora);
  const desdeRango = periodos[0].desde;
  // "Este mes" y "esta semana" pueden partir antes que el rango (30 días en un mes de 31)
  const desde = [desdeRango, inicioDe('mes', hoy), inicioDe('semana', hoy)].sort()[0];
  const [medidoDesde, enLinea, dias, paginas] = await Promise.all([
    primerDia(),
    PresenciaModel.countDocuments({ vistaEn: { $gte: new Date(ahora.getTime() - EN_LINEA_MS) } }),
    ConteoModel.aggregate<{ dia: string; visitas: number; paginas: number }>([
      { $match: { tipo: { $in: ['visita', 'pagina'] }, dia: { $gte: desde } } },
      {
        $group: {
          _id: '$dia',
          visitas: { $sum: { $cond: [{ $eq: ['$tipo', 'visita'] }, '$n', 0] } },
          paginas: { $sum: { $cond: [{ $eq: ['$tipo', 'pagina'] }, '$n', 0] } },
        },
      },
      { $project: { _id: 0, dia: '$_id', visitas: 1, paginas: 1 } },
    ]),
    ranking('pagina', desdeRango, completo ? MAX_EXPORTAR : MAX_LISTA),
  ]);
  const visitasDesde = (d: string) => dias.filter((x) => x.dia >= d).reduce((s, x) => s + x.visitas, 0);
  return {
    medidoDesde,
    enLinea,
    hoy: visitasDesde(hoy),
    semana: visitasDesde(inicioDe('semana', hoy)),
    mes: visitasDesde(inicioDe('mes', hoy)),
    periodos: agrupar(periodos, dias, ['visitas', 'paginas']),
    paginas: paginas.map((p) => ({ ruta: p._id, vistas: p.n })),
  };
}

export async function estadisticasProductos({ por, completo, ahora = new Date() }: Opciones): Promise<EstadisticasProductos> {
  const desde = periodosDe(por, ahora)[0].desde;
  const limite = completo ? MAX_EXPORTAR : MAX_LISTA;
  // Se piden de más: los que ya no están en el catálogo se descartan después
  const [medidoDesde, vistos, carro, whatsapp, fichas, busquedas, temas] = await Promise.all([
    primerDia(),
    ranking('producto', desde, limite * 2).then(conNombre),
    ranking('carro', desde, limite * 2).then(conNombre),
    ranking('whatsapp', desde, MAX_EXPORTAR),
    ranking('chat-ficha', desde, MAX_EXPORTAR),
    ranking('busqueda', desde, limite),
    ranking('chat-tema', desde, limite),
  ]);
  const preguntas = new Map<string, { _id: string; whatsapp: number; asistente: number }>();
  const anotar = (campo: 'whatsapp' | 'asistente') => (f: { _id: string; n: number }) => {
    const p = preguntas.get(f._id) ?? { _id: f._id, whatsapp: 0, asistente: 0 };
    p[campo] += f.n;
    preguntas.set(f._id, p);
  };
  whatsapp.forEach(anotar('whatsapp'));
  fichas.forEach(anotar('asistente'));
  const preguntados = (await conNombre([...preguntas.values()]))
    .map(({ id, tipo, nombre, sku, whatsapp: w, asistente }) => ({ id, tipo, nombre, ...(sku ? { sku } : {}), n: w + asistente, whatsapp: w, asistente }))
    .sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, 'es'));
  const lista = (f: Awaited<typeof vistos>): ProductoContado[] => f.slice(0, limite).map(({ id, tipo, nombre, sku, n }) => ({ id, tipo, nombre, ...(sku ? { sku } : {}), n }));
  return {
    medidoDesde,
    vistos: lista(vistos),
    alCarro: lista(carro),
    preguntados: preguntados.slice(0, limite),
    busquedas: busquedas.map((b) => ({ texto: b._id, n: b.n, sinResultados: b.sinResultados })),
    temasAsistente: temas.map((t) => ({ texto: t._id, n: t.n })),
  };
}

/** Pedidos pagados que cuentan como venta: los mismos del Resumen (4.1), sin anulados ni pagos devueltos. */
export const filtroVentas = (desde: string, ahora: Date) => {
  const [y, m, d] = desde.split('-').map(Number);
  return {
    'pago.estado': 'approved',
    estado: { $ne: 'cancelado' as const },
    'pago.reversa.situacion': { $nin: [...REVERSAS_SIN_DINERO] },
    'pago.pagadoEn': { $gte: inicioDeFecha(y, m, d), $lte: ahora },
  };
};
/** Lo que quedó en la tienda: el total menos lo reembolsado en parte. */
const NETO = { $subtract: ['$total', { $cond: [{ $eq: ['$pago.reversa.situacion', 'reembolso-parcial'] }, '$pago.reversa.monto', 0] }] };
const DIA_DE_PAGO = { $dateToString: { date: '$pago.pagadoEn', format: '%Y-%m-%d', timezone: ZONA_CHILE } };

type DiaVentas = { dia: string; pedidos: number; unidades: number; monto: number };
const ventasPorDia = (desde: string, ahora: Date, filtro: object = {}) =>
  PedidoModel.aggregate<DiaVentas>([
    { $match: { ...filtroVentas(desde, ahora), ...filtro } },
    { $group: { _id: DIA_DE_PAGO, pedidos: { $sum: 1 }, unidades: { $sum: { $sum: '$lineas.cantidad' } }, monto: { $sum: NETO } } },
    { $project: { _id: 0, dia: '$_id', pedidos: 1, unidades: 1, monto: 1 } },
  ]);

export async function estadisticasVentas({ por, verMontos, completo, ahora = new Date() }: Opciones): Promise<EstadisticasVentas> {
  const periodos = periodosDe(por, ahora);
  const hoy = fechaLocal(ahora);
  const desdeRango = periodos[0].desde;
  const desde = [desdeRango, inicioDe('mes', hoy), inicioDe('semana', hoy)].sort()[0];
  const [dias, productos] = await Promise.all([
    ventasPorDia(desde, ahora),
    PedidoModel.aggregate<{ _id: string; nombre: string; sku?: string; n: number; monto: number }>([
      { $match: filtroVentas(desdeRango, ahora) },
      { $sort: { 'pago.pagadoEn': 1 } },
      { $unwind: '$lineas' },
      {
        $group: {
          _id: '$lineas.productoId',
          nombre: { $last: '$lineas.nombre' },
          sku: { $last: '$lineas.sku' },
          n: { $sum: '$lineas.cantidad' },
          monto: { $sum: { $multiply: ['$lineas.cantidad', '$lineas.precioUnitario'] } },
        },
      },
      { $sort: { n: -1, _id: 1 } },
      { $limit: completo ? MAX_EXPORTAR : MAX_LISTA },
    ]),
  ]);
  const visible = <T extends { monto: number }>({ monto, ...resto }: T) => ({ ...resto, ...(verMontos ? { monto } : {}) });
  const total = (d: string): TotalVentas => {
    const suyas = dias.filter((x) => x.dia >= d);
    const suma = (c: 'pedidos' | 'unidades' | 'monto') => suyas.reduce((s, x) => s + x[c], 0);
    return visible({ pedidos: suma('pedidos'), unidades: suma('unidades'), monto: suma('monto') });
  };
  return {
    verMontos,
    hoy: total(hoy),
    semana: total(inicioDe('semana', hoy)),
    mes: total(inicioDe('mes', hoy)),
    total: total(desdeRango),
    periodos: agrupar(periodos, dias, ['pedidos', 'unidades', 'monto']).map(visible),
    productos: productos.map(({ _id, nombre, sku, n, monto }) => visible({ id: _id, tipo: 'producto' as const, nombre, ...(sku ? { sku } : {}), n, monto })),
  };
}

export async function estadisticasAsistente({ por, verMontos, ahora = new Date() }: Opciones): Promise<EstadisticasAsistente> {
  const periodos = periodosDe(por, ahora);
  const desde = periodos[0].desde;
  const [chats, compras] = await Promise.all([
    ConteoModel.find({ tipo: 'chat', dia: { $gte: desde } }).select('dia clave n').lean(),
    ventasPorDia(desde, ahora, { conAsistente: true }),
  ]);
  const paso = (clave: string, c: { clave: string; n: number }) => (c.clave === clave ? c.n : 0);
  const filas = [
    ...chats.map((c) => ({ dia: c.dia, iniciadas: paso('iniciadas', c), listas: paso('listas', c), vendedor: paso('vendedor', c), compras: 0 })),
    ...compras.map((c) => ({ dia: c.dia, iniciadas: 0, listas: 0, vendedor: 0, compras: c.pedidos })),
  ];
  const campos = ['iniciadas', 'listas', 'vendedor', 'compras'] as const;
  const suma = (c: (typeof campos)[number]) => filas.reduce((s, f) => s + f[c], 0);
  return {
    verMontos,
    total: {
      iniciadas: suma('iniciadas'), listas: suma('listas'), vendedor: suma('vendedor'), compras: suma('compras'),
      ...(verMontos ? { montoCompras: compras.reduce((s, c) => s + c.monto, 0) } : {}),
    },
    periodos: agrupar(periodos, filas, campos),
  };
}

export async function estadisticasZonas({ por, ahora = new Date() }: Opciones): Promise<EstadisticasZonas> {
  const [medidoDesde, filas] = await Promise.all([primerDia(), ranking('zona', periodosDe(por, ahora)[0].desde, 100)]);
  const zonas = filas.filter((f) => Object.hasOwn(ZONAS_TIENDA, f._id)).map((f) => ({ id: f._id as ZonaTienda, ...ZONAS_TIENDA[f._id as ZonaTienda], toques: f.n }));
  return { medidoDesde, total: zonas.reduce((s, z) => s + z.toques, 0), zonas };
}
