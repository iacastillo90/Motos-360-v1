/**
 * Respuestas de ejemplo de la API v1 de Bsale para las pruebas del proveedor (sin token real ni red).
 *
 * Tienen la forma y los nombres de campo de los ejemplos de la documentación oficial
 * (docs.bsale.dev: stocks, listas de precio, documentos y devoluciones): listados con
 * href/count/limit/offset/items/next, stock con quantity/quantityReserved/quantityAvailable y los
 * nodos variant y office (con el id como texto: "351"), detalles de lista con variantValue/variantValueWithTaxes, y la respuesta
 * de un documento con id/number/totalAmount/netAmount/taxAmount/urlPdf/urlPublicView. Los valores
 * (ids, SKU, precios) son de prueba. Lo que la documentación no muestra (los campos de la variante
 * con expand=[variant]) sigue la forma del nodo variante de /variants.json y hay que verificarlo
 * con la cuenta de prueba de Bsale.
 */

export const BASE = 'https://api.bsale.io/v1';
export const TOKEN = 'token-de-prueba-no-real';
export const SUCURSAL = 2;
export const LISTA_NORMAL = 3;
export const LISTA_OFERTA = 7;

const variante = (id: number, code: string, description: string) => ({
  href: `${BASE}/variants/${id}.json`,
  id: String(id),
  description,
  unlimitedStock: 0,
  allowNegativeStock: 0,
  state: 0,
  barCode: '',
  code,
  product: { href: `${BASE}/products/${id + 1000}.json`, id: String(id + 1000) },
});

const stock = (id: number, v: ReturnType<typeof variante> | { href: string; id: string }, quantity: number, quantityReserved: number) => ({
  href: `${BASE}/stocks/${id}.json`,
  id,
  quantity,
  quantityReserved,
  quantityAvailable: quantity - quantityReserved,
  variant: v,
  office: { href: `${BASE}/offices/${SUCURSAL}.json`, id: String(SUCURSAL) },
});

/** GET /v1/stocks.json?officeid=2&expand=[variant], en dos páginas (count 4). */
export const STOCKS_PAGINA_1 = {
  href: `${BASE}/stocks.json`,
  count: 4,
  limit: 50,
  offset: 0,
  items: [
    stock(501, variante(11, 'BAT-12N7', 'Batería 12N7-3B'), 12, 2),
    // Variante sin SKU en Bsale: no se puede emparejar
    stock(502, variante(12, '', 'Servicio de instalación'), 0, 0),
  ],
  next: `${BASE}/stocks.json?officeid=${SUCURSAL}&expand=%5Bvariant%5D&limit=50&offset=2`,
};
export const STOCKS_PAGINA_2 = {
  href: `${BASE}/stocks.json`,
  count: 4,
  limit: 50,
  offset: 2,
  items: [
    stock(503, variante(13, 'BAT-YTX5L', 'Batería YTX5L-BS'), 3.5, 0),
    // Sin precio en la lista normal: no se entrega
    stock(504, variante(14, 'ACE-20W50', 'Aceite 20W50 1 L'), 40, 0),
  ],
};

const detalleLista = (lista: number, id: number, variantId: number, conIva: number) => ({
  href: `${BASE}/price_lists/${lista}/details/${id}.json`,
  id,
  variantValue: Math.round((conIva / 1.19) * 100) / 100,
  variantValueWithTaxes: conIva,
  variant: { href: `${BASE}/variants/${variantId}.json`, id: String(variantId) },
});

/** GET /v1/price_lists/3/details.json (lista normal). */
export const LISTA_NORMAL_DETALLES = {
  href: `${BASE}/price_lists/${LISTA_NORMAL}/details.json`,
  count: 3,
  limit: 50,
  offset: 0,
  items: [detalleLista(LISTA_NORMAL, 901, 11, 24990), detalleLista(LISTA_NORMAL, 902, 12, 5000), detalleLista(LISTA_NORMAL, 903, 13, 31990)],
};

/** GET /v1/price_lists/7/details.json (lista de oferta): la 13 con un "precio" mayor que el normal (no es oferta). */
export const LISTA_OFERTA_DETALLES = {
  href: `${BASE}/price_lists/${LISTA_OFERTA}/details.json`,
  count: 2,
  limit: 50,
  offset: 0,
  items: [detalleLista(LISTA_OFERTA, 951, 11, 21990), detalleLista(LISTA_OFERTA, 952, 13, 35000)],
};

