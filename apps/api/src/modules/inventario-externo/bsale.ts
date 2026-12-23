/**
 * Conexión con Bsale, el sistema del local (2.5b y 3.5B): una sola conexión a la API v1 de Bsale
 * (https://api.bsale.io/v1, token en la cabecera `access_token`) para tres cosas:
 *
 * 1. Inventario (2.5b-1): stock por SKU en la sucursal que abastece la web y precio de la lista de
 *    precios normal (y, si se configura, de la lista de oferta). Implementa `ProveedorInventario`.
 * 2. Ventas en línea (2.5b-2): cada venta pagada se informa como consumo de stock en esa sucursal,
 *    para que Bsale baje su stock y no se venda lo mismo dos veces.
 * 3. Documentos tributarios (3.5B): emitir boleta o factura de un pedido y su nota de crédito.
 *    Preparado y probado, pero todavía no se llama desde los pedidos: la 3.5A (manual) sigue vigente
 *    hasta que el dueño lo decida (ver docs/INVENTARIO-EXTERNO.md, sección Bsale).
 *
 * El token solo llega por variable de entorno (BSALE_TOKEN) y nunca se escribe en logs ni errores.
 * Probado contra respuestas de ejemplo armadas con la forma de la documentación oficial
 * (docs.bsale.dev), sin token real: lo que la documentación no muestra está marcado "verificar".
 */
import type { ProductoProveedor, ProveedorInventario } from './proveedor';

export const BSALE_URL = 'https://api.bsale.io';
/** Máximo de filas por página que acepta la API v1. */
export const POR_PAGINA_BSALE = 50;
/** Tope de páginas por listado (50 × 400 = 20.000 filas), por si una respuesta rara no avanza. */
const MAX_PAGINAS = 400;
/** Códigos SII de los documentos que emite la tienda. */
export const CODIGO_SII = { boleta: 39, factura: 33, notaCredito: 61 } as const;

export interface OpcionesBsale {
  token: string;
  /** Sucursal (officeId) que abastece la web: de ahí se lee el stock y ahí se descuentan las ventas. */
  sucursalId: number;
  /** Lista de precios normal (priceListId). Precio con IVA, como se vende. */
  listaPreciosId: number;
  /** Lista de precios de oferta, opcional. Sin ella, la sincronización no toca las ofertas del panel. */
  listaOfertaId?: number;
  /** Id del impuesto IVA en la cuenta Bsale (para emitir documentos con valores netos). */
  ivaId?: number;
  /** Tipo de documento (documentTypeId) de la nota de crédito en la cuenta Bsale. */
  tipoNotaCreditoId?: number;
  /** Base de la API (las pruebas pasan otra). */
  url?: string;
  /** fetch que se usa (las pruebas pasan uno con respuestas de ejemplo). */
  fetch?: typeof globalThis.fetch;
  /** Milisegundos máximos por solicitud. */
  espera?: number;
}

/** Error de Bsale con el código HTTP. El mensaje nunca lleva el token. */
export class ErrorBsale extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

interface Pagina<T> {
  count?: number;
  limit?: number;
  offset?: number;
  items?: T[];
  next?: string;
}

interface StockBsale {
  quantity?: number;
  quantityReserved?: number;
  quantityAvailable?: number;
  variant?: { id?: number; code?: string; description?: string; product?: { name?: string } };
  office?: { id?: number };
}

interface DetalleListaBsale {
  variantValue?: number;
  variantValueWithTaxes?: number;
  variant?: { id?: number; code?: string };
}

/** Lo que devuelve Bsale al emitir un documento (POST /v1/documents.json). */
export interface DocumentoBsale {
  id: number;
  numero: number;
  total: number;
  neto: number;
  iva: number;
  urlPdf?: string;
  urlPublica?: string;
}

export interface LineaDocumento {
  sku: string;
  cantidad: number;
  /** Precio unitario con IVA, en pesos (como se cobró en la tienda). */
  precio: number;
  descripcion?: string;
}

export interface ClienteFactura {
  rut: string;
  razonSocial: string;
  giro: string;
  direccion: string;
  comuna: string;
  ciudad: string;
  email?: string;
}

export interface PedidoDocumento {
  numero: string;
  fecha: Date;
  lineas: LineaDocumento[];
  /** Despacho cobrado, con IVA (va como línea sin SKU). */
  despacho?: number;
  /** Si viene, se emite factura; si no, boleta. */
  factura?: ClienteFactura;
  email?: string;
}

