/**
 * Índices de las consultas reales (auditoría de rendimiento R17 / T7): explain() de cada consulta
 * comprueba que usa el índice esperado y que no ordena en memoria (etapa SORT).
 * Se cargan datos de relleno para que el planificador de MongoDB tenga entre qué elegir.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { visibles } from '../src/modules/catalogo/catalogo.service';
import { MotoModel } from '../src/modules/catalogo/moto.model';
import { ProductoModel } from '../src/modules/catalogo/producto.model';
import { MovimientoModel } from '../src/modules/inventario/movimiento.model';
import { PedidoModel } from '../src/modules/pedidos/pedido.model';
import { estadosConReserva } from '@motos360/shared';
import { SolicitudModel } from '../src/modules/solicitudes/solicitud.model';
import { cargarCatalogoInicial } from '../src/seed/seed';

interface Plan {
  etapas: string[];
  indices: string[];
}

/** Recorre el plan ganador (clásico o SBE) y junta las etapas y los índices usados. */
function leerPlan(explicado: unknown): Plan {
  const raiz = (explicado as { queryPlanner: { winningPlan: unknown } }).queryPlanner.winningPlan;
  const etapas: string[] = [];
  const indices: string[] = [];
  const visitar = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(visitar);
    const o = n as Record<string, unknown>;
    if (typeof o.stage === 'string') etapas.push(o.stage);
    if (typeof o.indexName === 'string') indices.push(o.indexName);
    for (const [k, v] of Object.entries(o)) if (k !== 'slotBasedPlan') visitar(v);
  };
  visitar(raiz);
  return { etapas, indices };
}

function exigir(plan: Plan, indice: string) {
  expect(plan.indices, JSON.stringify(plan)).toContain(indice);
  expect(plan.etapas, JSON.stringify(plan)).not.toContain('SORT');
  expect(plan.etapas).not.toContain('COLLSCAN');
}

const ESTADOS = ['pendiente-pago', 'por-cotizar', 'pagado', 'preparando', 'despachado', 'entregado', 'cancelado'];

beforeAll(async () => {
  await cargarCatalogoInicial();
  // Relleno: pedidos, solicitudes y movimientos (sin pasar por la validación: solo importan los campos indexados)
  const ahora = Date.now();
  await PedidoModel.collection.insertMany(
    Array.from({ length: 600 }, (_, i) => ({
      numero: `IDX-${i}`,
      estado: ESTADOS[i % ESTADOS.length],
      cliente: { email: `c${i % 50}@correo.cl`, nombre: `Cliente ${i}` },
      pago: { estado: i % 3 === 0 ? 'approved' : 'pending', ...(i % 3 === 0 ? { pagadoEn: new Date(ahora - i * 60_000) } : {}) },
      documentos: [],
      venceEn: new Date(ahora + (i - 300) * 60_000),
      ipHash: `ip${i % 40}`,
      creadoEn: new Date(ahora - i * 60_000),
    })),
  );
  await SolicitudModel.collection.insertMany(
    Array.from({ length: 600 }, (_, i) => ({
      numero: `S-IDX-${i}`,
      tipo: ['contacto', 'mayorista', 'reserva-moto', 'chat'][i % 4],
      estado: ['nueva', 'en-curso', 'cerrada'][i % 3],
      creadaEn: new Date(ahora - i * 60_000),
    })),
  );
  await MovimientoModel.collection.insertMany(
    Array.from({ length: 600 }, (_, i) => ({
      producto: `motor-baterias-0${(i % 7) + 1}`,
      tipo: 'ajuste',
      cantidad: 1,
      stockAntes: 0,
      stockDespues: 1,
      quien: 'prueba',
      en: new Date(ahora - i * 60_000),
    })),
  );
});

describe('catálogo', () => {
  it('productos y motos vigentes en su orden usan { eliminadoEn, orden } sin ordenar en memoria', async () => {
    exigir(leerPlan(await ProductoModel.find(visibles).sort({ orden: 1 }).explain('queryPlanner')), 'eliminadoEn_1_orden_1');
    exigir(leerPlan(await MotoModel.find(visibles).sort({ orden: 1 }).explain('queryPlanner')), 'eliminadoEn_1_orden_1');
  });

  it('ultimoCambio() lee el último editado con { updatedAt: -1 } (antes: COLLSCAN + SORT)', async () => {
    exigir(leerPlan(await ProductoModel.findOne().sort({ updatedAt: -1 }).select('updatedAt').explain('queryPlanner')), 'updatedAt_-1');
    exigir(leerPlan(await MotoModel.findOne().sort({ updatedAt: -1 }).select('updatedAt').explain('queryPlanner')), 'updatedAt_-1');
  });

  it('familia y subcategoría siguen usando el índice que ya existía', async () => {
    const plan = leerPlan(await ProductoModel.find({ ...visibles, categoria: 'repuestos', subcategoria: 'frenos' }).sort({ orden: 1 }).explain('queryPlanner'));
    exigir(plan, 'categoria_1_subcategoria_1_orden_1');
  });
});

describe('panel', () => {
  it('pedidos filtrados por estado, lo más nuevo primero', async () => {
    const plan = leerPlan(await PedidoModel.find({ estado: 'pagado' }).sort({ creadoEn: -1 }).limit(30).explain('queryPlanner'));
    exigir(plan, 'estado_1_creadoEn_-1');
  });

  it('documentos pendientes en el orden del pago', async () => {
    const filtro = {
      'pago.estado': 'approved',
      estado: { $ne: 'cancelado' as const },
      documentos: { $not: { $elemMatch: { tipo: { $in: ['boleta', 'factura'] } } } },
    };
    const plan = leerPlan(await PedidoModel.find(filtro).sort({ 'pago.pagadoEn': 1, creadoEn: 1 }).limit(200).explain('queryPlanner'));
    exigir(plan, 'pago.estado_1_pago.pagadoEn_1_creadoEn_1');
  });

  it('el barrido de vencimientos usa { estado, venceEn }', async () => {
    const plan = leerPlan(
      await PedidoModel.find({ estado: { $in: estadosConReserva() }, venceEn: { $lte: new Date() } }).sort({ venceEn: 1 }).limit(50).explain('queryPlanner'),
    );
    expect(plan.indices, JSON.stringify(plan)).toContain('estado_1_venceEn_1');
    expect(plan.etapas).not.toContain('COLLSCAN');
  });

  it('solicitudes por estado o por tipo, lo más nuevo primero', async () => {
    exigir(leerPlan(await SolicitudModel.find({ estado: 'nueva' }).sort({ creadaEn: -1 }).limit(50).explain('queryPlanner')), 'estado_1_creadaEn_-1');
    exigir(leerPlan(await SolicitudModel.find({ tipo: 'contacto' }).sort({ creadaEn: -1 }).limit(50).explain('queryPlanner')), 'tipo_1_creadaEn_-1');
  });

  it('historial de inventario de un producto sin ordenar en memoria', async () => {
    const plan = leerPlan(await MovimientoModel.find({ producto: 'motor-baterias-01' }).sort({ en: -1, _id: -1 }).limit(30).explain('queryPlanner'));
    exigir(plan, 'producto_1_en_-1__id_-1');
  });
});
