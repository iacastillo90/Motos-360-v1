/**
 * Servidor MCP de Motos 360 (Model Context Protocol, JSON-RPC 2.0 sobre Streamable HTTP, sin sesión).
 *
 * Solo lectura: busca en el catálogo publicado y entrega los datos de contacto. No vende, no reserva
 * ni guarda nada. Lee de MongoDB a través de la caché pública (`Contexto.leer`, hallazgo M10): lo que
 * el dueño cambia en el panel invalida la caché y se ve al tiro.
 */
import { leerMotoParam, type Moto, type MotoBuscada, type Producto, type Sitio } from '@motos360/shared';
import { filtrarPorTexto, listarFamilias, listarMotos, listarProductos } from '../catalogo/catalogo.service';
import { obtenerSitio } from '../sitio/sitio.service';

export const MCP_VERSIONES = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'] as const;
export const MCP_SERVIDOR = { name: 'motos360', title: 'Motos 360 Importadora', version: '1.0.0' };
export const NOMBRES_HERRAMIENTAS = ['buscar_productos', 'ver_producto', 'listar_motos', 'datos_contacto'] as const;

type Json = Record<string, unknown>;
export interface MensajeRpc {
  jsonrpc?: unknown;
  id?: unknown;
  method?: unknown;
  params?: unknown;
}

/** Datos de la consulta: la dirección pública de la tienda y de la API (para armar enlaces e imágenes). */
export interface Contexto {
  /** https://api.motos360.cl, según la solicitud. */
  urlApi: string;
  /**
   * Lectura con caché (cache-publica.ts `recordar`): el MCP lee el catálogo completo en cada
   * herramienta. Sin ella, cada llamada consulta MongoDB.
   */
  leer?: <T>(clave: string, cargar: () => Promise<T>) => Promise<T>;
}

const directo = <T>(_clave: string, cargar: () => Promise<T>) => cargar();

/** Lecturas del catálogo y del sitio que usa el MCP, con la caché del contexto si la hay. */
const fuentes = (ctx?: Contexto) => {
  const leer = ctx?.leer ?? directo;
  return {
    sitio: () => leer('mcp:sitio', obtenerSitio),
    productos: () => leer('mcp:productos', () => listarProductos()),
    motos: () => leer('mcp:motos', listarMotos),
    familias: () => leer('mcp:familias', listarFamilias),
  };
};

const soloLectura = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

/** Enlaces y datos de contacto armados desde el contenido del sitio (también los usa el asistente). */
export function datosSitio(s: Sitio, ctx: Contexto) {
  const web = s.marca.url.replace(/\/$/, '');
  const c = s.contacto;
  return {
    web,
    url: (ruta: string) => `${web}${ruta}`,
    imagen: (src: string) => (/^https?:/.test(src) ? src : src.startsWith('/v1/') ? `${ctx.urlApi}${src}` : `${web}${src}`),
    whatsapp: c.whatsapps[0]?.numero ?? '',
    contacto: {
      nombre: s.marca.nombreCompleto,
      web: `${web}/`,
      direccion: `${c.direccion}, ${c.region}`,
      horario: [c.horarioSemana, c.horarioSabado].filter(Boolean),
      whatsapp: c.whatsapps.map((w) => ({ texto: w.texto, enlace: `https://wa.me/${w.numero}` })),
      ...(c.telefonoTexto ? { telefono: c.telefonoTexto } : {}),
      email: c.email,
      instagram: c.instagram,
      mapa: c.mapsLink,
    },
  };
}

function resumen(p: Producto, url: (r: string) => string) {
  const precio = p.precioOferta ?? p.precio;
  return {
    id: p.id,
    nombre: p.nombre,
    marca: p.marca,
    familia: p.categoria,
    subcategoria: p.subcategoria,
    precioCLP: precio > 0 ? precio : null,
    // null: hay que consultar la disponibilidad
    disponible: p.stockPorConfirmar ? null : p.stock > 0,
    url: url(`/producto/${p.id}`),
  };
}

