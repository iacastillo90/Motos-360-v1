/**
 * Herramientas WebMCP para agentes que trabajan dentro del navegador.
 *
 * Cuando el navegador ofrece WebMCP (navigator.modelContext o document.modelContext),
 * el sitio registra herramientas de solo lectura que buscan en el catálogo real cargado en
 * la página (con los cambios del panel ya aplicados). No compran ni envían nada.
 * Si el navegador no tiene WebMCP, este archivo no hace nada.
 */
import { MOTOS, PRODUCTOS, precioFinal } from '../data/catalogo';
import { FAMILIAS } from '../data/categorias';
import { CONTACTO, SITE, whatsappLink } from '../config/site';

type Ejecutar = (args: Record<string, unknown>) => Promise<unknown> | unknown;
interface Herramienta {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, boolean>;
  execute: Ejecutar;
}

const normalizar = (t: string) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const url = (ruta: string) => `${SITE.url}${ruta}`;

function buscarProductos({ texto, familia, limite }: Record<string, unknown>) {
  const palabras = normalizar(String(texto ?? '')).split(/\s+/).filter(Boolean);
  const max = Math.min(Math.max(Number(limite) || 10, 1), 30);
  const lista = PRODUCTOS.filter((p) => !familia || p.categoria === familia).filter((p) => {
    const donde = normalizar([p.nombre, p.marca, p.subcategoria, p.descripcion ?? '', p.sku ?? ''].join(' '));
    return palabras.every((w) => donde.includes(w));
  });
  return {
    total: lista.length,
    productos: lista.slice(0, max).map((p) => ({
      id: p.id,
      nombre: p.nombre,
      marca: p.marca,
      familia: p.categoria,
      subcategoria: p.subcategoria,
      precioCLP: precioFinal(p),
      disponible: p.stock > 0,
      url: url(`/producto/${p.id}`),
    })),
  };
}

function verProducto({ id }: Record<string, unknown>) {
  const p = PRODUCTOS.find((x) => x.id === id);
  if (!p) return { error: `No hay un producto con id "${String(id)}"` };
  return {
    id: p.id,
    nombre: p.nombre,
    marca: p.marca,
    familia: p.categoria,
    subcategoria: p.subcategoria,
    sku: p.sku,
    descripcion: p.descripcion,
    precioCLP: p.precio,
    precioOfertaCLP: p.precioOferta ?? null,
    disponible: p.stock > 0,
    especificaciones: p.specs ?? [],
    url: url(`/producto/${p.id}`),
    cotizarPorWhatsApp: whatsappLink(`Hola Motos 360, quiero cotizar "${p.nombre}"`),
  };
}

const listarMotos = () => ({
  motos: MOTOS.map((m) => ({
    id: m.id,
    nombre: m.nombre,
    marca: m.marca,
    modelo: m.modelo,
    anio: m.anio,
    tipo: m.tipo,
    cilindradaCC: m.cilindrada,
    // 0 = precio a consultar
    precioCLP: m.precio || null,
    url: url(`/motos/${m.id}`),
  })),
});

const datosContacto = () => ({
  nombre: SITE.nombreCompleto,
  direccion: `${CONTACTO.direccion}, ${CONTACTO.region}`,
  horario: [CONTACTO.horarioSemana, CONTACTO.horarioSabado],
  whatsapp: CONTACTO.whatsapps.map((w) => w.texto),
  telefono: CONTACTO.telefonoTexto,
  email: CONTACTO.email,
  instagram: CONTACTO.instagram,
  mapa: SITE.mapsLink,
});

export const HERRAMIENTAS: Herramienta[] = [
  {
    name: 'buscar_productos',
    description:
      'Busca repuestos, lubricantes y accesorios en el catálogo de Motos 360 por texto (nombre, marca o tipo). Devuelve nombre, precio en pesos chilenos, disponibilidad y enlace.',
    inputSchema: {
      type: 'object',
      properties: {
        texto: { type: 'string', description: 'Palabras a buscar, por ejemplo "pastillas de freno" o "casco"' },
        familia: { type: 'string', enum: FAMILIAS.map((f) => f.id), description: 'Limita la búsqueda a una familia' },
        limite: { type: 'number', description: 'Máximo de resultados (1 a 30, por defecto 10)' },
      },
    },
    annotations: { readOnlyHint: true },
    execute: buscarProductos,
  },
  {
    name: 'ver_producto',
    description: 'Entrega la ficha completa de un producto del catálogo por su id (el que devuelve buscar_productos).',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Id del producto, por ejemplo "repuestos-frenos-01"' } },
      required: ['id'],
    },
    annotations: { readOnlyHint: true },
    execute: verProducto,
  },
  {
    name: 'listar_motos',
    description: 'Lista las motos 0 km del showroom de Motos 360 con marca, modelo, año, cilindrada, precio y enlace.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: listarMotos,
  },
  {
    name: 'datos_contacto',
    description: 'Dirección del local, horario, WhatsApp, teléfono y correo de Motos 360.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: datosContacto,
  },
];

interface ModelContext {
  registerTool: (tool: Herramienta & { execute: Ejecutar }) => unknown;
}

/** Registra las herramientas si el navegador ofrece WebMCP. */
export function registrarHerramientasWebMCP() {
  if (typeof window === 'undefined') return;
  const doc = (document as unknown as { modelContext?: ModelContext }).modelContext;
  const nav = (navigator as unknown as { modelContext?: ModelContext }).modelContext;
  const mc = doc ?? nav;
  if (!mc || typeof mc.registerTool !== 'function') return;
  for (const h of HERRAMIENTAS) {
    try {
      mc.registerTool({
        ...h,
        // La API actual (document.modelContext) espera texto; la anterior (navigator.modelContext), contenido MCP.
        execute: async (args) => {
          const texto = JSON.stringify(await h.execute(args ?? {}));
          return doc ? texto : { content: [{ type: 'text', text: texto }] };
        },
      });
    } catch {
      /* el navegador rechazó la herramienta: el sitio sigue igual */
    }
  }
}
