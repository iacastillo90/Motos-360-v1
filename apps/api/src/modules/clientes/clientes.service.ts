/**
 * Clientes (tarea 4.4): junta a las personas de los pedidos y las solicitudes. Una persona es un correo;
 * quien solo dejó teléfono se une al cliente que tenga ese mismo número o queda aparte.
 */
import {
  NOMBRE_ORIGEN_CLIENTE,
  ORIGENES_CLIENTE,
  pagoRevertido,
  type Cliente,
  type FiltroClientes,
  type OrigenCliente,
  type PaginaClientes,
} from '@motos360/shared';
import { escribirXlsx, type Celda } from '../../lib/xlsx';
import { ZONA_CHILE } from '../../lib/zona-horaria';
import { normalizarBusqueda } from '../catalogo/catalogo.service';
import { PedidoModel, type IPedido } from '../pedidos/pedido.model';
import { SolicitudModel } from '../solicitudes/solicitud.model';
import { ACTIVAS } from '../solicitudes/solicitudes.service';

const POR_PAGINA = 50;

interface Aparicion {
  nombre: string;
  email: string;
  telefono: string;
  origen: OrigenCliente;
  monto: number;
  en: Date;
}

/** Los últimos 9 dígitos: "+56 9 1234 5678" y "912345678" son el mismo teléfono. */
export const claveTelefono = (t: string) => {
  const d = t.replace(/\D/g, '');
  return d.length >= 8 ? d.slice(-9) : '';
};

type PedidoLeido = Pick<IPedido, 'cliente' | 'estado' | 'total' | 'pago' | 'creadoEn'>;

/** La misma regla de las ventas del resumen: pagado, sin anular y sin devolver, menos el reembolso parcial. */
function desdePedido(p: PedidoLeido): Aparicion {
  const vigente = p.pago.estado === 'approved' && p.estado !== 'cancelado' && !pagoRevertido(p);
  const reembolsado = p.pago.reversa?.situacion === 'reembolso-parcial' ? p.pago.reversa.monto : 0;
  return { ...p.cliente, origen: vigente ? 'compra' : 'pedido', monto: vigente ? p.total - reembolsado : 0, en: p.creadoEn };
}

/** Solo se leen los campos que hacen falta, nunca los mensajes ni los productos. */
async function apariciones(): Promise<Aparicion[]> {
  const [pedidos, solicitudes] = await Promise.all([
    // Los anonimizados ya no son de nadie
    PedidoModel.find({ anonimizadoEn: null }).select('cliente.nombre cliente.email cliente.telefono estado total pago.estado pago.reversa creadoEn').lean<PedidoLeido[]>(),
    // Las archivadas (4.8, casi siempre spam) no cuentan como clientes
    SolicitudModel.find(ACTIVAS).select('tipo nombre email telefono creadaEn').lean(),
  ]);
  return [
    ...pedidos.map(desdePedido),
    ...solicitudes.map((s) => ({ nombre: s.nombre ?? '', email: s.email ?? '', telefono: s.telefono ?? '', origen: s.tipo, monto: 0, en: s.creadaEn })),
  ];
}

function sumar(c: Cliente, a: Aparicion) {
  // Las apariciones llegan de la más antigua a la más nueva: quedan los últimos datos que dejó
  if (a.nombre) c.nombre = a.nombre;
  if (a.telefono) c.telefono = a.telefono;
  if (!c.origenes.includes(a.origen)) c.origenes.push(a.origen);
  if (a.origen === 'compra') {
    c.compras += 1;
    c.totalComprado += a.monto;
  }
  const en = a.en.toISOString();
  if (en > c.ultimoContacto) c.ultimoContacto = en;
}

const nuevo = (id: string, email: string): Cliente => ({ id, nombre: '', email, telefono: '', origenes: [], compras: 0, totalComprado: 0, ultimoContacto: '' });