export async function herramientas(ctx?: Contexto) {
  const familias = (await fuentes(ctx).familias()).map((f) => f.id);
  return [
    {
      name: 'buscar_productos',
      title: 'Buscar productos',
      description:
        'Busca repuestos, lubricantes y accesorios del catálogo de Motos 360 por texto (nombre, marca o tipo). Devuelve nombre, precio en pesos chilenos (CLP), disponibilidad (null = hay que consultarla) y enlace a la ficha.',
      inputSchema: {
        type: 'object',
        properties: {
          texto: { type: 'string', description: 'Palabras a buscar, por ejemplo "pastillas de freno" o "casco"' },
          familia: { type: 'string', enum: familias, description: 'Limita la búsqueda a una familia' },
          moto: {
            type: 'object',
            description: 'Limita a los productos confirmados como compatibles con esta moto. Que un producto no aparezca no significa que no sirva: puede faltar confirmarlo.',
            properties: {
              marca: { type: 'string', description: 'Marca, por ejemplo "Honda"' },
              modelo: { type: 'string', description: 'Modelo, por ejemplo "CB190R"' },
              anio: { type: 'integer', description: 'Año de la moto' },
              cilindrada: { type: 'integer', description: 'Cilindrada en cc' },
            },
            required: ['marca'],
          },
          limite: { type: 'integer', minimum: 1, maximum: 30, description: 'Máximo de resultados (por defecto 10)' },
        },
      },
      annotations: soloLectura,
    },
    {
      name: 'ver_producto',
      title: 'Ver ficha de producto',
      description:
        'Ficha completa de un producto por su id (el que devuelve buscar_productos): descripción, precio, oferta, disponibilidad, compatibilidad y enlace para cotizar por WhatsApp.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string', description: 'Id del producto, por ejemplo "motor-baterias-02"' } },
        required: ['id'],
      },
      annotations: soloLectura,
    },
    {
      name: 'listar_motos',
      title: 'Listar motos 0 km',
      description: 'Motos 0 km del showroom de Motos 360 con marca, modelo, año, cilindrada, precio (null = a consultar) y enlace.',
      inputSchema: { type: 'object', properties: {} },
      annotations: soloLectura,
    },
    {
      name: 'datos_contacto',
      title: 'Datos de contacto',
      description: 'Dirección del local, horario, WhatsApp, teléfono, correo e Instagram de Motos 360.',
      inputSchema: { type: 'object', properties: {} },
      annotations: soloLectura,
    },
  ];
}

class ErrorHerramienta extends Error {}

/** Moto que pide el agente. Pasa por la misma lectura que la dirección de la tienda (?moto=). */
function motoDe(v: unknown): MotoBuscada | undefined {
  if (v == null) return undefined;
  const m = (typeof v === 'object' ? v : {}) as Json;
  const moto = leerMotoParam([m.marca, m.modelo, m.anio, m.cilindrada].map((x) => String(x ?? '').replace(/\|/g, ' ')).join('|'));
  if (!moto) throw new ErrorHerramienta('Falta la marca de la moto.');
  return moto;
}