/** Fecha que espera Bsale: entero en segundos (Unix). Solo usa el día. */
export const fechaBsale = (d: Date) => Math.floor(d.getTime() / 1000);
/** Valor neto unitario a partir del precio con IVA (19 %). Bsale vuelve a sumar el IVA al emitir. */
export const netoDesdeBruto = (bruto: number) => Math.round((bruto / 1.19) * 100) / 100;

export function crearConexionBsale(o: OpcionesBsale) {
  if (!o.token) throw new ErrorBsale('Falta el token de Bsale (BSALE_TOKEN)');
  const base = `${(o.url ?? BSALE_URL).replace(/\/+$/, '')}/v1`;
  const pedirHttp = o.fetch ?? globalThis.fetch;
  const espera = o.espera ?? 20_000;

  /** Solicitud a la API con el token. Lanza ErrorBsale si la respuesta no es 2xx o no es JSON. */
  async function pedir<T>(ruta: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const url = /^https?:\/\//.test(ruta) ? ruta : `${base}${ruta}`;
    // Solo se sigue un "next" de la misma API: el token nunca viaja a otro dominio
    if (!url.startsWith(`${base}/`)) throw new ErrorBsale('Bsale entregó un enlace de otra dirección; no se siguió');
    let r: Response;
    try {
      r = await pedirHttp(url, {
        method: init.method ?? 'GET',
        headers: { access_token: o.token, Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
        ...(init.body ? { body: JSON.stringify(init.body) } : {}),
        signal: AbortSignal.timeout(espera),
      });
    } catch (err) {
      throw new ErrorBsale(`Bsale no respondió (${err instanceof Error ? err.name : 'error de red'})`);
    }
    if (!r.ok) {
      let detalle = '';
      try {
        const cuerpo = (await r.json()) as { error?: unknown; message?: unknown };
        const m = cuerpo?.error ?? cuerpo?.message;
        if (typeof m === 'string') detalle = `: ${m.slice(0, 200)}`;
      } catch {
        /* sin cuerpo JSON */
      }
      const que = r.status === 401 ? 'el token no es válido o venció' : r.status === 429 ? 'demasiadas solicitudes seguidas' : `error ${r.status}`;
      throw new ErrorBsale(`Bsale respondió ${r.status} (${que})${detalle}`, r.status);
    }
    try {
      return (await r.json()) as T;
    } catch {
      throw new ErrorBsale('Bsale entregó una respuesta que no es JSON');
    }
  }

  /** Junta todas las páginas de un listado (limit 50). Si una página falla, lanza error: nunca devuelve la lista a medias. */
  async function todas<T>(ruta: string, params: Record<string, string | number> = {}): Promise<T[]> {
    const q = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), limit: String(POR_PAGINA_BSALE) });
    const filas: T[] = [];
    let offset = 0;
    for (let n = 0; n < MAX_PAGINAS; n++) {
      q.set('offset', String(offset));
      const p = await pedir<Pagina<T>>(`${ruta}?${q}`);
      if (!Array.isArray(p.items)) throw new ErrorBsale(`Bsale entregó una página sin "items" en ${ruta}`);
      filas.push(...p.items);
      offset += p.items.length;
      const total = typeof p.count === 'number' ? p.count : undefined;
      if (!p.items.length || (total !== undefined ? offset >= total : !p.next)) return filas;
    }
    throw new ErrorBsale(`El listado ${ruta} de Bsale tiene más de ${MAX_PAGINAS * POR_PAGINA_BSALE} filas`);
  }

  /** variantId → precio con IVA de una lista de precios. */
  async function preciosDe(listaId: number) {
    const detalles = await todas<DetalleListaBsale>(`/price_lists/${listaId}/details.json`);
    const porVariante = new Map<number, number>();
    for (const d of detalles) {
      const id = d.variant?.id;
      // Preferimos el valor con impuestos; si solo viene el neto, se le suma el IVA
      const valor = typeof d.variantValueWithTaxes === 'number' ? d.variantValueWithTaxes : typeof d.variantValue === 'number' ? d.variantValue * 1.19 : undefined;
      if (typeof id === 'number' && valor !== undefined && Number.isFinite(valor)) porVariante.set(id, Math.round(valor));
    }
    return porVariante;
  }

  /**
   * Inventario completo para la sincronización: una fila por variante con SKU que tenga stock
   * registrado en la sucursal de la web o precio en la lista normal.
   * - stock = `quantityAvailable` (lo disponible, sin lo reservado en Bsale).
   * - precio = lista normal con IVA. Una variante sin precio en la lista no se entrega (no se inventa).
   * - precioOferta = lista de oferta, solo si está configurada: menor que el normal, o null (sin oferta).
   */
  async function listarProductos(): Promise<ProductoProveedor[]> {
    const [stocks, normal, oferta] = await Promise.all([
      todas<StockBsale>('/stocks.json', { officeid: o.sucursalId, expand: '[variant]' }),
      preciosDe(o.listaPreciosId),
      o.listaOfertaId ? preciosDe(o.listaOfertaId) : Promise.resolve(null),
    ]);
    const porVariante = new Map<number, { sku: string; stock: number; nombre?: string }>();
    for (const s of stocks) {
      const id = s.variant?.id;
      const sku = s.variant?.code?.trim();
      if (typeof id !== 'number' || !sku) continue;
      // Una sucursal tiene una fila de stock por variante; si llegara repetida, se suman
      const disponible = typeof s.quantityAvailable === 'number' ? s.quantityAvailable : (s.quantity ?? 0) - (s.quantityReserved ?? 0);
      const previo = porVariante.get(id);
      const nombre = s.variant?.description || s.variant?.product?.name || undefined;
      porVariante.set(id, { sku, stock: (previo?.stock ?? 0) + disponible, ...(nombre ? { nombre } : {}) });
    }
    const filas: ProductoProveedor[] = [];
    for (const [id, v] of porVariante) {
      const precio = normal.get(id);
      if (precio === undefined) continue;
      const fila: ProductoProveedor = { sku: v.sku, precio, stock: Math.floor(v.stock), ...(v.nombre ? { nombre: v.nombre } : {}) };
      if (oferta) {
        const po = oferta.get(id);
        fila.precioOferta = po !== undefined && po > 0 && po < precio ? po : null;
      }
      filas.push(fila);
    }
    return filas;
  }

  /** Venta pagada en la web → consumo de stock en la sucursal de la web (POST /v1/stocks/consumptions.json). */
  async function informarVenta(sku: string, cantidad: number, pedido: string) {
    await pedir('/stocks/consumptions.json', {
      method: 'POST',
      body: { note: `Venta web ${pedido}`, officeId: o.sucursalId, details: [{ quantity: cantidad, code: sku }] },
    });
  }

  /**
   * Emite la boleta (o la factura si el pedido la pidió) de un pedido pagado (3.5B).
   * - Por SKU (`code`) y valor neto con el IVA de la cuenta; el despacho va como línea con glosa.
   * - `dispatch: 0`: el stock ya se descontó al informar la venta (consumo). Si se decide que el
   *   documento descuente el stock, hay que dejar de informar el consumo para no descontar dos veces.
   * - `declareSii: 1` solo con `declarar` (por defecto no, para el ambiente de prueba).
   */
  async function emitirDocumento(p: PedidoDocumento, opciones: { declarar?: boolean } = {}): Promise<DocumentoBsale> {
    if (!o.ivaId) throw new ErrorBsale('Falta el id del IVA de la cuenta Bsale (BSALE_IVA_ID) para emitir documentos');
    if (!p.lineas.length) throw new ErrorBsale('El pedido no tiene productos');
    const impuesto = `[${o.ivaId}]`;
    const detalles: Record<string, unknown>[] = p.lineas.map((l) => ({
      code: l.sku,
      quantity: l.cantidad,
      netUnitValue: netoDesdeBruto(l.precio),
      taxId: impuesto,
      ...(l.descripcion ? { comment: l.descripcion.slice(0, 100) } : {}),
    }));
    if (p.despacho && p.despacho > 0) detalles.push({ comment: 'Despacho', quantity: 1, netUnitValue: netoDesdeBruto(p.despacho), taxId: impuesto });
    const cuerpo: Record<string, unknown> = {
      codeSii: p.factura ? CODIGO_SII.factura : CODIGO_SII.boleta,
      officeId: o.sucursalId,
      priceListId: o.listaPreciosId,
      emissionDate: fechaBsale(p.fecha),
      expirationDate: fechaBsale(p.fecha),
      declareSii: opciones.declarar ? 1 : 0,
      dispatch: 0,
      details: detalles,
      references: [{ number: p.numero, referenceDate: fechaBsale(p.fecha), reason: 'Pedido web' }],
    };
    if (p.factura) {
      cuerpo.client = {
        code: p.factura.rut,
        company: p.factura.razonSocial,
        companyOrPerson: 1,
        activity: p.factura.giro,
        address: p.factura.direccion,
        municipality: p.factura.comuna,
        city: p.factura.ciudad,
        ...(p.factura.email || p.email ? { email: p.factura.email ?? p.email } : {}),
      };
    }
    const r = await pedir<{ id?: number; number?: number; totalAmount?: number; netAmount?: number; taxAmount?: number; urlPdf?: string; urlPublicView?: string }>('/documents.json', {
      method: 'POST',
      body: cuerpo,
    });
    if (typeof r.id !== 'number' || typeof r.number !== 'number') throw new ErrorBsale('Bsale no devolvió el id y el folio del documento');
    return {
      id: r.id,
      numero: r.number,
      total: Math.round(r.totalAmount ?? 0),
      neto: Math.round(r.netAmount ?? 0),
      iva: Math.round(r.taxAmount ?? 0),
      ...(r.urlPdf ? { urlPdf: r.urlPdf } : {}),
      ...(r.urlPublicView ? { urlPublica: r.urlPublicView } : {}),
    };
  }

  /**
   * Nota de crédito por la devolución completa de un documento (al anular un pedido pagado, 3.5B).
   * Lee el detalle del documento original para tomar el id de cada línea (documentDetailId) y su valor.
   * Verificar con la cuenta de prueba si la devolución repone el stock en la sucursal.
   */
  async function emitirNotaCredito(documentoId: number, motivo: string, cliente: ClienteFactura | null, opciones: { declarar?: boolean; fecha?: Date } = {}) {
    if (!o.tipoNotaCreditoId) throw new ErrorBsale('Falta el tipo de documento de la nota de crédito (BSALE_TIPO_NOTA_CREDITO_ID)');
    const lineas = await todas<{ id?: number; quantity?: number; netUnitValue?: number }>(`/documents/${documentoId}/details.json`);
    const detalles = lineas
      .filter((l) => typeof l.id === 'number' && typeof l.quantity === 'number' && l.quantity > 0)
      .map((l) => ({ documentDetailId: l.id, quantity: l.quantity, unitValue: l.netUnitValue ?? 0 }));
    if (!detalles.length) throw new ErrorBsale('El documento de Bsale no tiene líneas para devolver');
    const fecha = fechaBsale(opciones.fecha ?? new Date());
    // Bsale exige el cliente en la nota de crédito; para una boleta va el RUT genérico de consumidor
    // final del SII (66.666.666-6). Verificar con el contador del local antes de emitir en producción.
    const c = cliente ?? { rut: '66666666-6', razonSocial: 'Consumidor final', giro: 'Particular', direccion: 'Sin dirección', comuna: 'Santiago', ciudad: 'Santiago' };
    const r = await pedir<{ id?: number; credit_note?: { id?: number | string } }>('/returns.json', {
      method: 'POST',
      body: {
        documentTypeId: o.tipoNotaCreditoId,
        officeId: o.sucursalId,
        referenceDocumentId: documentoId,
        emissionDate: fecha,
        expirationDate: fecha,
        motive: motivo.slice(0, 200),
        declareSii: opciones.declarar ? 1 : 0,
        priceAdjustment: 0,
        editTexts: 0,
        type: 0,
        client: { code: c.rut, company: c.razonSocial, activity: c.giro, address: c.direccion, municipality: c.comuna, city: c.ciudad },
        details: detalles,
      },
    });
    const notaId = Number(r.credit_note?.id);
    if (typeof r.id !== 'number' || !Number.isFinite(notaId)) throw new ErrorBsale('Bsale no devolvió la nota de crédito');
    return { devolucionId: r.id, notaCreditoId: notaId };
  }

  const proveedor: ProveedorInventario = { nombre: 'bsale', listarProductos, informarVenta };
  return { proveedor, listarProductos, informarVenta, emitirDocumento, emitirNotaCredito };
}

export type ConexionBsale = ReturnType<typeof crearConexionBsale>;