/** Todos los clientes, el contacto más reciente primero. */
async function reunir(): Promise<Cliente[]> {
  const todas = (await apariciones()).sort((a, b) => a.en.getTime() - b.en.getTime());
  const clientes = new Map<string, Cliente>();
  const porTelefono = new Map<string, Cliente>();
  const agregar = (clave: string, email: string, a: Aparicion) => {
    const c = clientes.get(clave) ?? nuevo(clave, email);
    clientes.set(clave, c);
    sumar(c, a);
    return c;
  };
  for (const a of todas) {
    if (!a.email) continue;
    const c = agregar(a.email, a.email, a);
    const tel = claveTelefono(a.telefono);
    if (tel) porTelefono.set(tel, c);
  }
  // Un chat sin nombre ni teléfono, por ejemplo, no es un cliente: no hay cómo contactarlo
  for (const a of todas) {
    const tel = a.email ? '' : claveTelefono(a.telefono);
    if (!tel) continue;
    const c = porTelefono.get(tel);
    if (c) sumar(c, a);
    else agregar(tel, '', a);
  }
  for (const c of clientes.values()) {
    if (c.compras) c.origenes = c.origenes.filter((o) => o !== 'pedido');
    c.origenes.sort((a, b) => ORIGENES_CLIENTE.indexOf(a) - ORIGENES_CLIENTE.indexOf(b));
  }
  return [...clientes.values()].sort((a, b) => b.ultimoContacto.localeCompare(a.ultimoContacto));
}

async function filtrar(f: FiltroClientes): Promise<Cliente[]> {
  const palabras = normalizarBusqueda(f.q ?? '').split(/\s+/).filter(Boolean);
  const digitos = (f.q ?? '').replace(/\D/g, '');
  const esTelefono = digitos.length >= 4 && /^[\d\s()+-]+$/.test(f.q ?? '');
  return (await reunir()).filter((c) => {
    if (f.origen && !c.origenes.includes(f.origen)) return false;
    if (esTelefono) return c.telefono.replace(/\D/g, '').includes(digitos);
    const texto = normalizarBusqueda(`${c.nombre} ${c.email}`);
    return palabras.every((p) => texto.includes(p));
  });
}

export async function listarClientes(f: FiltroClientes, pagina: number): Promise<PaginaClientes> {
  const lista = await filtrar(f);
  return {
    total: lista.length,
    pagina,
    paginas: Math.max(1, Math.ceil(lista.length / POR_PAGINA)),
    clientes: lista.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA),
  };
}

const COLUMNAS: { titulo: string; ancho: number; valor: (c: Cliente) => Celda }[] = [
  { titulo: 'Nombre', ancho: 30, valor: (c) => c.nombre },
  { titulo: 'Correo', ancho: 32, valor: (c) => c.email },
  { titulo: 'Teléfono', ancho: 18, valor: (c) => c.telefono },
  { titulo: 'Compras', ancho: 10, valor: (c) => c.compras },
  { titulo: 'Total comprado', ancho: 16, valor: (c) => c.totalComprado },
  { titulo: 'Último contacto', ancho: 16, valor: (c) => new Date(c.ultimoContacto).toLocaleDateString('sv-SE', { timeZone: ZONA_CHILE }) },
  { titulo: 'Origen', ancho: 34, valor: (c) => c.origenes.map((o) => NOMBRE_ORIGEN_CLIENTE[o]).join(', ') },
  { titulo: 'Pidió recibir ofertas', ancho: 20, valor: (c) => (c.origenes.includes('newsletter') ? 'Sí' : 'No') },
];

/** Excel con los clientes del filtro. Solo datos de contacto y sus totales: ni pedidos, ni mensajes, ni direcciones. */
export async function exportarClientes(f: FiltroClientes): Promise<{ datos: Uint8Array; total: number }> {
  const lista = await filtrar(f);
  const datos = escribirXlsx({
    nombre: 'Clientes',
    anchos: COLUMNAS.map((c) => c.ancho),
    filas: [COLUMNAS.map((c) => c.titulo), ...lista.map((c) => COLUMNAS.map((k) => k.valor(c)))],
  });
  return { datos, total: lista.length };
}