/** Respuesta 201 de POST /v1/documents.json (boleta). */
export const DOCUMENTO_CREADO = {
  href: `${BASE}/documents/3812.json`,
  id: 3812,
  emissionDate: 1798070400,
  expirationDate: 1798070400,
  generationDate: 1798074000,
  number: 10457,
  totalAmount: 56980,
  netAmount: 47882,
  taxAmount: 9098,
  exemptAmount: 0,
  urlTimbre: null,
  urlPublicView: 'https://app2.bsale.cl/view/0000/ejemplo-publico',
  urlPdf: 'https://app2.bsale.cl/view/0000/ejemplo.pdf',
  state: 0,
  document_type: { href: `${BASE}/document_types/1.json`, id: '1' },
  office: { href: `${BASE}/offices/${SUCURSAL}.json`, id: String(SUCURSAL) },
};

/** GET /v1/documents/3812/details.json */
export const DOCUMENTO_DETALLES = {
  href: `${BASE}/documents/3812/details.json`,
  count: 2,
  limit: 50,
  offset: 0,
  items: [
    { href: `${BASE}/documents/3812/details/7001.json`, id: 7001, lineNumber: 1, quantity: 2, netUnitValue: 20999.16, totalUnitValue: 24990, netAmount: 41998, taxAmount: 7980, totalAmount: 49978, variant: { href: `${BASE}/variants/11.json`, id: 11 } },
    { href: `${BASE}/documents/3812/details/7002.json`, id: 7002, lineNumber: 2, quantity: 1, netUnitValue: 5882.35, totalUnitValue: 7000, netAmount: 5882, taxAmount: 1118, totalAmount: 7000, variant: { href: `${BASE}/variants/1.json`, id: 1 } },
  ],
};

/** Respuesta 201 de POST /v1/returns.json (devolución con su nota de crédito). */
export const DEVOLUCION_CREADA = {
  href: `${BASE}/returns/420.json`,
  id: 420,
  code: '',
  returnDate: 1798070400,
  motive: 'Pedido anulado',
  type: 0,
  priceAdjustment: 0,
  editTexts: 0,
  amount: 56980,
  office: { href: `${BASE}/offices/${SUCURSAL}.json`, id: String(SUCURSAL) },
  reference_document: { href: `${BASE}/documents/3812.json`, id: '3812' },
  credit_note: { href: `${BASE}/documents/3813.json`, id: '3813' },
  details: { href: `${BASE}/returns/420/details.json` },
};

/** Respuesta 201 de POST /v1/stocks/consumptions.json */
export const CONSUMO_CREADO = {
  href: `${BASE}/stocks/consumptions/88.json`,
  id: 88,
  consumptionDate: 1798070400,
  note: 'Venta web',
  office: { href: `${BASE}/offices/${SUCURSAL}.json`, id: String(SUCURSAL) },
  details: { href: `${BASE}/stocks/consumptions/88/details.json` },
};

export interface Llamada {
  metodo: string;
  url: URL;
  token: string | null;
  cuerpo?: unknown;
}

/**
 * fetch falso: responde según la ruta y guarda cada llamada. `rutas` mapea "GET /stocks.json" (con
 * el offset como parte de la clave si hace falta) a [status, cuerpo].
 */
export function fetchBsale(rutas: (metodo: string, url: URL) => [number, unknown] | undefined) {
  const llamadas: Llamada[] = [];
  const f = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(entrada));
    const metodo = init?.method ?? 'GET';
    const headers = new Headers(init?.headers);
    llamadas.push({ metodo, url, token: headers.get('access_token'), ...(init?.body ? { cuerpo: JSON.parse(String(init.body)) } : {}) });
    const r = rutas(metodo, url);
    if (!r) return new Response(JSON.stringify({ error: 'no encontrado' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    const [status, cuerpo] = r;
    return new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });
  }) as typeof globalThis.fetch;
  return { fetch: f, llamadas };
}

/** Rutas de lectura de inventario de las pruebas (stocks en 2 páginas y las dos listas). */
export const rutasInventario = (metodo: string, url: URL): [number, unknown] | undefined => {
  if (metodo !== 'GET') return undefined;
  const ruta = url.pathname.replace(/^\/v1/, '');
  if (ruta === '/stocks.json') return [200, url.searchParams.get('offset') === '2' ? STOCKS_PAGINA_2 : STOCKS_PAGINA_1];
  if (ruta === `/price_lists/${LISTA_NORMAL}/details.json`) return [200, LISTA_NORMAL_DETALLES];
  if (ruta === `/price_lists/${LISTA_OFERTA}/details.json`) return [200, LISTA_OFERTA_DETALLES];
  return undefined;
};