export async function ejecutar(nombre: string, args: Json, ctx: Contexto): Promise<Json> {
  const f = fuentes(ctx);
  const s = datosSitio((await f.sitio()).contenido, ctx);
  switch (nombre) {
    case 'buscar_productos': {
      const familia = typeof args.familia === 'string' ? args.familia : '';
      const limite = Math.min(30, Math.max(1, Math.trunc(Number(args.limite) || 10)));
      const lista = filtrarPorTexto(await f.productos(), { texto: String(args.texto ?? ''), familia, moto: motoDe(args.moto) });
      return { total: lista.length, productos: lista.slice(0, limite).map((p) => resumen(p, s.url)) };
    }
    case 'ver_producto': {
      const p = (await f.productos()).find((x) => x.id === args.id);
      if (!p) throw new ErrorHerramienta('No hay un producto con ese id. Usa buscar_productos para encontrarlo.');
      return {
        ...resumen(p, s.url),
        sku: p.sku ?? null,
        descripcion: p.descripcion ?? '',
        precioNormalCLP: p.precio > 0 ? p.precio : null,
        precioOfertaCLP: p.precioOferta ?? null,
        compatibilidad: p.compatibilidad,
        especificaciones: p.specs ?? [],
        imagen: s.imagen(p.imagenLg || p.imagen),
        cotizarPorWhatsApp: s.whatsapp ? `https://wa.me/${s.whatsapp}?text=${encodeURIComponent(`Hola Motos 360, quiero cotizar "${p.nombre}"`)}` : null,
      };
    }
    case 'listar_motos':
      return {
        motos: (await f.motos()).map((m: Moto) => ({
          id: m.id,
          nombre: m.nombre,
          marca: m.marca,
          modelo: m.modelo,
          anio: m.anio,
          tipo: m.tipo,
          cilindradaCC: m.cilindrada,
          potencia: m.potencia,
          precioCLP: m.precio > 0 ? m.precio : null,
          descripcion: m.descripcion,
          url: s.url(`/motos/${m.id}`),
        })),
      };
    case 'datos_contacto':
      return s.contacto;
  }
  throw new ErrorHerramienta(`Herramienta desconocida: ${nombre}`);
}

const error = (id: unknown, code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

/** Atiende un mensaje JSON-RPC. Devuelve null para las notificaciones (no llevan respuesta). */
export async function atender(msg: unknown, ctx: Contexto): Promise<Json | null> {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return error(null, -32600, 'Solicitud JSON-RPC inválida');
  const m = msg as MensajeRpc;
  if (m.jsonrpc !== '2.0' || typeof m.method !== 'string') return error(m.id, -32600, 'Solicitud JSON-RPC inválida');
  if (!('id' in m)) return null;
  const id = m.id;
  const params = m.params && typeof m.params === 'object' && !Array.isArray(m.params) ? (m.params as Json) : {};

  switch (m.method) {
    case 'initialize': {
      const pedida = String(params.protocolVersion ?? '');
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: (MCP_VERSIONES as readonly string[]).includes(pedida) ? pedida : MCP_VERSIONES[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: MCP_SERVIDOR,
          instructions:
            'Catálogo público de Motos 360 Importadora (Santiago, Chile). Precios en pesos chilenos. Las compras se cotizan por WhatsApp o en el local; este servidor solo consulta.',
        },
      };
    }
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: await herramientas(ctx) } };
    case 'tools/call': {
      const nombre = String(params.name ?? '');
      if (!(NOMBRES_HERRAMIENTAS as readonly string[]).includes(nombre)) return error(id, -32602, `Herramienta desconocida: ${nombre}`);
      const args = params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? (params.arguments as Json) : {};
      try {
        const datos = await ejecutar(nombre, args, ctx);
        return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(datos) }], structuredContent: datos, isError: false } };
      } catch (e) {
        if (!(e instanceof ErrorHerramienta)) throw e;
        return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: e.message }], isError: true } };
      }
    }
    default:
      return error(id, -32601, `Método no disponible: ${m.method}`);
  }
}

/** Ficha pública del servidor (/.well-known/mcp/server-card.json). */
export function fichaServidor(urlMcp: string, web: string, nombre: string) {
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name: 'cl.motos360/catalogo',
    title: nombre,
    version: MCP_SERVIDOR.version,
    description:
      'Catálogo público de Motos 360 Importadora (Santiago, Chile): busca repuestos, lubricantes, accesorios y motos 0 km, y entrega los datos de contacto. Solo lectura, sin autenticación.',
    websiteUrl: web,
    icons: [{ src: `${web}/brand/icon-512.png`, mimeType: 'image/png', sizes: ['512x512'] }],
    remotes: [{ type: 'streamable-http', url: urlMcp, supportedProtocolVersions: MCP_VERSIONES.slice(0, 3) }],
    endpoint: urlMcp,
    capabilities: { tools: { listChanged: false } },
    authentication: { required: false },
    tools: [...NOMBRES_HERRAMIENTAS],
  };
}
